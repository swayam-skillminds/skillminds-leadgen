# UI-4 report: projects, every find, the organisation drawer

Branch `ui-4/projects-records`, from `ui-3/run-report` (UI-1 to UI-3 aren't merged yet). Plan:
`UI-BUILD-PROMPT.md` Phase UI-4. Look and rules: `UI-REDESIGN-PROMPT.md`, which wins where the two
differ. Auto mode: choices are recorded under "Decisions taken".

## Summary

- **Projects** (`/projects`, `projects/Projects.tsx`): one card per project.
  - Each card shows an accent bar, its finds, its searches and when the last search ran.
  - The whole card is one link (one tab stop).
  - There are loading, empty ("Your first search makes one") and error states.
- **A project** (`/projects/{id}?tab=`) opens on its **overview**.
  - The overview is UI-3's Overview mirror over the whole project, from `GET /projects/{id}/overview`. New / updated pills are hidden, since a project has no "since".
  - The header carries the project export: workbook first, then CSV and JSON.
  - Tabs:
    - **Every find:** the records table over the project.
    - **Search history:** each search with its report and its finds.
    - **Saved searches:** the project's configs, with a YAML download.
    - **Schedules:** the next dates in the schedule's own timezone, and "Run now", which goes to the new run.
- **Every find of a search** (`/runs/{id}/records`, `records/RecordsView.tsx`), linked from the run report ("See every find, and what changed"):
  - **The table** (`records/RecordsTable.tsx`, React Aria Table):
    - Columns: Score on the workbook's colour scale, Name (the row header), Change, Kind of business, Area, Phone, Email, Website, Fit / Intent / Reach, Top signal (with its deadline: "closes 20 Dec 2026"; "closed" once past), and Found by (lead types).
    - Sorting is the server's. With no sort chosen, rows are in the workbook's own order, and the count line says which.
    - Paging is the server's, 50 a page.
    - Filters: search by name, "Only with" phone / email / website, and "Found by" when the search has more than one lead type. Every filter is in the URL.
  - **The comparison** (the Compare panel):
    - The counts are filters: Everything, New, Updated, Found again, and Gone.
    - "Compared with" defaults to the search before and can be changed to any earlier finished search in the project.
    - An updated find says why under its badge, for example "New signal: Open call for suppliers".
    - "Gone" lists what the other search had and this one didn't. Each gone find opens in the drawer too.
  - **"Download the workbook"** asks for the same moment as the table (`as_of` = the page's `generated_at`) and the same `against`. That is what makes the score check exact.
- **The organisation drawer** (`records/OrgDrawer.tsx`) slides over the table from the right.
  - It is linkable: `?org=` is in the URL.
  - ↑ / ↓ step through the finds in the table's order, across page edges. Previous / Next buttons do the same. "3 of 41" is announced politely.
  - Reach comes first:
    - name, score and change;
    - published contacts, each with its source and first-seen date (and its person) inline;
    - website and socials;
    - inferred addresses in a separate dashed box headed "Inferred, unverified", never in the published list;
    - people.
  - Then why it scores what it does (Fit / Intent / Reach plus the workbook's own Score Reasons), and signals (deadlines; expired ones marked "Expired, closed …").
  - Then AI attributes, labelled "(AI)" or "(AI estimate)".
  - Last, the evidence timeline: newest first, with which fields each source gave, linking to the search that found it and to the page.
  - Only three actions:
    - open the source (its website, or its Google Maps listing);
    - **Leave out of exports** (`records/LeaveOut.tsx`);
    - **Download its record** (the organisation's JSON).
- **Leave out of exports** is a dialog.
  - Match the find by its domain, its published phone, or its name.
  - Pick the list: the default is the first list this search uses. With no lists, it starts one called "Do not contact".
  - It says when the chosen list isn't used by this search, so the search's workbook would keep the find.
  - On success a toast offers Undo, which deletes exactly the entry just added. The table and the overview refresh: the find leaves the table, and the count says how many were left out.

## Verification

| Check | Result |
| --- | --- |
| Backend suite `python -m pytest tests/ -q` | 1016 passed, 7 skipped, 25 deselected (106 s) |
| `ruff check leadscraper tests tools run.py` | clean |
| New backend tests `tests/test_ui4.py` | 6, listed below |
| `npm run lint`, `npm run typecheck` | clean |
| Vitest `npm test` | 79 passed (12 files); 4 new in `records/Records.test.tsx` |
| `npm run gen:api` | no drift (`docs/openapi.json` and `schema.d.ts` regenerated in `cbc3647`) |
| Playwright `npx playwright test` (desktop + phone) | 36 passed; 3 new in `e2e/records.spec.ts`, 1 new in `e2e/phone.spec.ts` |
| axe | clean on projects, a project's overview and history, every find, and the drawer, day and night (e2e); also clean in jsdom |

The six backend tests in `tests/test_ui4.py`:
- records compared with a run follow the diff;
- comparing with an older search counts what arrived since it;
- the workbook compared with a run says the same;
- comparing with another project's run is refused (422);
- added entries come back with ids and can be taken back;
- a list the search names takes the record out at once.

The acceptance items, in `e2e/records.spec.ts`, run against the real API and worker. The demo lead type is fictional and offline, and two searches run in one project:

1. **Compare, filter New, open the drawer, step with the arrow keys, leave one out, and the export skips it.**
   - The counts read Everything 6, New 2, Updated 1, Found again 3, Gone 2. "Compared with" names the search before. The updated find shows "New signal: New call for suppliers".
   - New filters the table to 2 (`?change=new`).
   - A row opens the drawer at "1 of 2". ↓ goes to "2 of 2" and the URL changes; ↑ comes back to the same URL.
   - A reload reopens the same find.
   - "Leave out of exports" on the list the search uses shows the "Left out of exports" toast.
   - The search's CSV (`GET /runs/{id}/export.csv`) no longer contains the find but still contains the other new one. The table drops to 1, with "1 left out by suppression lists".
2. **In-app scores equal the workbook's.** The table's 6 rows (name, score) are read in order, then the workbook from "Download the workbook" is parsed with openpyxl (Records tab, Name and Score columns). The two lists must be equal, row for row. The demo lead type now scores every find differently, so the check means something: more than two distinct scores are asserted.
3. **axe** in both themes on projects, the project overview, its search history, every find and the drawer, with no sideways scroll.
4. **Phone:** the table scrolls inside its own box, the drawer fills the screen, Next steps, and axe is clean.

Unit tests (`records/Records.test.tsx`, fictional data, stubbed fetch):
- the counts filter through the URL, and the records request carries `change=new`;
- the Gone list;
- the drawer's reach-first content: inferred apart from published, an expired signal, "(AI)" and "(AI estimate)", no `mailto:` / `tel:` links;
- arrow keys stepping and the URL following;
- Leave out with Undo, which deletes the entry by its id;
- the project list's counts, the overview tab first, and tabs in the URL.

The tests caught three real bugs, all fixed in `bc31540`:
- **Arrow keys did nothing right after a click opened the drawer.** On opening, focus is on the dialog element itself, which sat outside the key handler's wrapper. The handler now wraps the dialog.
- **Night contrast:** change badges, the deadline pill, and the warning and error panels set `text-on-accent` on `-soft` fills. Soft fills are dark at night, so they now use ink.
- **The inbox's list wasn't keyboard-scrollable** once enough searches filled it (axe `scrollable-region-focusable`). This bug dates from UI-1; it only showed up once more searches filled the inbox. The list now takes focus and has a label.

The screenshots caught a fourth problem: Email and Website shrank to a few characters wide, so rows grew very tall. Those columns (and Change) now have minimum widths, and the table scrolls inside its own box.

## Screenshots

`docs/ui-4/` (fictional demo data):
- `projects-desktop-{light,night}`;
- `project-desktop-light`;
- `records-desktop-{light,night}`, `records-phone-light`;
- `drawer-desktop-{light,night}`, `drawer-phone-night`.

## What changed

### Backend (`cbc3647`)
- **Records compared with a run follow the diff.**
  - `GET /runs/{id}/records?against=N`, and the run's export with `against`, now take each record's Change from `services/runs.diff_items`: new / updated / unchanged since N. Before, they took the run's own membership action.
  - A new `change_reason` gives the reason, for example "new signal: …".
  - Without `against`, nothing changes.
  - `scope=new` uses the same comparison.
- **`POST /suppression-lists/{id}/entries` returns the added entries with their ids**, so Undo can delete exactly what it added.
- Docs: `docs/api.md`, `docs/openapi.json`. Tests: `tests/test_ui4.py`.

### Web (`441af99`, `bc31540`, and the column widths)
- `src/projects/Projects.tsx`: `ProjectsList` and `ProjectPage` (tabs in `?tab=`).
- `src/records/`:
  - `RecordsView` (the comparison, filters, pager, gone list, the count line, the workbook link, stepping across pages, prefetching neighbours);
  - `RecordsTable`, `OrgDrawer`, `LeaveOut`;
  - `queries`, `search` (URL validation: sort whitelist, `has` as a list), `words`.
- `src/run/RunRecordsPage.tsx`: `/runs/$runId/records`. The run report links to it.
- `src/ui/ScoreChip.tsx`: the workbook's score chip, shared with the report. A missing score reads "none" to screen readers.
- `src/run/Report.tsx`: `OverviewBody` is exported for the project overview, and the report gains the "every find" link.
- `src/home/Home.tsx`: a whole recent-search card is now its link.
- `src/routes/router.tsx`: the new routes. Search state uses replace-navigation, with no scroll reset and no view transition.
- `src/styles/index.css`: the drawer's slide and the dialog's pop, each with a reduced-motion fade.
- `src/shell/InboxBell.tsx`: a focusable scroll box.
- `tests/e2e_plugin.py` (`8bafcae`): the demo lead type, from each name's hash:
  - gives new finds `.example` websites and emails, open calls for suppliers (some already closed), a named person, and an inferred address;
  - scores fit from the hash and intent from its open calls;
  - adds a fresh call to every find of a `fresh_call: true` unit.

  Re-finds get nothing new, so they stay "found again". Unit and find counts are unchanged, so the UI-2 and UI-3 specs are untouched.

## Deviations

- **Project tabs:** the plan names runs, searches and schedules. The page also has **Every find**, the records table "or the project equivalent", and calls the tabs Search history, Saved searches and Schedules (plain words).
- **"Open source"** has three forms: the find's website, its Google Maps listing, and each evidence row's page in the timeline. A record has no single "source" link.
- **"Export"** in the drawer downloads the organisation's JSON record. Exports of many finds are the workbook / CSV / JSON buttons, already on the page.
- **No comparison on the project's Every find:** comparison is per search. A project has no "since"; each search's own page has it.

## Decisions taken

- **Branch:** branched from `ui-3/run-report`, because the report links to every find and shares the score chip and the Overview mirror.
- **Backend over browser:** the comparison's counts and Change come from the diff on the server (A.2.1), so the table, the counts and the workbook can't disagree.
- **Undo needs ids:** the entries endpoint returns them. Undo deletes only that entry.
- **The drawer is a modal dialog,** not a side panel: focus stays inside and Escape closes it. ↑ / ↓ step the finds (PageUp / PageDown and the wheel still scroll it). Keys are ignored inside text fields, radio groups and dialogs opened over it.
- **Column order:** Change sits right after Name, where it is seen without scrolling. Area shows the area alone; the place is on the drawer. Fit / Intent / Reach use compact chips. Email and Website keep a minimum width; the table scrolls inside its own box.
- **Gone finds have no score.** They aren't in this search's workbook, and the drawer says so instead of showing the organisation's stored score, which isn't the workbook's.
- **No `mailto:` / `tel:` links** anywhere: the tool generates leads and stops short of outreach. Phones and emails are text, selectable.
- **Leave out explains scope:** a list only takes effect for searches that name it under Filters. The dialog defaults to such a list and warns when the chosen one isn't one. Erasure requests aren't offered; erasure is a separate, stronger act (UI-5).
- **URL state:** every filter, the sort, the page, `against` and the open find live in the URL, written with replace-navigation, so back leaves the page instead of undoing a filter.
- **The project overview hides new / updated / found again:** they describe one search, not a project.
- **"Found by" filter:** shown only when the search has more than one lead type, and never on a project, which may mix any.
- **Score check precision:** the table shows one decimal, as the workbook's number format does; the e2e compares those.

## Open issues

- `GET /organizations/{id}` carries the stored `score` / `fit` written at upsert time, which aren't the workbook's (the export rescores with every lead type and the run's weights). The drawer only shows the record's own scores, from the table's page. A future API change could drop the stored score from that response, or label it, to avoid confusion.
- Stepping across a page edge fetches the next page in the background (`fetchQuery`). The unit tests cover stepping within a page only; the e2e searches have one page.
- Leaving a find out on a list the search doesn't use only warns. Adding the list to the search's filters is a config change, which belongs on the New search page.
- The project's Every find shows no Change column, because a project has no comparison (see Deviations).
- On the night theme, the "Found again" badge (`paper-2`) is close to the table's surface. It passes axe because its text carries the meaning, but it reads quieter than New and Updated.
