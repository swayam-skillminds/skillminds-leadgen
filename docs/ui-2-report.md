# UI-2 report: New search

Branch `ui-2/new-search` (from the R-1 state of the UI). Plan: `UI-BUILD-PROMPT.md` Phase UI-2.
Look and rules: `UI-REDESIGN-PROMPT.md`, which wins where the two differ. The work ran in auto
mode, so the choices are recorded under "Decisions taken".

## Summary

New search goes from intent to a queued run, with the plan visible the whole time.

- **Start** (`/new`) has four ways in:
  - **Describe what you want:** a brief, an offering, a country and places go to `POST /ai/icp`, which drafts the whole search. It works without AI when an offering is chosen, and says plainly that the target description does not filter what is found (audit M1).
  - Ready-made searches.
  - Recent searches.
  - A blank page.

  A link to `/new?preset=FILE` opens that preset straight away. A "Carry on" note brings back an unfinished draft.
- **The builder** (`/new/build?step=…&mode=form|config`) has seven steps as pages: Basics / Where / What / Filters / Time / AI / Output.
  - The step path shows a checkpoint per step: done, to fix (with a count) or ahead.
  - The forms are built from `/schema/run-config` `ui` hints and the catalog's option lists. No lead type's layout or field list is written into the UI.
- **The rail** beside every step shows:
  - the problems, each linking to its step;
  - the number of parts and p50 (up to p90);
  - budget fit: how many parts fit, and what is left out per source;
  - "Not run: a key is missing", linking to `/settings/keys?secret=…`;
  - the plan's territory grid, built from `/estimate` `units[]`. Selecting rows or columns sets the run's `options.areas` / `options.categories`.
- **What:**
  - lead-type cards with a switch; inapplicable ones are disabled with the reason;
  - settings generated from the hints, with suggestions from the UI-0 option lists (technologies, ATS boards, CPV/NAICS presets, SIC divisions);
  - **"Your list" inside digital_audit and tech_stack:** upload, then a preview via `/audit/targets` (rows read, rows skipped, the first rows as a table), then "Use these N businesses";
  - sources per lead type, greyed out with the reason where inapplicable, with "Terms under review" badges and "Needs a key: add it" links;
  - "Details to collect" (`fields.include`).
- **AI:**
  - provider status (ready, or the problem plus a link to add the key);
  - feature toggles from `GET /ai/providers` `features`;
  - the per-run budget beside the estimate's AI cost;
  - planner suggestions (`/ai/plan`) as changes, each with Accept / Reject, plus Accept all;
  - "Find more sources" (`/ai/source-discovery`), with approve and reject in place.
- **In-page preview** (`POST /preview`):
  - It shows the sample, best first, and the corrected estimate next to the first guess.
  - A note says when the preview is stale, so you can tweak and preview again.
  - If a search is already running, it says the preview pauses it for a couple of minutes and then it carries on.
- **Form / Config** are two views of one document.
  - Config is CodeMirror 6 over YAML, checked live by the API, with each error underlined on its line.
  - It offers completion of field names and allowed values from the hints, and hover help.
  - Tab leaves the editor.
  - While the config is invalid, Form is disabled, with "Discard my edits and go back to the form".
- **Run** saves first: a new saved config, or a new version only if the document changed. It then queues the run and lands on `/runs/$runId`, which shows the state in words, the live grid (`useLiveGrid`: checkpoint then SSE), and the workbook once done. The full run page is UI-3.
- **Versions** lets you compare two versions as a YAML line diff and load any one. **Import or download** imports a YAML/JSON file (`/configs/import/file`) or downloads the document as YAML.

## Verification

| Check | Result |
|---|---|
| Backend suite (`python -m pytest tests/ -q`) | 1006 passed, 7 skipped, 25 deselected (110 s) |
| `ruff check leadscraper tests tools run.py` | clean |
| Web: `npm run lint`, `npm run typecheck` | clean |
| Web: Vitest | 64 passed (10 files; new: `src/new/builder.test.ts`, 9 tests) |
| Playwright e2e (real API + worker, scratch data dir, offline) | 27 passed (desktop + phone), on each of the last three full runs |
| `npm run gen:api` | no drift in `src/api/schema.d.ts` |
| OpenAPI (`docs/openapi.json`) | regenerated in the backend commit |

New e2e (`web/e2e/new-search.spec.ts`). Every acceptance item has its own test:
- **preset → preview → run:** the demo preset's plan (6 parts) is on the rail. The preview shows its sample; a change makes it stale ("Preview again"). The run completes and offers the workbook.
- **describe → draft → edit in Config mode → run:** no AI in the suite, so the draft comes from an offering. In Config mode an unknown key is underlined on its line and Form is disabled. The whole document is then rewritten onto the demo lead type, the rail shows 3 parts, back to Form, run, completed.
- **list upload → list-only run:** a blank start, local businesses off, "Websites that need help" on. `e2e/fixtures/targets.csv` goes to the preview table ("3 rows read"), then is imported. Where says "not needed for a list-only search", the rail lists no problems, and the run completes. The sites are `.invalid` and the guard blocks them anyway.
- **The rail follows a change within a second:** a budget chip click shows the budget-fit panel in under 1 000 ms, including the 300 ms debounce. Measured 820 ms in the sweep.
- **Keyboard:** Next moves focus to the new step's heading, the active step is marked, Config/Form switch by keyboard, and Tab leaves the editor (no trap).
- **axe**, WCAG 2.2 A/AA in day and night: the Start page, all seven steps and Config mode, with no sideways scroll.

### ui-verification sweep

Probes ran against a production build on a scratch server: 1280 px and 360 px (touch), day and night, nine routes each.

| Probe | Before | After |
|---|---|---|
| Console / page errors, failed requests | 0 | 0 |
| Page overflow | 0 px everywhere | 0 px |
| Targets under 24 px (WCAG 2.5.8) | 20×20 checkboxes in fields, What and AI (reproduced) | 24×24, 0 left; the 1×1 hits are `sr-only` inputs inside their visible label, and the skip link |
| Focus walk, `/new/build?step=where`, both themes | 59 stops, every one visible with a ring | same |
| CLS (hard load of each step) | **0.29** on What (the lead-type list arriving), 0.12 on AI, and the footer jumping on every step | ≤ 0.036 on every step |
| LCP, `/new/build?step=what` | 448 ms | 480 ms (a text block) |
| Change → rail updated | 827 ms | 821 ms |

Failure injection: the rail and Start page under each injected failure.
- **`/estimate` 500, `/configs/validate` 500, `/estimate` malformed:** an alert in the rail ("Couldn't plan the search: …") with Try again; the form still works.
- **`/presets` 500:** an alert with Try again. **`/presets` `[]`:** "No ready-made searches are installed."
- **`/runs/999999` 404:** "Couldn't open this search" with the way home.
- No page errors in any of them.

The sweep also turned up a real race. The runner marks a preview `completed` before the worker stores the sample on the run. The UI stopped polling at `completed` and could say "the sample found nothing". It now polls until `preview` is present (giving up 30 s after `finished_at`). The test passed three times in a row under load after the fix. A truncated option on a phone ("Let Pip work it out from the descrip…") was shortened.

## Screenshots

`docs/ui-2/` (the demo lead type: fictional data):
- `desktop-1280-light-start.png`: the Start page.
- `desktop-1280-light-where-form.png`: Where.
- `desktop-1280-dark-what-form.png`: What, night.
- `desktop-1280-dark-ai-form.png`: AI, night.
- `desktop-1280-light-basics-config.png`: Config mode.
- `phone-360-light-start.png`: the Start page on a phone.
- `phone-360-dark-time-form.png`: Time on a phone, night.

These are full-page captures, which leaves two artefacts:
- the sticky rail is cut at the window height (on screen it scrolls);
- CodeMirror only draws the lines in view.

## What changed

### Backend (commit `0fb1a0b`)
- **Errors land on their lines.** Lead-type validation errors carry their full location (`config/schema.py`, `_validate_lead_types`). Every lead type's errors are collected and raised once, with `loc` `("lead_types", key, …field)`. Before, the first failing lead type hid the rest and the path stopped at `lead_types`, so the editor could not mark the line.
- **AI features list.** `GET /ai/providers` gains `features`: `{name, description, when: run|setup}` from `ai/catalog.py`, so the AI step lists toggles without hard-coding them (`services/ai.features`, `AIFeature` in `api/schemas.py`).
- **The e2e plugin** (`tests/e2e_plugin.py`, loaded with `LEADSCRAPER_PLUGINS`):
  - the `demo_finds` lead type: synthetic units with a real grid descriptor;
  - an offline guard: `socket.getaddrinfo` / `connect` refuse any host but loopback, so nothing the e2e suite starts reaches the internet.
- `tests/test_ui2.py` covers all three.

### Web
- `web/src/new/`:
  - `NewSearch` (Start);
  - `draft.ts` and `DraftContext` (the document, its paths and diffs);
  - `live.ts` (debounced validate, then estimate);
  - `fields.tsx` (hint-driven fields);
  - `steps.tsx`, `WhatStep`, `AiStep`;
  - `ConfigEditor` and `yamlPaths.ts`;
  - `Rail` (with Preview);
  - `Builder`.
- `web/src/routes/RunLanding.tsx` and the `/new/build` and `/runs/$runId` routes. `BriefInput` exports `useTypedPlaceholder` for reuse.
- **e2e:**
  - `serve.sh` loads the plugin, copies the demo preset (`e2e/fixtures/e2e-demo.yaml`) into the scratch data dir's `presets/`, and removes `claude` from `PATH`, so the zero-config AI provider is never called;
  - `welcome.spec.ts` follows the new Start page;
  - `shell.spec.ts` / `specimen.spec.ts` read the inbox count and lead-type count from the data instead of fixed numbers;
  - the shell keyboard test waits for the shell before its first Tab (it was flaky).

### Docs
- `docs/api.md`: `/configs/validate` errors and `loc`, `/ai/providers` `features`.
- `CLAUDE.md`: UI-2 layout, behaviour and the e2e backend.

## Deviations

- **Places are not geocoded in the browser.** The plan says "places (geocoded)". The UI is a pure API client and the API has no geocoding endpoint. The worker already geocodes API-queued configs before a run (`config/geography.py`), so Where takes place names and the run fills in centres and states. A geocode preview would be a backend addition (open issue).
- **The preview sits below the estimate instead of replacing it.** Its corrected estimate is shown beside the first guess, so the two can be compared. The tiles above keep showing the plan for the document as it is now, which is what the user is editing.
- **`aria-current="page"`, not `"step"`, on the active step.** TanStack Router's `Link` forces `"page"` on the active link. Each step is its own URL, so `page` is accurate.
- **The run page is a landing, not UI-3's run page:** status, live map and workbook link only; no pause or cancel controls.

## Decisions taken

1. **The draft is one document in `sessionStorage`** (`fieldbook.draft.v1`), with grid selections kept beside it as run `options`. It survives a reload and a trip to Start, never goes into the URL, and dies with the tab.
2. **Validate, then estimate.** Both are debounced 300 ms, and `/estimate` only runs on a valid document, so the rail never plans a config the API would refuse. The rail dims stale numbers while problems are listed.
3. **The server is the only validator.** The editor maps the API's `loc` to the text (`yamlPaths.ts`, via the `yaml` parser's ranges) and marks only YAML syntax itself. No schema validation runs in the browser, so the two can never disagree.
4. **The planner's suggestions are a client-side diff** of `/ai/plan`'s revised config against the draft, one change per path, each accepted or rejected with `setPath`. The API returns a whole config and change notes, not patches. Diffing two API documents computes nothing the API owns.
5. **local_business sources: switching one off writes them all.** Once `lead_types.local_business.sources` is set it is the whole list, so the first switch-off writes every applicable source at its catalog defaults before turning that one off. Other lead types use per-source `enabled`.
6. **Saving on Run:**
   - an existing saved config gets a new version (unchanged = no new version, as the API decides);
   - otherwise `POST /configs`;
   - a 409 on the name adds a version to the config of that name instead of failing.

   The run is queued by version id (`saved_config_id` is the version's id).
7. **Recent searches** are opened by fetching the run (`GET /runs/{id}`), because the list's summaries carry no config. A run whose snapshot is not a run config says so instead of opening.
8. **e2e safety:** a synthetic plugin lead type plus a socket guard, not mocked HTTP, so the e2e runs exercise the real worker, scheduler, store and workbook.
9. **No AI in e2e:** `claude` is stripped from `PATH`, and the describe path is tested through its no-AI fallback (an offering). The AI path is the same request.
10. **CodeMirror 6** with `@codemirror/lang-yaml`, `lint`, `autocomplete` and `@lezer/highlight`, at their latest releases, themed only with `--fb-*` tokens. It loads lazily in Config mode, which takes the builder chunk from 539 kB to 155 kB (46 kB gzipped).
11. **Skeletons hold the room of async lists** (lead types, AI helpers), and the builder's loading state is a screen tall. This is the layout-shift fix.
12. **The country picker uses `Intl.DisplayNames`** over ISO codes minus retired ones. It is copy, not data: the API validates the code.
13. **The preview uses the API's default length** (120 s), sent explicitly because the generated client types defaulted fields as required.

## Open issues

- **Backend race:** `GET /runs/{id}` reports a preview `completed` a moment before `preview` is stored (`engine/worker._execute_preview` writes stats after the runner's final status). The UI waits for it. Storing the preview before the final status would remove the gap for every client.
- **No geocode preview on Where.** Places are checked at run time, not as you type (see Deviations).
- **Builder components are covered by e2e only.** Unit tests cover the pure parts (draft paths, planner diff, version diff, YAML error placement, diagnostics).
- **The Config editor's completion and hover** follow indentation, so a flow-style mapping (`{a: 1}`) gets no field help inside it. Validation and error marks still work there.
- **The ConfigEditor chunk is 384 kB** (126 kB gzipped), loaded only in Config mode.
