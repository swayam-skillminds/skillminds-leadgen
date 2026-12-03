# UI-5 report: operations and administration

Branch `ui-5/operations`, from `ui-4/projects-records` (UI-1 to UI-4 aren't merged yet). Plan:
`UI-BUILD-PROMPT.md` Section A and Phase UI-5. Look and rules: `UI-REDESIGN-PROMPT.md`, which wins
where the two differ. Auto mode: choices are recorded under "Decisions taken".

## Summary

- **Home's status board** (`home/StatusBoard.tsx`, under "How things stand"):
  - **Running now:** one card per running search from `GET /queue`. Each has its live tile strip (`useLiveGrid`), the % done and the ETA as "p50 to p90" from the run's own estimate.
  - **Finished since you last looked:** searches from `GET /runs?finished_after=` with new / updated counts and a workbook link. "Seen them" moves the mark on (`localStorage` `fieldbook.lastLooked`, a week back when unset).
  - **Needs attention:** unread inbox items of the problem kinds (failed search, key missing, source broken, candidates waiting), each linking to where it's fixed.
  - **Coming up:** the next scheduled searches in their own timezone, in plain words ("Every Monday at 06:30").
- **Inbox:**
  - The bell's panel lists the newest twenty, grouped Today / Earlier.
  - Each item links to its run, the key's field (`/settings/keys?secret=`) or the candidates tab.
  - "Mark all read" keeps focus in the panel. "See everything" opens `/inbox`, the same list over the whole inbox.
- **Schedules** (`schedules/Schedules.tsx`, the project's Schedules tab):
  - A plain-language builder: every day, weekdays, chosen weekdays or a day of the month, at a time, in a timezone.
  - A **Cron** view of the same schedule. A cron the builder can't show (every 15 minutes) stays in the Cron view, said in words where it can be.
  - The next three firings come from `POST /schedules/preview`, in the schedule's own timezone, before saving.
  - "Only new finds" and **Run now**, which goes to the new run.
- **Lists** (`/lists`, `/lists/{id}`, `lists/Lists.tsx`):
  - Each list shows its entries by kind, which saved searches use it, and whether it applies everywhere (Erasure requests).
  - An entries table, filterable by kind and searchable, with remove.
  - **Import:** a CSV / XLSX goes to the API's dry run first. The preview shows the rows, the columns it read and what it will add. Then "Import N entries".
  - **Erasure:** by domain, phone, email or name. "Check first" (dry run) says how many organisations hold it, then one button "Erase N organisations".
- **Sources** (`/sources?tab=`, `sources/Sources.tsx`):
  - Grouped by lead type. Each source shows its countries, its key (set or not, with a link to set it), its 7-day health from `GET /catalog/sources?health_days=7`, and its terms note.
  - **Candidates:** suggested sources (from AI discovery or added by hand), with Waiting / Approved / Rejected, approve and reject.
- **Settings** (`/settings/...`, one URL per section, `settings/Frame.tsx`):
  - **General:** where data lives, keep-awake (off in server mode), robots.txt.
  - **Keys:** write-only. Local mode has a password field and "Save key" into the keychain, then "Set", where it is kept, "Replace" and "Remove from keychain". A value is never shown or read back. Server mode has no field: it gives the exact environment variable and secret file.
  - **AI:** the provider order by drag, with Move up / Move down buttons as the keyboard path; use or stop using each; Test; providers that bill separately (the default, allow, or never); run and assist budgets; this month's spend from `GET /ai/usage?since=`.
  - **Notifications:** targets (desktop in local mode, webhook, email with a `notify-` secret name), which events, on / off, Send test, remove.
  - **Data:** retention for logs, events and seen URLs; purge with "Check first", then "Remove N old items".
  - **Bundles:** export ("Keys are never included"; the saved file's real size), and import with a preview of what will be added and what is already here.
  - **System:** workers with their heartbeats, and health checks as pills.

## Verification

| Check | Result |
| --- | --- |
| Backend suite `python -m pytest tests/ -q` | 1024 passed, 7 skipped, 25 deselected |
| `ruff check leadscraper tests tools run.py` | clean |
| New backend tests `tests/test_ui5.py` | 8, listed below |
| `npm run lint`, `npm run typecheck` | clean |
| Vitest `npm test` | 88 passed (14 files); new: `schedules/cron.test.ts`, `lib/format.test.ts`, the status board in `home/Home.test.tsx` |
| `npm run gen:api` | no drift (regenerated in `02f8641`) |
| `npm run build` | succeeds |
| Playwright `npx playwright test` (desktop + phone) | 43 passed (4.9 min); 7 new in `e2e/operations.spec.ts` |
| axe | clean on Home, the inbox, lists, a list, sources, candidates and every settings section, day and night (e2e), and in each acceptance flow |

The eight backend tests in `tests/test_ui5.py`:
- lists say which searches use them and count their kinds;
- source health over the last seven days;
- runs finished after a moment;
- AI usage since a moment;
- workspace AI defaults fill what a run leaves unset;
- a schedule preview before saving;
- a bundle preview says what an import would do and writes nothing;
- the e2e memory keychain stores keys without touching the real one.

The acceptance items, in `e2e/operations.spec.ts`, run against the real API and worker with the fictional demo lead type:
1. **Schedule create, then run now:** "Every day" at 06:30 in Asia/Kolkata; the preview lists three dates at 06:30; the Cron view reads `30 6 * * *`; the card says "Every day at 06:30" and the zone; Run now opens a run in the same project, which completes.
2. **List import preview, then import:** a three-row CSV previews as 3 rows with its website column, and the list still has 0 entries; "Import" adds them and the table shows the domain.
3. **Erasure dry run, then erase:** a find with its own phone (a unique area name); "Check first" says "1 organisation holds" it and erases nothing; "Erase 1 organisation" removes it.
4. **Keys:** in local mode a key is pasted into a password field and saved into the e2e in-memory keychain. It shows "Set" and "keychain", and the value is never on the page or in `GET /secrets`. On the server-mode API the card shows the env var and secret file, and there's no password field.
5. **Bundle export, then import:** the size is shown; a list deleted after export is listed under "Will be added", is absent before "Import it" and back after.
6. **Candidate approve:** a suggested source shows "Waiting for you", Approve moves it to Approved, and the API agrees.
7. **axe** on twelve operations routes in both themes, with no sideways scroll.

The tests caught real bugs, all fixed in `84ae8be`:
- **Schedule times were blank** wherever they were shown in their own timezone (since UI-3). `formatDateTimeIn` combined `dateStyle` / `timeStyle` with `timeZoneName`, which Intl refuses; the error was caught and gave "". It now uses explicit date parts.
- **Asia/Kolkata wasn't offered:** Chromium lists the legacy `Asia/Calcutta`. Zones are now shown under their current names, and a stored zone always stays choosable.
- **axe `label-content-name-mismatch`:** icon-and-text buttons in the AI chain had labels that didn't contain their visible text.
- **`tsc -b` found type errors** (Lists, Schedules, Notifications) that `tsc --noEmit -p .` had missed, because the root config checks nothing.

## Screenshots

`docs/ui-5/` (fictional demo data):
- `home-desktop-{light,night}`, `home-phone-light`: the status board with a search running;
- `inbox-desktop-light`;
- `lists-desktop-light`, `lists-1-desktop-{light,night}`;
- `sources-desktop-light`, `sources-tab-candidates-desktop-night`;
- `projects-1-tab-schedules-desktop-light`;
- `settings-desktop-light`, `settings-keys-desktop-light`, `settings-keys-phone-night`, `settings-keys-server-desktop-light`;
- `settings-ai-desktop-night`, `settings-notifications-desktop-light`, `settings-data-desktop-light`, `settings-bundles-desktop-night`, `settings-system-desktop-light`.

## What changed

### Backend (`02f8641`)
- **Lists** carry `kinds` (entries per kind), `used_by` (saved searches whose latest version names them) and `applies_everywhere`.
- **`GET /catalog/sources?health_days=N`:** each source's recent units by outcome.
- **`GET /runs?finished_after=`**, **`GET /ai/usage?since=`**.
- **`POST /schedules/preview`:** the next firings of a cron in a timezone, without saving.
- **`POST /bundle/preview`:** what an import would add, keep or skip, writing nothing.
- **Workspace AI defaults:** `ai.allow_billed_api` and `ai.run_budget_usd` fill a run config that leaves them unset (`services/settings.apply_to_config`).
- **e2e:** `tests/e2e_keyring.py` (an in-memory keychain, selected with `PYTHON_KEYRING_BACKEND`), and `serve.sh` starts a second API in server mode on `E2E_PORT+1`.
- Docs: `docs/api.md`, `docs/openapi.json`, `web/src/api/schema.d.ts`.

### Web (`a2f68eb`, `ef7fca7`, `13bfdd4`, `2a083fe`, `84ae8be`, `c667d64`, `4f81d76`)
- `src/ui/kit.tsx`: the shared operations kit (Problem, Skeleton with `aria-busy`, EmptyState, Panel, ModalShell, Toggle, TextInput, SelectField, Pill, SegmentButtons, formatBytes, saveBlob).
- `src/schedules/`: `cron.ts` (plan ↔ cron, words, current zone names) and `Schedules.tsx` (dialog, card, the project tab).
- `src/lists/`: `Lists.tsx`, `search.ts` (URL state).
- `src/sources/`: `Sources.tsx`, `tabs.ts`.
- `src/settings/`: `Frame`, `General`, `Keys`, `AI`, `Notifications`, `Data`, `Bundles`; `src/routes/SystemPage.tsx` sits in the same frame.
- `src/inbox/Inbox.tsx`: `InboxList`, `ItemLink`, `InboxPage`. `src/shell/InboxBell.tsx` uses it.
- `src/home/StatusBoard.tsx`, in `Home.tsx`.
- `src/lib/format.ts`: the `formatDateTimeIn` fix.
- `src/routes/router.tsx`: every operations route, lazy; the "not built yet" placeholders are gone.
- `scripts/screenshots.mjs`: waits for the page's loading skeletons to end instead of network idle (pages keep polling).

## Deviations

- **Schedules live on the project's Schedules tab** (where UI-4 put them), not on a page of their own. Home's "Coming up" lists every schedule and links to its project.
- **An `/inbox` page** was added beside the bell's panel, so items beyond the newest twenty are reachable.
- **Bundle preview is its own endpoint** (`POST /bundle/preview`), not a `dry_run` flag on import: an import takes a multipart file and the preview must never write.
- **The AI order** has drag plus Move up / Move down buttons; drag alone isn't keyboard-operable.

## Decisions taken

- **Branch:** from `ui-4/projects-records`, because the Schedules tab and the inbox build on it.
- **"Finished since you last looked"** is per browser (`localStorage`), a week back when unset, and only moves on with "Seen them", not on visiting Home, so nothing slips by unseen.
- **Needs attention** is the unread inbox items of problem kinds. It invents no second notion of "attention".
- **Keys:** write-only, local-only. The field is a password input and is cleared after saving. "Remove from keychain" shows only when the keychain is where the key lives (an env var or a secret file can't be removed from the UI). In server mode the API's own `note` is hidden, because its markdown-style text reads badly; the UI says the same in plain words.
- **Timezones** are listed under their current IANA names (Asia/Kolkata, not Asia/Calcutta). A schedule stored under a legacy name keeps it and stays selectable.
- **The AI order** is stored as workspace `settings.ai.providers`: existing entries are kept and reordered by name.
- **The bundle's size** is the real downloaded file's, not an estimate.
- **Every destructive action counts first** through the API's own dry run: list import, erasure, purge, bundle import. The button then names the count ("Erase 1 organisation", "Remove 12 old items").
- **e2e isolation:** keys go to an in-memory keychain, never the real one, and server mode is a second API on the next port rather than a restart.
- **Erasure e2e** uses a unique area name. The demo's phone comes from the name, so the erased find is the test's own, even though the Erasure requests list applies everywhere.
- **The bell imports `InboxList` statically.** The Vite build notes that `inbox/Inbox.tsx` is also lazy-loaded by `/inbox` ("INEFFECTIVE_DYNAMIC_IMPORT"); that is expected and harmless.
- **Screenshots** are a curated set: each screen once, with night and phone where they show something different.

## Open issues

- **The server-mode `note`** from `GET /secrets` contains markdown-style underscores. The UI hides it in server mode; the backend text could be tidied.
- **`GridBlock`'s timing test** (median under 50 ms) failed once while Playwright ran in parallel, and passes alone. It measures the machine as much as the code.
- **On Home's running card**, the tile strip's border sits just inside the card's, so it can read as a double border at some widths. Minor.
- **The root `tsc --noEmit -p .`** checks nothing (the root config only references others). `npm run typecheck` (`tsc -b`) is the real check; `CLAUDE.md` says so.
- **Health is counted from units:** a source that wasn't used in seven days shows "Not used this week", not "Working".
