# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A failure-tolerant Python lead generator. It discovers businesses from free public sources (Playwright + `requests`, no paid APIs), merges them into one deduplicated **organisation** per business inside a **project**, scores and ranks them, and exports to XLSX / CSV / JSON / Google Sheets. It is a backend application with an HTTP API, a CLI and a worker over one services layer (`APP-BUILD-PROMPT.md`; Phases 0–8 are done (Phase 6: `digital_audit`, `hiring` in `docs/phase-6a-report.md`; `funding_news`, `decision_makers` in `docs/phase-6b-report.md`; Phase 7: `tenders`, `registrations` in `docs/phase-7-report.md`; Phase 8: `tech_stack`, `app_store` in `docs/phase-8-report.md`), see `docs/phase-*-report.md`; the API is documented in `docs/api.md`, deployment in `docs/deploy.md`, the AI layer in `docs/ai.md`). The web UI ("Fieldbook") is being built from `UI-BUILD-PROMPT.md`, one phase per session; UI-0 (the backend prerequisites) is done (`docs/ui-0-report.md`); UI-1 (foundation: `web/`, tokens, the territory grid, the shell, `/specimen`) is built (`docs/ui-1-report.md`), and R-1 of `UI-REDESIGN-PROMPT.md` (which wins over `UI-BUILD-PROMPT.md` where they conflict) re-skinned it as a playful, animated site: the expedition concept, Pip the mascot, a vivid palette, the welcome page, Home, the 404 and a living style guide (`docs/ui-1b-report.md`, direction in `docs/ui-design-direction.md`). UI-2 (New search: the Start strip, the stepper with its live rail, the Config editor, in-page preview, Run) is built on `ui-2/new-search` (`docs/ui-2-report.md`). UI-3 (the run page: numbers on top, the live map with history replay, pause/undo, the 5-second cancel window, the line, tabs, and the finished run's report) is built on `ui-3/run-report` (`docs/ui-3-report.md`). UI-4 (projects, a project's page, every find with run comparison, the organisation drawer, leave out of exports) is built on `ui-4/projects-records` (`docs/ui-4-report.md`). UI-5 (operations: Home's status board, the inbox, schedules, lists and erasure, sources and candidates, settings with keys, AI, notifications, retention, bundles and system) is built on `ui-5/operations` (`docs/ui-5-report.md`). UI-6 (phone views, the first-run setup at `/setup`, the polish sweeps, measured performance, `docs/ui.md`) is built on `ui-6/phone-firstrun-polish` (`docs/ui-6-report.md`). UI-8 (the "Amber Walnut Morning" re-theme, Josefin Sans, the compass mark and wordmark, typing and interaction motion; no new screens) is built on `ui-8/amber-walnut` from `ui-7/pastel-playfair` (`docs/ui-8-report.md`). Despite the directory name it does **not** use LangGraph; orchestration is plain Python (`engine/runner.py` drives each lead type's session unit by unit; `docs/engine.md`).

Runs are described by **run configs** (`config/schema.py`, `schema_version: 1`). Two presets reproduce the original runs:
- `leadscraper/presets/mumbai-event-vendors.yaml` (Mumbai event vendors), imported from `config.yaml`.
- `leadscraper/presets/nashik-venues.yaml` (Nashik high-end venues; hospitality vertical), imported from `config.nashik.yaml`. It has its own project, CSV, logs and Sheet tabs (`Nashik Venues` / `Nashik Skipped`), and must never write the Mumbai `Leads` / `Skipped` tabs.

The presets are package data (UI-0, audit M5: a plain `pip install` has them); `presets/<name>.yaml` still resolves to them from anywhere (`paths.resolve_config_path`), so `--config presets/…` works as before. The legacy YAMLs still load: `Config.load` imports them on the fly (`config/importer.py`), and the compiled view equals the file key for key.

## Commands

```bash
# Setup
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]" -c constraints.txt   # pyproject.toml lists deps (extras: dev, ai, postgres); constraints.txt pins
                                                # the tested versions (anthropic 1.x, FastAPI/pydantic for docs/openapi.json,
                                                # Playwright = web's 1.63.0). CI and the Dockerfile use it; bump deliberately
playwright install chromium

# Tests (all offline; `live` deselected, `postgres` skipped without LEADSCRAPER_TEST_POSTGRES_URL;
# `browser` skips without Chromium unless LEADSCRAPER_REQUIRE_BROWSER=1, as in CI)
python -m pytest tests/ -q                                    # ~35 s (incl. a real worker kill/resume)
ruff check leadscraper tests tools run.py                     # lint (CI runs it)
python -m pytest tests/test_pipeline.py::test_name -q         # one test
python -m pytest -q -m "not characterisation and not live" --deselect tests/test_engine.py   # fast loop (a bare -m replaces the default "not live")
LEADSCRAPER_TEST_POSTGRES_URL=postgresql+psycopg://USER@HOST:PORT/THROWAWAY_DB \
  python -m pytest -m postgres -q                             # server mode, incl. both real stores (drops app tables!)
LEADSCRAPER_TEST_ENGINE_DB_URL=postgresql+psycopg://…/THROWAWAY_DB python -m pytest tests/test_engine.py -q   # engine suite on Postgres

# Characterisation baseline (see below)
python tests/characterisation/freeze.py                       # freeze DB copies + write real-data snapshots
CHAR_UPDATE=1 python -m pytest tests/characterisation -q      # accept an INTENDED behaviour change

# Running (run.py == python -m leadscraper run; every old flag works)
python run.py --dry-run                                       # plan + time estimate, no requests
python run.py --locality Andheri --category Caterers --source google_maps   # small slice
python run.py --export-only                                   # rescore + re-export the project, no scraping
python run.py --enrich-only | --no-enrich | --no-sheets | --no-headless | -v
python run.py --config presets/nashik-venues.yaml --dry-run   # any preset / run config / legacy YAML
python run.py --time-budget 15 --depth quick                  # best units first; skipped units reported
python run.py --preview                                       # ~2-min sample + full-run estimate
python run.py --resume RUN_ID | --queue | --force-enrich | --workers N

# Engine: estimate, worker, run control (Phase 2)
python -m leadscraper estimate --config FILE [--time-budget M] [--json]
python -m leadscraper worker [--once] | worker stop | worker list
python -m leadscraper runs list | show ID | pause ID | resume ID | cancel ID | events ID [--follow]

# API and server mode (Phase 3; docs/api.md, docs/deploy.md)
python -m leadscraper api [--host H --port P] | api --openapi FILE   # /api/v1/docs; never scrapes itself
python -m leadscraper api --openapi docs/openapi.json         # regenerate the committed document (a test fails when stale)
docker compose up -d [--profile postgres]                     # API + worker (+ Postgres) on a server
python -m leadscraper status | projects | export --run ID --format xlsx|csv|json [--scope run|new|project]
python -m leadscraper runs rerun ID | diff ID [--against ID] | failures ID
python -m leadscraper config save FILE | list | show ID | versions ID | export ID   # saved configs (DB)
python -m leadscraper bundle export -o F [--leads --history] | bundle import F
python -m leadscraper suppression list|create|import · schedules list|create|delete|run · purge · secrets set|check
python tools/ci_bundle.py make DIR | check DIR                # the cross-OS bundle round trip (CI)

# Application database and configs
python -m leadscraper migrate-legacy --config config.yaml     # import data/leads.sqlite3 (a COPY) -> project
python -m leadscraper db info | db upgrade [--sql --db URL]
python -m leadscraper config validate FILE | config schema | config import-legacy SRC -o OUT
python -m leadscraper presets

# The workbook (Phase 4): every run writes it; regenerate from the DB at any time
python run.py --export-only                                   # the project's workbook (+ legacy CSV if output.csv)
python -m leadscraper export --run ID --format xlsx           # one run's Overview + Records
.venv/bin/python tools/build_sample_workbooks.py              # docs/samples/ from fixtures (never real leads)
WORKBOOK_UPDATE=1 python -m pytest tests/test_workbook.py -q  # accept an INTENDED workbook change (then rebuild samples)
# Superseded 4-tab books from the local CSVs (kept as the style reference)
.venv/bin/python tools/build_leads_workbook.py | tools/build_nashik_workbook.py

# AI (Phase 5; docs/ai.md). Tests never reach a provider (mocked HTTP; tests/ai_fakes.py)
python -m leadscraper secrets set anthropic-api-key           # keys: keychain / LEADSCRAPER_SECRET_* / secret files
python -m leadscraper ai providers | test NAME | offerings | usage [--run ID]
python -m leadscraper ai icp "brief" [--offering erp] [--place Pune] [-o draft.yaml]   # a draft, never run
python -m leadscraper ai plan FILE | discover-sources --country IN --category X | candidates list|approve|reject ID
python -m pytest -m live tests/test_ai_live.py -q             # one tiny call per CONFIGURED provider (< $0.10)
.venv/bin/python -I tools/make_ai_fixture_pages.py tests/fixtures/pages   # the fictional AI fixture pages

# Phase 6 lead types (docs/lead-types.md). Tests serve fictional fixtures (tests/fake_web.py)
python -m leadscraper audit targets list.xlsx [-o snippet.yaml] [--lead-type tech_stack]   # a CSV/XLSX of businesses -> YAML
python -m leadscraper secrets set pagespeed-api-key               # PageSpeed needs a key in practice
python -m pytest -m live tests/test_hiring.py tests/test_digital_audit.py -q   # one real board per ATS, HN, example.com
python -m leadscraper secrets set companies-house-api-key        # UK directors (decision_makers); github-token optional
python -m pytest -m live tests/test_funding_news.py tests/test_decision_makers.py -q   # GDELT, GlobeNewswire, GitHub, MX

# Phase 7 lead types (docs/lead-types.md, docs/sources.md "Keys: where to register")
python -m leadscraper secrets set sam-gov-api-key                 # tenders: SAM.gov (US), 10 requests/day
python -m leadscraper secrets set companies-house-api-key         # registrations (and decision_makers' UK registry)
python -m pytest -m live tests/test_tenders.py tests/test_registrations.py -q   # TED, Find a Tender, Contracts Finder, CPPP, GeM; keyed ones skip without a key

# The web UI (UI-1; web/, Node >= 22.12). Built files go to leadscraper/webui/ (package data, gitignored)
cd web && npm ci                                              # once
npm run dev                                                   # http://localhost:5173, proxies /api to :8000 (run `python -m leadscraper api`)
npm run build                                                 # -> leadscraper/webui/, then FastAPI serves it at /
npm run gen:api                                               # regenerate src/api/schema.d.ts from docs/openapi.json (CI fails on drift)
npm run lint && npm run typecheck && npm test                 # ESLint, tsc, Vitest (grid, shell, axe in jsdom, conventions)
npx playwright test                                           # e2e + axe vs the real API + worker on a scratch data dir (build first);
                                                              # serve.sh loads tests/e2e_plugin.py (demo_finds lead type + offline guard),
                                                              # a demo preset (e2e/fixtures/) and strips `claude` from PATH (no AI);
                                                              # keys go to an in-memory keychain (tests/e2e_keyring.py), and a second
                                                              # API in server mode listens on E2E_PORT+1 (the Keys screen's server view), and a clean
                                                              # API + worker on an empty data dir on E2E_PORT+2 (first-run.spec.ts);
                                                              # project `phone` (Pixel 7) runs phone.spec.ts + *.phone.spec.ts
E2E_BASE_URL=http://localhost:8000 npx playwright test        # the same suite against a running server (docker compose up)
# Open /specimen for the living style guide (outside the navigation; linked from the footer).
node scripts/screenshots.mjs http://127.0.0.1:8765 OUT_DIR [routes]  # desktop + phone, day + night
node scripts/measure-grid.mjs http://127.0.0.1:8765                  # 648-tile frame times, 1x and 4x CPU
node scripts/measure-run.mjs http://127.0.0.1:8765                   # the run page while a real 648-unit run streams in (bash e2e/serve.sh first)
node scripts/measure-records.mjs http://127.0.0.1:8765               # a ~10,000-record search: API page times + the table at 1x/4x CPU
node scripts/sweep.mjs http://127.0.0.1:8765 OUT phone|desktop light|dark ROUTE...   # overflow, targets < 24 px, screenshots
node scripts/keyboard-pass.mjs http://127.0.0.1:8765 ROUTE...       # Tab through each route: stops, drawn focus ring, Shift+Tab
# docs/ui.md: running, building, testing and packaging the UI

# Phase 8 lead types (docs/lead-types.md). Tests: fictional apps/sites (tests/fixtures/apps, sites)
python -m pytest -m live tests/test_tech_stack.py tests/test_app_store.py -q   # one iTunes search, one Play listing, one WordPress site
```

Full runs take many hours at the default polite delays (`--dry-run` estimates them). Don't run several copies in parallel, and don't lower delays casually (Justdial, Instagram and Google SERP block quickly). Tests isolate app state via `LEADSCRAPER_DATA_DIR` (`tests/conftest.py`); when you smoke-test by hand, point it at a scratch directory so you never touch the real per-user database.

## Architecture

**Layout** (A.5, with one deviation: core sources stay in `sources/`, see below):

```
core/        lead.py (the Lead record + merge), identity.py (match rules, keys, blocklist),
             normalize.py, country.py, geo.py (+ Nominatim geocoder), scoring.py (fit/intent/reach), ratings.py
db/          models.py (SQLAlchemy, A.6), engine.py (SQLite WAL / Postgres, schema init), migrations/ (Alembic),
             store.py (LeadStore = one project's organisations), legacy_import.py, runs.py (run history)
config/      schema.py (RunConfig), importer.py (legacy YAML -> run config), compile.py (-> Config), legacy.py (Config),
             geography.py (fill centre/state by geocoding)
engine/      runner.py (one project, one Run row; plan -> discover -> post -> finalise), scheduler.py (budget),
             costs.py (priors + learned unit_stats), estimator.py (p50/p90, budget fit), parallel.py (across hosts),
             control.py (pause/cancel/deadline: one stop path), events.py (typed, persisted), worker.py (DB queue),
             keepawake.py (wakepy + sleep detection), preview.py, clock.py, failures.py (FailureLog)
leadtypes/   base.py (the A.7 contract), registry.py, toolkit.py (Kit: paced http, failures, robots for a session),
             local_business/ (config, plugin, planning, pipeline, session, estimates, scoring),
             hiring/ (config, roles, session, plugin), digital_audit/ (config, checks, fingerprint (re-export), auditor,
             pagespeed, targets, session, plugin), funding_news/ (config, events: headline rules, amounts,
             session, plugin), decision_makers/ (config, email_pattern, session, plugin),
             tenders/ (config, session, plugin), registrations/ (config, session, plugin),
             tech_stack/ (config, sitecheck: one site's fingerprint, targets, session, plugin),
             app_store/ (config, session: assess + scope + own-site store links, plugin)
packs/       in/ (justdial, sulekha, indiamart), events/ (wedmegood, weddingwire),
             hospitality/ (stay platforms + venues.py), social/ (facebook, instagram, linkedin_serp),
             uk/ (Companies House directors: a `Pack.registries` entry for decision_makers; new
             incorporations: `Pack.incorporations`; Find a Tender, Contracts Finder: `Pack.tenders`),
             eu/ (TED), us/ (SAM.gov); in/ also has CPPP and GeM (tenders, opt-in)
sources/     base.py (Source/Enricher contract), registry.py, core sources: google_maps, google_search, website, maps_lookup,
             ai_web_search + ai_directory (built only with their AI feature); jobs/ (ats: the five ATS board APIs,
             hn: HN "Who is hiring?", base: postings + boards found in links) for the hiring lead type;
             news/ (gdelt, google_news, feeds: GlobeNewswire + any RSS/Atom; base: NewsItem, safe feed parser)
             for funding_news; people/ (roles: names + title families, team_pages, linkedin, github) for
             decision_makers; tenders/ (base: Tender, Buyer, code/keyword matching, own_site) and
             registers/ (base: Incorporation; sic; opencorporates) for Phase 7; web/ (fingerprint.py +
             fingerprints.yaml: the shared, dated technology rules of digital_audit and tech_stack) and
             apps/ (base: AppListing, store links; itunes: Search API; google_play: listing pages; themes)
             for Phase 8
net/         http.py (+ get_once, probe, get(attempts=)), browser.py, ratelimit.py, robots.py (robots.txt, RFC 9309), tls.py (certificates)
export/      excel.py (Overview + Records), table.py (ExportTable, CSV, JSON), columns.py (column model),
             records.py (score/place/sort), summary.py (Overview numbers), outputs.py (run files),
             csv_writer.py + sheets.py (the run's legacy-layout CSV and Sheet)
ai/          providers/ (anthropic SDK, openai, gemini, openai_compatible, claude_code_cli; registry),
             defaults.yaml (models, capabilities, prices), settings.py (chain), client.py (per-run: chain,
             cap, cache, ledger, validation), catalog.py (features -> tasks), grounding.py, pageprep.py,
             selectors.py (self-healing), features/ (icp_builder, planner, source_discovery,
             normalisation, signals, summary), assistant.py (local_business tasks; prompts unchanged)
services/    the one core under API, CLI and worker (Phase 3): projects, configs (versioned), runs
             (queue/control/rerun/diff/events), organizations (filter/provenance/erase), exports, suppression,
             schedules, notifications, settings, retention, health, catalog (+ source health), schema_hints,
             estimates (estimate/preview), bundle, ai (providers, config assist, candidates, usage);
             UI-0: secrets (key inventory, keychain writes), inbox, records (workbook-equal pages);
             errors.py (NotFound/Conflict/Invalid), workspace.py, query.py
api/         app.py (create_app, /api/v1), deps.py (current_workspace), schemas.py (models + examples),
             routers/ (system, projects, configs, runs, operations, ai, workspace: secrets + inbox);
             serves the built web UI at / (LEADSCRAPER_WEB_DIR or the package's webui/, built from web/)
presets/     (inside the package) the shipped presets, package data
cli/         python -m leadscraper …; run.py is a shim over cli/run_cmd.py; app_cmds.py = Phase 3 commands
```

**Web UI** (`web/`, UI-1 + R-1; `UI-BUILD-PROMPT.md` is the plan, `UI-REDESIGN-PROMPT.md` the look, one phase per session):

```
web/src/     api/ (client.ts: openapi-fetch over the generated schema.d.ts; queries.ts; events.ts: SSE event
             types mirroring engine/events.py), styles/index.css (tokens as the Tailwind v4 theme, day + night
             on [data-theme]; Tailwind's palette is off; motion CSS: tile pop/pulse/shake, odometer roll,
             view transitions, the reduced-motion block), motion/ (tokens.ts: durations, easings, springs,
             mirrored by the CSS and tested; MotionProvider: MotionConfig reducedMotion="user"; Celebration
             + shouldCelebrate: once per run; Odometer), brand/ (name.ts: the ONE product-name constant;
             Mark, Wordmark; Pip: the mascot, 5 states; PipFace: the status mood; Annotate, ScribbleArrow;
             Illustrations: lead-type icons, WorkbookArt), theme/ (Auto/Day/Night), grid/ (the territory grid
             as the map: model.ts pure layout, mixed-cell rule, event reducer; accents.ts: lead type → accent;
             GridBlock, PostBand, Legend, TerritoryGrid + activity bar; useLiveGrid: SSE batched per frame),
             shell/ (AppShell, InboxBell, StatusIndicator, SoundSwitch), ui/ (buttons.ts, Page, BriefInput,
             toast.tsx: React Aria toast queue, showToast with an action/countdown, mounted in AppShell),
             welcome/ (the tour: hero, three-beat story with an Example map, lead-type stickers), home/
             (greeting + recent searches from GET /runs), new/ (UI-2, New search: NewSearch = the Start
             strip (describe -> POST /ai/icp, presets, recent runs, blank); draft.ts (the one run-config
             document, sessionStorage `fieldbook.draft.v1`; paths, diffs) + DraftContext; live.ts
             (validate then estimate, debounced 300 ms); Builder (step path, Form/Config toggle, versions,
             file import/export, save-on-Run); steps.tsx + WhatStep + AiStep (forms from /schema/run-config
             `ui` hints: fields.tsx); ConfigEditor (CodeMirror 6, errors placed by `loc`: yamlPaths.ts);
             Rail (problems, estimate, budget fit, Not run, the plan's grid, in-page preview)),
             run/ (UI-3, /runs/$runId?tab=: RunPage; Numbers (tiles from the run row + progress events);
             Controls (pause + Undo, the module-level 5 s cancel window, resume, rerun); QueueLane
             (GET /queue); Tabs (Failures / Parts / Estimate vs actual); Report (Downloads, Unfinished,
             OverviewMirror from GET /runs/{id}/overview); words.ts: statuses and reasons in plain words;
             UI-4: RunRecordsPage, /runs/$runId/records), records/ (UI-4: RecordsView = the Compare panel (counts as
             filters, "Compared with"), filters, pager, gone list, the workbook link at the page's as_of;
             RecordsTable (React Aria Table, server sort); OrgDrawer (modal, ↑/↓ step, ?org=); LeaveOut
             (suppression entry + Undo by id); queries.ts, search.ts (URL validation), words.ts),
             projects/ (UI-4: ProjectsList, ProjectPage with ?tab= overview | finds | history | searches |
             schedules), ui/ScoreChip.tsx (the workbook's score chip),
             UI-5: ui/kit.tsx (Problem, Skeleton, EmptyState, Panel, ModalShell, Toggle, TextInput, SelectField,
             Pill, SegmentButtons, formatBytes, saveBlob), home/StatusBoard.tsx (running now via /queue + useLiveGrid,
             finished since `fieldbook.lastLooked`, needs attention, coming up), inbox/ (InboxList grouped Today /
             Earlier with ItemLink to the run / key / candidates; /inbox; the bell reuses it), schedules/ (cron.ts:
             plan <-> cron, legacy zone names mapped; Schedules.tsx: ScheduleDialog with POST /schedules/preview,
             ScheduleCard, ProjectSchedules), lists/ (Lists.tsx: lists, entries, import preview, ErasePanel;
             search.ts: URL state), sources/ (Sources.tsx: by lead type, 7-day health, candidates; tabs.ts),
             settings/ (Frame: section nav, settingsQuery, useSettingsPatch; General, Keys, AI, Notifications,
             Data, Bundles; System is routes/SystemPage.tsx),
             UI-6: setup/ (steps.ts: SETUP_STEPS, setupPending; Setup.tsx: /setup?step=, Pip's guide, system check,
             keys (local only), a preset preview, notifications, done), new/preview.tsx (usePreviewRun,
             PreviewProgress, PreviewOutcome: shared by the Rail and the setup), ui/kit.tsx LargeScreenNote,
             lib/ (format.ts: numberFormatter(country) via Intl en-<CC>; score.ts: the workbook's score colours),
             routes/ (TanStack Router, code-based, view transitions, error boundary), specimen/ (/specimen: the living style guide, lazy), lib/sound.ts
             (optional Web Audio sounds, off by default), test/ (fakes, fixtures from the real API: plans, no leads)
web/e2e/     Playwright specs; serve.sh starts the API (serving the build) + a worker on a scratch data dir;
             UI-6: phone-views.phone.spec.ts (A.10), first-run.spec.ts (clean instance), sweep.spec.ts (axe on
             every route day + night; every data screen's error state when the API fails)
web/scripts/ screenshots.mjs, measure-grid.mjs, measure-run.mjs (+ SSE rate), measure-records.mjs, sweep.mjs,
             keyboard-pass.mjs (report material)
```

- The UI is a pure API client (A.2.1): no estimating, scoring or dedup in the browser. A number the UI needs and the API lacks is a backend change. Demo scenes (the welcome page's map and workbook) carry no numbers and say "Example".
- Grid layout comes only from `/catalog/lead-types` `grid` (typed `GridDescriptor`); never hard-code a lead type's layout. Cell states are glyph shape + label (`grid/states.ts`; plain labels like "waiting" / "exploring", the precise term in `term` for tooltips), never colour alone; the tile fill only adds.
- Colour (R-1, `docs/ui-design-direction.md`; UI-8 "Amber Walnut Morning", `ui-8/amber-walnut`, `docs/ui-8-report.md`): parchment by day, walnut by night, lit by one sunrise glow from the top right (`--fb-sunlight` from the `sun` token) under a fine grain (`--fb-grain-image`), both painted by `body::before` and the header's `sunlit`; no colour clouds, no frosted glass. The `navy` token keeps its name and role (the one interaction colour: action, focus, selection) but is burnt amber by day (white text) and glowing amber by night (walnut text); tangerine, mint, sky and sunflower (apricot, sage, dusty blue, honey) are fills with ink on them (text in an accent hue uses `-deep`), for lead types, illustration and celebration; score fills keep low/mid/high. `sun` counts as a ground in `src/conventions.test.ts`, so text over the glow clears AA. Tokens only (no hex in components) and AA for every pair in both themes (same test). No em-dashes in UI copy (same test). Type: Josefin Sans everywhere (`--fb-font-display` = `--fb-font-sans`; the root sets `font-size-adjust: ex-height 0.44` for its small x-height, `font-display` and `font-mono` opt out), Atkinson Hyperlegible Mono for figures. The mark (`brand/Mark.tsx`) is a compass on one survey tile; the wordmark draws its "oo" as binoculars with the plain name in an `sr-only` span, so a link around it is named by content, never an `aria-label` (axe label-in-name).
- Motion: `motion/react` 13.5 for components (durations/springs only from `motion/tokens.ts`, mirrored as `--fb-*` in the CSS: `src/motion/motion.test.ts` checks every value, incl. `typing`, `tilt` and `cssSpring`), CSS or Web Animations for anything per grid tile (648 of them), View Transitions for routes (the header is `fb-header`, held still). Transform/opacity only; one hero animation per view; loops only for "working" indicators (incl. the mark's needle while `GET /queue` has a run, and a waiting caret), paused off-screen. Every animation has a reduced-motion path (`MotionConfig` + the CSS block; `e2e/welcome.spec.ts` asserts no infinite animations under reduce). A shared Motion `layoutId` must be unique per mounted instance (`useId`, called before any early return). UI-8 helpers in `src/motion/`: `TypedText` / `PipSays` (the whole text is in the DOM, the untyped rest transparent; once per session by id; off under Vitest unless `typingForTests(true)`; final text under reduce), `DrawnTick`, `burst()` (WAAPI flecks), `installTilt()` (the `lift` utility, mouse only), `useFirstLoadStagger`; CSS utilities `link-draw`, `lift`, `knob-spring`, `shake-invalid`, `ruled`, `sunlit`; `ui/TabMark` slides tab indicators.
- New search (UI-2): the draft is one run-config document; Form and Config edit the same object. The API validates (`/configs/validate`; errors carry `loc`, lead-type ones `lead_types.<key>.…`) and estimates (`/estimate`, only once valid); the browser computes nothing. An invalid Config blocks the switch back to Form. Run saves first (`POST /configs`, or a new version only if the document changed; a 409 on the name adds a version to that config), then `POST /runs` with the version's id. `lead_types.local_business.sources`, once set, is the whole list: switching one source off writes every applicable source at its catalog defaults. The preview polls `GET /runs/{id}` until `preview` is stored (it lands just after `completed`).
- Run page (UI-3): `useLiveGrid(runId, streamKey)` reads the event history, then the units checkpoint (authoritative for unit states; history unit events aren't replayed onto it), then streams `?after=lastSeq`. `streamKey` is null for ended/paused runs and `attempt-N` otherwise, so a resumed run reconnects. When it stops following a stream that never said the run ended (the status poll saw it first), it reads the history after its last seq so the last tiles land. Undo of a pause waits for `paused` (the API refuses resume while `pausing`), then resumes. Cancel is only sent after the 5 s window. The report's numbers come from `GET /runs/{id}/overview` (the workbook's own `summarise`), formatted by the run's country; the celebration only plays if the page watched the run finish. `scripts/measure-run.mjs` measures frame times while a real 648-unit run streams in.
- Records (UI-4): the table is the workbook's own rows (`GET /runs/{id}/records`, `/projects/{id}/records`), sorted and paged by the server, every filter in the URL (replace-navigation). Comparison: `against` defaults to the diff's (the previous finished run); with an explicit `against` the records' `change` / `change_reason` follow `GET /runs/{id}/diff` (a new signal = updated, with its reason), and "Gone" lists the diff's `only_in_against` without scores. "Download the workbook" passes the page's `generated_at` as `as_of` (and `against`), so the scores equal the table's (`e2e/records.spec.ts` checks row for row). The drawer reads `GET /organizations/{id}` for facts but shows only the record's scores (the organisation row's stored score isn't the workbook's); inferred contacts stay in their own "Inferred, unverified" box; no `mailto:` / `tel:` links. Leave out adds one suppression entry (the response carries its id for Undo) and only affects searches whose `filters.suppression_lists` name the list; the dialog says so. The e2e demo lead type (`tests/e2e_plugin.py`) gives new finds fictional websites, emails, open calls, people, inferred addresses and hash-based fit; a unit with `fresh_call: true` adds a new signal to its finds.
- `/` is the welcome tour until the visitor moves on (`localStorage` `fieldbook.welcomed`), then Home; `/welcome` always shows the tour.
- Operations (UI-5): keys are write-only and local-only. The Keys screen sends a pasted value once (`PUT /secrets/{name}`) and never shows one; in server mode (or without a keychain) it shows the exact env var and secret file instead. Every destructive action counts first through the API's own dry run: list import (`dry_run`), erasure (`dry_run`), purge (`dry_run`), bundle import (`POST /bundle/preview`, which writes nothing). Schedules are shown in their own timezone (`formatDateTimeIn`: explicit date parts, since Intl refuses `dateStyle` with `timeZoneName`); the dialog's dates come from `POST /schedules/preview`. "Finished since you last looked" reads `localStorage` `fieldbook.lastLooked` (a week back when unset) and only moves on with "Seen them". The AI order is stored as workspace `ai.providers` (entries kept, reordered by name). `npm run typecheck` (`tsc -b`) is the real type check: `tsc --noEmit -p .` on the root config checks nothing.
- Phone and first run (UI-6): the A.10 views (run status with pause/resume/cancel, the workbook, the inbox, Run now, Run it again) work fully on a phone; desktop-first screens (the builder, the records table, Sources, the AI order) show `LargeScreenNote`. The first-run setup is per installation: workspace `settings.setup` (`finished_at` / `skipped_at`, ISO strings; `services/settings.Setup`), offered by Home's `SetupInvite` while both are null, re-opened from Settings › General; server mode has no keys step. Never put `outline-none` beside a `focus-visible:outline-…` (Tailwind v4 cancels the ring; `conventions.test.ts` forbids it); the global `:focus-visible` / `[data-focus-visible]` ring is the focus style. Hit targets are at least 24 × 24 px (breadcrumbs and inline link lists use `inline-flex min-h-6 items-center`). Don't fade text with opacity (axe contrast); use weight.
- Packaging: Vite builds into `leadscraper/webui/`; CI (`wheel`, `docker`, `web` jobs) and the Dockerfile's `node:24-slim` stage build it, so pip and Docker users need no Node. `@playwright/test` is pinned to the backend's Playwright version (1.63.0, plus an override for `playwright-core`) so both share one Chromium: a different version's `playwright install` removes the other's browsers.

**Flow:** `cli/run_cmd.py` (or `engine/worker.py`) → `engine/runner.execute` → each lead type's session (`LOCAL_BUSINESS.open()` → `LocalBusinessSession` over `Pipeline`):
- discovery: the engine schedules the session's units (`planning.plan_discovery` order; by priority under a time budget), in parallel across hosts, checkpointing each in `work_units`;
- for venue runs, AI venue classification and the brand roll-up;
- name polish (AI, then the rule fallback for every name AI did not answer);
- enrichment, then AI fallback extraction (grounded), AI normalisation and lead summaries (Phase 5, opt-in);
- finalise: rescore, write the legacy CSV (`output.csv`), sync Sheets, report;
- then `runner.execute` writes the workbook / JSON from the database (`output.excel`, on by default; `output.json`) and records them in `runs.files`.

Output is flushed periodically and on exit. Ctrl-C pauses (in-flight units finish, then flush; resumable); a second Ctrl-C stops at once.

**Engine (Phase 2, `docs/engine.md`):**
- Lead types expose a `LeadTypeSession` (`leadtypes/base.py`): `units()`, `run_unit()` (may run on a worker thread; never raises), `hosts()`, `prior()`, `post_discovery(control)`, `finalize(complete=)`. A lead type with only `run()` is one unit.
- Without a time budget units run in plan order (legacy presets unchanged); with one, by expected new orgs per second, never starting a unit that can't finish, keeping a 90 s tail, a share for enrichment, and the time of queued later-stage units that outrank it. Skipped units are reported.
- Under a budget, a unit that overruns its estimate into that promised time is cut at its next paced request (`RateLimiter.interrupt` → `UnitCut`, a BaseException so sources' `except Exception` don't record it): `partial`, re-run on resume (live check 2, `docs/live-check-2.md`). An abandoned unit is recorded `partial`, never left `running`.
- Units sharing a host never run at once (`Source.hosts()`; directories drop Google/DDG unless `serp_fallback`; Maps with `rate_key: google_maps`, the default for new configs, runs beside SERP; the Mumbai preset keeps shared google.com pacing). `runtime.discovery_workers` (3), `runtime.enrich_workers` (8).
- Enrichment marks leads done per enricher and skips them later unless `--force-enrich`; transient failures (`blocked`, `fetch_failed`, …) aren't marked.
- Lifecycle: queued → running → pausing/paused, stopping/cancelled, completed/failed. Requests go through `runs.status`; the runner heartbeats, claims runs atomically, and only writes while it owns the run. Workers recover runs with a stale heartbeat from their checkpoint.
- Depth presets live in each lead type's `apply_depth`; `balanced` changes nothing. Learned `unit_stats` keys carry `@quick`/`@deep`.
- Store writes are tagged per thread (`LeadStore.tag_thread`), because units of different lead types can run side by side.
- Stages (Phase 6): a unit waits for every unit of a lower `LeadTypeSession.discovery_stage` (hiring, funding_news, tenders, registrations, app_store, tech_stack's and the audit's uploads are stage 1, after the finders).
- Units that can't run (Phase 7): `LeadTypeSession.unit_skip_reason(unit)` (a source whose API key isn't configured) → planned, never started, recorded `skipped` with "key not configured: … (leadscraper secrets set …); get one at …", listed under the estimate's `unavailable` ("Not run"); asked again on resume. The catalog shows `key.configured` + `register_url`, `/health` the source keys. Post-discovery runs in `LeadType.post_order` (local_business 0, funding_news 0, hiring 5, app_store 6, decision_makers 7, tech_stack 8, digital_audit 10); `post_scope = "run"` sizes a session's estimate by every lead type's expected new orgs.
- `LEADSCRAPER_PLUGINS=module` loads extra lead types in any process (used by the worker-kill test).
- UI-0: the estimator simulates stages and the later-stage promise like the scheduler; `estimate()["units"]` is the per-unit plan (kept off the run row). `post_progress` events (lead_type, done, total, status, step) come from the runner and every post-discovery loop (`events.post_progress`). Skip classes: `scheduler.skip_class` (budget / key / stop). A resumed run sums lead-type stats across attempts (`runner.accumulate_stats`) and sizes post-discovery with `done_new`.
- UI-0: previews jump the queue (`db.runs.next_queued`); a run the worker executes asks `RunRequest.should_yield` on each heartbeat and, if a preview waits, ends `queued` through the `yield` stop request (no workbook, no notification) and resumes after it. A preview samples every lead type: `RunRequest.unit_caps` (first unit of each non-local_business lead type; stored in `request`), lists cut to five rows. Run one worker per installation (`docs/deploy.md`: the RateLimiter is per process).

**Services and API (Phase 3, `docs/api.md`):**
- Business logic lives in `services/` only. Routers and CLI commands parse input, call one service function `(engine, workspace, …)` and render the result. Services raise `NotFound` / `Conflict` / `Invalid` (→ 404 / 409 / 422; CLI exit 2).
- Every request resolves its workspace in `api/deps.py: current_workspace` (one default workspace until login exists). The API has no auth: it binds to localhost by default.
- The API never scrapes. `POST /runs` and `POST /preview` insert queued runs. The worker executes them in its own database (`RunRequest.engine`), geocodes API-queued configs, fires due schedules, purges by retention hourly, and stores a preview's sample on the run (`stats.preview`). `runner.execute` notifies the workspace's targets after a run; a failure there is logged, never raised.
- A dry run (estimate) drops the project it created if nothing was written (`LeadStore.drop_project_if_unused`).
- Run membership: `run_organizations.action` is new / updated / **unchanged** (found again with nothing to add; upgraded to updated by a later write). It powers `GET /runs/{id}/diff` and `scope=new` exports. A signal first recorded since `against` (`signals.first_run_id`, migration 0007; a refresh keeps it) makes a known organisation `updated` with a `reason` and keeps it in `scope=new` (audit M4).
- UI-5 additions: lists carry `kinds`, `used_by` (saved searches whose latest version names them) and `applies_everywhere`; `GET /catalog/sources?health_days=N`; `GET /runs?finished_after=`; `GET /ai/usage?since=`; `POST /schedules/preview`; `POST /bundle/preview` (the import's decisions, nothing written); workspace `ai.allow_billed_api` / `ai.run_budget_usd` fill a run config that leaves them unset (`apply_to_config`).
- UI-0 services: `secrets` (inventory from the catalog's `key{}`, the AI providers and `notify-…` targets; writes to the keychain only, refused in server mode; never values), `inbox` (`inbox_items`, migration 0007; `record_run` after every run, schedules, source discovery; shared read state), `records` (pages of the workbook's own `ExportTable`, cached by a data fingerprint; `as_of` pins scores). Lead types declare `grid` (`GridAxes`), `form_options()` and `needs_places()` (a list-only search may omit `geography.places`).
- Exports are rebuilt from the DB with the run's own config. Suppression lists named in `filters.suppression_lists`, plus the workspace's "Erasure requests" list, apply to exports and to the run's CSV/Sheet (exclude only; flags are API/CLI-export columns).
- Secrets never reach the DB, logs, bundles or exports: `core/secrets.py` (env `LEADSCRAPER_SECRET_<NAME>` → `/run/secrets` / `LEADSCRAPER_SECRETS_DIR` → keyring). Configs refer to secrets by name (`*_secret_name`); `scrub()` removes secret-looking keys from exported documents.
- Saved configs are compared in their stored (JSON) form: YAML integer keys become strings in the JSON column (venue price bands; `venues.py` reads them with `float(k)`).
- Workspace settings (`keep_awake`, `robots_txt`, `retention`) fill what a run config leaves unset (`services/settings.apply_to_config`). robots.txt is honoured by the website enricher (`net/robots.py`), on by default.
- SQLite migrations run with foreign keys off (`db/engine.init_schema`): batch mode rebuilds tables, and a DROP with FKs on cascade-deleted child rows.

**Workbook and exports (Phase 4, `docs/api.md` "Exports"):**
- One `ExportTable` (`services/exports.build_table`: records with contacts, people, signals, inferred contacts, run change, plus the run's facts) is rendered three ways: the workbook (`export/excel.py`), CSV and JSON (`export/table.py`). They share the column model (`export/columns.py`), so a value never differs between formats.
- The workbook has exactly two tabs. **Records**: one row per organisation, in the reference style of `tools/build_nashik_workbook.py` (Arial, navy header, banding, score colour scales, frozen header + score + name, autofilter, short clickable links). **Overview**: run summary, results (totals, new/updated, breakdowns, top 10), data quality, column legend; an empty export says why. Overview figures are values computed from the DB; the only formulas in the book are the Overview's "Filtered view" tiles (`SUBTOTAL` over Records, so they follow the autofilter), each stored with its unfiltered result so non-calculating viewers show real numbers.
- Columns: core ones (name, lead types, place/locality, published contacts, maps, address, decision-makers, Fit/Intent/Reach + reasons, top signal, provenance, Org ID) plus each lead type's own `columns()` / `column_values()`, placed by `ColumnSpec.placement`. `fields.include` drops columns; optional columns (lead-type ones, socials, signals, people, inferred) drop when empty everywhere. Inferred contacts only ever appear in `Inferred Email (unverified)`. People fold by name across lead types (`columns.people_of`); Decision Maker Email shows only addresses published for that person.
- Text cells are literal strings (never formulas), phones/IDs text (`@`), links http(s) only. The Sheets sync writes `RAW` (USER_ENTERED turned "+91 …" into `#ERROR!`).
- Rows follow `output.sort` (`auto`: score desc, grouped by place when several places; `score`, `place`, `area`, `category`, `legacy` = `db.store.sort_leads`). The run's legacy CSV and its Sheet keep `Lead.row_for` and `sort_leads`, which the characterisation suite pins.
- Golden structure files: `tests/golden/workbooks/*.json` (fixtures in `tests/workbook_fixtures.py`, fictional data: two fixture lead types `demo_hiring`/`demo_funding`, and the real Phase 6 ones in the `audit_hiring` and `news_people` scenarios). `docs/samples/*.xlsx` must match them (`tools/build_sample_workbooks.py`); `.gitignore` excepts only that folder.

**Core invariant: nothing crashes the run.**
- `Source.discover` yields partial `Lead`s and must never raise; problems go to `ctx.failures` with a reason code (`login_wall`, `phone_hidden`, `no_businesses_parsed`, …). That's the JSONL, `skipped.csv`, the Sheet's Skipped tab and, inside a run, the `failures` table.
- A lead type that crashes is contained by the runner; the run is recorded with the error.

Keep this property when you add or modify sources.

**Sources and packs:**
- Each source is one `Source` (discovery) or `Enricher` subclass with a `name`, a `priority` (its run order; the values reproduce the original registry order) and a `scope`: `"combo"` (per locality × category), `"locality"` or `"run"`.
- Core sources live in `sources/`. A source that only makes sense somewhere lives in a pack (`packs/<pack>/__init__.py` declares `applicable_countries` / `applicable_verticals`), and a class can narrow further with its own `applicable_countries` (StayVista: IN).
- `sources/registry.py` assembles core and every pack. `Pipeline._build` reports each entry as built, or not built with its reason (not requested / disabled / not applicable / not needed). An inapplicable pack is silent, never a failure.
- A class that only exists to fill certain fields declares them in `fills` (enrichers; `linkedin_serp` = decision_makers). It isn't built when the run's `fields.include` leaves all of them out (A.8). Discovery sources have `fills = None` and always run.
- Directory city slugs come from the pack (`Pack.city_slug`).
- Site-specific selectors sit at the bottom of each source file.
- Dependencies come in through `SourceContext` (config, `HttpClient`, `RateLimiter`, `FailureLog`, `BrowserSession`, store).
- Core sources still call the hospitality pack's pure text parsers when the vertical is on (a known layering compromise).

**Country:**
- `core/country.py` gives phone region and digit bounds, currency and money format, locale, timezone, Google `gl` and DuckDuckGo region, postal-code shape and name noise.
- Parsers take the run's region (`Source.region`); with none, only `+`-numbers parse.
- Nothing in code assumes India or Mumbai. The implicit defaults of pre-Phase-1 configs (IN, Mumbai, its centre, Maharashtra, "mumbai" as name noise) live only in `config/importer.py` and are written into the presets.
- Missing centres and states are geocoded via Nominatim (cached) before a run (`config/geography.py`).

**Shared infrastructure:**
- `ratelimit.py`: per-host randomised delays, with escalating penalties after a 429, 403 or CAPTCHA.
- `http.py`: retries, plus dead-domain detection persisted in the store, workspace-wide.
- `browser.py`: the Playwright session; locale, timezone and position follow the run.
- SERP use is rationed: `site:` lookups in the directory sources only run with `serp_fallback: true`.

**Data model and identity** (`core/lead.py`, `core/identity.py`, `db/`):
- `Lead.merge` unions lists, fills empty fields, settles conflicting ratings in favour of the higher review count, and never overwrites a value with a blank.
- `IdentityResolver.find_match` (a candidate whose registry ID in the same scheme differs is never a match, Phase 7) order: registry ID → shared phone → same Maps place (phones must not contradict) → identical canonical name → fuzzy name ≥ 92 in the same locality → (venues) pins within 250 m → same registrable domain (blocklisted shared hosts excluded; phones must not contradict; names ≥ 60 similar; fewer than 3 holders; off for venue runs).
- A longer incoming name replaces the stored one only when it *extends* it and isn't keyword-stuffed; otherwise it becomes an "also known as" note.
- `LeadStore` answers the rules' lookups from indexed tables in the original store's row orders (`identity_keys` in claim order; locality scan ordered by category, score desc, id, with categories compared bytewise even on a locale-collated Postgres), so legacy decisions reproduce exactly, on SQLite and Postgres alike.
- Every write records contacts (with source), an evidence row, and run membership. The record's published contacts mirror the record; `inferred` contacts (the email pattern, `set_inferred_contacts`, each naming its `person`) survive record writes and become published when the address is published. People are rows of a lead type (`add_person` refreshes by name, `prune_people` for snapshots; migration 0006). `merge_into` / `update_fields` re-check identity and **consolidate** duplicates (lower id survives).
- The venue profile adds rules via `DedupOptions`.
- Schema changes need an Alembic migration (`db/migrations/versions/`). `tests/test_db.py::test_alembic_migrations_build_exactly_the_models` fails until the migration matches the models.
- An original lead store is refused (checked read-only) and only ever imported from a copy.

**Lead types** (`leadtypes/`, `docs/lead-types.md`): A.7 contract; `local_business` is today's scraper; `hiring` (tech roles: ATS boards, HN, careers pages), `funding_news` (funding, launches, expansion, acquisitions, digital transformation, leadership changes from GDELT headlines; Google News RSS and GlobeNewswire opt-in), `decision_makers` (people from team pages, UK Companies House via the `uk` pack, opt-in LinkedIn search and GitHub; the optional labelled email pattern, MX only) and `digital_audit` (eleven checks over others' organisations or uploads) since Phase 6; `tenders` (public buyers' IT tenders from each country pack's portals: TED, Find a Tender, Contracts Finder, SAM.gov with a key, CPPP/GeM opt-in; buyer `org_type: public_buyer` attribute, signal `expires_at` = deadline, closed tenders score nothing) and `registrations` (new incorporations: Companies House with a key, OpenCorporates opt-in; directors become people) since Phase 7; `tech_stack` (named or outdated technologies on others' sites, uploads or opt-in "powered by" search footprints, each confirmed by fingerprinting the homepage; technology = fit, outdated = intent) and `app_store` (Apple's iTunes Search API + Google Play listing pages, never Play search or Apple's web pages; low_rating / stale_app / review_complaints, resolved to the developer's website; default scope `country` needs evidence the developer is in the run's country; `max_ratings` drops national brands) since Phase 8. `LeadStore.add_signal` stores times in UTC (SQLite drops offsets). Lead-type config is `lead_types.<key>`, validated against the registry. The runner tags every row with the active lead type. Rules: no lead type depends on another; enabling, disabling or crashing one never changes another's output (`tests/test_phase1_acceptance.py`, `test_hiring.py`, `test_digital_audit.py`); a lead type **never rewrites another's record**: a company the project already holds gets its signals via `LeadStore.add_signal` / `stamp` (tag, run membership, its own evidence), keyed so re-runs refresh rather than duplicate (`signals.key`, migration 0005); only a company nobody holds is `upsert`ed. local_business works on `LeadStore.owned_by("local_business")`, so its CSV, Sheet, report, rescore and enrichment/AI targets cover only its own organisations. The Phase 6 lead types fetch through `toolkit.Kit`: the run's shared `RateLimiter` (`LeadTypeContext.limiter`) and a public-only `HttpClient` (`PublicOnlyAdapter`; internal addresses refused, also in `net/tls.py`; `LEADSCRAPER_ALLOW_PRIVATE_TARGETS=1` opts in). `targets_file` (digital_audit, tech_stack) is refused in API/saved configs; uploads are read by `core/uploads.py`. Signals that fade take the export's `now` (`score(..., now=)`, `ExportRecord.as_of`), so a regenerated export agrees with itself; a lead type whose facts aren't signals takes `record=` (decision_makers' reach). News APIs and feeds send the identifying `core.geo.USER_AGENT`; GDELT gets one attempt per query (≤ 6 OR terms) and no more queries after a throttle.

**Profiles / verticals:**
- `Config.profile` (`venues` when the hospitality vertical is on) and `Config.verticals` drive:
  - column layout (`Lead.to_row` vs `to_venue_row`, with prices in the run's currency) and sort order;
  - dedup options and `Source.assign_locality` / `out_of_region`;
  - which vertical packs apply;
  - the venue logic in `packs/hospitality/venues.py`: price parsing, venue-type classification, brand detection, tiers Operator / Luxury / Premium / Standard / Unverified.
- Scoring (`leadtypes/local_business/scoring.py`) is the legacy component score as **fit**, plus contact completeness as **reach**, combined with the run's `scoring.weights` (`core/scoring.py`). Legacy presets weight fit only, so rankings are unchanged.
- In exports, every lead type an organisation belongs to scores it (`export/records.score_records`). Weights renormalise per run (a component some lead type scores counts 0 where missing), and reach is core (`core.scoring.contact_reach`) for organisations no reach-scoring lead type found. With `local_business` alone this equals the legacy score.
- Weights and `venue_tiers` changes only need `--export-only`.

**AI layer** (Phase 5, `docs/ai.md`):
- Optional and opt-in: off unless the config enables it or `--ai` is passed (`--no-ai` forces it off). Each feature is named in `ai.features`; empty = the legacy `extract`, `names`, `venues` (what the presets use). Features map to tasks in `ai/catalog.py`.
- One `AIClient` per run (`runner._ai_client`, `LeadTypeContext.ai`, `SourceContext.ai`): fallback chain, one hard USD cap (a call that would cross it is never made), cache keyed by provider kind + model + schema + prompt (the pre-Phase-5 key still read for Claude providers), a ledger flushed to `ai_usage` (deltas) per provider/model/feature. Nothing raises to callers; AI off is always a valid outcome.
- Chain: config `ai.providers` → legacy `ai.provider` → workspace `settings.ai.providers` → `claude_code_cli`. A billed provider only when named, never with `allow_billed_api: false`; `BLOCKED_MODEL_FAMILIES` (Fable, Mythos) never selected. Model ids and prices are data (`ai/defaults.yaml`, overridable).
- Keys are secrets referred to by name (`key_secret_name`); never in the DB, logs, bundles or exports; the API shows booleans only. `providers/registry._guard_key`: a built-in provider's secret only goes to its own default endpoint; `key_env` only from defaults; `notify-*` refused.
- **Grounding:** every AI-supplied contact detail must be on the fetched page (`ai/grounding.py`), or it is dropped (`ai_ungrounded_dropped`). AI attributes (industry, size estimate, summary) live in `org_attributes` (`LeadStore.set_attribute`), labelled "(AI)" / "(AI estimate)" in the workbook. Every call is validated against a pydantic model; invalid → retried once, then skipped.
- Name polish: AI first; names it didn't answer are cleaned by rule, so a failing provider ends where AI off ends (`tests/test_ai_runs.py`). The `assistant.py` prompts must stay byte-identical (cache validity).
- The `claude` CLI is a real provider: tests disable it (`tests/conftest.py::_no_real_ai`) and never call any provider; use `tests/ai_fakes.py` (mocked HTTP for requests and the Anthropic SDK's httpx2).

**Config:**
- `Config` (`config/legacy.py`) is the compiled runtime view: dotted `get`/`set` (CLI flags mutate it and are recorded in the run's snapshot).
- Localities (areas) have aliases, keywords and centres; categories have queries and directory slugs. Anything added there flows through every source.
- A run config leaving out `lead_types.local_business.sources` gets every applicable source at polite defaults (`DEFAULT_SOURCES`).
- The schema holds the whole A.8 shape, but `filters.exclude_chains` and `icp` aren't acted on yet (`depth` and `time_budget_minutes` are, since Phase 2; `output.*` and `filters.min_rating`/`must_have` (exports only) since Phase 4). `RunConfig.unapplied()` names each one a config sets; the runner logs them and `config validate` prints them. Drop a note there when you implement one.

## Credentials

The Google service-account key is looked up as: `GOOGLE_SERVICE_ACCOUNT_JSON` (in `.env`) → `~/.config/lead-scraper/credentials.json` → `./credentials.json` (legacy). Keep keys out of the project directory. `.gitignore` excludes credentials, `.env*`, `data/`, `logs/`, SQLite files and `*.xlsx`/`*.csv` (real leads); never commit any of them. The target sheet must be shared with the service account's email as Editor.

## Characterisation tests

`tests/characterisation/` pins the behaviour as of Phase 0.
- **Synthetic goldens** (dedup decisions, scores, tiers, sort order, both CSV layouts) always run.
- **Real-data snapshots** run through the **Phase 1 migration**:
  - a *verbatim* import of each frozen store, re-exported, must reproduce every row, order, score and tier;
  - a *replay* import must reproduce every dedup decision.

  The frozen copies are in `data/characterisation/` (gitignored; skipped when absent). The committed snapshots hold only ids, scores, tiers and hashes.
- Both layers load the frozen configs in `tests/characterisation/baseline_configs/` through the legacy importer.
- A failing characterisation test is a behaviour change to justify (then `CHAR_UPDATE=1`), not a test to edit.

## Scope notes

`APP-BUILD-PROMPT.md` is the build plan (Section A context + Phases 0–8, one phase per session; all of them are done). It supersedes `REBUILD-PROMPT.md`, of which only Parts 0, 2 and 3 still apply. Follow them only when asked to do that work.

The hard boundary applies to the project generally: this tool **generates** leads and must not grow outreach/CRM features (contact status, email sending, sequences, and so on). LinkedIn is never logged into or crawled; only search-indexed public profile URLs are recorded. `docs/sources.md` lists every external endpoint with its terms note and last live check; several inherited sources are flagged for review against A.2.4.
