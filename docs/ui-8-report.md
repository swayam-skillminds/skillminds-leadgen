# UI-8 report: Amber Walnut Morning (re-theme, Josefin Sans, the logo, motion)

Date: 2026-12-04 · Branch: `ui-8/amber-walnut` (from `ui-7/pastel-playfair` @ `9d06e59`; nothing pushed or merged) · Brief: the UI-8 paste (re-theme, logo overhaul, tasteful motion; no new screens, no backend changes).

**Status: built and tested; four checks still open** (the grid measurement, Lighthouse, the demo video and a second rubric round). They are listed under "Still to do" with the reason. Direction: `docs/ui-design-direction.md` (§3 palette, §4 type, §6 motion, §11 the logo) and `DESIGN.md`.

## Summary

- **Palette:** "Amber Walnut Morning". Night is a walnut study at first light: walnut grounds, cream and oat text, and glowing amber as the interaction colour. Day is the same room in morning sun: oat parchment, walnut ink, burnt amber with white text. The ground has one sunrise glow from the top-right corner plus a fine paper grain. The five pastel wash blobs and the frosted header are gone. Token names are kept (`navy` is still "the interaction colour"), so no component needed a colour edit.
- **Type:** Josefin Sans everywhere (variable roman + italic, self-hosted, one preloaded file), with `font-size-adjust: ex-height 0.44` so its small x-height reads at a normal body size. Atkinson Hyperlegible Mono stays for figures, as do the Noto fallbacks.
- **Logo:**
  - the mark is a surveyor's compass on one tile of the survey map, its needle pointing at the one explored square;
  - the wordmark is Josefin 700, tracked open, with its "oo" drawn as Pip's binoculars;
  - three directions are on `/specimen` with their verdicts, and the compass tile ships;
  - it draws itself in once per session (1.1 s), nudges its needle on hover, presses like a button, and searches while a search runs (paused off-screen).
- **Motion**, all from `motion/tokens.ts` and mirrored in CSS:
  - typing: the welcome headline's last word and Home's greeting type in once with a caret that stops; the brief's placeholder types and erases examples; Pip speaks every empty state's title in a typed bubble;
  - feedback: spring presses, sliding toggle knob, segment pill and tab indicators, drawn checkbox paths, drawn ticks (key saved, success toasts), a burst on successful submits, an invalid field that shakes once, underlines that draw in, and cards that lift and lean towards a mouse;
  - navigation and lists: view transitions keep the header still, and Home's recent searches stagger in on their first load only.
- **Anti-slop pass:** 12 findings, each fixed or kept with a reason (below).

## Verification

| Check | Result |
|---|---|
| `npm run lint`, `npm run typecheck` | clean |
| `npm test` (Vitest) | **103 passed** (96 before UI-8). New: motion tokens equal the CSS (typing, tilt, `cssSpring`, intro and loop durations, the only infinite animations are working indicators); typing keeps the whole line in the DOM and types once per session; reduced motion shows the final typed text with no caret; the logo renders in both themes from tokens that theme defines, drops its grid at 16 px and plays its entrance once per session. `conventions.test.ts`: the `sun` glow is a ground for AA, and the interaction-colour pin moved (below). |
| `npm run build` | clean |
| Playwright e2e, full suite (`E2E_PORT=8831`) | Last full run: **50 of 53 passed** (6.5 min). The 3 failures: one test still expected the old status wording ("Local: all ok", changed on purpose), and two axe contrast reads were taken while Home's new first-load stagger was still fading in. Fixed: the assertion follows the new wording, and the axe helper now waits until the page is still. Those three spec files then: **14 of 14 passed** (4 min). Earlier runs found and fixed a real axe failure (the header link's `aria-label` no longer contained its visible text), 9 px of sideways scroll on a phone (the workbook glow ring), and the run page's wide tables, which a keyboard could not scroll. |
| Reduced motion on and off | e2e `welcome.spec.ts` (no infinite animations under reduce, annotations already drawn, motion on still animates) passes; `typed-reduced.test.tsx` shows the final text with no caret; the evaluator found 0 infinite animations at rest on 5 routes under reduce, with headings showing their final text. |
| `node scripts/measure-grid.mjs` | **Not run yet** (see Still to do). |
| Lighthouse on `/welcome` | **Not run yet** (see Still to do). axe is clean on every route in both themes. |
| impeccable `detect` (after the changes) | 0 real findings: 2 counted are a false positive (Setup's speech-bubble tail, a rotated square's `border-b-2 border-l-2`), 3 advisories kept with reasons (below) |
| `ecc:gan-design` rubric (UI-REDESIGN-PROMPT §5) | Round 1, an independent evaluator on the live build: 3-second test 8, Delight 8, Alive 7, Identity 8, Clarity 7, Plain language 6, Accessible 9, Fast 8, Honest 8. Every finding under 8 was fixed (below); **round 2 not run yet**. The loop used the brief's own nine-line rubric instead of the skill's generic weighted design rubric, because the brief names it. |

No live requests to external sites were made.

## Decisions taken

The brief said not to ask, so these are the calls I made and why:

1. **Token names kept, roles re-coloured.** `navy` is amber now, and the accents keep `tangerine`, `mint`, `sky` and `sunflower` while being apricot, sage, dusty blue and honey. Renaming 300+ class uses would touch every screen for no visible gain; the docs name the colours by role.
2. **The workbook navy pin moved.** `conventions.test.ts` pinned `light.navy` to `#1f3864` so the app and the workbook shared a header colour. A cold navy fought the warm room, so the test now pins the amber pair (`#8a4b12` / `#f2b24c`), checks it stays warm (red over blue), and keeps the score-meaning checks. The workbook keeps its own navy; the two are still siblings in type and structure.
3. **One glow, from one corner.** `--fb-sunlight` is one radial gradient from the top right, under a fine SVG grain. The header paints the same layers (`sunlit`), so it is solid and matches the page instead of frosted glass. `sun` is a ground in the contrast test, so text over the glow clears AA.
4. **Josefin for body text, with `font-size-adjust`.** The brief asked for Josefin everywhere and to raise the body size if it read small. Its x-height is about 0.37 em, so instead of changing the rem scale I set `font-size-adjust: ex-height 0.44` on the root. Every lowercase letter reads like a normal 16 px sans and no layout moves. Display text and mono figures opt out.
5. **Headline tracking −0.01 to −0.02 em** (Playfair had −0.02 to −0.035): Josefin's round letters touch when set tight.
6. **The compass tile ships** (direction B). It is the only one of the three that reads at 16 px (a tile and a diagonal), says "where to next", and has a natural motion vocabulary. Directions A (route and flag) and C (notebook) stay on `/specimen` with their verdicts.
7. **The customised letter is the "oo", drawn as binoculars**, Pip's own. The visual name is `aria-hidden` with a plain `sr-only` name. A link around it is named by content (`Wordmark spoken="Fieldbook home"`), never `aria-label`, because axe's label-in-name rule fails when the visible letters are split.
8. **The header's "working" mark reads `GET /queue`** every 10 s (Home and the run page poll faster). It loops only while a search runs and pauses off-screen and in hidden tabs.
9. **Typing keeps the whole text in the DOM.** The untyped rest is transparent, so there is no layout shift, screen readers and page search read the full line at once, and tests find it. Typing runs once per session per id. It is off under Vitest unless a test asks (`typingForTests`), and shows the final text under reduced motion.
10. **The spring easing stays** despite the detector's "bounce easing" advisory: the brief asks for spring presses, and the curve has a single 6 % overshoot, used only for press release, the toggle knob, tile pops and the mark's explored square.
11. **Tilt is mouse-only, set through CSS variables** by one delegated `pointermove` listener (one rAF per frame), not a Motion value per card. On touch a tilt would fight scrolling.
12. **The sliding nav indicator is R-1's nav pill**, which already springs between links with a shared `layoutId`. UI-8 adds the same for tabs (`ui/TabMark`) and segments.
13. **The view transition names the header** (`fb-header`) so it holds still while the page crossfades and rises beneath it.
14. **Lists stagger on first load only** (once per list per tab, sessionStorage), never on a refetch; a 40 ms step, capped by `nth-child` at 240 ms.
15. **The burst is decoration on success only**: 8 accent flecks via the Web Animations API. It never carries a number and is skipped under reduced motion.
16. **The graph-paper ground is kept only where the map lives** (the welcome and Home heroes). The detector's grid-background advisory is right everywhere else, and that is where it was removed.
17. **Screenshots are JPEG**: the grain makes PNGs about 3× larger; phone shots are downscaled to 540 px wide.

Kept rules over requests (none of the requested animations had to be dropped):
- the bell already rings once on a new item (R-1);
- the brief placeholder stops while the field has focus or text, so it never competes with typing;
- the mark's entrance (1.1 s) and the hero typing are the only motions over 300 ms besides the welcome beats, and none of them blocks input.

## Anti-slop findings and fixes

Sources: impeccable `detect` and `critique`, and the `taste-skill` pre-flight checklist, run against every page in both themes.

| # | Finding | Where | Fix |
|---|---|---|---|
| 1 | Five pastel "wash" blobs behind every page (a mesh-gradient tell) | `body::before`, `graph-paper` | one sunrise glow from one corner + a fine grain |
| 2 | Frosted-glass header | shell | solid, painted with the page's own light (`sunlit`) |
| 3 | Periwinkle / indigo interaction colour at night (the purple-glow AI look) | tokens | glowing amber; burnt amber by day |
| 4 | Serif display face chosen for "premium" | type | Josefin Sans, one family in two weights |
| 5 | Ten identical tilted cards in "What Pip can find" | welcome | a two-column map legend beside a sticky intro with Pip |
| 6 | Zig-zag of three image/text beats | welcome | one dotted route with numbered tile markers (an ordered list) |
| 7 | Three equal check columns in "Honest by default" | welcome | an asymmetric 5/7 split with a ruled list and drawn ticks |
| 8 | Centred closing CTA with the mascot below | welcome | left-aligned heading and CTAs, Pip at the right |
| 9 | Four identical status cards | Home | one ruled ledger: cells divided by hairlines in one frame |
| 10 | Centred dashed empty states with an icon on top | every empty state | Pip speaks the title in a typed bubble on a ruled notebook page; the next step sits beneath |
| 11 | Thick `border-b-4` accents on tabs | Projects, Sources | a sliding indicator (`TabMark`); the run page's tabs get a sliding pill |
| 12 | Graph-paper grid behind ordinary pages | `graph-paper` uses | kept only on the welcome and Home heroes, where the map lives |

Kept with reasons: the detector's `side-tab` / `border-accent-on-rounded` on `setup/Setup.tsx:113` is Pip's speech-bubble tail (a rotated square with two borders), not a card accent. Its `bounce-easing` advisory is decision 10, and `codex-grid-background` is decision 16.

## Round 1 fixes (rubric lines under 8)

- **Alive:**
  - the mark's needle is there from the first frame and swings through the whole entrance (the evaluator saw an empty stub at 150 ms);
  - the Settings section highlight glides between sections;
  - Home's status ledger staggers in on first load.
- **Clarity:**
  - Home's hero is tighter;
  - the setup invite is a slim note with a secondary button, so New search is the one primary action.
- **Plain language:**
  - the status pill says "All good" (where it runs moved to its tooltip);
  - Settings shows the data folder by name, with the exact path, the database URL and `LEADSCRAPER_DATA_DIR` behind "Show the exact folder and database";
  - "Respect robots.txt" became "Stay out of pages a website asks us to skip", with robots.txt explained in its description;
  - "Country code" became "Country", with the hint "IN for India, GB for the UK";
  - the setup invite's "where to tell you" became "how you'd like to hear when a search ends".
- **Also from the round:**
  - the projects list, a project's overview and the records table now use Pip's typed `EmptyState` like every other empty state;
  - the empty brief on New search shakes and its message is larger (it was already announced politely).

Not taken: a country picker, and collapsing Home's ledger when everything is quiet. Both are larger changes than a re-theme, and the ledger already reads as one quiet line per entry.

## Still to do

The machine's load average sat at 12 to 15 during the late part of the session, from system agents (a security scanner and device management), not this project. Frame times and a Lighthouse score taken under that load would mislead, so these were left for a quiet machine:

1. `node web/scripts/measure-grid.mjs http://127.0.0.1:PORT` (against `bash web/e2e/serve.sh`), compared with the UI-6 numbers. UI-8 changed the tiles only through colour tokens, and the pulse duration now reads the `loop` token.
2. Lighthouse on `/welcome` (target: Performance ≥ 90, Accessibility 100). Only the latin roman Josefin file is preloaded.
3. The demo video: `node web/scripts/demo-ui8.cjs http://127.0.0.1:PORT ../docs/ui-8/demo.webm`. Its rehearsal (`--rehearse`) passes.
4. Rubric round 2 with an independent evaluator.


## Screenshots

Desktop 1440×900 and Pixel 7, day and night, reduced motion (final states), in `docs/ui-8/`. The ui-7 "before" shots are in `docs/ui-8/before/`. The ground is a fixed layer one viewport tall, so a full-page capture shows a band edge where the first screen ends; a visitor never sees it, because the layer moves with the viewport.

| Route | Desktop day | Desktop night | Phone day | Phone night |
|---|---|---|---|---|
| `/welcome` | [day](ui-8/welcome-desktop-light.jpg) | [night](ui-8/welcome-desktop-night.jpg) | [day](ui-8/welcome-phone-light.jpg) | [night](ui-8/welcome-phone-night.jpg) |
| `/` | [day](ui-8/home-desktop-light.jpg) | [night](ui-8/home-desktop-night.jpg) | [day](ui-8/home-phone-light.jpg) | [night](ui-8/home-phone-night.jpg) |
| `/new` | [day](ui-8/new-desktop-light.jpg) | [night](ui-8/new-desktop-night.jpg) | [day](ui-8/new-phone-light.jpg) | [night](ui-8/new-phone-night.jpg) |
| `/specimen` | [day](ui-8/specimen-desktop-light.jpg) | [night](ui-8/specimen-desktop-night.jpg) | [day](ui-8/specimen-phone-light.jpg) | [night](ui-8/specimen-phone-night.jpg) |

## Video

Not recorded yet (Still to do, item 3). The script `web/scripts/demo-ui8.cjs` covers the logo entrance, typing, the typed placeholder, the needle on hover, the empty-brief shake, card lift, drawn underlines, sliding tabs, and the specimen's feedback kit, in night then day.

## Files

- Tokens and utilities: `web/src/styles/index.css`; motion tokens: `web/src/motion/tokens.ts`.
- Logo: `web/src/brand/Mark.tsx`, `web/src/brand/MarkStudies.tsx`, `web/public/mark.svg`.
- Motion helpers: `web/src/motion/Typed.tsx`, `Tick.tsx`, `burst.ts`, `tilt.ts`, `stagger.ts`; `web/src/ui/TabMark.tsx`.
- Style guide: `web/src/specimen/Feedback.tsx` (logo studies, the feedback kit), `Specimen.tsx`.
- Tests: `web/src/motion/motion.test.ts`, `typed.test.tsx`, `typed-reduced.test.tsx`, `web/src/brand/Mark.test.tsx`, `web/src/conventions.test.ts`.
- Demo: `web/scripts/demo-ui8.cjs`.
