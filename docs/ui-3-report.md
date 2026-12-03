# UI-3 report: the run page and its report

Branch `ui-3/run-report`, from `ui-2/new-search` (UI-2 is not merged yet). Plan: `UI-BUILD-PROMPT.md`
Phase UI-3; look and rules: `UI-REDESIGN-PROMPT.md`, which wins where the two differ. Auto mode:
choices are recorded under "Decisions taken".

## Summary

`/runs/{id}` is where a search is watched, steered and, once it ends, received.

- **Numbers on top** (`run/Numbers.tsx`): new finds (an odometer), found (listings seen before
  duplicates merge), time used of the budget (with a bar), time left as p50 "could be up to" p90,
  parts done of total (with a bar), and a "Now" line in the runner's words. All of them come from
  the run row and the `progress` / `activity` events; the browser computes none of them.
- **The map** below: the full-width territory grid with its source chips, live over SSE.
  Reopening a run replays its event history onto its checkpoint, so a reopened run looks as it
  ended (or as it is now), and post-discovery bands follow `post_progress`.
- **Controls without confirmations** (`run/Controls.tsx`):
  - Pause acts at once and offers Undo in a toast.
  - Cancel has a 5-second window (a countdown toast plus an inline "Undo cancel" button that takes focus); the request is only sent when the window closes.
  - Resume ("Try again from here" for a failed run), "Keep going instead" while pausing, and "Run it again" (rerun, then go to the new run).
- **The line** (`run/QueueLane.tsx`, `GET /queue`): one lane, in the worker's order: what runs now, then what waits. It shows "A preview is cutting in…" when a preview is queued behind the run being watched, and the run's own place in line while it waits.
- **Tabs** (`run/Tabs.tsx`, the choice in `?tab=`):
  - Failures: plain-words reasons, filters by reason and source, newest first, paged; refreshed as `failure` events arrive.
  - Parts: every unit, filterable by state and source.
  - Estimate vs actual: expected against taken time per source, plus AI spend.
- **The report** (`run/Report.tsx`) once the run has ended:
  - Downloads on top: the workbook first, then CSV, JSON and "Send to Google Sheets".
  - What didn't finish, by name: parts cut short, skipped parts with their reason class, and post-discovery steps that were skipped or failed.
  - The Overview mirror: totals, new/updated/found again, average score, the ten best (scores coloured like the workbook), coverage, the breakdowns, and the run summary in a disclosure. An empty run says why, using the workbook's own `empty_reasons`.
  - The map as the record.
  - Numbers in the run's country format: an IN run shows `1,23,456`.
  - The celebration only when this page watched the run finish, never on a reload.
- **Backend** (commit `cec0625`): `GET /runs/{id}/overview` and `GET /projects/{id}/overview` are the workbook's Overview as JSON, built from the same `ExportTable` / `summarise` (and cached the same way). `GET /queue` lists active runs, then queued ones in `next_queued` order (previews first).

## Verification

| Check | Result |
| --- | --- |
| Backend suite `python -m pytest tests/ -q` | 1010 passed, 7 skipped, 25 deselected (91 s) |
| `ruff check leadscraper tests tools run.py` | clean |
| New backend tests `tests/test_ui3.py` | 4: overview equals the JSON export's summary; empty run has reasons; 404s; queue order |
| `npm run lint`, `npm run typecheck` | clean |
| Vitest `npm test` | 75 passed (11 files); 7 new in `run/RunPage.test.tsx`, 2 new in `grid/useLiveGrid.test.tsx` |
| `npm run gen:api` | no drift (`docs/openapi.json` and `schema.d.ts` regenerated in `cec0625`) |
| Playwright `npx playwright test` (desktop + phone) | 32 passed, 5 of them new in `e2e/run.spec.ts` |
| axe | clean on the run page live and finished, day and night (e2e), and in jsdom |

The acceptance items, all in `e2e/run.spec.ts` against the real API and worker (demo lead type,
offline):

1. **Run → pause → undo → cancel inside the window → completes → workbook downloads.**
   - Pause, then Undo in the toast: the run pauses (in-flight parts finish), then resumes; "Carrying on" shows and the page follows the new attempt's stream.
   - Cancel, then Enter on the focused "Undo cancel": after 5.5 s no `POST …/cancel` was ever sent, and the run is not stopping or cancelled.
   - It completes: the overview shows 16 records, and the workbook downloads as a real `.xlsx` (zip magic checked).
2. **Reopening a finished run replays correctly.** Every gridcell's accessible name after a reload equals what the page showed when it watched the run end, and so does the totals text. The Parts and Estimate tabs are linkable.
3. A preview queued behind a long run shows "preview, cuts in" in the line. The run makes way, then carries on by itself.

The e2e caught one real bug (fixed in `93c1c73`):
- The page polls `GET /runs/{id}`, and that poll could see `completed` before the SSE stream delivered the last unit events. The page then stopped following, and the last tiles stayed "exploring".
- `useLiveGrid` now reads the event history after its last seq whenever it stops following a stream that hadn't said the run ended. A unit test covers it.

## Measurements

`web/scripts/measure-run.mjs` queues a real 648-unit run (demo lead type: 9 sources × 9 areas
× 8 kinds of business) on the e2e server and samples every animation frame on the run page.
Sampling runs from opening the page until the report shows. Desktop is 1440×900, with motion on.

| CPU | Run | Watched | Frames | p50 | p95 | p99 | Longest | > 33 ms | Switch to report: longest |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1x | 1 | 15.5 s | 811 | 16.7 | 16.7 | 16.8 | 16.8 | 0 | 16.8 |
| 1x | 2 | 14.4 s | 753 | 16.7 | 16.7 | 16.8 | 16.8 | 0 | 16.8 |
| 4x | 1 | 15.3 s | 789 | 16.7 | 16.8 | 33.3 | 50.0 | 3 | 149.9 (2 frames > 33) |
| 4x | 2 | 16.3 s | 832 | 16.7 | 16.8 | 33.4 | 50.1 | 8 | 133.4 (2 frames > 33) |

- **At 1x:** no dropped frames while 648 units stream in, or during the switch to the report.
- **At 4x throttling** (a mid-range laptop): 3 to 8 of roughly 800 frames run over 33 ms during the stream, none longer than 50 ms. The one-off switch to the report (the Overview, downloads and celebration mount at once) costs one or two long frames of 130 to 150 ms.
- **For comparison,** `scripts/measure-grid.mjs` (the specimen's 1,296 events replayed in 2 s, a far denser burst than a real run) measured:
  - 1x: longest 33.4 ms, 0 over 33 ms;
  - 4x: p95 50 ms, longest 83 ms, 38 of 226 over 33 ms.

## Screenshots

`docs/ui-3/`: `run-live-desktop-{light,night}`, `run-live-phone-light`,
`run-report-desktop-{light,night}`, `run-report-phone-night` (fictional demo data).

## What changed

### Backend (`cec0625`)
- `services/records.overview` and the `Overview*` schemas; `services/runs.queue` and `Queue`.
- The export context now carries the run's `country_code`, so the overview can say how to format numbers.
- Routes: `GET /runs/{id}/overview` (`scope`, `against`, `as_of`, like the export), `GET /projects/{id}/overview`, `GET /queue`.
- Docs: `docs/api.md`, `docs/openapi.json`. Tests: `tests/test_ui3.py`.

### Web
- `src/run/`: `RunPage`, `Numbers`, `Controls`, `QueueLane`, `Tabs`, `Report`, `queries`, `words`. It replaces UI-2's `RunLanding`.
- `src/grid/useLiveGrid.ts`:
  - replays the history, then reads the checkpoint, then streams `after=lastSeq`;
  - `streamKey` reconnects a resumed run;
  - catches up from the history when it stops following;
  - keeps progress, activity and failure counts alongside the grid.
- `src/ui/toast.tsx`: React Aria toasts with an action and a countdown bar, mounted in `AppShell`.
- `src/lib/format.ts`: `numberFormatter(country)`, `formatDateTimeIn`, `percent`, `ENDED_STATUSES`.
- `src/lib/score.ts`: the workbook's colour scale for scores.
- `src/routes/router.tsx`: `/runs/$runId?tab=`.
- `e2e/run.spec.ts`, `scripts/measure-run.mjs`.
- Test setup: `findBy*` waits 3 s and tests time out after 15 s, because lazy chunks and axe are slow when every file runs at once.

## Deviations

- **"Pause shows an Undo toast":** Undo can't resume at once. The API refuses resume while a run is `pausing` (in-flight parts are finishing). Undo waits until the run is `paused` (polling every 0.5 s), then resumes. The toast says it is carrying on, and the page follows the new attempt.
- **The run's timezone on hover** (Section A's "times in the run's timezone on hover") isn't done on the run page. The live run row doesn't carry the timezone; the overview does, but only once the run has ended. Times show in the viewer's timezone. `formatDateTimeIn` is ready for when the run row carries it.

## Decisions taken

- **Branch:** branched from `ui-2/new-search`, because the run page replaces UI-2's run landing.
- **New endpoints:** the Overview mirror and the queue are backend endpoints (A.2.1: a number the UI lacks is a backend change). The overview reuses the workbook's own summary, so the page and the workbook can't disagree.
- **Cancel window:** module-level timers, so leaving the page inside the window still cancels; closing the tab inside the window sends nothing. Keyboard and screen-reader users get an inline "Undo cancel" button that takes focus, besides the toast.
- **Toasts:** React Aria's toast queue (a landmark region, focus management) rather than a hand-rolled one.
- **"Found"** is the sum of `per_source.found` (listings seen before duplicates merge). "New finds" is `max(run.new, progress.new)`.
- **ETA** comes from the newest `progress` event (`eta_p50/p90_seconds`, time remaining). Before the first one, the tile shows the run's first estimate for the whole search, labelled as such.
- **Tabs:** the open tab lives in the URL (`replace`, no scroll reset), defaulting to Failures.
- **Paused runs** show the download buttons too: the workbook can be exported at any time.
- **Score colours** use the workbook's scale: red at 10, amber at 40, green at 75; parts at 0, 50 and 100.
- **Number format:** `Intl.NumberFormat("en-<country>")`, the same grouping as the workbook's locale (IN: lakh/crore grouping).
- **"Now" line:** activity events come from post-discovery steps. During discovery the line reads "Getting started", then "Exploring the map, part by part"; the map's activity bar names the parts being searched.
- **Report cards:** the ten best sit in one column; coverage and the breakdowns flow as CSS columns beside them (no row gaps).

## Open issues

- At 4x CPU, the switch from live to the report costs one or two frames of 130 to 150 ms. Deferring the Overview mirror's mount by a frame, or letting the celebration start first, would hide it.
- The run row's `units_done` / `units_total` are only filled when a run ends. A page opened before the first `progress` event shows 0 parts until one arrives; the history replay covers this in practice, since `progress` events are frequent.
- One unexplained Vitest failure in about 35 full runs while hunting the flakes above, not reproduced after the timeout change.
- No run timezone on hover (see Deviations).
