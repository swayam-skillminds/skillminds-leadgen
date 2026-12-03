# R-1 report: Fieldbook made fun (the playful redesign of the foundation)

Date: 2026-10-17 to 2026-10-18 · Branch: `ui-1b/playful` (from `ui-1/foundation` @ `097a7f9`; nothing pushed or merged) · Plan: `UI-REDESIGN-PROMPT.md` Phase R-1, which wins over `UI-BUILD-PROMPT.md` where they conflict.

## Summary

UI-1 was correct but bland: one navy accent on grey paper, one radius, almost no motion. R-1 rebuilt its look around one idea, **every search is an expedition and the page is the surveyor's notebook**:
- **Look:** a warm graph-paper ground with a composed night theme, ink-navy plus four bright accents, and oversized Bricolage Grotesque headlines.
- **Pip:** the expedition guide, a plover with binoculars in five animated states.
- **The map:** the territory grid re-skinned as the map being explored. Tiles pop, pulse and fill in each lead type's colour, counts roll, and a finished search ends with a stamp.
- **New screens:** a welcome page (the front door), a friendly Home, a New search page that opens each ready-made search's real plan, a playful 404, and `/specimen` as a living style guide.

The hard boundaries hold: every number on screen comes from the API, the demo scenes carry no numbers and say "Example", there is no CRM, axe is clean in both themes, and every animation has a reduced-motion path.

**Watch it:** [docs/ui-1b/demo.webm](ui-1b/demo.webm), 53 s at 1280×720, recorded with `web/scripts/demo.cjs`. It runs: the welcome tour → typing a brief (Pip thinks) → the story's example map exploring itself → tilting stickers → the brief going to New search → a ready-made search's real plan → Home → night → the 648-tile replay ending in the celebration.

## Verification

| Check | Result |
|---|---|
| Backend suite `python -m pytest tests/ -q` | **1002 passed, 7 skipped, 25 deselected**. UI-1 had 1000; 2 are new in `tests/test_ui1b.py` (precompressed assets, `Accept-Encoding` parsing). The characterisation layer ran unchanged. |
| `ruff check leadscraper tests tools run.py` | clean |
| `npm run lint`, `npm run typecheck` | clean |
| `npm test` (Vitest + Testing Library + axe in jsdom) | **55 passed**. UI-1 had 37. New: motion tokens = CSS tokens; token contrast in both themes for every pair, including each accent with ink and its `-deep` shade; the workbook sibling (navy, score meaning); Home's three states; the welcome tour on a first visit; the once-per-run celebration; the odometer; sounds off by default. |
| Playwright e2e against the real API + worker (`npx playwright test`) | **20 passed**, desktop 1440×900 + Pixel 7. They cover axe in day and night on `/welcome`, `/`, `/new`, the 404, `/specimen` and `/settings/system`; the brief → New search → a preset's real plan; the empty brief; the welcome page carrying no numbers; reduced motion (no infinite animation, annotations already drawn, the stamp still shown); motion on (the stamp and "All done"); the 648-tile replay; keyboard selection; and the phone menu. One run flaked once on a focus timing (`shell.spec.ts` keyboard) while another agent was using the CPU. It passes on its own and in the final full run. |
| Reduced motion, on and off | Verified per surface: e2e `reduced motion` and `motion on` blocks, plus a probe sampling `document.getAnimations()` at 0, 300 and 1500 ms on `/welcome` under reduce (nothing running). |
| `ui-verification` probes (below) | 4 findings reproduced, fixed and cleared by re-running the same probes |
| `typography-audit` | 3 findings fixed (below) |
| Vercel `web-design-guidelines` (fetched 2026-10-17) | 6 findings fixed, 1 rule declined with a reason (below) |
| impeccable `detect` | 2 advisories, both kept with reasons (accepted by the finish reviewer) |
| impeccable finish review | `fix` (8 material fixes) → all 8 applied → verdict pass: **ship** |
| `ecc:gan-design` loop | round 1: 3 lines under 8 → fixes → round 2: **every rubric line ≥ 8** (below) |
| Lighthouse 12.8.2, mobile profile, `/welcome` | **Performance 91 / 93 / 93** over three runs, **Accessibility 100**, Best Practices 100, SEO 100. Before the performance work it was 55. |

No live requests to external sites were made.

### The rubric (section 5), scored by an independent GAN evaluator against the live build

| Line | Round 1 | Round 2 |
|---|---|---|
| 1. 3-second test | 8 | **9** |
| 2. Delight | 8 | **8** |
| 3. Alive | 8 | **8** |
| 4. Identity | 8 | **8** |
| 5. Clarity | 7 | **8** |
| 6. Plain language | 6 | **8** |
| 7. Accessible | 8 | **8** |
| 8. Fast | 9 | **9** |
| 9. Honest | 6 | **8** |
| Weighted design score (design 0.35, originality 0.30, craft 0.25, function 0.10) | 7.5 | **7.9** |

Round 1's fixes:
- the brief no longer dead-ends: each ready-made search opens its real plan;
- the CLI text on the preset cards is tucked behind a disclosure;
- the status pill is quieter and names its one problem;
- content is capped at about 1200 px and centred;
- the empty brief gets an inline message;
- the style guide labels its invented data;
- the first paint no longer fades in;
- the story text paints at once;
- the template rhythm is broken: an offset collage, and Pip vouching for the promises.

### Measurements

**The 648-tile map** (`web/scripts/measure-grid.mjs`): the Mumbai preset's real plan from `POST /estimate`, 72 tiles × 9 sources. The style guide replays an invented run of 1,296 events through the real reducer and grid, about 11 events per frame, with every tile animation on, and a rAF probe samples every frame. The run is headless Chromium 153 on an Apple Silicon Mac against the production build, 3 rounds per row.

| CPU | Frame time p50 / p95 | Longest frame | Frames > 25 ms | Frames > 33 ms |
|---|---|---|---|---|
| 1× (this Mac) | 16.7 / 16.7–16.8 ms | 16.8 ms | 0 | **0** |
| 2× throttled (a mid-range laptop stand-in) | 16.7 / 16.7–16.8 ms | 16.8–33.4 ms | 0–1 | **0–1** (one round) |
| 4× throttled (low-end) | 16.7 / 33.4 ms | 33.4–50 ms | 48–56 | 7–20 of about 232 |
| UI-1 at 4×, same script (baseline) | 16.7 / 16.7–16.8 ms | 33.4 ms | 1–8 | 1 |

At 1× and 2× the map keeps 60 fps. At 4× R-1 drops frames where UI-1 barely did, so the live map's motion costs something on slow machines. The replay is a stress case: about 650 events a second, where a real run sends an event every few seconds. Profiling found and removed four costs:
- colour transitions on tiles (main-thread paint);
- Pip re-rendering on every event batch, plus its JS-driven bob;
- the activity ticker swapping its line every frame;
- unbounded tile pops (now at most six per frame).

What remains is open (below).

**Layout shift and LCP** (`ui-verification` web-vitals probe, production build, motion on): `/welcome` CLS 0.0007, LCP 136 ms (the h1). `/` CLS 0.0003, LCP 108 ms. That is down from 0.023 before Home reserved its section's height.

**Lighthouse, mobile profile, `/welcome`:**

| Step | Performance | FCP | LCP | TBT |
|---|---|---|---|---|
| First R-1 build | 55 | 5.3 s | 6.3 s | 200 ms |
| + precompressed assets (Brotli: the 675 kB main chunk travels as 183 kB) | 85 | 2.5 s | 3.4 s | 190 ms |
| + display-font preload, route chunks | 90–91 | 2.2 s | 2.9 s | 100–170 ms |
| + lead-face preload, meta description (final) | **91–93** | 2.0–2.1 s | 3.0 s | 50–130 ms |

## Screenshots

Every surface the prompt lists, desktop 1440×900 and Pixel 7, day and night, captured with reduced motion so entrance motion is settled (`web/scripts/report-shots.mjs`). All files are in [docs/ui-1b/](ui-1b/).

| Surface | Desktop day | Desktop night | Phone day | Phone night |
|---|---|---|---|---|
| Welcome (first viewport) | [png](ui-1b/welcome-desktop-day.png) | [png](ui-1b/welcome-desktop-night.png) | [png](ui-1b/welcome-phone-day.png) | [png](ui-1b/welcome-phone-night.png) |
| Welcome (whole page) | [png](ui-1b/welcome-full-desktop-day.png) | [png](ui-1b/welcome-full-desktop-night.png) | | |
| Home (no searches yet) | [png](ui-1b/home-desktop-day.png) | [png](ui-1b/home-desktop-night.png) | [png](ui-1b/home-phone-day.png) | [png](ui-1b/home-phone-night.png) |
| Shell (header) | [png](ui-1b/shell-desktop-day.png) | [png](ui-1b/shell-desktop-night.png) | [png](ui-1b/shell-phone-day.png) | [png](ui-1b/shell-phone-night.png) |
| New search + a preset's real plan | [png](ui-1b/new-search-plan-desktop-day.png) | [png](ui-1b/new-search-plan-desktop-night.png) | [png](ui-1b/new-search-plan-phone-day.png) | [png](ui-1b/new-search-plan-phone-night.png) |
| The grid: 648 tiles after a replay, with the stamp | [png](ui-1b/grid-648-desktop-day.png) | [png](ui-1b/grid-648-desktop-night.png) | [png](ui-1b/grid-648-phone-day.png) | [png](ui-1b/grid-648-phone-night.png) |
| Style guide | [png](ui-1b/style-guide-desktop-day.png) | [png](ui-1b/style-guide-desktop-night.png) | [png](ui-1b/style-guide-phone-day.png) | [png](ui-1b/style-guide-phone-night.png) |
| 404 | [png](ui-1b/404-desktop-day.png) | [png](ui-1b/404-desktop-night.png) | [png](ui-1b/404-phone-day.png) | [png](ui-1b/404-phone-night.png) |

UI-1 before the redesign: [docs/ui-1b/before/](ui-1b/before/).

![The welcome page, desktop, day](ui-1b/welcome-desktop-day.png)

![The 648-tile map after a replay, night](ui-1b/grid-648-desktop-night.png)

## What changed

### 1. Audit and direction

- **Audit:** `taste-skill:redesign-existing-projects` and `agent-skills:ui-design` (Audit mode) listed ten reasons UI-1 read as bland. Among them: one accent, one radius, no display voice, a dead-end Home, engineer copy, an anonymous mark, and no route error boundary.
- **Direction:** recorded in [docs/ui-design-direction.md](ui-design-direction.md): concept, palette tables, type, shape, motion tokens, Pip's sheet, illustration rules, voice with microcopy examples, and what was borrowed from each Eleken reference.
- **impeccable records:** `PRODUCT.md`, with every fact marked as inferred (no interview: the run is autonomous); the surface brief with the direction contract (`.impeccable/surfaces/web-src.md`); and `DESIGN.md` with `.impeccable/design.json`, written from the built world by impeccable's documenter.

### 2. Tokens and theme (`web/src/styles/index.css`)

- **Palette:** a warm notebook ground (`#fbf6ec`) and ink (`#1a2238`), with navy `#1f3864` as the **one interaction colour**: the workbook's own navy, kept as its sibling. The four accents (tangerine, mint, sky, sunflower) each come in fill, `-soft` and `-deep` shades.
- **Night expedition:** a deep ink-blue sky, a periwinkle `#a9c1ff` interaction colour, and brighter accents with a soft offset glow.
- **Scores:** the low/mid/high meaning is kept, in tints from the new palette.
- **Shape:** radii from 6 px (tiles) to 32 px (bubbles); shadows tinted from ink with offset and blur; `graph-paper`, `sticker`, `hatch` and `press` utilities.
- **Type:** Bricolage Grotesque (variable, opsz + wght) for display, Atkinson Hyperlegible Next + Mono for reading and figures.
- **Motion tokens** in CSS and in `motion/tokens.ts`; a test keeps them equal.
- **The conventions test** now checks:
  - every colour token exists in both themes;
  - AA contrast for each pair in both themes: text on paper, paper-2 and surface; navy; control borders; scores; ink on every accent; each `-deep` on paper and on its soft tint;
  - the workbook sibling;
  - the existing rules: tokens only, one product name, no em-dashes.

### 3. Brand (`web/src/brand/`)

- **Pip** (`Pip.tsx`): one animated SVG in five states.
  - idle: blinks on mount, tilts its head on hover;
  - thinking: a thought bubble of dots;
  - exploring: binoculars up, a bob;
  - celebrating: wings up, a hop, sparkles;
  - oops: worried brows, a sweat drop, a shake.

  Loops run only in view and never under reduced motion. Pip is decorative unless labelled, and memoised.
- **The mark:** the 3×3 survey grid as a sticker, with the expedition's route in the four accents. The wordmark is in Bricolage 800. A light/dark favicon.
- **`PipFace`:** the status mood (ok, attention, down, checking), told apart by shape.
- **Annotations:** a circle and an underline that draw themselves in, and a dotted, hand-drawn route (`Annotate.tsx`).
- **Sticker illustrations:** one per lead type, and the workbook drawing, which shows the real Records columns with fictional, unnumbered rows (`Illustrations.tsx`).

### 4. Motion system (`web/src/motion/`)

- **Tokens:** durations 80 / 160 / 280 / 400 / 700 ms; enter, move and exit easings; four springs (press, snappy, gentle, bouncy); a stagger capped at 300 ms in all.
- **Reduced motion:** `MotionConfig reducedMotion="user"` covers Motion. A CSS block keeps short opacity and colour changes and stops loops, shakes and travel.
- **Celebration:** a stamp and a hand-made confetti burst (no extra library), once per run (`shouldCelebrate`, never on reload). Reduced motion shows the stamp alone.
- **Odometer:** only changed digits roll.
- **Page transitions:** View Transitions through TanStack Router (a short fade and rise, never on the first paint).
- **Sounds:** a two-note chime and a low blip, synthesised with Web Audio. Off by default, unlocked only by the switch's own press.

### 5. The shell (`web/src/shell/`)

- **Navigation:** a navy pill springs from link to link; links have hover fills.
- **The bell:** sunflower, with a popping badge. It wiggles once when the unread count rises, never on load.
- **System status:** Pip's face mirrors health. The pill names its one problem ("Local: worker is off") and stays quiet otherwise. The System page leads with "What to do" and keeps the engine's wording behind "Show".
- **Day/night switch:** Auto, Day and Night with a sliding knob, plus a Sounds toggle.
- **The phone menu** carries the navigation, the status with its label, the theme and sounds.
- **The footer** carries the trust line, the tour, the style guide and the API docs.
- **Error boundary:** a route-level error page (Pip, what failed, Try again, Home).

### 6. The territory grid as the map (`web/src/grid/`)

- **Tiles in each lead type's accent** (`accents.ts`); the block's title always names the lead type, so colour never carries meaning alone.
  - done: a filled tile;
  - running: the soft tint with a pulse that travels in a wave and pauses off-screen;
  - partial: half filled;
  - waiting: plain;
  - failed: a cross that shakes once;
  - skipped: hatched;
  - not run (key missing): a dashed sunflower tile.

  Glyph + label stays the carrier.
- **Pops and shakes** use Web Animations on transform, at most six per frame. A tile changes without a pop when a burst exceeds that.
- **Block header:** new finds as an odometer (real counts only, hidden when there are none) and a racing bar per lead type (`scaleX`).
- **Activity bar:** Pip exploring, and a ticker of what is being searched now, naming real running parts on its own 2.4 s clock.
- **Plain-language states** (waiting, exploring, partly done); the precise term is in the tooltip. The finishing-touches band's bar animates `scaleX`, not width.

### 7. Welcome, Home, New search, 404

- **Welcome** (`/` for a first visit, always at `/welcome`):
  - **hero:** "Find your next **customers**", with the word circled by hand, and Pip on a tile island. A dotted route runs from Pip to the speech-bubble brief input, whose placeholder types example prompts. "Start exploring" sits beside an outlined "Try a ready-made search", and an empty brief is answered in place. Pip thinks while you type.
  - **three beats:** Tell us who; We explore the map (the real `GridBlock` exploring an example map once, inert and labelled "Example"); Get your workbook.
  - **"What Pip can find":** tilting stickers per lead type in an offset collage, listed from the catalog.
  - **"Honest by default"**, with Pip vouching, and a close.
- **Home:**
  - the greeting is the heading ("Good evening, where to next?");
  - one big New search;
  - recent searches from `GET /runs` as cards with a mini map of real progress (done/total parts), new finds and a status glyph;
  - designed skeleton, empty and error states.
- **New search:**
  - the brief is kept and said back;
  - each ready-made search (`GET /presets`, in plain words: places, country name, kinds of business) opens **its real map plan** from `POST /estimate`: parts of the map, about how long, and the grid;
  - the CLI command sits behind a disclosure.
- **404:** Pip lost on the map, with the way home.

### 8. The living style guide (`/specimen`)

- **Palette:** both themes, with live contrast.
- **Type scale:** includes Indian and US grouping, Devanagari and Arabic names, and an odometer.
- **Shape and depth.**
- **Motion:** every duration and spring, with Replay buttons; the celebration and the workbook glow.
- **Pip's five states and the status moods.**
- **The mark, the annotations and the icons.**
- **Every button state** (forced for review), switches, chips and the three container shapes.
- **Every tile state** in both themes, and every lead type's block.
- **The 648-tile Mumbai replay:** measures its own frames and ends with the celebration. Invented data is labelled.

### 9. Backend

- **Precompressed assets** (`leadscraper/api/app.py`): the build writes `.br` and `.gz` copies beside each asset (a small Vite plugin, no new dependency), and FastAPI serves the copy the browser accepts, with `Content-Encoding` and `Vary`. It uses precompressed files rather than a compression middleware, which would buffer the SSE run stream. Covered by `tests/test_ui1b.py` and documented in `docs/api.md`.

### 10. Docs

- `UI-BUILD-PROMPT.md` A.3, A.4 and A.6 point to the redesign.
- `CLAUDE.md`: the web architecture and the new conventions.
- `docs/api.md`: compressed serving.

## Review findings and what happened to them

**ui-verification** (Playwright probes against the production build at 320, 360 and 1280 px, day and night, with the app's `data-theme` asserted):

| Finding | Probe | Outcome |
|---|---|---|
| Every page overflowed by 9 px at 320 px (the header) | viewport stress | fixed: below 380 px the header keeps the mark only; the link stays named. Re-run: 0 px. |
| `/specimen` overflowed by 44 px at 320 px and 4 px at 360 px | viewport stress | fixed: motion demo balls stay in their tracks; the mark row wraps. Re-run: 0 px. |
| Footer links and the bubble link were 20–22 px tall | target size | fixed: 24 px minimum. Re-run: none under 24 px. |
| Home shifted 0.023 when the empty state replaced the skeleton | layout shift | fixed: the section reserves its height. Re-run: 0.0003. |
| Console errors, failed requests, focus rings on every Tab stop, injected failures (runs 500 and malformed, inbox 500, health aborted, presets 500, catalog 500) | console, focus walk, failure injection | not reproduced: no errors; a ring on every stop; each failure says what failed and offers a retry. The catalog falls back to the known lead types. |
| An animation still running on `/welcome` under reduced motion (reported by the GAN evaluator) | `getAnimations()` at 0, 300, 1500 ms | not reproduced: none running. The intended 120 ms fades are the likely sighting. |

**typography-audit:**
- `punct-midpoints`: the separators now use thin spaces (`MIDPOINT`).
- `spacing-letterspacing-uppercase`: the uppercase stamp is tracked open (0.06 em).
- `display-headline-spacing`: tight tracking only at headline sizes; card titles −0.012 em.
- Clean: real italic and bold faces, fallbacks, smart quotes and apostrophes, no em-dashes, measure under 65 ch, line heights.

**web-design-guidelines:**
- fixed: loading copy ends with "…"; typed placeholders end with "…"; `theme-color` meta for both schemes; a deliberate tap highlight; `overscroll-behavior: contain` on the inbox list; `translate="no"` on the product name.
- declined: "Title Case for headings and buttons". The project's voice and the redesign brief use sentence case.

**impeccable:**
- **detect:** two advisories, both kept and accepted by the finish reviewer:
  - the tile and press spring's single 6 % overshoot (the brief asks for springs);
  - the graph-paper grid (it is the map/notebook concept, which is the case the detector reserves grids for).
- **Finish review:** `fix`, then **ship** after these eight fixes:
  - a dotted route instead of a solid arrow;
  - an outlined secondary button;
  - the direction roll's seed reference recorded (`seed:f9a81f801fffae01`; the pinned direction overrides the dealt one);
  - no kicker above the Home heading or the plan heading;
  - a real workbook drawing instead of skeleton bars;
  - an offset night glow;
  - the style guide's empty celebration stage explained.
- **Documenter:** `DESIGN.md` and `.impeccable/design.json` were written from the shipped code. The drift it reported is fixed: the direction write-up's night deep shades, radius roles, tracking and type scale, the night-glow note and the annotation rule now match the code. The map tiles' pop and shake now read the motion tokens, and two unused CSS animation classes were removed.

## Decisions taken

Taken autonomously, as the run required; alternatives in brackets.

1. **Pip is a plover** in a bucket hat with binoculars. A small, round bird reads at 20 px and in five poses. [A fox: harder to keep readable as a status face.]
2. **Navy stays the one interaction colour**, as the workbook sibling; the accents are fills only, with text in their `-deep` shades. [Tangerine as the interaction colour: white text on it fails AA at its vivid tint.]
3. **Bricolage Grotesque** as recommended, with Atkinson kept for reading. [Any other display face: no reason to depart from the brief.]
4. **Lead-type accents repeat** (nine lead types, four accents); the block title always names the lead type. [More hues: they would dilute the palette and weaken contrast.]
5. **Plain-language state labels** (waiting, exploring, partly done), with the precise term in the tooltip; the data attributes are unchanged. [Keep the engine terms: they fail the brief's 3-second test.]
6. **The front door:** `/` shows the welcome tour until the visitor moves on (`localStorage`, a per-viewer convenience), then Home; `/welcome` always shows it. [Decide from "no runs in the workspace": in server mode, a new colleague would never see it.]
7. **New search shows real plans instead of starting runs.** A one-click start of a preset (hours at polite delays) without UI-2's preview and budget steps would be unkind. Matching a brief to a preset in the browser would be client-side logic; UI-2's `POST /ai/icp` owns that.
8. **No confetti library:** the prompt allows only Motion (and GSAP on the welcome page), so the burst is hand-made with Motion. GSAP wasn't needed.
9. **View Transitions for route changes** and cross-route continuity; Motion for everything inside a page. TanStack's `defaultViewTransition`, with no fade on the first paint. [Motion `AnimatePresence` around the outlet: exit animations fight the router.]
10. **CSS or Web Animations for anything per tile.** 648 Motion components would cost React work on every event.
11. **A pop budget of six per frame** keeps decorative motion off the critical path during bursts. A real run never reaches it.
12. **Precompressed assets** served by FastAPI, not a gzip middleware, which would buffer SSE.
13. **Route chunks:** Home, New search, System and the welcome page's lower sections load on demand. The shell and the hero stay in the main chunk.
14. **`motion` pinned to 13.5.1:** the newest release more than two weeks old; 14.x shipped this month. `@fontsource/atkinson-hyperlegible` (UI-1's candidate B) was removed.
15. **impeccable without an interview:** `PRODUCT.md` marks every fact as inferred, as its "no answer mechanism" path asks. The user ruled out questions.
16. **The brief pinned the direction,** so impeccable's roll was run only to record its seed reference; the dealt direction wasn't taken.
17. **The GAN loop:** I played the Generator, holding the code context; the shipped `ecc:gan-evaluator` was the independent scorer against the live build. The harness files live in the session scratchpad, not the repo.
18. **The graph paper and the spring overshoot stay** despite impeccable's advisories (reasons above).
19. **Sentence case** over the Vercel guideline's Title Case.
20. **`.claude/` (the installed skills and agents) stays untracked.** It is third-party tooling installed for this machine; vendoring it is the user's call.

## Open issues

- **The live map at 4× CPU** drops frames in the stress replay where UI-1 barely did; it is fine at 1× and 2×. UI-3 builds the real run page: measure with real event rates there, and if needed drop tile pops entirely while a backlog is being applied, or move the activity bar out of the grid region.
- **Bundle:** 443 kB main + 172 kB shared chunk (≈ 170 kB Brotli). Motion adds about 30 kB compressed; `LazyMotion` with async features would trim it.
- **The finish reviewer's ceiling notes** (not material):
  - "start here" is set type rather than hand lettering;
  - the graph paper has no survey marks (coordinates, field notes);
  - the lead-type cards use icon chips rather than full illustrations;
  - Pip's binoculars are small at hero size;
  - the example map is all one accent.
- **GAN notes not taken, by design:** match a brief to the closest preset (UI-2, `POST /ai/icp`); friendlier names for sources and the "Enrichment" band (catalog labels, a small backend change for UI-2).
- **On a phone, the welcome page's example map scrolls sideways inside its card,** as wide grids do; the page itself never scrolls sideways.
- **CI not run:** nothing was pushed. The `web` job will pick up the new tests; the wheel and Docker jobs build the precompressed files with the rest of the UI.
- **Manual keyboard pass:** done as scripted Playwright and Testing Library walks, not by a person at a keyboard.
- **Sounds:** synthesised and gated, but not judged by ear in a real browser session.
