# Product

<!-- impeccable:product-schema 1 -->

> Written in R-1 (2026-10-17) without an interview: the user asked for a fully autonomous run with
> no questions. Every fact below is taken from `CLAUDE.md`, `UI-BUILD-PROMPT.md`,
> `UI-REDESIGN-PROMPT.md` and the code; nothing was confirmed separately. Correct it here when it drifts.

## Platform

web

## Users

- **Everyday users** (the brief's primary target since R-1): people who want a list of businesses to
  contact and have never heard of a "lead type" or a "work unit". They land, need to understand the
  product in three seconds, start a search and enjoy watching it run.
- **Skillminds staff**, sales and technical, with equal weight: they shape searches in a guided form
  or a full config editor, watch long runs (hours at polite delays) and download the workbook.

## Product Purpose

Fieldbook finds businesses from free public sources (maps, directories, registries, job boards,
tenders, app stores), merges them into one deduplicated record per business, scores them and hands
back a workbook (Overview + Records). Success is a workbook a person can act on, produced honestly
and politely.

## Positioning

Every search is an expedition across a map: the territory grid shows exactly which place and kind
of business has been explored, by which source, and what each part found. No paid data APIs, no
logins scraped, keys stay on the user's machine.

## Operating Context

- Local mode (one person on localhost) and server mode (a shared machine, `docker compose`).
- Runs take minutes to many hours; people check in on them, sometimes from a phone.
- The workbook is the deliverable; in-app results are a check before download.

## Capabilities and Constraints

- The UI is a pure API client (FastAPI `/api/v1`, SSE run events). No scoring, dedup or estimates in
  the browser; a number the UI needs and the API lacks is a backend change.
- Lead types: local businesses, hiring, funding and news, decision-makers, digital audit, tenders,
  new registrations, tech stack, app store.
- No CRM or outreach (no status, notes, "contacted", pipelines). No login screens. Secrets are
  write-only and never displayed.
- English only; numbers and money follow the run's country.

## Brand Commitments

- Name: Fieldbook, kept in one constant (`web/src/brand/name.ts`), pending a trademark check.
- Concept, mascot, palette direction, display face and motion library are pinned by
  `UI-REDESIGN-PROMPT.md` (section 3).
- The workbook is a sibling: the same ink-navy and the same score meaning (low / mid / high).
- Voice: plain English, second person, short sentences, no em-dashes in UI copy.

## Evidence on Hand

- Real: the catalog of lead types and sources, the shipped presets (Mumbai event vendors, Nashik
  venues), the estimate plans, `/health`, the inbox, runs and records from the API.
- None: customer counts, testimonials, logos, benchmarks. Never invent them; demo scenes carry no
  numbers or are labelled "Example".

## Product Principles

1. Clear underneath, fun on top: playfulness never costs clarity, speed or accessibility.
2. Honest numbers: every figure on screen comes from the API.
3. The map is the product: progress is shown as territory explored, not as a spinner.
4. Polite by default: free public sources, slow delays, nothing that looks like spam tooling.

## Accessibility & Inclusion

WCAG 2.2 AA in both themes, keyboard everywhere, visible focus, axe clean, and a
`prefers-reduced-motion` path for every animation. States are glyph + label, never colour alone.
