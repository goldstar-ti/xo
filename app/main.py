"""XO: API and static file server."""

import asyncio
import hashlib
import json
import logging
import secrets
import time
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated, Any, Literal
from urllib.parse import quote
from zoneinfo import ZoneInfo, available_timezones

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Cookie, Depends, FastAPI, HTTPException, Request, Response
from fastapi import Path as PathParam
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from . import claude, config, nobbie
from .db import SessionLocal, engine, get_db
from .logging_setup import setup_logging
from .models import Base, Item, PushSub, Reminder, Session, User
from .push import scheduler_loop, send_push
from .text import load_text
from .version import VERSION

setup_logging(config.LOG_LEVEL)

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
WORKBOOK_FILE = Path(__file__).resolve().parent.parent / "content" / "workbook.json"
ITEM_ID = r"^[A-Za-z0-9:_-]{1,90}$"
hasher = PasswordHasher()
log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create the tables, run the reminder loop, and clean up on shutdown."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    task = asyncio.create_task(scheduler_loop()) if config.SCHEDULER_ENABLED else None
    yield
    if task:
        task.cancel()
    await engine.dispose()


app = FastAPI(title="XO", version=VERSION, lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    # Browsers attach cookies to cross-site form posts. Requiring a custom header on
    # every change blocks those, because another site cannot set it.
    """Reject unmarked changes (CSRF guard) and set robots and cache headers on every response."""
    if request.url.path.startswith("/api/") and request.method not in ("GET", "HEAD", "OPTIONS"):
        if request.headers.get("x-xo") != "1":
            return Response('{"detail":"Missing X-XO header"}', status_code=403, media_type="application/json")
    response = await call_next(request)
    # No CSP or other security headers: the owner handles security separately (2026-11-26).
    response.headers["X-Robots-Tag"] = "noindex, nofollow"
    path = request.url.path
    if path == "/api/text":
        response.headers["Cache-Control"] = "no-cache"  # the service worker keeps a copy for offline use
    elif path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    elif path.startswith("/fonts/") or path.startswith("/icons/") or path.startswith("/vendor/fonts/"):
        response.headers["Cache-Control"] = "public, max-age=2592000"
    else:
        response.headers["Cache-Control"] = "no-cache"  # always revalidate app files
    return response


# ---------------------------------------------------------------- auth

_failures: dict[str, list[float]] = {}
MAX_FAILURES, FAILURE_WINDOW = 8, 15 * 60


def _too_many_failures(username: str) -> bool:
    now = time.time()
    recent = [t for t in _failures.get(username, []) if now - t < FAILURE_WINDOW]
    _failures[username] = recent
    return len(recent) >= MAX_FAILURES


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def current_user(sid: str | None = Cookie(default=None), db: AsyncSession = Depends(get_db)) -> User:
    """Return the signed-in user, or raise 401."""
    if not sid:
        raise HTTPException(401, "Not signed in")
    row = (
        await db.execute(
            select(User)
            .join(Session, Session.user_id == User.id)
            .where(Session.token_hash == _hash_token(sid), Session.expires_at > datetime.now(timezone.utc))
        )
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(401, "Not signed in")
    return row


class RegisterIn(BaseModel):
    """Body of the register request."""

    username: str = Field(pattern=r"^[a-z0-9._-]{2,40}$")
    password: str = Field(min_length=8, max_length=200)
    tz: str = "Australia/Perth"


class LoginIn(BaseModel):
    """Body of the sign-in request."""

    username: str = Field(max_length=40)
    password: str = Field(min_length=8, max_length=200)


async def _start_session(db: AsyncSession, user: User, response: Response) -> None:
    token = secrets.token_urlsafe(32)
    db.add(
        Session(
            token_hash=_hash_token(token),
            user_id=user.id,
            expires_at=datetime.now(timezone.utc) + timedelta(days=config.SESSION_DAYS),
        )
    )
    await db.execute(delete(Session).where(Session.expires_at < datetime.now(timezone.utc)))
    await db.commit()
    response.set_cookie(
        "sid",
        token,
        max_age=config.SESSION_DAYS * 86400,
        httponly=True,
        secure=config.COOKIE_SECURE,
        samesite="lax",
        path="/",
    )


@app.get("/api/health")
async def health():
    """Report that the app is up."""
    return {"ok": True}


@app.get("/api/text")
def text() -> dict:
    """Return the editable wording from ``content/text`` (no sign-in: the sign-in screen needs it)."""
    return load_text()


@app.get("/api/auth/status")
async def auth_status(sid: str | None = Cookie(default=None), db: AsyncSession = Depends(get_db)):
    """Tell the sign-in screen whether an account exists and whether this browser is signed in.

    This app holds one account.
    """
    count = (await db.execute(select(func.count()).select_from(User))).scalar_one()
    signed_in = False
    if sid:
        row = await db.get(Session, _hash_token(sid))
        signed_in = row is not None and row.expires_at > datetime.now(timezone.utc)
    return {"has_user": count > 0, "signed_in": signed_in}


@app.post("/api/auth/register")
async def register(body: RegisterIn, response: Response, db: AsyncSession = Depends(get_db)):
    """Create the one account, then sign it in."""
    count = (await db.execute(select(func.count()).select_from(User))).scalar_one()
    if count > 0:
        raise HTTPException(403, "An account already exists. Sign in instead.")
    tz = body.tz if body.tz in available_timezones() else "Australia/Perth"
    user = User(username=body.username, password_hash=hasher.hash(body.password), tz=tz)
    db.add(user)
    await db.flush()
    await _start_session(db, user, response)
    return {"username": user.username, "tz": user.tz}


@app.post("/api/auth/login")
async def login(body: LoginIn, response: Response, db: AsyncSession = Depends(get_db)):
    """Check the password and start a session."""
    username = body.username.strip().lower()
    if _too_many_failures(username):
        raise HTTPException(429, "Too many attempts. Wait 15 minutes and try again.")
    user = (await db.execute(select(User).where(User.username == username))).scalar_one_or_none()
    ok = False
    if user:
        try:
            ok = hasher.verify(user.password_hash, body.password)
        except VerifyMismatchError:
            ok = False
    if not ok:
        _failures.setdefault(username, []).append(time.time())
        raise HTTPException(401, "That name and password do not match.")
    _failures.pop(username, None)
    await _start_session(db, user, response)
    return {"username": user.username, "tz": user.tz}


@app.post("/api/auth/logout")
async def logout(response: Response, sid: str | None = Cookie(default=None), db: AsyncSession = Depends(get_db)):
    """End the current session."""
    if sid:
        await db.execute(delete(Session).where(Session.token_hash == _hash_token(sid)))
        await db.commit()
    response.delete_cookie("sid", path="/")
    return {"ok": True}


@app.get("/api/me")
async def me(user: User = Depends(current_user)):
    """Return the signed-in user's name and timezone."""
    return {"username": user.username, "tz": user.tz}


# ---------------------------------------------------------------- items


class ReminderIn(BaseModel):
    """One reminder sent with an item."""

    fire_at: datetime
    repeat: Literal["none", "daily", "weekly"] = "none"
    kind: str = Field(pattern=r"^[a-z_]{1,30}$")


class ItemIn(BaseModel):
    """Body of an item save: kind, day and a JSON payload."""

    kind: str = Field(pattern=r"^[a-z_]{1,20}$")
    day: date | None = None
    payload: Any = None
    # None leaves existing reminders alone; a list (even empty) replaces them.
    reminders: list[ReminderIn] | None = Field(default=None, max_length=30)


def _item_out(item: Item) -> dict:
    return {
        "id": item.id,
        "kind": item.kind,
        "day": item.day.isoformat() if item.day else None,
        "payload": item.payload,
        "updated_at": item.updated_at.isoformat() if item.updated_at else None,
    }


@app.get("/api/items")
async def list_items(
    kinds: str | None = None,
    from_day: date | None = None,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    """List the user's items, optionally filtered by kind and start day."""
    query = select(Item).where(Item.user_id == user.id, Item.deleted.is_(False))
    if kinds:
        query = query.where(Item.kind.in_([k for k in kinds.split(",") if k]))
    if from_day:
        # Dated items (ticks, check-ins) older than from_day are left out; undated items always come back.
        query = query.where(or_(Item.day.is_(None), Item.day >= from_day))
    rows = (await db.execute(query.order_by(Item.kind, Item.day, Item.id))).scalars().all()
    return [_item_out(r) for r in rows]


@app.get("/api/items/{item_id}")
async def get_item(
    item_id: str = PathParam(pattern=ITEM_ID),
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return one item."""
    item = await db.get(Item, (user.id, item_id))
    if item is None or item.deleted:
        raise HTTPException(404, "Not found")
    return _item_out(item)


@app.put("/api/items/{item_id}")
async def put_item(
    body: ItemIn,
    item_id: str = PathParam(pattern=ITEM_ID),
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create or replace an item and its reminders."""
    item = await db.get(Item, (user.id, item_id))
    if item is None:
        item = Item(user_id=user.id, id=item_id)
        db.add(item)
    item.kind, item.day, item.payload, item.deleted = body.kind, body.day, body.payload, False
    item.updated_at = datetime.now(timezone.utc)
    if body.reminders is not None:
        await db.execute(delete(Reminder).where(Reminder.user_id == user.id, Reminder.item_id == item_id))
        now = datetime.now(timezone.utc)
        for rem in body.reminders:
            if rem.fire_at.tzinfo is None:
                raise HTTPException(422, "Reminder times need a timezone")
            if rem.repeat == "none" and rem.fire_at <= now:
                continue  # already in the past
            db.add(Reminder(user_id=user.id, item_id=item_id, kind=rem.kind, fire_at=rem.fire_at, repeat=rem.repeat))
    await db.commit()
    await db.refresh(item)
    return _item_out(item)


@app.delete("/api/items/{item_id}")
async def delete_item(
    item_id: str = PathParam(pattern=ITEM_ID),
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    """Mark an item deleted and drop its reminders."""
    item = await db.get(Item, (user.id, item_id))
    if item is not None:
        # Keep the row as a tombstone but drop the content.
        item.deleted, item.payload = True, None
        item.updated_at = datetime.now(timezone.utc)
    await db.execute(delete(Reminder).where(Reminder.user_id == user.id, Reminder.item_id == item_id))
    await db.commit()
    return {"ok": True}


class BulkDeleteIn(BaseModel):
    """Body of a bulk delete: the ids of the items to delete."""

    ids: list[Annotated[str, Field(pattern=ITEM_ID)]] = Field(min_length=1, max_length=500)


@app.post("/api/items/bulk-delete")
async def bulk_delete_items(
    body: BulkDeleteIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    """Mark several items deleted and drop their reminders, as one delete per item would.

    Args:
        body: The ids to delete. Ids that do not exist or are already deleted are skipped.
        user: The signed-in user.
        db: The database session.

    Returns:
        The number of items deleted.
    """
    result = await db.execute(
        update(Item)
        .where(Item.user_id == user.id, Item.id.in_(body.ids), Item.deleted.is_(False))
        .values(deleted=True, payload=None, updated_at=datetime.now(timezone.utc))
    )
    await db.execute(delete(Reminder).where(Reminder.user_id == user.id, Reminder.item_id.in_(body.ids)))
    await db.commit()
    return {"deleted": result.rowcount}


# ---------------------------------------------------------------- export and import


class ImportItem(BaseModel):
    """One item in an import file."""

    id: str = Field(pattern=ITEM_ID)
    kind: str = Field(pattern=r"^[a-z_]{1,20}$")
    day: date | None = None
    payload: Any = None
    deleted: bool = False
    updated_at: datetime | None = None


class ImportIn(BaseModel):
    """Body of an import: the mode and the items."""

    mode: Literal["merge", "replace"]
    items: list[ImportItem] = Field(max_length=50000)


def _export_row(item: Item) -> dict:
    return {
        "id": item.id,
        "kind": item.kind,
        "day": item.day.isoformat() if item.day else None,
        "payload": item.payload,
        "deleted": item.deleted,
        "updated_at": item.updated_at.isoformat() if item.updated_at else None,
    }


async def _all_items(db: AsyncSession, user: User) -> list[Item]:
    return list((await db.execute(select(Item).where(Item.user_id == user.id).order_by(Item.kind, Item.id))).scalars())


@app.get("/api/export")
async def export_items(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Return every item of the user, deleted ones included.

    Args:
        user: The signed-in user.
        db: The database session.

    Returns:
        The app name, version, export time and the items.
    """
    rows = await _all_items(db, user)
    return {
        "app": "xo",
        "version": VERSION,
        "exported": datetime.now(timezone.utc).isoformat(),
        "items": [_export_row(r) for r in rows],
    }


@app.post("/api/import")
async def import_items(body: ImportIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Merge or replace the user's items from a file, after saving a snapshot.

    Merge adds missing items and replaces an existing one only when the file's copy is newer.
    Replace tombstones every current item missing from the file, then upserts the file's items.
    Reminders are not imported.

    Args:
        body: The mode and the items.
        user: The signed-in user.
        db: The database session.

    Returns:
        Counts of added, replaced, kept and removed items, and the snapshot file name.

    Raises:
        HTTPException: 503 when the snapshot cannot be written; nothing is changed.
    """
    current = await _all_items(db, user)
    stamp = datetime.now(timezone.utc)
    snap = {
        "app": "xo",
        "version": VERSION,
        "exported": stamp.isoformat(),
        "items": [_export_row(r) for r in current],
    }
    path = Path(config.SNAPSHOT_DIR) / f"xo-items-{user.id}-{stamp.strftime('%Y%m%d_%H%M%S')}.json"
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(snap), encoding="utf-8")
    except OSError:
        log.exception("import snapshot failed")
        raise HTTPException(503, "Could not save a snapshot before the import, so nothing was changed")

    by_id = {r.id: r for r in current}
    seen: set[str] = set()
    added = replaced = kept = removed = 0
    for it in body.items:
        seen.add(it.id)
        row = by_id.get(it.id)
        if row is None:
            db.add(
                Item(
                    user_id=user.id,
                    id=it.id,
                    kind=it.kind,
                    day=it.day,
                    payload=None if it.deleted else it.payload,
                    deleted=it.deleted,
                    updated_at=it.updated_at or stamp,
                )
            )
            added += 1
            continue
        if body.mode == "merge":
            theirs = it.updated_at
            if theirs is not None and theirs.tzinfo is None:
                theirs = theirs.replace(tzinfo=timezone.utc)
            # A file copy without a date counts as older.
            if theirs is None or (row.updated_at is not None and theirs <= row.updated_at):
                kept += 1
                continue
        row.kind, row.day, row.deleted = it.kind, it.day, it.deleted
        row.payload = None if it.deleted else it.payload
        row.updated_at = it.updated_at or stamp
        replaced += 1
    if body.mode == "replace":
        gone = [r.id for r in current if r.id not in seen and not r.deleted]
        for r in current:
            if r.id in gone:
                r.deleted, r.payload, r.updated_at = True, None, stamp
        if gone:
            await db.execute(delete(Reminder).where(Reminder.user_id == user.id, Reminder.item_id.in_(gone)))
        removed = len(gone)
    await db.commit()
    log.info(
        "import done",
        extra={"import_mode": body.mode, "import_added": added, "import_replaced": replaced, "import_removed": removed},
    )
    return {"added": added, "replaced": replaced, "kept": kept, "removed": removed, "snapshot": path.name}


# ---------------------------------------------------------------- reminders and push


class SnoozeIn(BaseModel):
    """Body of a snooze request."""

    minutes: int = Field(ge=5, le=180)


@app.post("/api/reminders/{reminder_id}/snooze")
async def snooze(
    reminder_id: int, body: SnoozeIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)
):
    """Add a one-off reminder for the same item, the chosen minutes from now."""
    rem = await db.get(Reminder, reminder_id)
    if rem is None or rem.user_id != user.id:
        raise HTTPException(404, "Not found")
    again = Reminder(
        user_id=user.id,
        item_id=rem.item_id,
        kind=rem.kind,
        fire_at=datetime.now(timezone.utc) + timedelta(minutes=body.minutes),
        repeat="none",
    )
    db.add(again)
    await db.commit()
    return {"ok": True, "fire_at": again.fire_at.isoformat()}


class PushKeys(BaseModel):
    """The browser's push encryption keys."""

    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)


class PushSubIn(BaseModel):
    """A push subscription from the browser."""

    endpoint: str = Field(pattern=r"^https://", max_length=2000)
    keys: PushKeys


class EndpointIn(BaseModel):
    """A push endpoint to remove."""

    endpoint: str = Field(max_length=2000)


@app.get("/api/push/key")
async def push_key(user: User = Depends(current_user)):
    """Return the public VAPID key."""
    return {"key": config.VAPID_PUBLIC_KEY}


@app.post("/api/push/subscribe")
async def push_subscribe(body: PushSubIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Store or update a push subscription for this user."""
    sub = (await db.execute(select(PushSub).where(PushSub.endpoint == body.endpoint))).scalar_one_or_none()
    if sub is None:
        sub = PushSub(endpoint=body.endpoint)
        db.add(sub)
    sub.user_id, sub.p256dh, sub.auth = user.id, body.keys.p256dh, body.keys.auth
    await db.commit()
    return {"ok": True}


@app.post("/api/push/unsubscribe")
async def push_unsubscribe(body: EndpointIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Remove one of this user's push subscriptions."""
    await db.execute(delete(PushSub).where(PushSub.user_id == user.id, PushSub.endpoint == body.endpoint))
    await db.commit()
    return {"ok": True}


@app.post("/api/push/test")
async def push_test(user: User = Depends(current_user)):
    """Send a neutral test notification to this user's devices."""
    if not config.VAPID_PUBLIC_KEY:
        raise HTTPException(503, "Notifications are not set up on the server yet (VAPID keys missing).")
    reached = await send_push(user.id, {"rid": None, "item": None, "kind": "test"})
    return {"devices": reached}


@app.post("/api/tz")
async def set_tz(body: dict, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Save the user's timezone."""
    tz = str(body.get("tz", ""))
    if tz not in available_timezones():
        raise HTTPException(422, "Unknown timezone")
    ZoneInfo(tz)
    row = await db.get(User, user.id)
    row.tz = tz
    await db.commit()
    return {"tz": tz}


@app.get("/api/workbook")
async def workbook(user: User = Depends(current_user)):
    """Return the workbook's chapters and prompts (built by scripts/build_workbook.py).

    Served only to a signed-in browser, because the text is unpublished material.
    """
    if not WORKBOOK_FILE.exists():
        raise HTTPException(404, "No workbook has been built yet. Run scripts/build_workbook.py.")
    return FileResponse(WORKBOOK_FILE, media_type="application/json")


@app.get("/api/tracker/nobbie")
async def nobbie_tracker(refresh: bool = False, user: User = Depends(current_user)):
    """Return NOBBIE's tracker items and pick lists, read-only, or ``{"enabled": false}``.

    A NOBBIE that cannot be reached answers 502 with the reason; the Tracker screen shows it.
    """
    if not nobbie.enabled():
        return {"enabled": False}
    try:
        return {"enabled": True, **(await nobbie.reader().tracker(refresh=refresh))}
    except nobbie.NobbieError as err:
        raise HTTPException(502, str(err)) from err


@app.get("/api/tracker/nobbie/items/{item_id}")
async def nobbie_tracker_item(item_id: int, user: User = Depends(current_user)):
    """Return one NOBBIE tracker item with its comments and history, read-only."""
    if not nobbie.enabled():
        raise HTTPException(404, "NOBBIE's tracker is not set up")
    try:
        return await nobbie.reader().item(item_id)
    except nobbie.NobbieError as err:
        raise HTTPException(502, str(err)) from err


def _ai_error(code: str, status: int, **fill: Any) -> HTTPException:
    """Build an HTTP error whose detail is the wording for an ``ai.errors`` key."""
    msg = str(load_text()["ai"]["errors"].get(code, code))
    for key, value in fill.items():
        msg = msg.replace("{" + key + "}", str(value))
    return HTTPException(status, msg)


def _local_now(settings: dict) -> datetime:
    """Return now in the settings time zone, or Australia/Perth when it is missing or unknown."""
    try:
        tz = ZoneInfo(settings.get("tz") or "Australia/Perth")
    except Exception:
        tz = ZoneInfo("Australia/Perth")
    return datetime.now(tz)


def _month(now: datetime) -> str:
    """Return ``YYYY-MM`` for a date."""
    return f"{now.year:04d}-{now.month:02d}"


async def _settings(db: AsyncSession, user: User) -> dict:
    """Return the settings payload, or an empty dict."""
    item = await db.get(Item, (user.id, "settings"))
    if item is None or item.deleted or not isinstance(item.payload, dict):
        return {}
    return item.payload


async def _put_payload(db: AsyncSession, user: User, item_id: str, kind: str, payload: dict) -> None:
    """Create or replace an item's payload and commit."""
    item = await db.get(Item, (user.id, item_id))
    if item is None:
        item = Item(user_id=user.id, id=item_id)
        db.add(item)
    item.kind, item.payload, item.deleted = kind, payload, False
    item.updated_at = datetime.now(timezone.utc)
    await db.commit()


async def _log_calls(db: AsyncSession, user: User, month: str) -> list[dict]:
    """Return the logged Claude calls for a month."""
    item = await db.get(Item, (user.id, f"ai_log:{month}"))
    if item is None or item.deleted or not isinstance(item.payload, dict):
        return []
    return list(item.payload.get("calls") or [])


def _months_between(start: datetime, end: datetime) -> list[str]:
    """Return ``YYYY-MM`` for each month from ``start`` to ``end`` inclusive."""
    out, y, m = [], start.year, start.month
    while (y, m) <= (end.year, end.month):
        out.append(f"{y:04d}-{m:02d}")
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out


async def _prices(db: AsyncSession, user: User, refresh: bool = False) -> dict:
    """Return the ``ai_prices`` payload, refetching the price page weekly.

    A failed fetch keeps the previous prices (or the built-in ones), and is not retried for an hour
    unless ``refresh`` is set.

    Args:
        db: The session.
        user: The signed-in user.
        refresh: Fetch now.

    Returns:
        ``{fetched, tried, models, source, error}``.
    """
    item = await db.get(Item, (user.id, "ai_prices"))
    cur = item.payload if item is not None and not item.deleted and isinstance(item.payload, dict) else None
    now = datetime.now(timezone.utc)

    def age(key: str) -> timedelta | None:
        try:
            return now - datetime.fromisoformat(cur[key]) if cur and cur.get(key) else None
        except ValueError:
            return None

    fetched_age, tried_age = age("fetched"), age("tried")
    due = refresh or cur is None or fetched_age is None or fetched_age > timedelta(days=7)
    failed_lately = bool(cur and cur.get("error")) and tried_age is not None and tried_age < timedelta(hours=1)
    if not due or (failed_lately and not refresh):
        return cur
    try:
        models = await claude.fetch_pricing()
        payload = {
            "fetched": now.isoformat(),
            "tried": now.isoformat(),
            "models": models,
            "source": "live",
            "error": None,
        }
    except Exception as err:  # noqa: BLE001
        log.warning("pricing fetch failed", extra={"ai_error": type(err).__name__})
        payload = {
            "fetched": cur.get("fetched") if cur else None,
            "tried": now.isoformat(),
            "models": (cur or {}).get("models") or {k: dict(v) for k, v in claude.BUILTIN_PRICES.items()},
            "source": (cur or {}).get("source") or "builtin",
            "error": type(err).__name__,
        }
        if not cur:
            payload["source"] = "builtin"
    await _put_payload(db, user, "ai_prices", "ai_prices", payload)
    return payload


async def ai_guard(db: AsyncSession, user: User) -> dict:
    """Check that Claude may be called, before every call.

    Args:
        db: The session.
        user: The signed-in user.

    Returns:
        The ``ai`` dict from the settings payload.

    Raises:
        HTTPException: 503 with no key, 403 when Claude is off, 429 at the monthly cap.
    """
    if not claude.enabled():
        raise _ai_error("no_key", 503)
    settings = await _settings(db, user)
    ai = settings.get("ai") if isinstance(settings.get("ai"), dict) else {}
    if not ai.get("on"):
        raise _ai_error("off", 403)
    cap = float(ai.get("monthlyCap", 50) or 0)
    calls = await _log_calls(db, user, _month(_local_now(settings)))
    if sum(c.get("cost", 0) for c in calls) >= cap:
        raise _ai_error("cap", 429, cap=f"{cap:.2f}")
    return ai


async def ai_log(db: AsyncSession, user: User, use: str, module: str, usage: dict, prices: dict) -> None:
    """Add one call to this month's spend log.

    Args:
        db: The session. A background job opens its own with ``SessionLocal``.
        user: The signed-in user.
        use: ``ask`` or ``write``.
        module: The part of XO that made the call.
        usage: The usage dict from ``claude.call``.
        prices: The parsed price table (``models`` of ``_prices``).
    """
    now = _local_now(await _settings(db, user))
    item_id = f"ai_log:{_month(now)}"
    calls = await _log_calls(db, user, _month(now))
    calls.append(
        {
            "at": now.isoformat(timespec="seconds"),
            "use": use,
            "module": module,
            **usage,
            "cost": round(claude.cost(prices, usage["model"], usage), 6),
        }
    )
    spent = round(sum(c.get("cost", 0) for c in calls), 4)
    await _put_payload(db, user, item_id, "ai_log", {"calls": calls, "spent": spent})


async def _remaining(db: AsyncSession, user: User, ai: dict, now: datetime) -> float | None:
    """Return the balance less the cost of calls since it was set, or None with no balance."""
    balance, as_of = ai.get("balance"), ai.get("balanceAsOf")
    if balance is None or balance == "" or not as_of:
        return None
    try:
        start = datetime.fromisoformat(str(as_of)[:10])
    except ValueError:
        return None
    used = 0.0
    for month in _months_between(start, now):
        used += sum(c.get("cost", 0) for c in await _log_calls(db, user, month) if str(c.get("at", "")) >= str(as_of))
    return round(float(balance) - used, 6)


@app.get("/api/ai/status")
async def ai_status(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Return whether Claude is set up and on, this month's spend, the balance and the model choices."""
    settings = await _settings(db, user)
    ai = settings.get("ai") if isinstance(settings.get("ai"), dict) else {}
    now = _local_now(settings)
    calls = await _log_calls(db, user, _month(now))
    balance = ai.get("balance")
    return {
        "key": claude.enabled(),
        "on": bool(ai.get("on")),
        "spent": round(sum(c.get("cost", 0) for c in calls), 4),
        "cap": float(ai.get("monthlyCap", 50) or 0),
        "balance": balance if isinstance(balance, int | float) else None,
        "balanceAsOf": ai.get("balanceAsOf") or None,
        "remaining": await _remaining(db, user, ai, now),
        "choice": {use: list(claude.choice(ai, use)) for use in claude.USES},
    }


@app.get("/api/ai/prices")
async def ai_prices(refresh: bool = False, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Return the model prices (refreshed weekly) and the cost table per model and effort."""
    settings = await _settings(db, user)
    ai = settings.get("ai") if isinstance(settings.get("ai"), dict) else {}
    now = _local_now(settings)
    prices = await _prices(db, user, refresh=refresh)
    last = now.replace(day=1) - timedelta(days=1)
    calls = await _log_calls(db, user, _month(last)) + await _log_calls(db, user, _month(now))
    remaining = await _remaining(db, user, ai, now)
    return {**prices, "table": claude.cost_table(prices["models"], calls, remaining)}


@app.get("/api/ai/jobs/{job_id}")
async def ai_job(job_id: str, user: User = Depends(current_user)):
    """Return a background Claude job: pending, done with its result, or its error."""
    job = claude.take(user.id, job_id)
    if job is None:
        raise _ai_error("no_job", 404)
    if job["status"] == "pending":
        return {"status": "pending"}
    if job["status"] == "error":
        raise _ai_error(job["detail"], job["status_code"])
    return {"status": "done", **job["result"]}


if config.AI_FAKE:

    class PingIn(BaseModel):
        """Body of the test-only ping."""

        message: str = "ping"

    @app.post("/api/ai/_ping")
    async def ai_ping(body: PingIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
        """Test only (exists while AI_FAKE is set): guard, then run a fake call as a job and log it."""
        ai = await ai_guard(db, user)
        model, effort = claude.choice(ai, "ask")
        user_id = user.id

        async def job() -> dict:
            schema = {"properties": {"answer": {"type": "string"}, "urgent": {"type": "boolean"}}}
            parsed, usage = await claude.call(model, effort, "test", body.message, schema, 1000)
            async with SessionLocal() as own:
                owner = await own.get(User, user_id)
                prices = await _prices(own, owner)
                await ai_log(own, owner, "ask", "ping", usage, prices["models"])
            return parsed

        return {"job": claude.start(user_id, job())}


@app.get("/share")
async def share_target(title: str = "", text: str = "", url: str = ""):
    """Receive text shared from another app and pass it to the Inbox screen in the address hash.

    Nothing is saved here: the browser files it once signed in.

    Args:
        title: The shared title.
        text: The shared text.
        url: The shared link.

    Returns:
        A 303 redirect to the Inbox screen carrying the shared text.
    """
    joined = " ".join(part.strip() for part in (title, text, url) if part.strip())
    return RedirectResponse(f"/#/inbox?share={quote(joined, safe='')}", status_code=303)


# Static files last, so /api routes win.
app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
