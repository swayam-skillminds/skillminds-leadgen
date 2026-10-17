# UI-1 report: foundation, tokens, the grid, the specimen

Date: 2026-10-17 · Branch: `ui-1/foundation` (from `main` @ `0d0d619`, after `main` was fast-forwarded to UI-0 with the user's agreement) · Plan: `UI-BUILD-PROMPT.md`, Section A + Phase UI-1.

## Summary

The visual system and the signature component exist, and FastAPI serves them from both pip and Docker:
- `web/`: React 19 + TypeScript + Vite 8, Tailwind v4 with the A.4 tokens, React Aria Components, TanStack Query and Router, and a client generated from `docs/openapi.json`;
- the territory grid (A.5) in full;
- the mark, the app shell and the `/specimen` page.

**The phase stops here for the user's sign-off on the specimen.** Three choices are open: type, the dark palette, and the mark (below). No screen is built yet.

## Verification

| Check | Result |
|---|---|
| Backend suite `python -m pytest tests/ -q` | **1000 passed, 7 skipped, 25 deselected** (997 before; 3 new in `tests/test_ui1.py`). The characterisation layer ran against the frozen copies, unchanged. |
| `ruff check leadscraper tests tools run.py` | clean |
| `docs/openapi.json` vs the app (`test_the_committed_openapi_document_is_current`) | equal, after regenerating it for the typed models |
| Web unit tests `npm test` (Vitest + Testing Library) | **37 passed**: the grid model (layout from the real descriptors, margins, mixed-cell rule, event reducer), the grid component (every state, margins, key links, source chips, post band, selection, keyboard, 648-unit live run), `useLiveGrid` (paged checkpoint + fake EventSource), the shell (nav, real inbox count, mark all read, status, unreachable API, theme, system page, not found), axe in jsdom, conventions, token contrast |
| `npm run lint`, `npm run typecheck` | clean |
| Playwright e2e `npx playwright test`: real API + worker on a scratch data dir, serving the production build | **12 passed** (desktop 1440×900 and Pixel 7): shell, deep links, keyboard, status → System, axe in light and dark on `/`, the inbox dialog, `/settings/system` and `/specimen`, the 648-unit plan + replay, row/column selection by keyboard, every lead type's block, the phone shell |
| Same suite against **Docker** (`docker compose up`, server mode, `E2E_BASE_URL=http://localhost:8000`) | **12 passed** |
| **pip**: `python -m build --wheel`, installed into a clean Python 3.14 venv, run outside the checkout | the wheel contains `leadscraper/webui/` and serves `/`, `/specimen` and `/settings/system` (index fallback), hashed assets with `immutable` caching, `/api/v1/health` and `/api/v1/docs` |
| **Docker**: `docker compose up -d --build` | `/health` ok with the worker alive; `/` and `/specimen` serve the app; **no `node` in the image** |
| `ui-verification` probes (below) | 4 findings reproduced, fixed and cleared by re-running the same probes |
| `typography-audit` (font, size, punct, spacing, OpenType rules) | 2 findings fixed (below) |
| CI | the new `web` job and the extended `wheel` and `docker` jobs are written, **not run**: nothing was pushed |

No live requests to external sites were made.

### Performance (the 648-unit grid)

On the Mumbai preset's real plan (`POST /estimate`: 648 units, 9 areas × 8 categories × 9 sources), the specimen replays an invented run of 1,296 events (start and finish per unit) through the real reducer and grid, about 11 events per frame:

| Where | Result |
|---|---|
| Headless Chromium 153 (Playwright), Apple Silicon Mac, production build | 1,296 events in **1.97 s over 118 frames; longest frame 17.7–19.6 ms across runs; 0 frames over 33 ms** |
| jsdom (Vitest) | 118 batches through React; the test asserts a median under 50 ms per batch (it guards against a render per unit, not frame times) |

Live events are buffered and applied once per animation frame (`frameBatcher`); cells are memoised, so a batch re-renders only the cells whose summary changed. The UI-3 acceptance (dropped frames on a mid-range laptop) is still to be measured on such a machine.

## What was built

### 1. Scaffold (`web/`)

- Vite 8, React 19, TypeScript 5.9 (strict), Tailwind v4 (`@tailwindcss/vite`), React Aria Components 1.22, TanStack Query 5 and TanStack Router 1 (code-based routes, typed).
- **API client:** `openapi-typescript` generates `src/api/schema.d.ts` from `docs/openapi.json` (`npm run gen:api`), and `openapi-fetch` calls it. The `web` CI job regenerates it and fails on any diff. The backend's drift test keeps `docs/openapi.json` equal to the app, so the chain is app → document → client.
- **SSE event types:** `src/api/events.ts` mirrors `engine/events.py`. The stream isn't in the OpenAPI document.
- **Tests:**
  - Vitest + Testing Library + `axe-core` in jsdom;
  - Playwright + `@axe-core/playwright` against the real backend: `e2e/serve.sh` starts the API, serving the build, plus a worker on a temporary data directory, never the user's database.
- **Conventions test** (`src/conventions.test.ts`):
  - the product name appears only in `src/brand/name.ts`;
  - no em-dashes in UI source;
  - no hex colours in components;
  - both token sets meet WCAG AA contrast;
  - the agreed light tokens are unchanged.

### 2. Packaging: the route, and why

**Route chosen:** Vite builds straight into `leadscraper/webui/`, which `pyproject.toml` already lists as package data, and the folder is gitignored. Each artefact builds it before packaging:
- **Wheel:** CI's `wheel` job runs `npm ci && npm run build`, then `python -m build`, then installs the wheel in a clean venv and checks `/`, `/specimen` and a client route outside the checkout.
- **Docker:** the Dockerfile builds the UI in a `node:24-slim` stage and copies only `leadscraper/webui/` into the Python image. The `docker` job checks `/` and `/specimen`, and that `node` isn't in the image.

**Why:**
- A.6 requires that pip and Docker users never need Node, and A.11 forbids committing built artefacts the route doesn't require. Building at packaging time meets both.
- The alternatives each lose something:
  - committing the build makes every UI change a large binary diff that can drift from the source;
  - a setuptools build hook that runs npm would make Node a build dependency of every sdist install.
- The cost: a source checkout has no UI until `npm run build`. Until then `/` redirects to the API docs (UI-0 behaviour), and `docs/deploy.md` says so.

### 3. Theme

- **Tokens:** CSS custom properties on `[data-theme]` in `src/styles/index.css`, exposed as the Tailwind theme with `@theme inline`.
  - Tailwind's own palette, radii and shadows are switched off, so only token colours compile.
  - There is one radius (`rounded-fb`, 3px).
  - Because tokens hang off `[data-theme]`, a subtree can show the other theme. The specimen uses that.
- **Light** is the agreed set. It adds three derived tokens:
  - `ink-2` (secondary text, 6.5:1 on paper);
  - `paper-2` (header and band fill);
  - `rule-strong` (control borders, 3.5:1, for WCAG 1.4.11).
- **Dark** is derived (for approval):
  - paper `#11161D`, ink `#E3E8EF`;
  - the accent keeps navy's hue, lightened to `#8EA9DB` (7.65:1 on dark paper), with dark text `#0E1726` on it.
  - Workbook navy on a dark page is about 1.6:1, invisible as a focus ring.
- **Switch:**
  - system / light / dark, saved in `localStorage`;
  - `index.html` applies the saved or system theme before first paint;
  - `ThemeProvider` follows system changes.
- **Fonts, self-hosted (bundled by Vite):**
  - Atkinson Hyperlegible Next (variable, roman + italic) and Atkinson Hyperlegible Mono (variable);
  - Noto Sans Devanagari and Noto Sans Arabic as fallbacks. Each face loads by `unicode-range`, so a fallback downloads only when such a name is on screen.
- **Motion:** only `fb-fill` (a cell's glyph settles when its state changes, never on load) and the progress band's width. Both are disabled by `prefers-reduced-motion`.

### 4. The territory grid (`src/grid/`)

- **Layout:**
  - from the catalog descriptor only (`model.layoutBlock`): the first non-empty unit field per axis, else the margin;
  - axis values follow a given order (the config's areas and categories), else plan order;
  - one block per lead type, stacked (`TerritoryGrid`);
  - two-axis lead types get a grid, one-axis lead types a single "Status" row;
  - **margin row** (`Whole {place}` filled with the run's place) and **margin column** (`All categories`), shown first and in italic.
  - A unit no axis can place is counted under the block, not hidden.
- **States:** done, running, queued, partial ("re-runs on resume"), failed, skipped ("didn't fit the time budget", hatched cell), not run ("key missing").
  - Each has its own glyph shape (filled, ringed, outlined, half-filled, crossed, hatched, a key) plus a label in the legend and the cell's summary.
  - A not-run cell is a link to `/settings/keys?secret=<…>` (the route exists; the Keys screen is UI-5).
- **Mixed cell under All:**
  - the least-finished state (running > queued > partial > done; failed, not run and skipped only when nothing else is there);
  - the summed new count;
  - a corner triangle when some source failed but the cell shows another state.
- **Source switcher:** React Aria `ToggleButtonGroup` chips, only where the descriptor has a `switcher` and the block has more than one source.
- **Selection:**
  - whole rows and columns, only where the descriptor maps an option (`areas` / `categories`, local_business);
  - margins are never options;
  - output is `{areas, categories}` with `null` meaning every value, as the API's `options` expect;
  - headers show a checkbox glyph, not a square, because a filled square already means "done";
  - excluded rows and columns are struck through, labelled "excluded" and dimmed.
- **Keyboard and screen readers:**
  - `role="grid"` with real `columnheader` and `rowheader` cells and one tab stop (roving focus);
  - arrows move between cells; Home/End go to row start and end; Ctrl+Home/End to the corners; PageUp/PageDown to column top and bottom;
  - Space or Enter toggles a selectable header;
  - each cell carries a summary, e.g. "Kothrud, Venues: done, 14 new, 1 source failed".
- **Post-discovery band:**
  - a React Aria `ProgressBar` from `post_progress` (done / total, or "N done, total not known yet");
  - shows the step and its state glyph;
  - a skipped band shows only its reason;
  - before any event it says "starts after discovery".
- **Live:**
  - `useLiveGrid(runId)` loads the checkpoint (`/runs/{id}/units` in pages of 500, `/runs/{id}` for `post_progress`), then follows `/runs/{id}/events`;
  - events are batched per animation frame;
  - it stops following at a final `run_state`;
  - EventSource reconnects with `Last-Event-ID` after a drop or a preview's re-queue.
  - Its first screen is UI-3; in UI-1 it is exercised by tests and the specimen's replay.

### 5. The mark

`src/brand/Mark.tsx`: nine separate plots with a gap between them (filled = solid, empty = outline), in `currentColor`, beside the wordmark in the UI face. There are three fill patterns for the choice (below). `public/mark.svg` is the favicon (variant A, light/dark aware).

### 6. App shell

- **Header:**
  - the mark + "Fieldbook" (home);
  - global navigation: Home · Projects · New search · Lists · Sources · Settings;
  - the system status indicator;
  - the inbox bell;
  - the theme switch.
  - Below `lg` the switch, and below `md` the navigation, move into a Menu popover.
- **Status indicator:**
  - from `/health` (polled every 30 s): mode (Local/Server) and "all ok", "N problems" or "down";
  - "API unreachable" with the reason;
  - glyph shapes, not colours;
  - links to Settings → System, which renders `/health`'s checks.
- **Inbox bell:**
  - the workspace's real unread count (`GET /inbox`, polled every 30 s);
  - a popover with the five newest items and "Mark all read" (`POST /inbox/read-all`);
  - loading, empty and error states. The full inbox panel is UI-5.
- **Pages:**
  - Home is empty apart from one line saying the start strip and status board come later;
  - the other sections say which phase builds them;
  - a real not-found page.

### 7. The specimen (`/specimen`)

A dev route, lazy-loaded and kept out of the navigation, built from the real tokens and the real grid. It is shipped in the build so the user can review it from pip or Docker too. It shows:
1. **Type:** the two candidates side by side, with the same headline, body, figures (Indian and US grouping, ₹ and $), confusable characters, Devanagari and Arabic names, weights, and the same grid block;
2. **Colour:** every token in light and dark, with its value read from the live CSS and its contrast against the colour it is used with; both dark score options;
3. **Cell states:** the legend and a grid with every state, a mixed cell, a corner mark, both margins and a not-run link, in both themes;
4. **Every lead type:** nine blocks laid out by the real `/catalog/lead-types` descriptors (invented units and bands, labelled as such);
5. **The Mumbai preset:** its real 648-unit plan with row/column selection (the resulting `options` are shown) and the measured replay;
6. **The mark:** three variants at 16, 24 and 48 px and as a lockup, in both themes.

### Backend changes

1. **Typed grid and post-discovery models:** `LeadTypeInfo.grid` is `GridDescriptor` (`GridAxisOut` per axis) and `Run.post_progress` is `list[PostProgressOut]`, so the generated client has real types instead of `{[key: string]: unknown}`. The JSON is unchanged. `docs/openapi.json` was regenerated and `docs/api.md` names the models.
2. **Fixed a server-mode bug found by the Docker e2e:**
   - In the image, `/app` holds `pyproject.toml` but belongs to root, so `PROJECT_ROOT` was `/app`.
   - The shipped presets' relative runtime paths (`logs/failures.jsonl`) then failed with `PermissionError`, so estimating (or running) a preset in server mode logged "lead type local_business failed" and planned 0 units.
   - `paths._project_root` now falls back to the data folder when the checkout isn't writable, as an installed package already did. `docs/deploy.md` documents it.

Tests: `tests/test_ui1.py`.

## ui-verification and typography findings

Probes ran against the production build at 320, 360 and 1280 px, in both themes (the app's `data-theme` was asserted to have switched), on `/`, `/settings/system` and `/specimen`. Evidence was written to the session scratchpad.

| Finding | Probe | Outcome |
|---|---|---|
| React Aria controls had **no visible focus ring**: `outline-none` set `outline-style: none`, and the focus-visible classes only set a width. Affected: bell, theme switch, menu, chips, replay. | focus walk: computed `outline-style` per Tab stop | reproduced → fixed; re-run shows `solid 2px` navy on every stop |
| After "Mark all read", focus fell to `<body>` (the button disappears), so Escape no longer closed the popover | component test | reproduced → focus moves to the dialog; Escape closes it and focus returns to the bell (re-run) |
| `/settings/system` scrolled sideways by 190–230 px at 320/360 px (long paths) | viewport stress | reproduced → 0 px after the fix |
| A non-JSON answer was reported as "Can't reach the API" | failure injection (malformed inbox) | reproduced → now "The API sent an answer that couldn't be read (…)" |
| `/health` 500 / 503 down / aborted, inbox 500, catalog 500 | failure injection | not reproduced: each says what failed (status indicator, System page, bell, specimen alert) |
| Target size | bounding boxes | not reproduced: every interactive element is ≥ 24×24 px (the skip link is 1×1 until focused, by design) |
| Console errors, page errors, failed requests | console/network | none |
| Faux italic: margin labels are italic but only the roman face was loaded (`font-true-styles`, CRITICAL) | typography | fixed: the variable italic is loaded (and the 2020 face's italic for candidate B) |
| Straight apostrophes in UI copy (`punct-smart-quotes`, CRITICAL) | typography | fixed: typographic apostrophes |

Not fixed:
- **`punct-midpoints` (LOW-MEDIUM):** the "·" separators use ordinary spaces.
- **A hanging `/estimate` keeps the specimen's Mumbai section on its loading line:** there is no timeout, and it's a dev page.

**Keyboard pass:** done as scripted Playwright and Testing Library walks (skip link, navigation, status, bell, theme, grid arrows, header selection, dialog trap and restore), not by a person at a keyboard. A human pass is still worth doing at sign-off.

## Decisions for the user (the sign-off)

Open `/specimen`. Locally: `cd web && npm run build`, then `python -m leadscraper api`, then http://127.0.0.1:8000/specimen; or `npm run dev` with the API running. Choose:

1. **Type:**
   - **A:** Atkinson Hyperlegible Next + Mono (planned; variable weights, a real italic);
   - **B:** Atkinson Hyperlegible (2020) + Mono.
2. **Dark palette:**
   - the derived set as shown (accent `#8EA9DB`, paper `#11161D`);
   - and for scores in dark mode: **A**, the workbook's own fills with dark text (identical to the workbook), or **B**, deep fills with light text.
3. **Mark:** **A** transect (a diagonal line of sight), **B** progress (five of nine plots done in plan order), or **C** corner (two sides of the plot taken).

The defaults in code until then are Type A, the derived dark set with scores A, and Mark A. The choices will be recorded here.

## Deviations and decisions, with reasons

1. **Branch base:** `main` didn't contain UI-0. With the user's agreement, `main` was fast-forwarded to `ui-0/backend-prereqs` (no merge commit, nothing pushed) and `ui-1/foundation` branched from it.
2. **TanStack Router, code-based routes** (no file-based codegen plugin): fewer moving parts. Search params are typed per route (`/settings/keys?secret=`).
3. **TanStack Query** as planned; no reason to change it.
4. **Playwright is pinned to 1.63.0,** the backend's version, with an npm override for `playwright-core`:
   - A different version's `playwright install` garbage-collects the other version's browsers. It did so once in this session, breaking `tests/test_browser_smoke.py` until Chromium 1243 was reinstalled.
   - With one version both share one Chromium.
   - When the backend's Playwright is upgraded, upgrade `web/`'s in step.
5. **`/specimen` ships in the production build,** lazy-loaded and unlinked, so the sign-off works from pip and Docker too. It can be dropped or gated after sign-off.
6. **Source chip labels** come from `lib/format.sourceLabel` (Maps, SERP, words from snake_case) because the catalog has no display label per source. Adding one is a small backend change for UI-2.
7. **Test fixtures from the real API** (`web/src/test/fixtures/`): the catalog's grid descriptors and both presets' `/estimate` plans. These are plans only, no leads. To regenerate, run `/catalog/lead-types` and `POST /estimate` on each preset with a TestClient.

## Open issues

- **CI not run** (`web`, extended `wheel` and `docker` jobs). It needs a push.
- **Main bundle size:** 452 kB of JS (144 kB gzip), mostly React Aria and the router. Not optimised yet: split routes per screen as they arrive.
- **Bundled fonts:** the Noto Devanagari and Arabic faces (≈50 kB woff2 each, per weight) are in the build but download only when such text appears.
- **Docker Desktop:** started for the check, compose stopped with `docker compose down`. The `leadscraper-data` volume was kept, not removed, because it may hold earlier data. Docker Desktop is still running.
- **The specimen's replay is invented data:** labelled as such on the page and used only there and in tests.
