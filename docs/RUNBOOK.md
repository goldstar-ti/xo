# XO runbook

How XO runs on gs-sv-008, and the commands to look after it. Run every command
from `~/projects/xo` unless it says otherwise. `make help` lists the targets.

## What is deployed

```
browser --https--> Cloudflare edge (Access) --tunnel--> cloudflared on gs-sv-008
  --http :80--> nobbie-nginx (server block xo.tifunction.com)
  --host.docker.internal:8010--> xo-app (uvicorn, 1 worker, port 8000)
  --xo_internal network--> xo-db (postgres:16-alpine, database xo_db, role xo_user)
```

| Part | Where |
| --- | --- |
| Address | `https://xo.tifunction.com` |
| Containers | `xo-app` (image `xo-app`), `xo-db` (`postgres:16-alpine`), compose project `xo` |
| Network | `xo_internal` (bridge, XO only) |
| App port | `172.17.0.1:8010` (docker0 address only; not on any LAN address) |
| Data | Docker volume `xo_postgres_data` (entries as JSON, plus reminder times) |
| Settings and secrets | `.env` (mode 600, gitignored): `POSTGRES_*`, `SECRET_KEY`, `VAPID_*`, `COOKIE_SECURE=true`, `TZ` |
| nginx | server block in `~/projects/GS-AUTO-043_NOBBIE/nginx/nginx.conf`, container `nobbie-nginx` |
| Tunnel route | `xo.tifunction.com` on the gs-sv-008 tunnel, pushed with `ops/cloudflared-sync-ingress.sh` in the BWS repo |
| Access | Cloudflare Access application for `xo.tifunction.com` (Zero Trust dashboard) |
| Workbook text | `content/workbook.json`, baked into the image, served only by `/api/workbook` to a signed-in browser |

`restart: unless-stopped` brings both containers back after a reboot.

## Start, stop, status

```bash
make up            # build the image and start or update the stack
make ps            # containers and health
make health        # /api/health directly and through nobbie-nginx
make down          # stop and remove the containers; the database volume stays
make restart-app   # restart xo-app only
```

While XO is down, `https://xo.tifunction.com` returns 502. NOBBIE is not
affected: nginx resolves `host.docker.internal` from its hosts file, so it starts
and reloads whether XO is running or not.

## Bring XO back after a Docker restart

The Docker daemon on gs-sv-008 can restart itself (`live-restore` is off), and
`restart: unless-stopped` does not always bring `xo-app` and `xo-db` back.
`deploy/xo-stack.service` runs `docker compose up -d` at boot and each time
Docker starts. Install it once (needs root):

```bash
sudo cp /home/pj/projects/xo/deploy/xo-stack.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable xo-stack.service
```

Check it with `systemctl status xo-stack.service`. To keep containers running
through a daemon restart instead, add `"live-restore": true` to
`/etc/docker/daemon.json` and run `sudo systemctl reload docker`.

## Logs

```bash
make logs                          # follow xo-app
docker compose logs --since 1h db  # the database
docker logs nobbie-nginx 2>&1 | grep xo.tifunction.com   # nginx access lines for XO
```

The app logs one line per request (method, path, status). Request bodies are
never logged, and no user text is ever in a path or query string. Sign-in sends the name and password in the request body, so neither
appears in the logs.

## Update after a code change

```bash
git pull                 # or commit locally
make test                # API tests and both browser tests, on a throwaway stack
make up                  # rebuilds the image (Tailwind included) and recreates xo-app
make health
```

Changing anything in `static/` that the app needs offline: add it to `SHELL` in
`static/sw.js` and bump `CACHE`.

## Backup

```bash
make db-backup           # writes ./backups/xo-<YYYYmmdd_HHMMSS>.dump (pg_dump custom format)
```

- The dump holds entries in readable form, plus reminder times.
- `./backups/` is gitignored. The server's DR job (`dr-backup.timer`, every 6
  hours) archives all of `~/projects`, so dumps in `./backups/` reach the DR
  disk at `/mnt/backup/gs-sv-008/projects/` on its next run. That archive also
  carries `.env`.
- Nothing runs `make db-backup` on a schedule yet. Run it before every update
  and whenever you want a restore point.

## Restore

```bash
make db-restore                          # newest dump in ./backups/; asks you to type RESTORE
make db-restore FILE=backups/xo-20261125_120000.dump
```

This replaces the live database in one transaction (`pg_restore --clean
--if-exists -1`). Take a fresh `make db-backup` first if the current data might
be wanted.

Restoring onto a new server: copy the project folder (with `.env`, because the
VAPID keys must stay the same or every device has to turn notifications on
again), run `make up`, then `make db-restore FILE=...`.

## Editing text

The wording is in `content/text/*.yaml`, bind-mounted read-only into `xo-app`. Edit a file on the host and
reload the page; there is no rebuild and no restart. A file that does not parse is logged (file name only) and
its last good version stays in use. `GET /api/text` shows what is being served. `make test-api` checks that
every file parses.

## Tests

```bash
make test-api     # pytest against the throwaway xo-test database
make test-e2e     # every browser test file (tests/run_e2e.sh): all files run, a failure is retried once and reported as FLAKY or FAILED
make test         # both
make lint         # ruff check and format check, and tests/check_wording.py (no UI wording literals in the browser tests)
make format       # ruff format and auto-fix, in place
make test-down    # clean up if a run was interrupted
```

`docker-compose.test.yml` is a separate compose project (`xo-test`) with its own
network and a database in tmpfs. It cannot reach `xo-db`. The API tests drop
every table in the database they use, so never point them anywhere else. The
browser tests run in `mcr.microsoft.com/playwright/python` sharing the test
app's network namespace, so the app is `http://localhost:8000`, a secure
context.

## Builds

Every image build goes through `make` (`up`, `test-api`, `test-e2e`, `shots`,
`lint`, `format`), which does two things (D-87):

- It builds in its own BuildKit container, `xo-builder` (`BUILDX_BUILDER` in the
  Makefile; `make builder` creates it if missing). A crash in the build engine
  then kills only that container, not the Docker daemon and every stack with it.
  It is also the host's default builder (`docker buildx use xo-builder`), so
  NOBBIE builds run there too. Back to the daemon's own: `docker buildx use default`.
- Builds take turns through one lock, `/tmp/xo-build.lock` (`flock`, 30 minute
  wait). Two test lanes or worktrees can run at once; only their builds queue.
  Override with `BUILD_LOCK=<path>`.

Do not run `docker compose build` or `up --build` by hand while a lane is
testing: that skips the lock.

## Tailwind

`tailwind/src/tw.css` compiles to `static/tw.css` in the image's Bun stage. For
a local copy (for example to run uvicorn outside Docker):

```bash
make css
```

Utilities carry the `tw:` prefix (`tw:flex`, `tw:bg-paper`) and map to XO's
CSS variables, so every appearance dial applies. See `CLAUDE.md`, "Styling".

## Keys

`SECRET_KEY` and the VAPID pair were generated once on 2026-11-25 by
`scripts/gen_keys.py` and written straight into `.env`. Do not regenerate them:
new VAPID keys mean every device must turn notifications on again. If `.env` is
lost, restore it from the DR archive before anything else.

## nginx and tunnel changes

nginx config lives in the NOBBIE repo. After editing the XO block there:

```bash
cd ~/projects/GS-AUTO-043_NOBBIE
docker exec nobbie-nginx nginx -t && docker exec nobbie-nginx nginx -s reload
```

Edit the file in place (an editor that keeps the same inode); the config is a
single-file bind mount. Do not restart `nobbie-nginx` without telling NOBBIE's
users: it serves NOBBIE too.

The tunnel is remotely managed. To change the XO route, edit
`/etc/cloudflared/config.yml`, then run
`ops/cloudflared-sync-ingress.sh --show` and `--push` from the BWS repo.

## Snapshots before an import

`POST /api/import` first writes the user's current items (as `GET /api/export` returns them) to
`backups/snapshots/xo-items-<user_id>-<YYYYmmdd_HHMMSS>.json` on the host (`/srv/xo/backups` in
the container). If the write fails the import answers 503 and changes nothing. The app runs as a
system user, so create the folder once:

```bash
mkdir -p backups/snapshots && chmod 0777 backups/snapshots
```

## Faults

| Symptom | Check |
| --- | --- |
| 502 at `xo.tifunction.com` | `make ps`; `make logs`; `make up` |
| 404 from Cloudflare at `xo.tifunction.com` | tunnel route missing: `ops/cloudflared-sync-ingress.sh --show` in the BWS repo |
| Sign-in works but nothing saves | the browser lost its key: sign out and in again on that device |
| Reminders stop | `make logs` for push errors; outbound 443 to the push services (`fcm.googleapis.com`, `*.notify.windows.com`, `updates.push.services.mozilla.com`) |
| Notification buttons (Done, In 15 min) fail | the Cloudflare Access session lapsed: open the app once to sign in to Access again |
