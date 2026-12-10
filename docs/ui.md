# The web UI (Fieldbook): run, build, test, package

Fieldbook is the web UI over the lead generator's HTTP API. It is a single-page React app in
`web/`. FastAPI serves the built files at `/`, beside the API at `/api/v1` (docs at
`/api/v1/docs`). The UI is a pure API client: every number on screen comes from the API, and
the browser does no scoring, deduplication or estimating.

- Plan: `UI-BUILD-PROMPT.md` (screens, phases) and `UI-REDESIGN-PROMPT.md` (the look: the
  expedition concept, Pip the mascot, the palette, motion). Where they conflict, the redesign wins.
- Look and voice: `docs/ui-design-direction.md`. The living style guide is at `/specimen`.
- What each phase built: `docs/ui-1-report.md` … `docs/ui-6-report.md`.

## Using it

| You have | Do this | Open |
| --- | --- | --- |
| A pip install | `python -m leadscraper api`, and in another terminal `python -m leadscraper worker` | http://127.0.0.1:8000 |
| Docker | `docker compose up -d` (API + worker; add `--profile postgres` for Postgres) | http://localhost:8000 |
| A checkout | build the UI once (below), then the two commands above | http://127.0.0.1:8000 |

No Node is needed for the first two: the built UI ships inside the Python package
(`leadscraper/webui/`, package data) and inside the Docker image.

The **worker** runs searches. The API never scrapes, so without a worker, searches wait in the
queue (the status indicator in the header says so, and so does the first-run system check).
Run one worker per installation (`docs/deploy.md`).

**First run.** A first visit shows the welcome tour (`/welcome`, once per browser). Home then
offers the **first-run setup** (`/setup`) until someone on the installation finishes or skips it.
It has four steps, and each can be skipped:
1. a system check (database, worker, browser, disk) in plain words, with what to do;
2. keys, in local mode only (write-only, into the OS keychain);
3. a two-minute preview of a ready-made search;
4. where to be notified (this computer, a webhook or email).

The setup is recorded once per installation (`PATCH /settings` `setup.finished_at` /
`skipped_at`), not per browser. Settings › General › "Run setup again" opens it again.

**Local and server mode.** In server mode (`LEADSCRAPER_MODE=server`), keys can't be typed in:
the Keys screen and the setup give the exact environment variable or secret file instead.
Keep-awake and desktop notifications exist only locally. There is no login: the API binds to
localhost by default, so put a server behind your own access control (`docs/deploy.md`).

**On a phone** these work fully:
- a search's status, with pause, resume and cancel;
- downloading the workbook;
- the inbox;
- running a schedule now;
- running a search again.

Everything else works and never scrolls sideways, but desktop-first screens (shaping a search,
the table of finds, Sources, the AI order) say "best on a larger screen".

## Developing

Node ≥ 22.12 (CI uses 24) and the backend's virtualenv (`pip install -e ".[dev]" -c constraints.txt`).

```bash
cd web
npm ci                    # once
npm run dev               # http://localhost:5173, proxies /api to FIELDBOOK_API (default :8000)
# in other terminals, from the repo root:
python -m leadscraper api            # :8000
python -m leadscraper worker
```

Point `LEADSCRAPER_DATA_DIR` at a scratch folder while you develop, so you never touch your real
database.

- **The API client is generated** from `docs/openapi.json`. After a backend change run
  `python -m leadscraper api --openapi docs/openapi.json`, then `npm run gen:api`. CI fails when
  `src/api/schema.d.ts` drifts from the document.
- **Type check with `npm run typecheck`** (`tsc -b`). `tsc --noEmit -p .` on the root config checks nothing.
- Layout of `web/src` and the conventions are in `CLAUDE.md` ("Web UI").

### Conventions the tests enforce (`src/conventions.test.ts`)

- Colours are tokens only (`src/styles/index.css`, day and night), and every text pair meets
  WCAG AA in both themes.
- No em-dashes in UI copy, and the product name lives in one constant (`src/brand/name.ts`).
- No `outline-none` beside a `focus-visible:outline-…` on the same element. In Tailwind v4 it
  cancels the ring (`--tw-outline-style: none`). The global navy ring (`:focus-visible`,
  `[data-focus-visible]`) is the focus style; leave it alone.
- Motion durations and springs come from `src/motion/tokens.ts`, and every animation has a
  reduced-motion path.

## Building and packaging

```bash
cd web && npm run build   # -> leadscraper/webui/ (gitignored), then FastAPI serves it at /
```

Vite writes straight into `leadscraper/webui/`, which `pyproject.toml` lists as package data.
The folder is gitignored: each artefact builds it rather than committing built files.
- **Wheel:** the CI `wheel` job builds the UI, then the wheel, installs it in a clean venv and
  checks that `/`, `/specimen` and `/settings/system` serve the app.
- **Docker:** the Dockerfile's `node:24-slim` stage builds the UI. The final image has no Node
  (the CI `docker` job checks).
- **Serving:** `api/app.py` serves `LEADSCRAPER_WEB_DIR`, or else the package's `webui/`. Client
  routes fall back to `index.html`; `/api/v1/*` and `/health` stay the API's.

## Testing

```bash
cd web
npm run lint && npm run typecheck && npm test   # ESLint, tsc -b, Vitest (+ axe in jsdom)
npm run build && npx playwright test            # e2e + axe against the real API and worker
```

**Vitest** (`src/**/*.test.ts(x)`) renders components and whole routes against a faked `fetch`
(`src/test/fakes.ts`) and runs axe in jsdom.

**Playwright** (`e2e/`) runs against the real backend. `e2e/serve.sh` starts it on scratch data
directories and deletes them afterwards:

| Port | What | Why |
| --- | --- | --- |
| `E2E_PORT` (8765) | API serving the build + a worker | most specs |
| `E2E_PORT+1` | the same data, `LEADSCRAPER_MODE=server` | the Keys screen's server-mode instructions |
| `E2E_PORT+2` | API + its own worker on an **empty** data directory | the first-run setup (`first-run.spec.ts`) |

Every process loads `tests/e2e_plugin.py`, which supplies:
- the `demo_finds` lead type: fictional businesses, so runs finish in seconds;
- an offline guard: no socket leaves the machine.

Keys go to an in-memory keychain (`tests/e2e_keyring.py`). `claude` is removed from `PATH`, so
no AI provider is called.

Playwright projects:
- **desktop** (1440 × 900): every spec except the phone ones.
- **phone** (Pixel 7): `phone.spec.ts` and `*.phone.spec.ts`. These cover the A.10 views,
  plus axe on every route in both themes.

`sweep.spec.ts` covers every route on the desktop:
- axe in day and night, with no sideways scroll;
- with every API read answered by a 500, each data screen says what failed (a `role="alert"`)
  rather than staying blank or loading forever.

To run against a server that is already up (`docker compose up`), set `E2E_BASE_URL`. The
first-run specs then need `E2E_CLEAN_URL`: an installation that has never been set up.

`@playwright/test` is pinned to the backend's Playwright (1.63.0) so both share one Chromium.
A different version's `playwright install` removes the other's browsers.

### Measuring and sweeping (`web/scripts/`)

Run these against `bash e2e/serve.sh` (or any server that serves the build):

| Script | What it does |
| --- | --- |
| `screenshots.mjs URL OUT [routes]` | desktop + phone, day + night screenshots |
| `sweep.mjs URL OUT phone\|desktop light\|dark ROUTE…` | sideways overflow, hit targets under 24 × 24 px, a screenshot per route (`FULL=0` for the first screen only) |
| `keyboard-pass.mjs URL ROUTE…` | Tab through each route: stops, whether each draws a focus ring, Shift+Tab steps back |
| `measure-grid.mjs URL` | frame times of the 648-tile map replaying, 1x and 4x CPU |
| `measure-run.mjs URL` | frame times and SSE events per second while a real 648-unit run streams in |
| `measure-records.mjs URL` | a 10,000-record search: API page times and the table's open, sort and page times |

## Troubleshooting

- **The page says it can't reach the API.** Start `python -m leadscraper api`. In dev mode, Vite
  proxies `/api` to `FIELDBOOK_API` (default port 8000).
- **Searches stay "waiting to start".** No worker is running: `python -m leadscraper worker`.
- **A blank page at `/` from a checkout.** The UI isn't built: `cd web && npm ci && npm run build`.
- **Playwright can't find Chromium after installing something.** Two Playwright versions fought
  over the browser folder. Reinstall with the pinned version (`npx playwright install chromium`
  in `web/`).
