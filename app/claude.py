"""The Claude engine: model choice, prices, background jobs and the API call.

Every call goes through ``call()``. With ``config.AI_FAKE`` set it returns a made-up answer and makes
no network request. Log lines carry ids and kinds only, never what the person wrote.
"""

import asyncio
import json
import logging
import math
import re
import time
from collections.abc import Coroutine
from pathlib import Path
from typing import Any

import httpx

from . import config

log = logging.getLogger(__name__)

PRICING_URL = "https://platform.claude.com/docs/en/about-claude/pricing.md"
PRICING_FIXTURE = Path(__file__).resolve().parent.parent / "tests" / "fixtures" / "pricing.md"
FALLBACK_BETA = "server-side-fallback-2026-07-01"

MODELS = ("claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-2")
EFFORTS = ("low", "medium", "high", "xhigh", "max")
USES = ("ask", "write")
DEFAULT = {"ask": ("claude-opus-5-5", "high"), "write": ("claude-opus-5-5", "high")}

# Dollars per million tokens.
BUILTIN_PRICES = {
    "claude-opus-5-5": {"input": 4.0, "output": 20.0, "cache_read": 0.20, "cache_write": 5.0},
    "claude-sonnet-5-5": {"input": 2.0, "output": 10.0, "cache_read": 0.10, "cache_write": 2.5},
    "claude-haiku-5-5": {"input": 0.10, "output": 0.50, "cache_read": 0.01, "cache_write": 0.125},
    "claude-fable-5-2": {"input": 8.0, "output": 40.0, "cache_read": 0.20, "cache_write": 10.0},
}

# Tokens per call, used until there are measured figures.
ASSUMED = {
    "input": {"ask": 3000, "write": 5000},
    "output": {"low": 400, "medium": 900, "high": 1800, "xhigh": 3000, "max": 5000},
}
WRITE_FACTOR = 1.5
MIN_MEASURED = 3

JOB_TTL = 15 * 60


class ClaudeError(Exception):
    """A failed Claude request.

    Attributes:
        code: A key under ``ai.errors`` in ``content/text/ai.yaml``.
        status: The HTTP status to answer with.
    """

    def __init__(self, code: str, status: int):
        """Store the error code and status."""
        super().__init__(code)
        self.code = code
        self.status = status


def enabled() -> bool:
    """Return whether an API key is set."""
    return bool(config.ANTHROPIC_API_KEY)


def choice(ai: dict, use: str) -> tuple[str, str]:
    """Return the model and effort chosen for a use.

    Args:
        ai: The ``ai`` dict from the settings payload.
        use: ``ask`` or ``write``.

    Returns:
        A ``(model, effort)`` pair. A value that is not known falls back to the default for the use.
    """
    ai = ai if isinstance(ai, dict) else {}
    model, effort = DEFAULT[use]
    m, e = ai.get(f"{use}Model"), ai.get(f"{use}Effort")
    return (m if m in MODELS else model, e if e in EFFORTS else effort)


def cost(prices: dict, model: str, usage: dict) -> float:
    """Work out the dollar cost of one call.

    Args:
        prices: The parsed price table, ``{model: {input, output, cache_read, cache_write}}``.
        model: The model id. A model missing from ``prices`` uses the built-in prices, and an unknown
            model uses Opus.
        usage: Token counts: ``input``, ``output``, ``cache_read`` and ``cache_write``.

    Returns:
        The cost in dollars.
    """
    p = (prices or {}).get(model) or BUILTIN_PRICES.get(model) or BUILTIN_PRICES["claude-opus-5-5"]
    total = (
        usage.get("input", 0) * p["input"]
        + usage.get("output", 0) * p["output"]
        + usage.get("cache_read", 0) * p["cache_read"]
        + usage.get("cache_write", 0) * p["cache_write"]
    )
    return total / 1e6


def _first_dollar(cell: str) -> float | None:
    m = re.search(r"\$\s*([0-9]+(?:\.[0-9]+)?)", cell)
    return float(m.group(1)) if m else None


def parse_pricing(md: str) -> dict:
    """Read the model price table from the pricing page.

    Args:
        md: The page as Markdown.

    Returns:
        ``{model_id: {input, cache_write, cache_read, output}}`` for the models in ``MODELS``. The first
        row for a model wins.

    Raises:
        ValueError: If no row for a model in ``MODELS`` is found.
    """
    start = md.find("## Model pricing")
    if start < 0:
        raise ValueError("No model pricing section")
    rest = md[start + len("## Model pricing") :]
    end = re.search(r"^## ", rest, re.M)
    section = rest[: end.start()] if end else rest
    found: dict[str, dict] = {}
    for line in section.splitlines():
        if not line.startswith("| Claude "):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) < 6:
            continue
        name = re.sub(r"<sup>.*?</sup>", "", cells[0])
        name = re.sub(r"\s*\(.*$", "", name).strip()
        model = "claude-" + name.lower().removeprefix("claude ").replace(" ", "-").replace(".", "-")
        if model not in MODELS or model in found:
            continue
        nums = [_first_dollar(c) for c in cells[1:6]]
        if None in nums:
            continue
        found[model] = {"input": nums[0], "cache_write": nums[1], "cache_read": nums[3], "output": nums[4]}
    if not found:
        raise ValueError("No model rows found")
    return found


async def fetch_pricing() -> dict:
    """Fetch and parse the public pricing page.

    Under ``AI_FAKE`` this reads ``tests/fixtures/pricing.md``, or returns the built-in prices when the
    file is missing.

    Returns:
        The parsed price table.
    """
    if config.AI_FAKE:
        if PRICING_FIXTURE.exists():
            return parse_pricing(PRICING_FIXTURE.read_text(encoding="utf-8"))
        return {k: dict(v) for k, v in BUILTIN_PRICES.items()}
    async with httpx.AsyncClient(timeout=20, follow_redirects=True) as client:
        r = await client.get(PRICING_URL)
        r.raise_for_status()
    return parse_pricing(r.text)


def _basis(calls: list[dict], model: str, effort: str, use: str) -> tuple[float, float, str, int]:
    """Return mean input tokens, mean output tokens, the basis and the call count for a row."""
    hits = [c for c in calls if c.get("model") == model and c.get("effort") == effort and c.get("use") == use]
    if len(hits) >= MIN_MEASURED:
        n = len(hits)
        return (
            sum(c.get("input", 0) for c in hits) / n,
            sum(c.get("output", 0) for c in hits) / n,
            "measured",
            n,
        )
    out = ASSUMED["output"][effort] * (WRITE_FACTOR if use == "write" else 1)
    return float(ASSUMED["input"][use]), float(out), "estimate", len(hits)


def cost_table(prices: dict, calls: list[dict], remaining: float | None) -> list[dict]:
    """Build the cost table, one row per model and effort.

    Args:
        prices: The parsed price table.
        calls: Logged calls from this and last month, each with ``model``, ``effort``, ``use``,
            ``input`` and ``output``.
        remaining: Dollars left in the balance, or None.

    Returns:
        Rows of ``{model, effort, ask, write, sitting, sittings_left, basis, n}``. ``ask`` and ``write``
        are dollars per call; ``sitting`` is ten asks and one write; ``basis`` is ``measured`` when the
        ask figures come from three or more logged calls, otherwise ``estimate``.
    """
    rows = []
    for model in MODELS:
        for effort in EFFORTS:
            ai_, ao_, basis, n = _basis(calls, model, effort, "ask")
            wi_, wo_, _, _ = _basis(calls, model, effort, "write")
            ask = cost(prices, model, {"input": ai_, "output": ao_})
            write = cost(prices, model, {"input": wi_, "output": wo_})
            sitting = 10 * ask + write
            left = math.floor(remaining / sitting) if remaining is not None and sitting > 0 else None
            rows.append(
                {
                    "model": model,
                    "effort": effort,
                    "ask": round(ask, 6),
                    "write": round(write, 6),
                    "sitting": round(sitting, 6),
                    "sittings_left": left,
                    "basis": basis,
                    "n": n,
                }
            )
    return rows


def fake(schema: dict, message: str) -> dict:
    """Return a valid object for a JSON schema, for tests.

    Strings become ``"Fake <name>"``, booleans false and arrays empty. A message containing
    ``FAKE-URGENT`` sets ``urgent`` to true when the schema has that field.

    Args:
        schema: The JSON schema of an object.
        message: The user message.

    Returns:
        The made-up object.
    """
    out: dict[str, Any] = {}
    for name, spec in (schema.get("properties") or {}).items():
        kind = spec.get("type") if isinstance(spec, dict) else None
        if kind == "boolean":
            out[name] = False
        elif kind == "array":
            out[name] = []
        elif kind in ("integer", "number"):
            out[name] = 0
        elif kind == "object":
            out[name] = fake(spec, message)
        else:
            out[name] = "Fake " + name
    if "FAKE-URGENT" in message and "urgent" in (schema.get("properties") or {}):
        out["urgent"] = True
    return out


_client: Any = None


def _sdk() -> Any:
    global _client
    if _client is None:
        import anthropic

        _client = anthropic.AsyncAnthropic(api_key=config.ANTHROPIC_API_KEY)
    return _client


async def call(model: str, effort: str, system: str, message: str, schema: dict, max_tokens: int) -> tuple[dict, dict]:
    """Ask Claude one question and return its structured answer.

    Args:
        model: A model id from ``MODELS``.
        effort: An effort from ``EFFORTS``.
        system: The system prompt.
        message: The user message.
        schema: The JSON schema the answer must follow.
        max_tokens: The most tokens to generate, thinking included.

    Returns:
        ``(parsed, usage)``. ``usage`` is ``{model, effort, input, output, cache_read, cache_write}``.

    Raises:
        ClaudeError: On a refusal (422), a cut-off answer, a connection or API failure (502) or a bad
            key (503).
    """
    if config.AI_FAKE:
        usage = {"model": model, "effort": effort, "input": 1000, "output": 100, "cache_read": 0, "cache_write": 0}
        return fake(schema, message), usage

    import anthropic

    kwargs: dict[str, Any] = {
        "model": model,
        "max_tokens": max_tokens,
        "system": system,
        "messages": [{"role": "user", "content": message}],
        "output_config": {"effort": effort, "format": {"type": "json_schema", "schema": schema}},
    }
    if model != "claude-haiku-5-5":
        kwargs["betas"] = [FALLBACK_BETA]
        kwargs["fallbacks"] = "default"
    try:
        async with _sdk().beta.messages.stream(**kwargs) as s:
            r = await s.get_final_message()
    except anthropic.AuthenticationError as err:
        log.warning("claude auth failed", extra={"ai_model": model})
        raise ClaudeError("no_key", 503) from err
    except (anthropic.RateLimitError, anthropic.APIStatusError, anthropic.APIConnectionError) as err:
        log.warning("claude call failed", extra={"ai_model": model, "ai_error": type(err).__name__})
        raise ClaudeError("failed", 502) from err
    if r.stop_reason == "refusal":
        raise ClaudeError("refused", 422)
    if r.stop_reason == "max_tokens":
        raise ClaudeError("failed", 502)
    block = next((b for b in r.content if getattr(b, "type", "") == "text"), None)
    try:
        parsed = json.loads(block.text)
    except (AttributeError, ValueError) as err:
        raise ClaudeError("failed", 502) from err
    u = r.usage
    usage = {
        "model": model,
        "effort": effort,
        "input": u.input_tokens,
        "output": u.output_tokens,
        "cache_read": getattr(u, "cache_read_input_tokens", 0) or 0,
        "cache_write": getattr(u, "cache_creation_input_tokens", 0) or 0,
    }
    return parsed, usage


_JOBS: dict[str, dict] = {}
_TASKS: set[asyncio.Task] = set()


def start(user_id: int, coro: Coroutine) -> str:
    """Run a coroutine in the background and return a job id.

    Args:
        user_id: The owner of the job.
        coro: A coroutine that returns a dict. A ``ClaudeError`` or ``HTTPException`` becomes the job's
            error.

    Returns:
        The job id, for ``take()``.
    """
    import secrets

    now = time.monotonic()
    for jid in [j for j, v in _JOBS.items() if now - v["at"] > JOB_TTL]:
        del _JOBS[jid]
    job_id = secrets.token_urlsafe(12)
    _JOBS[job_id] = {"user": user_id, "status": "pending", "at": now}

    async def run() -> None:
        job = _JOBS[job_id]
        try:
            job["result"] = await coro
            job["status"] = "done"
        except ClaudeError as err:
            job.update(status="error", status_code=err.status, detail=err.code)
        except Exception as err:  # noqa: BLE001
            log.warning("job failed", extra={"job_id": job_id, "ai_error": type(err).__name__})
            job.update(status="error", status_code=502, detail="failed")

    task = asyncio.create_task(run())
    _TASKS.add(task)
    task.add_done_callback(_TASKS.discard)
    return job_id


def take(user_id: int, job_id: str) -> dict | None:
    """Return a job, removing it once it is done or has failed.

    Args:
        user_id: The caller.
        job_id: The id from ``start()``.

    Returns:
        The job dict, or None for an unknown job or another user's job.
    """
    job = _JOBS.get(job_id)
    if job is None or job["user"] != user_id:
        return None
    if job["status"] != "pending":
        del _JOBS[job_id]
    return job
