# UI-0 report: backend prerequisites

Date: 2026-10-15 · Branch: `ui-0/backend-prereqs` (from `main` @ `3256545`) · Plan: `UI-BUILD-PROMPT.md`, Section A + Phase UI-0.

## Summary

All nine items of Phase UI-0 are done, each with tests. Every endpoint and field the screens need now exists:

- the API grows from 80 to **88 operations** (`docs/openapi.json`, now committed with a drift test);
- one migration (`0007`) adds the inbox, `signals.first_run_id` and `candidate_sources.discovered_by`;
- `docs/api.md` documents every new route and field.

Nothing in the UI was built (that starts in UI-1).

## Verification

| Check | Result |
|---|---|
| `python -m pytest tests/ -q` (offline; `live` deselected) | **997 passed, 7 skipped, 25 deselected** (before UI-0: 953 passed). The characterisation layer ran against the frozen copies and passed unchanged. |
| `ruff check leadscraper tests tools run.py` | clean |
| `-m postgres` on a throwaway PostgreSQL 16 (Docker on 127.0.0.1, removed afterwards) | **6 passed**, including both real stores migrated into Postgres through `0007` |
| `tests/test_ui0.py`, `test_api.py`, `test_services.py` on that Postgres (`LEADSCRAPER_TEST_ENGINE_DB_URL`) | **63 passed** |
| `tests/test_db.py::test_alembic_migrations_build_exactly_the_models` | passes: `0007` matches the models |
| `docs/openapi.json` vs the running app | equal (`test_the_committed_openapi_document_is_current`) |
| UI unit tests, Playwright e2e, axe | not applicable: there is no `web/` yet (UI-1) |
| CI `wheel` job (new) and `docker` job | written, **not run**: nothing was pushed. The Docker image was not rebuilt locally. |

No live requests were made.

## Items → tests

All tests are in `tests/test_ui0.py` unless another file is named.

### 1. Secrets API

| Requirement | How | Tests |
|---|---|---|
| `GET /secrets`: every known key, used by, configured, where from, register URL, never values | `services/secrets.py` builds the inventory from the catalog's `key{}`, the AI provider kinds plus the workspace's own `ai-…` providers, and email notification targets (`notify-…`) | `test_secrets_inventory_lists_every_known_key_and_never_a_value` |
| `PUT` / `DELETE /secrets/{name}`, write-only, keychain only | `core.secrets.keychain_available()`; answers are the key's status | `test_a_key_is_written_to_the_keychain_and_never_returned` |
| Refused in server mode or without a keychain; the server answer names the env var and secret file | 409 with `LEADSCRAPER_SECRET_<NAME>` and `<secrets dir>/<name>`; each entry also carries `env_var` and `secret_file` | `test_server_mode_refuses_writes_and_says_what_to_set`, `test_no_keychain_refuses_writes` |
| Names validated: known ones, `ai-<site>-…`, `notify-…` | `AI_NAME` and `NOTIFY_NAME` patterns; anything else is a 422 | `test_a_key_is_written_…` |
| PageSpeed and GitHub in the catalog's `key{}` | Both added, marked `required: false` (each source runs without one) | `test_catalog_sources_carry_pagespeed_and_github_keys` |
| `/health` key list from the catalog | Replaces the hard-coded four | `test_health_key_list_comes_from_the_catalog` |

### 2. Inbox

| Requirement | How | Tests |
|---|---|---|
| `inbox_items` table | Migration `0007` | `test_db.py` (migration = models) |
| Fed by: run completed / failed / needs attention; post-discovery skipped; key missing | `inbox.record_run`, after every ordinary run that ends completed or failed. It reuses the notification rules (`notifications.run_events`). There is one unread `key_missing` item per key (`dedup_key`). | `test_a_finished_run_lands_in_the_inbox_…`, `test_inbox_items_from_failures_skips_keys_candidates_and_schedules`, `test_a_unit_without_its_key_is_unavailable_and_skipped_as_key` |
| Fed by: candidates proposed; schedule fired | `services/ai.discover_sources`, `schedules.fire_due` | `test_inbox_items_from_…`, `test_a_firing_schedule_lands_in_the_inbox` |
| `GET /inbox` (paged), `POST /inbox/{id}/read`, `POST /inbox/read-all`; read state shared | `read_at` on the row, so the state belongs to the workspace; `unread` count on every page | `test_a_finished_run_lands_in_the_inbox_and_read_state_is_shared` |

### 3. Queue and preview

| Requirement | How | Tests |
|---|---|---|
| A preview jumps the queue | `db.runs.next_queued` puts previews first | `test_previews_jump_the_queue` |
| The worker pauses the active run at its next unit boundary, runs the preview, then resumes the run; one active run at a time | See below | `test_a_preview_pauses_the_active_run_and_the_run_resumes_after_it` (a real worker, real time) |
| Preview for every lead type (audit M2) | local_business keeps its area × category × top-sources slice. Every other enabled lead type gets its first unit in plan order (`RunRequest.unit_caps`, stored in `request` so a resume keeps it). Uploaded lists are cut to five rows. The result adds `sample` (Records-model rows) and `lead_types`. | `test_a_preview_samples_every_lead_type`; existing `test_engine.py` and `test_api.py` preview tests unchanged |
| `docs/deploy.md` recommends one worker | The "Workers" row explains why: the `RateLimiter` is per process | `test_deploy_docs_recommend_one_worker` |

How the active run makes way for a preview:
- The worker gives each ordinary run a `should_yield` probe. The runner's heartbeat asks it, and if a preview is waiting it raises the new stop request `yield`.
- The run finishes its in-flight units and returns to `queued` with its checkpoint. Its `run_state` reason says why.
- A run back in the queue writes no workbook and sends no notification.

### 4. Estimate and progress

| Requirement | How | Tests |
|---|---|---|
| `/estimate` returns `units[]`: key, lead type, source, axis values, scope, expected seconds, `fits` / `skipped_reason` / `unavailable` | `estimator._unit_row`. Each unit also has `stage`, `order`, `expected_new`, `basis` and `skip_class`. The run row keeps its estimate without `units`. | `test_the_estimate_returns_the_per_unit_plan`, `test_a_unit_without_its_key_is_unavailable_and_skipped_as_key` |
| The estimator honours lead-type stages (audit M7) | `estimator.simulate` follows the scheduler's rules: stage barrier, and the time promised to outranking later-stage units (`scheduler._promised`) | `test_the_estimator_honours_discovery_stages`, `test_the_estimator_keeps_time_promised_to_outranking_later_stages` |
| Structured post-discovery progress: event and run stat | New `post_progress` event (`lead_type, done, total, status, step`) from the runner and from the loops of local_business enrichment, digital_audit, tech_stack, decision_makers and hiring careers pages. `GET /runs/{id}.post_progress` reads it, falling back to `stats.engine.post_progress`. | `test_post_discovery_progress_is_structured` |
| Skip class (`budget` / `key` / `stop`) in units and events; `partial` documented | `scheduler.skip_class`; on `unit_skipped` events, `/runs/{id}/units` and estimate units. `WorkUnit.status` is now an enum that documents `partial`. | `test_skip_classes`, `test_a_unit_without_its_key_…` |
| Resume accounting (live check 3, §7) | `runner.accumulate_stats` sums lead-type stats across attempts (not the plan fields). `estimate(done_new=…)` sizes post-discovery with what earlier attempts found. | `test_resumed_stats_add_up_across_attempts`, `test_post_discovery_is_sized_by_work_already_done_on_resume` |

### 5. Catalog for forms

| Requirement | How | Tests |
|---|---|---|
| Grid-axes descriptor per lead type in `/catalog/lead-types` | `LeadType.grid` (`GridAxes` / `GridAxis` in `leadtypes/base.py`), declared by each lead type. Two-axis: local_business, registrations, funding_news, tech_stack. One-axis: tenders, hiring, app_store, digital_audit, decision_makers. `post_only`: digital_audit and decision_makers. | `test_every_lead_type_has_a_grid_descriptor`, `test_unit_fields_named_by_the_descriptor_exist` |
| Option lists: technologies and thresholds, ATS kinds, CPV/NAICS presets, SIC divisions | `LeadType.form_options()`; `fingerprint.catalog()`; `tenders.config.CODE_PRESETS` | `test_form_option_lists` |
| Help text for every lead-type field; `targets_file` hidden | `schema_hints`: `LEAD_TYPE_HELP` plus generic help for the repeated fields (enabled, delays, sources); the `hidden` hint | `test_every_lead_type_field_has_help_and_targets_file_is_hidden` |
| Each source's terms-review flag and note (audit H2) | Already exposed as `review` and `terms`. `justdial` and `linkedin_serp` are now flagged in `sources/notes.py` and `docs/sources.md`. | `test_sources_expose_their_terms_review_flag` |
| Record SERP blocks as `blocked` (live check 3, §7) | `SerpClient.blocked` / `empty_reason`, used by `google_search`, `facebook`, `linkedin_serp`, `board_search` and `footprints` | `test_a_blocked_serp_is_recorded_as_blocked_not_as_no_results`, `test_blocked_serp_failures_make_source_health_honest` |

### 6. Records and comparison

| Requirement | How | Tests |
|---|---|---|
| Paged, sortable `GET /runs/{id}/records` and a project equivalent, built from the workbook's `ExportTable` (audit M3) | `services/records.py`. Default order is the workbook's (`position`); sorting puts blanks last and keeps ties in workbook order; filters; a short-lived cache keyed on a data fingerprint. `as_of` on records and exports pins signal ages. | `test_records_equal_the_workbook` (names, scores, ids, phones and headers equal the XLSX row for row), `test_records_page_sort_and_filter` |
| Each record: `change`, `top_signal` (with `expires_at`), `lead_types`, the short set | As listed in `docs/api.md`, plus `values` (every workbook column) | same |
| A new signal on a known organisation counts as "updated", with the reason, in the diff, `scope=new` exports and only-new schedules (audit M4) | `signals.first_run_id` (set on insert, kept on refresh), read by `runs.new_signals`, `diff_items` and `build_table(scope="new")` | `test_a_new_signal_on_a_known_organisation_counts_as_updated` |

### 7. Configs and lists

| Requirement | How | Tests |
|---|---|---|
| A list-only run may omit `geography.places`; `country` stays required | `LeadType.needs_places()`: digital_audit never needs places; tech_stack needs them only with footprints on. A `RunConfig` validator names the lead types that need places. Compile and geocoding cope with no places. | `test_digital_audit.py::test_a_list_only_run_needs_no_places` (a real run on the offline web), `test_tech_stack_on_a_list_needs_no_places_but_its_search_does`, `test_the_api_validates_a_list_only_config` |
| Suppression import `dry_run=true`: detected columns, counts per kind, unclassified rows | `suppression.preview_file` | `test_suppression_import_dry_run_says_what_would_happen` |

### 8. Small items

| Requirement | How | Tests |
|---|---|---|
| `ScheduleOut.next_runs` (the next three) | `schedules.upcoming` | `test_schedules_show_their_next_three_firings` |
| Candidate sources gain `discovered_by` and travel in bundles (audit L3) | Recorded from `POST /ai/source-discovery` (`saved_config_id` / `project_id`). Bundles carry `candidate_sources.json` with names only, and import re-links them. | `test_candidate_sources_say_what_discovered_them_and_travel_in_bundles` |
| Webhook URLs masked in API responses (audit L4) | They already were in `config`; now also inside `last_error` and test results, which repeated the secret path | `test_webhook_urls_are_masked_everywhere_the_api_shows_them` |

### 9. Serving

| Requirement | How | Tests |
|---|---|---|
| `GET /` serves the SPA with index fallback; `/api/v1/docs` stays | `api/app._serve_web_ui`. Reads `LEADSCRAPER_WEB_DIR`, else the package's `webui/`. With no build, `/` still redirects to the docs. | `test_the_built_web_ui_is_served_at_the_root_with_client_routes`, `test_without_a_built_ui_the_root_leads_to_the_api_docs` |
| Presets ship as package data (audit M5) | Moved to `leadscraper/presets/` (package data, plus `webui/**`). `presets/<name>.yaml` still resolves. An installed package keeps legacy relative paths in the data folder. New CI `wheel` job. | `test_presets_ship_as_package_data`; the CI job (not yet run) |

## Deviations and decisions, with reasons

1. **Preview pre-emption is at the next unit boundary, through the heartbeat.**
   - The run notices a waiting preview within one heartbeat (5 s).
   - It then finishes its in-flight units: up to the slowest one's length, which is the same rule as pause.
   - Only runs a worker executes yield. A CLI run (`python run.py`) has no queue to give way to.
2. **A preview's slice of non-local_business lead types is their first unit in plan order** (`PREVIEW_UNITS = 1`). The plan's "one portal, one board" is exactly that. Lead types take no preview-specific code, so a new lead type previews without changes.
3. **The preview result keeps the legacy `records`** (the CLI prints them) and adds `sample` in the Records model. The UI should use `sample`.
4. **"New signal" needs `signals.first_run_id`, which only exists from UI-0 on.** Signals recorded before this migration never count as news, because their first run is unknown. The fresh-signal diff relies on it, so no backfill was attempted.
5. **`required: false` for PageSpeed and GitHub keys.** Both sources run without a key, so a missing one is not `key_not_configured` in source health and doesn't raise a `key_missing` inbox item.
6. **List-only scope.** decision_makers still requires places, although it only reads other lead types' organisations. The plan names digital_audit and tech_stack, so this stays conservative.
7. **Records are built in Python from the export table**, not with SQL paging. That is the price of "equal to the workbook": scores combine every lead type's parts at export time (audit M3), so there is nothing to page in SQL. A fingerprint cache (30 s) keeps page turns cheap. Speed on a 10,000-record project hasn't been measured; UI-6 measures it.
8. **Grid margin labels carry a `{place}` template** ("Whole {place}") that the UI fills in. Its meaning ("the run's first place") is documented.
9. **The OpenAPI document is committed as `docs/openapi.json`**, with a drift test. UI-1 generates its client from it.

## Open issues

- **CI not run.** The new `wheel` job, the `docker` job (the Dockerfile no longer copies `presets/`) and the cross-OS matrix run only on push. Nothing was pushed (the push needs the user's token).
- **Post-discovery inner counts** come from local_business enrichment, digital_audit, tech_stack, decision_makers and hiring careers pages. app_store's own-site checks report only start and end (`running` → `done`), with no done/total.
- **SERP fallbacks of the directory sources** (`indiamart`, the India local directories, the events directories) and LinkedIn people search still don't distinguish "blocked" from "nothing found". They record a failure only when the search raises. These paths are opt-in (`serp_fallback`).
- **Webhook URLs are still stored in plain text** in `notification_targets.config`. They are masked everywhere the API shows them and kept out of bundles; encrypting them at rest was not part of this phase.
- **Workspace scoping of `/secrets`.** Keys are machine-wide (keychain, env, files), not per workspace. When login arrives, writing keys should become an admin-only action.
- **Two workers are still possible** (`--scale worker=2`). The docs advise against it, but nothing enforces it. With two, the idle worker takes a preview while the busy one still yields (harmless, but needless).
- Audit items outside UI-0 (H1 evasion, H2 owner decisions, H3 CI flake, H4 live checks, M1 `icp`, M6, M8, L5–L17) are unchanged.
