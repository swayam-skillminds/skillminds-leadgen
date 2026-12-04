# HTTP API

The API is what a future UI (and any script) uses. It is a thin layer over
`leadscraper/services/`, the same core the CLI and the worker use. The
API process never scrapes: it reads and writes the database, and a worker
executes the runs it queues.

```bash
python -m leadscraper api                  # http://127.0.0.1:8000/api/v1/docs
python -m leadscraper worker               # in another terminal: executes queued runs
python -m leadscraper api --openapi docs/openapi.json   # the committed OpenAPI document (UI client)
docker compose up -d                       # both, on a server (docs/deploy.md)
```

- Interactive docs: `/api/v1/docs` (Swagger UI) and `/api/v1/redoc`.
- The OpenAPI document: `/api/v1/openapi.json`, committed as `docs/openapi.json` (the web UI's
  client is generated from it; `tests/test_ui0.py` fails when it is stale). Every endpoint has a
  summary, a tag, typed request and response models and an example; `tests/test_api.py` enforces it.
- The web UI (UI-0; built from `web/` since UI-1, shipped inside the package and the Docker
  image): `GET /` serves the built single-page app (`LEADSCRAPER_WEB_DIR`, else the
  package's `webui/`), and any other path without a file extension gets its `index.html`, so a
  deep link (`/runs/42`) opens the app there. Files under `assets/` are cached for a year. Since R-1 the build writes Brotli and gzip copies beside each asset (`app.js.br`, `app.js.gz`) and a browser that accepts one gets it with `Content-Encoding` and `Vary: Accept-Encoding` (precompressed files rather than a compression middleware, which would buffer the SSE run stream). Paths
  under `/api/` keep their own routes (an unknown one is a JSON 404), as do `/health` and
  `/api/v1/docs`. Without a built UI, `/` redirects to the docs.

## Conventions

| | |
|---|---|
| Prefix | Everything is under `/api/v1`. `/health` (unprefixed) is an alias for container health checks. |
| Auth | **None yet** (A.2.2). Every route resolves its workspace through one dependency, `api/deps.py: current_workspace`, so login is added in one place. Until then, serve on localhost or a private network (`docs/deploy.md`). |
| Errors | JSON `{"detail": str, "errors": [...]}`. **404** not found, **409** conflicts with the current state (a duplicate name, pausing a cancelled run), **422** invalid input; a run config that fails the schema lists the schema's errors (`loc`, `msg`, `type`). |
| Lists | Paged: `limit` (1–500, default 50) and `offset`. Responses are `{"items", "total", "limit", "offset"}`. |
| Sorting | `sort=-score,name`: comma-separated fields, with `-` for descending. Each list names its sortable fields in its summary, and any other field is a 422. |
| Times | ISO 8601, UTC. |
| CORS | Off unless `LEADSCRAPER_CORS_ORIGINS=https://ui.example,…` is set. |
| Browser guards | With no login, `Host` must be in `LEADSCRAPER_ALLOWED_HOSTS` (default localhost names; `*` = any), and a write (POST/PATCH/DELETE) carrying a foreign `Origin` is refused (403). Uploads are capped at `LEADSCRAPER_MAX_UPLOAD_MB` (200). |
| Secrets | Never returned: webhook URLs are masked (`https://hooks.slack.com/***`, also inside a target's `last_error` and a test result), an SMTP password is a secret *name* plus a `secret_configured` flag, keys are write-only (`/secrets`), and config exports and bundles drop secret-looking keys. |

## Endpoints

### System and catalog

| | | |
|---|---|---|
| `GET` | `/health` | Database, Chromium, disk, configured keys (booleans only; the source keys are derived from the catalog's `key{}`), worker heartbeat. `ok` / `degraded` / `down` (503 only when the database is unreachable). |
| `GET` | `/schema/run-config?country=&verticals=` | The run-config JSON Schema; `ui` hints per field path (label, help, widget, default, enum, required, wizard step, advanced, **`hidden`**); a minimal `example`; `applicability` (which lead types and sources run in that country, and why not); the `events` schema. Every lead-type field has help text (UI-0); `targets_file` is `hidden` (a path on the worker's disk: CLI only). |
| `GET` | `/catalog/lead-types?country=` | Each lead type: description, where it applies, signal specs, Records columns, config schema, its territory-grid descriptor (`grid`) and its form's option lists (`options`), both below. |
| `GET` | `/catalog/sources?country=&verticals=&kind=&applicable=&health_days=` | Each source: pack, applicability and reason, scope, `fills`, default settings, endpoint, method, terms note, `review` flag, last live check, and **health** (below). Health rolls up the workspace's last 20 finished runs, or (UI-5) with `health_days=N` (1-365) every run that finished in the last N days: the Sources page asks for 7. Since Phase 6 it also lists the sources a lead type runs itself (`lead_type: hiring` -- the five ATS boards, `hn_whos_hiring`, `careers_pages`, `board_search`; `lead_type: digital_audit` -- `upload`, `site_audit`, `pagespeed`). Phase 7 adds `lead_type: tenders` (`ted`, `find_a_tender`, `contracts_finder`, `sam_gov`, `cppp`, `gem`) and `lead_type: registrations` (`companies_house`, `opencorporates`). A source that needs an API key has `key: {secret_name, configured, register_url}` (never the key); while none is configured and it has no history, `health.status` is `key_not_configured`. |
| `GET` | `/presets` | Shipped presets and the user's own (imported through bundles). |

**Grid descriptor** (`grid`, UI-0; typed as `GridDescriptor` / `GridAxisOut` since UI-1): how a lead type's work units lay out on the UI's territory grid, so the UI never hard-codes a layout.
- `axes`: 2 (`rows` × `columns`: local_business areas × categories, registrations places × registers, funding_news places × sources, tech_stack places × technologies) or 1 (`rows` is null; a single row of `columns` cells: tenders portals, hiring boards plus Hacker News, app_store keywords, digital_audit and decision_makers lists/sources).
- Each axis: `label`; `fields`, the `WorkUnit` fields that place a unit on it, the first non-empty one wins (`area`, `category`, `source`, as in `units[]` and `/runs/{id}/units`); `margin`, the label for units with none of them (`"Whole {place}"`: run-wide units, `{place}` = the run's first place; `"All categories"`: area-wide units), or null; `option`, the run option a selection of whole rows or columns maps to (`areas` / `categories`, local_business only), or null when read-only.
- `switcher`: the unit field the source chips filter by (null when the cells are sources already); `post_band`: the label of the post-discovery progress band (fed by `post_progress` events), or null; `post_only`: the lead type only assesses organisations others found (digital_audit, decision_makers).

**Option lists** (`options`, UI-0): `tech_stack` and `digital_audit`: `technologies` (name, category, `outdated_below`, `outdated`, `eol`, `verified`, `footprints`) from `sources/web/fingerprints.yaml`; `hiring`: `ats_kinds` and `role_families` (`{value, label}`); `tenders`: `code_presets` (`{key, label, cpv, naics, codes}`: CPV for the EU and UK portals, NAICS for SAM.gov); `registrations`: `sic_divisions` (`{code, label}`).

**Keys** in `/catalog/sources`: `key: {secret_name, configured, register_url, required}` for every source that uses one: SAM.gov, Companies House, OpenCorporates, and (UI-0) PageSpeed and GitHub, which are `required: false` (they run without one, slower or rate-limited, so they are never `key_not_configured`). Each source's `review` flag and `terms` note are the A.2.4 review state (`docs/sources.md`); `justdial` and `linkedin_serp` are flagged since UI-0 (final audit H2). A search the engines refused is recorded as `blocked`, not `no_results` (`google_search`, `facebook`, `linkedin_serp`, `board_search`, `footprints`), so health counts it as a block.

**Source health** rolls up the workspace's last 20 finished runs: units, productive / empty / failed units, failures by reason, blocks (`blocked`, `login_wall`, …), and success / failure / block rates. The status is:
- `likely_broken`: in each of the source's last three runs it found nothing and recorded a "nothing parsed" reason (`no_listings`, `no_results`, …);
- `degraded`: a block or failure rate of 30 % or more;
- `ok`;
- `unknown`: no data yet.

### Estimate and preview

| | | |
|---|---|---|
| `POST` | `/estimate` | `{config \| saved_config_id [+version], options}`: units per lead type and source, p50/p90, what fits a time budget, AI cost, and (UI-0) the per-unit plan `units[]` below. A dry run: it makes no requests, needs no worker and leaves nothing behind. |
| `POST` | `/preview` | Queues a ~2-minute sample run into a scratch project `<project> (preview)`, quick depth. It samples **every** enabled lead type (UI-0): local_business one area × one category × its top sources; every other lead type its first unit in plan order (one portal, one board, one place: the run's `request.unit_caps`); an uploaded list its first five rows. **202** with the queued run. A preview **jumps the queue**: if the worker is executing a run, that run finishes its in-flight units, goes back to `queued` with its checkpoint (its `run_state` event says so), the preview runs, and the run resumes right after; one run is active at a time. When the preview is done, `GET /runs/{id}` carries `preview`: `sample` (Records-model rows, every lead type: the `GET /runs/{id}/records` item without `values`), `lead_types`, the legacy `records` (local_business rows, as the CLI prints them), and the full-run estimate calibrated by what the preview saw. |

**The per-unit plan** (`units[]`, UI-0), in plan order: `key`, `lead_type`, `source`, `area`, `category` (the grid's axis values), `scope` (run / locality / combo), `stage` (it starts after every unit of a lower stage), `order` (its place in the schedule: priority order under a budget), `expected_seconds`, `expected_new`, `basis` (learned / source / prior), `fits` (it runs), `skipped_reason` and `skip_class` (`budget`: it does not fit the time budget; `key`: its API key isn't configured), `unavailable` (why it can't run at all). Under a budget the estimate simulates the scheduler's own rules: one unit per host, discovery **stages** (a stage-1 unit starts after every stage-0 unit), and the time promised to queued later-stage units that outrank a candidate (audit M7). The run row keeps its estimate without `units` (`GET /runs/{id}/units` has the same per unit).

`options` (run options; all optional): `depth` (quick / balanced / deep), `time_budget_minutes`, `areas`, `categories`, `sources` (`[]` = none), `enrichers` (`[]` = no enrichment), `lead_types`, `force_enrich`, `discovery_workers`.

### Projects and organisations

| | | |
|---|---|---|
| `GET` / `POST` | `/projects` | List (`q`, `sort`) / create (`name`, `description`, `retention_days`). A run creates its project on first use, so creating one first is optional. |
| `GET` / `PATCH` / `DELETE` | `/projects/{id}` | Get with counts / rename, describe, set lead retention / delete with its organisations and history. Refused (409) while a run is active. |
| `GET` | `/projects/{id}/export.{csv\|json\|xlsx}?as_of=` | The whole project, regenerated from the database. |
| `GET` | `/projects/{id}/records` | The project's records exactly as its workbook has them, paged (UI-0): as `GET /runs/{id}/records`, without `scope`, `against` or `change`. |
| `GET` | `/projects/{id}/overview?as_of=` | The project's workbook Overview as data (UI-3), as `GET /runs/{id}/overview` with scope `project`. |
| `GET` | `/organizations` | `project_id` or `run_id` (with `change=new\|updated\|unchanged`), `q` (name), `locality`, `category`, `lead_type`, `has=phone&has=email` (website, socials, address; published contacts only, never an inferred address), `min_score`, `max_score`, `domain`; sort by score, name, locality, category, created_at, updated_at, fit, intent, reach. |
| `GET` | `/organizations/{id}` | The merged record, contacts (with source, `published`/`inferred`, confidence, and for an inferred address the `person` it is for), people (name, title, profile URL, source, the page they were read from, an address published for them, the lead type), signals, evidence (source, URL, fields, run, time), identity keys, and the runs that touched it. |
| `POST` | `/organizations/erase` | A data-subject request: `domain` and/or `phone` (`region` for a number without +code), optional `project_id`, `dry_run`. Deletes every matching organisation, in every project, with everything hanging off it. With `suppress` (the default) the value goes on the **Erasure requests** list, which every export applies, so a later run that finds it again never exports it. A shared host (gmail.com, facebook.com) is refused: it identifies nobody. Failure rows naming the business are removed too. Files written before the request (a project's CSV, `skipped.csv`, failure logs, earlier exports, a Google Sheet) are not rewritten: regenerate them, and the next export or run writes them without it. |

### Saved configs

| | | |
|---|---|---|
| `GET` / `POST` | `/configs` | List (latest versions; `q`, `project`, `sort`) / save a validated document. |
| `POST` | `/configs/validate` | Check a document (the body is the document itself) without saving it: `{valid, document, errors, unapplied}`. Each error has a `loc` (the field's path), `msg` and `type`. Errors inside a lead type's section carry the whole path, `lead_types.<key>.<field>…`, and every lead type's errors are reported at once (UI-2; before, the first failing lead type hid the rest and the path stopped at `lead_types`). The UI's Config editor puts each error on its line from `loc`. Also lists the settings this build does not act on yet. |
| `POST` | `/configs/import`, `/configs/import/file` | YAML or JSON text, or an upload. A legacy `config.yaml` is converted. An existing name gets a new version. |
| `GET` / `PATCH` / `DELETE` | `/configs/{id}` | Latest (or `?version=`) / rename / delete every version. Runs keep their own snapshots. |
| `GET` / `POST` | `/configs/{id}/versions` | Every version / save a new one (an unchanged document is not a new version). |
| `POST` | `/configs/{id}/clone` | A version as a new saved config. |
| `GET` | `/configs/{id}/export?format=yaml\|json&version=` | Download, secrets removed. |

A saved config's `id` is its first version's row id, stable across versions and renames. A run records the exact version it ran (`saved_config_id` is that version's `version_id`).

### Runs and history

| | | |
|---|---|---|
| `POST` | `/runs` | `{config \| saved_config_id [+version], project_id?, options}` → **201**, `queued`. A worker claims it. `runtime.db_url` is refused (422): runs use the application database. |
| `GET` | `/runs` | `project_id`, `status` (repeatable), `kind` (run / preview / import), `saved_config_id`, `sort`, and (UI-5) `finished_after` (ISO 8601: runs that ended after it; Home's "finished since you last looked"). |
| `GET` | `/runs/{id}` | Everything history keeps: the config snapshot and request; status, timings, attempts, active seconds; estimate vs actual (`estimate`, `actual`); units by status; counts per lead type and **per source** (units, done, failed, skipped, found, new, merged, seconds vs expected); failures by reason and source; organisations by action; AI usage; generated files; a preview's sample; and (UI-0) `post_progress`: each lead type's post-discovery progress (`PostProgressOut`), `{lead_type, done, total, status, step}` with status running / done / skipped / failed (the latest `post_progress` event, or what the run recorded when it ended). A resumed run's per-lead-type counts add up every attempt (`lead_types`; before UI-0 they were the last attempt's), and its post-discovery estimate covers what earlier attempts found. |
| `POST` | `/runs/{id}/pause` `/resume` `/cancel` | Graceful: in-flight work finishes, then everything is flushed. Resume re-queues a paused or failed run from its checkpoint. A transition that does not apply is a 409. |
| `POST` | `/runs/{id}/rerun` | A new queued run with the same snapshot and options (body `options` overrides some). |
| `GET` | `/runs/{id}/failures` | Paged, filter by `source` / `reason`. |
| `GET` | `/runs/{id}/units` | The checkpoint: every work unit's status, timings, yield and skip reason. `status`: pending, running, done, failed, skipped or **partial** (cut short: it overran its estimate into time promised to other work, or was abandoned at a stop; what it found is kept and it runs again on resume). A skipped unit has a `skip_class` (UI-0): `budget` (it did not fit the time budget, or the budget ran out), `key` (its API key isn't configured: not run), `stop` (a cancel or stop). |
| `GET` | `/runs/{id}/records?scope=&against=&sort=&change=&lead_type=&q=&has=&min_score=&max_score=&as_of=` | The run's records **exactly as its workbook has them** (UI-0, audit M3): the same `ExportTable` (records, scores, values, order), paged. Each item: `id`, `position` (its workbook row), the short set (`score`, `name`, `category`, `area`, `place`, `phone`, `email`, `website`, `fit` / `intent` / `reach` as the workbook's 0-100 columns, `top_signal` with `expires_at` (the deadline, UTC), `signals`, `lead_types`, `change`, `change_reason`, `suppressed`) and `values` (every workbook column, by key). `change` is what this run did (new / updated / unchanged); **with `against`** (UI-4) it is what changed since that run ended, the verdict `GET /runs/{id}/diff` gives, and `change_reason` says why a known organisation counts as updated (`"new signal: …"`), so the counts, the `change` filter and the diff agree (an organisation the other run had and this one didn't is the diff's `only_in_against`; it is not one of this run's records). The page adds `columns` (the workbook's, in order), `counts` (new / updated / unchanged before filtering), `sorted_by`, `excluded` and `generated_at`. Default order: the workbook's (`position`); `sort` takes position, score, name, category, area, place, fit, intent, reach, change, top_signal_expires (`-` descending, blanks last, ties in workbook order). Scores fade with signal age: pass the page's `generated_at` as `as_of` to an export to get a workbook with exactly these scores. Pages are served from a short-lived cache that any change to the project's data invalidates. |
| `GET` | `/runs/{id}/overview?scope=&against=&as_of=` | The workbook's **Overview tab as data** (UI-3: the run report): built by the same `summarise` from the same cached `ExportTable` as `/records`, so it equals the JSON export's `summary` for the same `as_of`. `run_summary` (the Overview's lines as `{label, value}`, in the workbook's words), `totals` (records, new, updated, unchanged, excluded_by_suppression, left_out_by_filters, avg_score, with_phone / email / website / signal), `breakdowns` (`{title, rows: [{label, records, share, avg_score, with_phone}]}`), `coverage` (`{field, filled, coverage, note}`), `top` (the ten best-scored: rank, id, name, score, where, what_header + what, phone, website, signal), `legend`, and `empty_reasons` (why an empty export is empty; `[]` otherwise). Plus `scope`, `generated_at`, `timezone`, `currency`, `country` (ISO code, for formatting numbers like the workbook) and `sorted_by`. |
| `GET` | `/queue` | The worker's one lane (UI-3): `active` (running / pausing / stopping) and `queued`, the latter in the order the worker takes them (previews first, then oldest first; `db.runs.next_queued`). Both are `RunSummary` lists. A queued `kind: preview` with an active run means the preview is cutting in: the run makes way at its next unit boundary and resumes after it. |
| `GET` | `/runs/{id}/diff?against=&change=` | Each organisation the run touched, as `new` (it did not exist when `against` ended), `updated`, `unchanged` (found again, nothing to add), plus `only_in_against`. `against` defaults to the project's previous finished run. **A new signal on a known organisation counts as `updated` with a `reason`** (UI-0, audit M4: `"new signal: <title>"`, a signal first recorded since `against`; a re-found one is not news), and keeps the organisation in `scope=new` exports, so an only-new schedule delivers fresh buying signals on companies the project already held. |
| `GET` | `/runs/{id}/events` | **Server-Sent Events**, below. |
| `GET` | `/runs/{id}/events/history?after=` | The same events as a JSON list. |
| `GET` | `/runs/{id}/export.{csv\|json\|xlsx}?scope=run\|new\|project&against=&as_of=` | Regenerated from the database at any time; re-exporting never re-scrapes. With `scope=run` and `against` (UI-4), the Change column says what changed since that run ended, as the diff does. The default scope is `run`, or `new` for a scheduled "only new" run (new organisations, and known ones with a new signal). `as_of` scores signals as of that moment (default: now). |
| `POST` | `/runs/{id}/export/google-sheets` | Writes to the run's configured sheet through the service-account flow. 409 with the reason when Sheets is unavailable. |

**Exports** (Phase 4). All three formats render one table through one column model (`export/columns.py`), so a value never differs between them:
- **XLSX** is the deliverable workbook, exactly two tabs. **Records**: one row per organisation; core columns (score, name, lead types, place, locality, published contacts, maps link, address, decision-makers), each lead type's own columns, Fit / Intent / Reach and score reasons, the top signal, provenance (sources, first and last seen, the run's change), the organisation id. **Overview**: run summary, results (totals, new vs updated, breakdowns, top 10), data quality (coverage per field) and the column legend; for an empty export, why it is empty. Its figures are values; a small **Filtered view** (showing, average score, with phone / email / signal) is live `SUBTOTAL` formulas that follow the filter on Records, stored with their unfiltered results so previewers show the right numbers. Phones are text, links clickable (http(s) only), text never a formula. Samples: `docs/samples/`.
- **CSV** has the Records headers and values (dates in the run's local time, formula-looking text quoted with `'`).
- **JSON** has `columns` (key, header, kind, group), `records` (`id`, `values` keyed by column key, `scores` with reasons and per-lead-type contributions, `signals`, `people`, `inferred_contacts`, `change`, `suppressed`) and `summary` (the Overview's numbers).
- Columns the run's `fields.include` leaves out are absent; optional columns (socials, signals, decision-makers, a lead type's columns) appear only when some record has a value.
- Rows follow `output.sort` (default `auto`: score, highest first, grouped by place when the run covers several places).
- Suppression lists attached to the config, plus Erasure requests, apply to all three. `exclude` drops rows; `flag` fills a `Suppressed` column naming the lists. `filters.min_rating` and `filters.must_have` leave organisations out too (the Overview counts them).
- The run's own CSV (`output.csv`, the legacy layout) and its Google Sheet keep the layout the Mumbai and Nashik tabs use.

### Suppression, schedules, notifications

| | | |
|---|---|---|
| `GET` / `POST` | `/suppression-lists` | `{name, mode: exclude\|flag, entries: [{kind?, value}]}`. Attach a list to a config by name in `filters.suppression_lists`. Each list (UI-5) says `kinds` (entries per kind: name, domain, phone), `used_by` (the saved searches whose **latest** version names it, `{id, name}`: what their next run applies) and `applies_everywhere` (true for the workspace's "Erasure requests" list, which every export applies whatever a search names). |
| `GET` / `PATCH` / `DELETE` | `/suppression-lists/{id}` | |
| `GET` / `POST` | `/suppression-lists/{id}/entries` | Matching is by canonical name, registrable domain or E.164 phone. A `kind` left out is guessed from the value. Adding answers `{added, skipped, entries}`; `entries` (UI-4) are the added ones with their ids, so one can be taken back with `DELETE`. Records and exports drop a matching organisation at once (the records cache keys on the lists' entries). |
| `DELETE` | `/suppression-lists/{id}/entries/{entry_id}` | |
| `POST` | `/suppression-lists/{id}/import?dry_run=` | CSV or XLSX upload. Columns headed name / domain / website / phone are read as such; without a header, values are classified one by one. With `dry_run=true` (UI-0) nothing is written: the answer says what would happen: `columns` (detected from the header, `kind` null = not read; `[]` and `by_header: false` for a file without one), `counts` per kind to be added, `duplicates` (already on the list), `unclassified` rows (the first 50: row number, values, why) and `unclassified_count`. |
| `GET` / `POST` | `/schedules` | `{saved_config_id, cron, timezone, only_new, overrides: {depth, time_budget_minutes}}`. Cron has five fields, names and steps, and `@daily`/`@weekly`/`@monthly`; it is read in the IANA timezone. |
| `GET` / `PATCH` / `DELETE` | `/schedules/{id}` | Disabling clears `next_run_at`. Every schedule shows `next_runs` (UI-0): its next three firings, UTC (the cron is read in its `timezone`); `[]` when disabled. |
| `POST` | `/audit/targets` | Phase 6: a CSV or XLSX of businesses or domains (columns name / website / phone / category / place and synonyms; without a header, each cell is a site or a name) → `{targets, read, skipped}`, ready for `lead_types.digital_audit.targets` or (Phase 8) `lead_types.tech_stack.targets`. Nothing is stored or run. CLI: `leadscraper audit targets FILE [--lead-type tech_stack]`. A config sent to the API (or saved) may not use either lead type's `targets_file`: that would read a file on the worker. |
| `POST` | `/schedules/{id}/run` | Queue its run now. |
| `POST` | `/schedules/preview` | UI-5: `{cron, timezone}` → `{cron, timezone, valid, error, next_runs}`: the next three firings (UTC) before anything is saved, or the reason the cron or timezone can't be used (the check `POST /schedules` makes). The UI's plain-language builder writes a cron and shows its dates from here. |
| `GET` / `POST` | `/notifications` | `desktop` (local mode only), `webhook` (`{url}`; Slack/Teams read the `text` field), `email` (`{host, port, security, username, password_secret_name, from, to}`; the secret's name must start with `notify-`). Webhook and SMTP hosts on loopback, link-local or private addresses are refused unless `LEADSCRAPER_ALLOW_PRIVATE_TARGETS=1`. Events: `run_completed`, `run_failed`, `needs_attention` (completed, but a lead type failed, ≥25 % of units failed, or sources were blocked ≥5 times). |
| `GET` / `PATCH` / `DELETE` | `/notifications/{id}` | |
| `POST` | `/notifications/{id}/test` | Sends a test message; `{ok, error}`. |

The worker fires due schedules on every poll. A schedule's run uses the saved config's **latest** version. With `only_new`, the run remembers the schedule's previous run, so its exports default to what is new since then.

### Settings and bundles

| | | |
|---|---|---|
| `GET` / `PATCH` | `/settings` | `retention` (`logs_days`, `events_days`, `seen_urls_days`), `keep_awake`, `robots_txt`, `ai` (providers chain, prices, assist budget -- Phase 5; UI-5: `allow_billed_api` and `run_budget_usd`, defaults for runs whose config leaves `ai.allow_billed_api` / `ai.budget_usd` unset; null = no default), and (UI-6) `setup`: `{finished_at, skipped_at}`, ISO 8601 or null, the first-run setup recorded once per installation (both null on a fresh data directory; the UI offers the setup until one is set; patching them to null offers it again). Also shows `data_dir`, the database (password masked) and `mode`, all read-only: they are process settings (`LEADSCRAPER_DATA_DIR`, `LEADSCRAPER_DB_URL`, `LEADSCRAPER_MODE`). Each project has its own `retention_days`. |
| `POST` | `/settings/purge?dry_run=` | Apply retention now. The worker does it hourly. |
| `GET` | `/bundle/export?include_leads=&include_history=&project_id=` | A zip of saved configs (every version), presets, suppression lists, projects, schedules, settings and (UI-0) candidate sources, optionally with leads and history. **No secrets**, and no notification targets. |
| `POST` | `/bundle/preview?leads=&history=` | UI-5: what importing this bundle would do, **writing nothing** (the same version check, the import's own decisions): `saved_configs` names by outcome (`added`, `new_version`: the latest version changes, `skipped`: identical, `invalid`), `presets` (`added`, `renamed`: a different preset of that name arrives as `-imported`, `skipped`), `suppression_lists` (`{name, exists, entries}`: an existing list has entries merged in), `projects` (`created`, `existing`), `schedules` (`added`, arriving disabled, or `skipped`), `candidate_sources` counts, `organizations` (`{project, mode: verbatim\|merged, rows}`), `runs` (`added`, `skipped`: already imported), `settings_applied` (a workspace with no settings of its own takes the bundle's). |
| `POST` | `/bundle/import` | Upload a bundle. Version-checked: an unknown format version, or a schema revision from a newer installation, is refused before anything is written. Additive and idempotent. Organisations go verbatim into an empty project and are merged through the identity rules into a non-empty one. Schedules arrive disabled. Candidate sources (UI-0) arrive with their decision, by URL (one already here keeps its own), their `discovered_by` re-linked to local configs and projects by name. |

### AI (Phase 5; `docs/ai.md`)

Config assist calls an AI provider synchronously and returns a draft or suggestions; nothing is saved or run. It uses the workspace's providers (`/settings` → `ai.providers`) under `ai.assist_budget_usd` per request, and its usage is recorded with no run.

| | | |
|---|---|---|
| `GET` | `/ai/providers` | Every provider kind and the workspace's own entries: capabilities, worker/judge models, `key_configured` (a boolean -- **never the key**), `key_source` (env / file / keyring), `usable` or the `problem`, `bills_separately`, the chain, and (UI-2) `features`: every AI feature a config can name in `ai.features`, `{name, description, when}` (`run`: it works during a run; `setup`: it helps write a config, like the ICP builder and the planner). |
| `POST` | `/ai/providers/{name}/test` | Connectivity test: one tiny call (`{ok, model, latency_ms, cost_usd, error}`). |
| `GET` | `/ai/offerings` | The Skillminds offerings the ICP builder starts from. |
| `POST` | `/ai/icp` | ICP builder: `{brief, offering?, country?, places?}` → `{config, valid, errors, notes, source: ai\|preset, ai: spend}`. A draft to review and save (`POST /configs`); never run. |
| `POST` | `/ai/plan` | Planner: `{config, roles?}` → suggestions (areas, query synonyms, title variants, lead types) and a revised valid `config`; nothing applied. |
| `POST` | `/ai/source-discovery` | `{country, categories, places?, industry?, saved_config_id?, project_id?}` → candidate sources stored as `proposed`, plus what was rejected and why (excluded by policy, a dedicated source exists, not returned by the web search). Each candidate records `discovered_by` (UI-0): the saved config and/or project it was asked for (`{saved_config_id, config_name, project_id, project}`; `{}` for one added by hand). New candidates put a `candidates_proposed` item in the inbox. |
| `GET` / `POST` | `/ai/candidate-sources` | List (`status`, `country`) / add one yourself (still needs approving). |
| `POST` | `/ai/candidate-sources/{id}/decision` | `{status: approved\|rejected\|proposed}`. Approved candidates are read by the `ai_directory` source in runs whose country (and place / category) match. |
| `DELETE` | `/ai/candidate-sources/{id}` | Delete one. |
| `GET` | `/ai/usage?run_id=&since=` | AI spend from the ledger: totals, by provider, by feature, rows (provider, model, feature, calls, cache hits, failures, tokens, searches, cost). `since` (UI-5, ISO 8601) keeps what was recorded at or after it: the Settings page's "this month". |

`PATCH /settings` takes `ai: {providers, prices, assist_budget_usd, assist_features, allow_billed_api, run_budget_usd}` (keys are referred to by secret name; an entry holding a key is refused). `GET /organizations/{id}` lists AI `attributes` (industry, company-size estimate, summary) with their producer. `POST /estimate` includes `ai`: calls and cost per feature, capped by the budget. `GET /health` → `keys.configured` reports `ai_anthropic_key` / `ai_openai_key` / `ai_gemini_key` as booleans, and (Phase 7) the source keys `companies_house_api_key`, `sam_gov_api_key`, `opencorporates_api_token`, `pagespeed_api_key`. `POST /estimate` (and a run's `estimate`) lists `unavailable` units -- `{unit, lead_type, source, reason}`, e.g. "key not configured: SAM.gov …" -- which the run records `skipped` with that reason (`GET /runs/{id}/units`).

### Keys (UI-0)

| | | |
|---|---|---|
| `GET` | `/secrets` | Every key the installation can use: `name`, `label`, `used_by` (sources by lead type, AI providers, email notification targets), `required` (false: it only helps), `configured`, `source` (env / file / keyring / `env:ANTHROPIC_API_KEY`), `register_url`, `standard_env`, and what a server sets instead: `env_var` (`LEADSCRAPER_SECRET_<NAME>`) and `secret_file` (in `LEADSCRAPER_SECRETS_DIR`, else `/run/secrets`). Plus `mode` (local / server) and `writable`. **Never a value.** |
| `PUT` | `/secrets/{name}` | `{value}` → stored in the OS keychain; the answer is the key's status, never the value. Refused (**409**) in server mode (`LEADSCRAPER_MODE=server`) or where there is no keychain, with the env variable and secret file to set instead. A name must be one `GET /secrets` lists, or match `ai-<site>-…` (a workspace's own AI provider) or `notify-…` (a notification target); anything else is a 422, as is an empty or multi-line value. |
| `DELETE` | `/secrets/{name}` | Removes it from the keychain (local mode only; 404 when it isn't there). A copy in the environment or a secret file stays. |

### Inbox (UI-0)

| | | |
|---|---|---|
| `GET` | `/inbox?unread=&kind=` | Newest first, paged, plus `unread` (every unread item in the workspace: the bell). Items: `id`, `kind`, `title`, `body`, `run_id`, `project_id`, `link` (where it leads: `{run_id, project_id}`, `{setting: "keys", secret, run_id}`, `{page: "sources", tab: "candidates", status}`, `{run_id, schedule_id}`), `created_at`, `read_at`, `read`. Kinds: `run_completed`, `run_failed`, `needs_attention` (the notification rules), `post_skipped` (post-discovery work a run never reached), `key_missing` (a source skipped for a missing key; one unread item per key), `candidates_proposed`, `schedule_fired`. |
| `POST` | `/inbox/{id}/read` | Mark one read. The read state is the workspace's: shared by everyone. |
| `POST` | `/inbox/read-all` | Mark every item read → `{marked, unread}`. |

### Configs (UI-0)

A **list-only** search may leave out `geography.places`: one whose lead types only work through an uploaded list (digital_audit; tech_stack without its `footprints` web search). `geography.country` stays required. Any lead type that searches places (local_business, hiring, funding_news, tenders, registrations, app_store, decision_makers, tech_stack footprints) still needs one, and the error names them.

## Live progress (SSE)

`GET /api/v1/runs/{id}/events` streams the run's typed events (`docs/engine.md`):
- each message is `id: <seq>`, `event: <type>`, then `data: <the event as JSON>`;
- it replays from `after` (or the `Last-Event-ID` header a reconnecting `EventSource` sends), then follows the run live;
- it ends after the run's final `run_state` (completed, failed, cancelled, paused or re-queued: a worker stopping, or a preview cutting in, whose `reason` says so);
- `post_progress` events (UI-0) carry each lead type's post-discovery progress: `lead_type`, `done`, `total` (null until known), `status` (running / done / skipped / failed), `step` ("website enrichment", "site audits"; the reason when skipped); `unit_skipped` carries `skip_class` (budget / key / stop);
- `follow=false` replays and closes; a comment line keeps idle connections alive.

```js
const source = new EventSource("/api/v1/runs/42/events");
source.addEventListener("progress", (e) => render(JSON.parse(e.data)));
source.addEventListener("run_state", (e) => {
  if (["completed", "failed", "cancelled", "paused"].includes(JSON.parse(e.data).status)) source.close();
});
```

```bash
curl -N http://127.0.0.1:8000/api/v1/runs/42/events
```

## A typical session

```bash
API=http://127.0.0.1:8000/api/v1
# 1. What can run in the US? Draft a config from the example.
curl "$API/schema/run-config?country=US"
# 2. Save it, estimate it, preview it.
curl -X POST $API/configs -H 'content-type: application/json' -d @config.json   # {"document": {...}}
curl -X POST $API/estimate -H 'content-type: application/json' -d '{"saved_config_id": 1, "options": {"time_budget_minutes": 30}}'
curl -X POST $API/preview  -H 'content-type: application/json' -d '{"saved_config_id": 1}'
# 3. Run it; follow it; pause or cancel if needed.
curl -X POST $API/runs -H 'content-type: application/json' -d '{"saved_config_id": 1, "options": {"time_budget_minutes": 30}}'
curl -N $API/runs/2/events
# 4. Look at the results; download the workbook.
curl "$API/organizations?run_id=2&has=phone&sort=-score"
curl -o leads.xlsx $API/runs/2/export.xlsx
# 5. Next month: re-run, and take only what is new.
curl -X POST $API/runs/2/rerun
curl -o new.xlsx "$API/runs/3/export.xlsx?scope=new"
```
