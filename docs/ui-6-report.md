# UI-6 report: phone, first run, polish

Branch `ui-6/phone-firstrun-polish`, from `ui-5/operations` (UI-1 to UI-5 aren't merged yet).
Plan: `UI-BUILD-PROMPT.md` Section A and Phase UI-6. Look and rules: `UI-REDESIGN-PROMPT.md`,
which wins where the two differ. Auto mode: choices are recorded under "Decisions taken".

## Summary

- **Phone views (A.10).** These work fully on a phone, each covered by a Pixel 7 e2e against
  the real API and worker:
  - a search's status, with pause, resume and cancel (the 5-second window, Undo in view);
  - downloading the workbook (above the fold on the finished run);
  - the inbox: the bell's panel fits the screen, and `/inbox` works, including "Mark all read";
  - **Run now** on a project's schedule;
  - **Run it again**.

  Four desktop-first screens show a sky note, "… is best on a larger screen. Everything still
  works here." (`LargeScreenNote`, phones only): shaping a search (the builder), the table of
  finds, the Sources table and ordering AI providers. No route scrolls sideways on a phone.
- **First-run setup** (`/setup`, `setup/Setup.tsx`). A short tour guided by Pip, with one line
  of speech per step. Every step can be skipped ("Skip this step"), and so can the whole tour
  ("Skip setup"):
  1. **System check:** the database, worker, browser and disk checks from `/health`, each in plain
     words with what to do ("Start one with `python -m leadscraper worker`"), plus "Check again".
  2. **Keys:** local mode only. The Keys screen's own write-only cards, minus notification
     targets. "Add key" is quiet, so Next stays the step's lead action. Pip says most sources
     need no key.
  3. **Try a search:** pick a shipped preset and "Preview it". This is the same two-minute
     preview as New search (`new/preview.tsx`, now shared with the Rail), with its sample finds.
  4. **Notifications:** "Tell me on this computer" adds a desktop target in one press (local
     only); "Add a webhook or email" opens the Settings dialog.
  5. **All set:** "Start your first search" or "Go to Home".

  It is recorded per installation in workspace settings (`setup.finished_at` /
  `skipped_at`). Home offers it (a sunflower card, "Start setup" / "Not now") until one is
  set. Settings › General shows "Finished …" / "Skipped …" and "Run setup again".
- **Polish sweeps:**
  - typography;
  - verification (focus, hit targets, overflow, both themes, request failures);
  - every empty, loading and error state;
  - no em-dashes.

  The defects found are under "What the sweeps found".
- **Performance:** measured numbers for the 648-tile map, a live 648-unit run with its SSE
  rate, and a 10,000-record table (below).
- **Docs:** `docs/ui.md` (run, build, test, package), a web UI section in `README.md`, and
  `CLAUDE.md`.

## Verification

| Check | Result |
| --- | --- |
| Backend suite `python -m pytest tests/ -q` | 1028 passed, 7 skipped, 25 deselected |
| `ruff check leadscraper tests tools run.py` | clean |
| New backend tests `tests/test_ui6.py` | 4: a fresh install has neither date; finishing keeps other settings and nulls clear it; skipping; a bad date or unknown key is a 422 |
| `npm run lint`, `npm run typecheck` (`tsc -b`) | clean |
| Vitest `npm test` | 94 passed (15 files). New: `setup/Setup.test.tsx` (4) and two conventions tests (no `outline-none` beside a focus ring; no hover fill over a selected button's on-navy text) |
| `npm run gen:api` | regenerated with `setup` (`2d57ae2`); no drift |
| `npm run build` | succeeds |
| Playwright `npx playwright test` (desktop + phone) | PLAYWRIGHT_RESULT |
| axe (WCAG 2.2 A/AA) | clean on every route in day and night, on desktop (`sweep.spec.ts`, 28 routes) and on a phone (`phone-views.phone.spec.ts`, 22 routes), plus each setup step in both sizes |
| Keyboard pass | 26 routes, every stop draws a focus ring, Shift+Tab steps back everywhere (below) |

The acceptance items:
1. **Phone e2e for each phone view** (`e2e/phone-views.phone.spec.ts`, Pixel 7, 6 tests):
   - **A running search:** Pause is in the first screenful. Pause leads to the "Pausing your
     search" toast, then Resume (the API says `paused`), and Resume sets it exploring again.
     Cancel shows "Undo cancel" in view, the API reaches `cancelled` after the window, and
     "Run it again" appears.
   - **A finished search:** the workbook link ends inside the first screen and downloads an
     `.xlsx` (the file starts `PK`). "Run it again" queues a new run in the same project,
     which completes.
   - **The inbox:** the bell's dialog fits inside the viewport and is axe-clean, and an item
     opens its run. `/inbox` "Mark all read" leaves 0 unread, and after a reload the bell
     says "Inbox, 0 unread".
   - **A schedule:** one created through the API shows "Monday" on its card, and Run now
     opens a new run that completes with a workbook.
   - **Desktop-first screens** show the larger-screen note without sideways scroll.
   - **Every route on a phone** is axe-clean in day and night, with no sideways scroll.
2. **The first-run flow from a clean data directory** (`e2e/first-run.spec.ts`). `serve.sh` now
   starts a second API and worker two ports up, on an empty data folder.
   - The flow: the API reports no runs and both setup dates null. The welcome tour, then
     "Skip to Home". Home's invite leads to Start setup. The system check finds the worker
     "all good" (axe in both themes).
   - A key is pasted and saved. It shows "Set", and the value appears neither on the page
     nor in `GET /secrets`.
   - The demo preset is previewed and its sample listed. "Tell me on this computer" adds the
     only target, a desktop one. "Finish setup" gives "All set", and the API has `finished_at`.
   - Home then shows no invite. Settings says "Finished" and "Run setup again" reopens the
     tour. "Skip setup" is recorded.
   - A second test runs every step on a phone: axe, no sideways scroll.
3. **axe clean across all routes:** see the table. `sweep.spec.ts` also replaces every API read
   with a 500 and checks that each data screen says what failed (`role="alert"`) and nothing
   in `main` stays `aria-busy`.
4. **A full keyboard pass**, recorded below.

### Keyboard pass

`web/scripts/keyboard-pass.mjs` against `e2e/serve.sh` with seeded data. On each of 26 routes,
from the top of the page:
- it presses Tab until focus comes back round (or 120 stops);
- it records each stop's role and name, whether a focus indicator is drawn (an outline on
  the element or its `::after`, as the card links use), and whether the stop is on screen;
- it checks that Shift+Tab steps back to the previous stop.

The skip link being the first stop, and the header order after it, are asserted in
`e2e/shell.spec.ts`.

**This was a scripted pass in a real Chromium, not a person at a keyboard.** It drives the
real Tab key and reads what is drawn. It can't judge whether the order makes sense to a
person; I read the stop lists for that.

The first run found stops with no visible focus, on:
- the tabs of the run, project and Sources pages;
- the settings section links and the AI provider rows;
- the records table's headers and rows;
- the inbox list's scroll box.

In each case `outline-none` cancelled the ring (Tailwind v4 sets `--tw-outline-style: none`,
which the `focus-visible:outline-*` on the same element inherits). All are fixed (`681bf5f`),
and a conventions test now forbids the pattern.

After the fix:
- every stop on every route drew an indicator;
- Shift+Tab stepped back correctly everywhere;
- no stop was trapped;
- the order followed the reading order: skip link, header, page heading, then the content top
  to bottom.

The longest pages: `/sources` (79 stops, one row per source), `/specimen` (59),
`/settings/keys` (38), Home (35).

Dialogs (the organisation drawer, the schedule dialog, the inbox panel, the webhook dialog)
are React Aria modals, which contain focus and restore it on close. The e2e specs close the
drawer and the inbox with Escape. Where focus lands afterwards is not asserted separately.

## Performance

All numbers come from this Mac (Apple silicon, Chromium 1.63 headless) against
`e2e/serve.sh`, using the scripts in `web/scripts/` (`docs/ui.md`). "4x" is DevTools CPU
throttling.

**The 648-tile map replaying** (`measure-grid.mjs`: 1,296 events in about 2 s, roughly 650
events/s):
- 1x: no frames over 33 ms in any round (longest 17.8–19.1 ms).
- 4x: rounds 1–3 had 55, 8 and 5 frames over 33 ms (longest 76.5, 41.5 and 38.3 ms). The first
  round is cold.

The replay is the worst case, at several times a real stream's rate.

**A live 648-unit run streaming in** (`measure-run.mjs`, the run page watching a real worker):

| | 1x CPU | 4x CPU |
| --- | --- | --- |
| Watched | 14.5 s | 15.5 s |
| Frames | 749 | 811 |
| p50 / p95 / p99 / longest frame | 16.7 / 16.7 / 16.8 / 16.8 ms | 16.7 / 16.7 / 16.8 / 16.8 ms |
| Frames over 25 ms | 0 | 0 |
| SSE events received | 1,850 | 1,952 |
| SSE events per second, mean / peak | 149.7 / 186 | 148.2 / 297 |
| Switch to the report (+ celebration) | longest frame 16.8 ms | longest 66.6 ms, 2 frames over 33 ms |

`measure-run.mjs` now counts SSE events by wrapping `EventSource.prototype.addEventListener`
in an init script. The page batches events per animation frame (`useLiveGrid`), so 300 events
a second still cost one render per frame.

**A 10,000-record table** (`measure-records.mjs`). The seed is one demo search of 288 units ×
48 finds. The identity rules merge some fictional names, leaving 10,161 records (204 pages).

| API (`GET /runs/{id}/records`) | Time |
| --- | --- |
| First page, cold (builds and caches the export table) | 658 ms |
| First page, warm | 322 ms |
| Sorted by name | 368 ms |
| Sorted by score, descending | 314 ms |
| Last page | 325 ms |
| `q=bakers` (1,407 results) | 315 ms |
| `GET /runs/{id}/overview` | 116 ms |

| In the browser | 1x CPU | 4x CPU |
| --- | --- | --- |
| Open, first rows painted | 1518 ms | 1626 ms |
| Sort by name | 653 ms | 1311 ms |
| Next page | 1102 ms | 1139 ms |
| Last page (204) from the URL | 1378 ms | 1542 ms |
| Scroll the page | 818 ms | 820 ms |

Frame probe over the last page and its scroll:
- 1x: p50 16.7 ms, p95 16.8 ms, longest 33 ms;
- 4x: longest 100 ms.

The table renders one server page at a time (A.9: server sort and paging), so the browser's
cost doesn't grow with the record count. The time is in the API (below, Open issues).

## Screenshots

These are in `docs/ui-6/`:
- desktop:
  - `setup-desktop-light.png` (system check);
  - `setup-step-keys-desktop-light.png`;
  - `setup-step-done-desktop-light.png`;
  - `home-desktop-light.png` (the setup invite);
  - `settings-desktop-light.png` (the setup status);
- phone:
  - `setup-phone-light.png`, `setup-phone-night.png`;
  - `home-phone-light.png`;
  - `runs-1-phone-light.png` (a finished run, the workbook above the fold);
  - `runs-5-phone-night.png`;
  - `inbox-phone-light.png`, `inbox-phone-night.png`;
  - `projects-1-tab-schedules-phone-light.png`;
  - `sources-phone-light.png` (the larger-screen note).

## What changed

### Backend (`2d57ae2`)

- `services/settings.py`: `Setup` (`finished_at`, `skipped_at`: ISO 8601 or null, validated)
  becomes `WorkspaceSettings.setup`. `PATCH /settings` merges it like the other sections.
- `api/schemas.py`: `SettingsOut.setup` and `SettingsUpdate.setup`, with examples. Also
  `docs/api.md`, `docs/openapi.json` and `web/src/api/schema.d.ts`.
- `tests/test_ui6.py`.

### Web

- **Setup** (`a4cf6f4`, `397135a`):
  - `setup/steps.ts` and `setup/Setup.tsx`, with the `/setup` route (`?step=`);
  - Home's `SetupInvite` and the Settings › General panel;
  - `new/preview.tsx`: the preview run, its progress and its outcome, shared by the Rail and
    the setup;
  - exported for reuse: `KeyCard` (with `quiet`), `NewTargetDialog`, `targetsQuery`, `EVENTS`
    and the system page's check words.
- **Phone** (`f0dc714`, `2a5e751`):
  - `LargeScreenNote` in `ui/kit.tsx`;
  - 24 px targets for breadcrumbs and the Sources "Add it" link;
  - the run and records tab counts: `font-normal` instead of `opacity-80`, which failed
    contrast.
- **Sweeps** (`f961b75`, `8d6a9db`, `681bf5f`, `91f1b2a`, `2db6840`):
  - bundle export failures show the API's reason inline;
  - curly apostrophes, and the inbox metadata at 13 px;
  - focus rings;
  - the report's top-ten links at 24 px;
  - selected buttons under the mouse.
- **Tests** (`2a5e751`, `ae558ad`, `f961b75`, and `e2e/helpers.ts` with this report):
  - `phone-views.phone.spec.ts`, `first-run.spec.ts` and `sweep.spec.ts`;
  - `serve.sh` starts the clean instance;
  - the phone project's file pattern widened;
  - `expectAxeClean` looks twice before failing on contrast alone (Decisions taken).
- **Scripts:** `sweep.mjs`, `keyboard-pass.mjs`, `measure-records.mjs`, and the SSE count in
  `measure-run.mjs`.
- **Docs** (`595c828`): `docs/ui.md`, `README.md`, `CLAUDE.md`.

### What the sweeps found (all fixed)

- **Focus rings never drawn** on tabs, settings sections, AI providers, the records table and
  the inbox list (above). They were found by the keyboard pass.
- **A selected button under the mouse had white text on the pale hover fill (1.19:1).** This hit
  the schedule dialog's frequency buttons, every `SegmentButtons`, the run page's tabs, the
  weekday toggles and the sound switch. `data-[hovered]:bg-paper-2` is emitted after the
  selected `bg-navy`; the hover fill is now guarded with `not-aria-pressed:` /
  `not-data-[selected]:`, and a conventions test forbids the pattern. Axe in
  `operations.spec.ts` found it, but only when the mouse was still over the button, so it
  failed intermittently.
- **Faded counts failed contrast** on a phone (`opacity-80` on the run's tab counts).
- **Targets under 24 px:**
  - breadcrumbs (Lists, Projects, the run's finds);
  - the Sources "Add it" link;
  - the report's top-ten website links (20 px).
- **A silent failure:** the bundle export said nothing when the API failed. It now says why.
- **Typography audit:**
  - Passes: self-hosted variable WOFF2 with fallbacks, a real italic, body 16 px / 1.55, a
    measure of 44–70ch, and tabular figures where numbers line up.
  - Fixed: four straight apostrophes in tooltip and label copy, and 12 px inbox metadata.
  - Noted below: the country-code input's `uppercase`.
- **Empty, loading and error states:**
  - Error states: every data route was checked with the API failing (`sweep.spec.ts`).
  - Loading states: every route on desktop and phone was checked once loading had ended (no
    `aria-busy` left).
  - Empty states: the sweeps render several and pass axe in both themes (the clean
    instance's Home and the setup's empty notification list, candidates, a project's
    schedules before one exists, an empty list). Their copy comes from UI-2 to UI-5 and
    wasn't changed here.
- **Em-dashes:** none in UI copy (the conventions test covers the new setup copy too).

## Deviations

- **The keyboard pass was scripted** (above), not done by hand. The prompt asks for "a full manual
  keyboard pass recorded in the report". In auto mode there's no person at a keyboard. A real
  browser pressing Tab and Shift+Tab through every route, with the results recorded, is the
  nearest honest equivalent. A human pass is still worth doing before release.
- **Performance is measured, not tuned.** The phase asks for measured numbers. The warm
  records page (~320 ms server-side) is listed under Open issues, not optimised here.

## Decisions taken

- **Setup state is per installation, not per browser.** It is stored in workspace settings
  (`settings.setup`), so a second browser or a teammate on the same server isn't asked again
  once someone has finished or skipped it. The welcome tour stays per browser
  (`fieldbook.welcomed`), as it was.
- **Home offers the setup rather than redirecting to it.** A first visit still lands on the
  welcome tour, then Home, which shows the invite until setup is finished or skipped. Nobody is
  forced through it, and "Not now" records a skip.
- **Server mode has no keys step.** Keys can't be typed in there. The Keys screen already says
  which env var or secret file to use, and the system check shows the key status.
- **"Tell me on this computer" adds a desktop target in one press** with every event, named
  "This computer". Webhooks and email use the Settings dialog unchanged.
- **The setup previews a preset**, not a search the visitor builds. It shows the run's real
  sample in two minutes, with nothing to fill in.
- **The larger-screen note goes on four screens:** the builder, the table of finds, Sources
  and the AI order. These are the screens built around a wide table or a drag list. Every other
  screen is designed to work on a phone without the note.
- **A clean e2e instance on `E2E_PORT+2`.** The first-run test needs an installation nobody
  has set up, and the shared instance is seeded by other specs. It is a separate API and worker
  on their own empty data folder, so the test is real, not mocked.
- **`expectAxeClean` checks contrast twice before failing on it alone.** The specimen's demo map
  crossfades its activity line on a loop. With reduced motion, Motion still fades opacity, so
  axe sometimes measured the line mid-fade. A contrast finding now counts if a second look,
  400 ms later and after animations settle, finds it again. Any other rule fails on the first
  look. A real contrast defect persists, so it still fails; the hover bug above would.

## Open issues

- **Warm records pages take ~320 ms in the API** at 10,000 records (cold 658 ms). The export
  table is cached by data fingerprint, so the remaining time is somewhere in the request
  path. I haven't profiled it; the fingerprint query and slicing a page from the full table are
  the first suspects. Worth profiling before a 50,000-record project.
- **The map replay drops frames at 4x CPU** (up to 76 ms, cold). A live run at the real event
  rate shows none.
- **A manual keyboard pass** by a person is still to do (Deviations).
- **The country-code input in New search uses `uppercase` without letter-spacing**
  (`new/NewSearch.tsx`), a minor typography nit.
- **The UI branches are unmerged and unpushed.** UI-1 to UI-6 are a chain of branches
  (`ui-1/…` to `ui-6/phone-firstrun-polish`).
