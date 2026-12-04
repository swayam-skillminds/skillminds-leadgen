# Fieldbook design direction (R-1)

The visual and motion direction for the web UI from Phase R-1 on. `UI-REDESIGN-PROMPT.md` is the brief;
this file is what was decided from it. Where `UI-BUILD-PROMPT.md` A.3, A.4 or A.6 disagree, this
file and the redesign prompt win. The hard boundaries (pure API client, no CRM, no fake numbers,
WCAG 2.2 AA, reduced motion, a smooth 648-tile grid) are unchanged.

## 1. Why UI-1 read as bland (the audit)

Audited with `taste-skill:redesign-existing-projects` and `agent-skills:ui-design` (Audit mode) on the
UI-1 build, desktop and phone, light and dark (screenshots in `docs/ui-1b/before/`).

| # | Finding | Where | Skill rule |
|---|---|---|---|
| 1 | One accent (navy) on cool grey paper; colour appears nowhere else, so nothing has a temperature or a voice | `styles/index.css` tokens | redesign: colour and surfaces; impeccable operate: "a grey screen with one accent is the category default" |
| 2 | One UI face at one weight range, headings at `text-2xl`: no display voice, no oversized moment | every page | redesign: "headlines lack presence" |
| 3 | One 3 px radius everywhere and hairline borders: everything is a rectangle | shell, grid, specimen | redesign: "uniform border-radius" |
| 4 | Home is a sentence saying the screen comes later: a dead-end empty state with no action | `routes/pages.tsx` Home | ui-design `states-no-empty-state` |
| 5 | Placeholder pages ("built in UI-4") and the 404 are a heading and a line of text, no way forward but the nav | `NotBuilt`, `NotFound` | ui-design `states-no-empty-state`, redesign "no custom 404" |
| 6 | No motion except a 180 ms cell fill; buttons have no press, links no hover life | everywhere | redesign: interactivity and states |
| 7 | Copy is engineer language: "lead types", "units", "post-discovery", "UI-2" | grid, Home, placeholders | brief section 3 voice |
| 8 | The mark is a plain 3×3 of squares in `currentColor`: correct but anonymous | `brand/Mark.tsx` | redesign: identity |
| 9 | No route-level error boundary: a thrown render error blanks the page | `routes/router.tsx` | ui-design `async-no-error-boundary` |
| 10 | The theme switch is three equal text buttons; status is a glyph and a phrase | shell | brief A.7 shell |

What already works and stays: React Aria semantics, the roving-focus grid and its screen-reader
summaries, glyph + label states, the frame batcher, theme-before-paint, the token mechanics
(`[data-theme]` + Tailwind `@theme inline`), and the contrast and conventions tests.

## 2. Concept

**Every search is an expedition, and the page is the surveyor's notebook.** You tell Fieldbook who
you're looking for; Pip, the expedition guide, sets out across the map; the territory grid fills tile
by tile as places are explored; you come back with a workbook full of finds.

- The **ground** is notebook graph paper (a faint survey grid on warm paper), so the map metaphor
  is the surface itself, not a sticker on a template.
- The **grid** is the map being explored: tiles pop, pulse while being searched, fill in each lead
  type's colour, and the run ends with a stamp.
- **Illustration** is sticker-style: bold ink outlines, flat bright fills, a little rotation.
- **Annotations** are hand-drawn ink (circles, underlines, arrows) that draw themselves in, one per view.

Surface modes (impeccable): the welcome page is *Persuade* (the world carries the page); Home, the
grid and the shell are *Operate* (the world lends type, palette, density and one signature move:
the map filling).

## 3. Palette

**Update 2026-12-04 (pastel + Playfair, branch `ui-7/pastel-playfair`):** the user asked for
pastel, playful backgrounds in both themes instead of a near-white day and a near-black night, and
for Playfair Display. The ground is now a pastel lavender by day and a deep plum dusk by night, with
**pastel washes** (soft colour clouds: peach, sky, mint, pink, butter) fixed behind every page
(`body::before`) and inside the graph-paper bands. Washes are decoration only: every text token
still clears AA on the strongest wash (checked when the colours were picked). The sticky header is
a translucent frosted band so the wash shows through it.

Strategy: **full palette** (an anchor ink-navy plus four bright accents) on a pastel ground.
Interaction always uses **navy** (primary action, focus ring, selection), so it stays recognisable;
the accents never mark something clickable on their own. Bright accents are **fills only** (ink text
on them); text in an accent hue uses its `-deep` shade.

| Token | Day | Night | Role |
|---|---|---|---|
| `ink` | `#1a2238` | `#f7f0ff` | text, outlines |
| `ink-2` | `#4a4868` | `#c3bad8` | secondary text (≥ 7:1) |
| `paper` | `#f7f1ff` | `#211c33` | page (pastel lavender / plum dusk) |
| `paper-2` | `#eee4fb` | `#29233f` | sunken bands, headers |
| `surface` | `#fffbfe` | `#322b4b` | raised cards, popovers |
| `rule` | `#e3d6f2` | `#3a3255` | hairlines, graph paper |
| `rule-strong` | `#7a6e94` | `#8a80a6` | control borders (≥ 3:1) |
| `navy` | `#1f3864` | `#b9b4ff` | **the interaction colour** (workbook navy by day, a glowing periwinkle at night) |
| `on-navy` | `#ffffff` | `#1b1630` | text on navy |
| `tangerine` / `-soft` / `-deep` | `#ff8a57` / `#ffe2d4` / `#a33a0a` | `#ffab85` / `#432a35` / `#ffb592` | local businesses, the circled word, "start here" |
| `mint` / `-soft` / `-deep` | `#5ad7a8` / `#d3f5e7` / `#0b6e4d` | `#86e8c4` / `#1b3a3c` / `#8eecc9` | hiring, done, success |
| `sky` / `-soft` / `-deep` | `#78bdff` / `#dcecff` / `#1b5a9e` | `#a3d2ff` / `#22305a` / `#a9d5ff` | funding and news, links in illustrations |
| `sunflower` / `-soft` / `-deep` | `#ffcd4a` / `#fff0c4` / `#7a4f00` | `#ffe08a` / `#3d3424` / `#ffe08a` | Pip, "key missing", celebration |
| `wash-peach` / `-sky` / `-mint` / `-pink` / `-butter` | `#ffd9c4` / `#cfe4ff` / `#c9f2df` / `#ffd3e8` / `#fff0b8` | `#4a2c3c` / `#252f66` / `#173b3e` / `#4a2550` / `#3e3326` | background clouds only |
| `score-low` / `-mid` / `-high` | `#ffc6bb` / `#ffe596` / `#bdeccd` | same, with dark text | score fills only (red / amber / green meaning kept) |

- **Night** is composed, not inverted: a deep plum dusk with the same pastels lit (lighter,
  softer accents), warm off-white text, and stickers with a soft, accent-tinted shadow.
- **Lead-type accents** (one per block, for headers, done tiles and progress bars): local
  businesses tangerine, hiring mint, funding and news sky, decision-makers sunflower, digital audit
  sky, tenders mint, new registrations tangerine, tech stack sunflower, app store mint. They repeat
  because there are nine lead types and four accents; the block title always names the lead type.
- Contrast for every pair is asserted by `src/conventions.test.ts` and shown live on `/specimen`.

## 4. Type

| Role | Face | Setting |
|---|---|---|
| Display (headlines, big numbers, wordmark) | **Playfair Display** (variable `wght` 400–900 + its real italic, OFL, Fontsource, self-hosted) | 700–800; lining figures (`lnum`); tracking −0.02 em at display size, −0.015 em for section headings, −0.01 em for block and card titles (looser than Bricolage had: Playfair's high-contrast serifs touch when set tight) |
| Body and data | **Atkinson Hyperlegible Next** (variable, roman + italic) | 400/600, 1.55 line height, 65 ch measure |
| Figures in data | **Atkinson Hyperlegible Mono** | tabular counts in cells and tables |
| Fallbacks | Noto Sans Devanagari, Noto Sans Arabic | by `unicode-range`, only when such a name is on screen |

Scale (rem): 0.8125 small · 1 body · 1.25 lead · 1.25 card title · 1.875 block title · `clamp(2.25, 3vw+1.25, 3.75)` section heading (3.5 max on app pages) · `clamp(2.75, 6vw+1, 5.75)` display.
Why Playfair for display only: the user chose it (2026-12-04). It replaced Bricolage Grotesque
(R-1). Body text, forms and tables stay in Atkinson Hyperlegible, because a high-contrast display
serif loses legibility at 13 to 16 px and in dense tables; to set body text in Playfair too, change
`--fb-font-sans` in `web/src/styles/index.css`.

## 5. Shape and depth

- Radii: `tile` 6 px (map tiles, headers), `sm` 8 px (labels), `md` 14 px (inputs, icon plates), `lg` 22 px
  (cards, popovers), `xl` 32 px (speech bubbles), `pill` (buttons, chips, nav links, switches).
- **Speech bubbles** (a rounded box with a tail) for Pip's lines and the hero input; **stickers** (ink
  outline, flat fill, slight rotation) for lead-type cards and illustrations.
- Shadows are offset with a soft blur and tinted from ink (`shadow-sm`, `shadow-md`, `shadow-lift`);
  no zero-blur block shadows. Night adds an accent glow on stickers only.
- Cards may sit on bands; cards never sit inside cards.

## 6. Motion

Library: `motion` 13.5 (`motion/react`) for springs, layout, gestures and SVG; CSS transitions for
anything that runs per grid tile (648 of them); the View Transitions API (TanStack Router's
`defaultViewTransition`) for route changes and shared elements across routes. No GSAP.

| Token | Value | Use |
|---|---|---|
| `instant` | 80 ms | focus, tooltips, badge digits |
| `fast` | 160 ms | press, hover, chips, exits |
| `normal` | 280 ms | panels, page enter, tile pop |
| `slow` | 400 ms | the view's one hero move |
| `story` | 700 ms | welcome-page scroll beats only |
| ease `enter` | `cubic-bezier(0.22, 1, 0.36, 1)` | arrivals |
| ease `move` | `cubic-bezier(0.25, 1, 0.5, 1)` | slides, indicators |
| ease `exit` | `cubic-bezier(0.4, 0, 1, 1)` | leaving, faster than entering |
| ease `spring` (CSS) | a `linear()` curve with one 6 % overshoot | button press release, tile pop |
| springs | `press` (500/30), `snappy` (380/30), `gentle` (170/22), `bouncy` (420/14) | Motion components |
| stagger | 40 ms, total ≤ 300 ms | lists that appear as lists |

Rules: transform and opacity only (plus SVG `pathLength`); one hero animation per view; nothing
loops except "working" indicators (running tiles, the thinking and exploring Pip, the ticker), and
those pause off-screen and in hidden tabs. **Reduced motion**: `MotionConfig reducedMotion="user"`
removes spatial travel from Motion; CSS keeps 120 ms opacity and colour changes, stops loops and
shakes, and turns the celebration into a static stamp without confetti. Sounds exist (a two-note
chime when a search finishes, a low blip on an error), synthesised with Web Audio, **off by default**,
behind a switch in the menu, and only ever after a user gesture.

Where motion lives: page enter (fade + 8 px rise) and shared elements between routes; the nav pill
springs to the active link; buttons press with a spring; the bell wiggles once on a new item; the
day/night knob slides; tiles pop when a unit finishes, pulse in a wave while running, shake once on
failure; block counts roll like an odometer; per-lead-type progress bars race (`scaleX`); a ticker
says what is happening now; Pip explores; on completion a stamp lands, confetti bursts once and the
workbook action glows. Annotations draw in once when they enter the viewport.

## 7. Pip, the expedition guide (mascot sheet)

A small round plover (a shorebird that scurries about exploring) in a bucket hat, binoculars on a
strap. Sunflower body, cream belly, tangerine beak and legs, mint hat, ink outline 3 px. Drawn as
one SVG component (`brand/Pip.tsx`) with five states:

| State | Pose | Motion | Where |
|---|---|---|---|
| `idle` | standing, binoculars on its chest | blinks once on mount, tilts its head on hover | welcome hero, empty Home, placeholders |
| `thinking` | head tilted, eyes up, a thought bubble of three dots | dots cycle (a working indicator) | estimates and loading |
| `exploring` | binoculars up to its eyes | a gentle bob while the search runs | the live grid's activity bar |
| `celebrating` | wings up, a hop, sparkles | once | a finished search |
| `oops` | worried brows, a sweat drop, wings shrugged | one shake | errors, blocked sources, 404 |

Pip never sits on top of data, never speaks for a number, and is decorative (`aria-hidden`) except
where its pose is the only thing on screen, where it carries a label ("Pip is exploring").

## 8. Illustration and annotation rules

- One hand: ink outline (2.5–3 px at 1×), flat fills from the accents, round caps and joins, no
  gradients, no photos. Small rotation (−4° to 4°) for stickers.
- Illustrations live in empty states, the welcome story, onboarding, errors and the 404. Never in
  data views.
- Annotations point at the one thing that matters in a view: on the welcome hero, the circled
  word and the dotted route from Pip to the brief (with its "start here" note); elsewhere at most
  one. Tangerine / tangerine-deep, drawn in once.
- Demo scenes (welcome page) carry **no numbers** and are labelled "Example".

## 9. Voice and microcopy

Plain English, second person, short sentences, a little upbeat; precise when something goes wrong.
The precise term stays one hover away (`title` / tooltip) for power users.

| Instead of | Say |
|---|---|
| run | search |
| localities / areas | places |
| categories | kinds of business |
| organisations | finds (businesses) |
| work unit | part of the map (a tile) |
| post-discovery | finishing touches |
| "This screen is built in UI-4" | "This part of the map is still being drawn. Projects arrive in a coming update." |
| "Page not found" | "We looked everywhere on the map. This page isn't on it." |
| "API unreachable" | "Can't reach Fieldbook's engine. Is it running?" (with the exact command beneath) |
| error: blocked | "Google Maps blocked us, retrying in 4 min" (keep the specifics) |

No exclamation marks in success messages, no "Oops!" as an error title (Pip's pose carries the
feeling), no em-dashes.

## 10. What was borrowed from each Eleken reference

| Reference | Borrowed | Where |
|---|---|---|
| HeyFriends! | heavy headline with one word circled by hand; filled primary + outlined secondary CTA | welcome hero |
| Ellipsus | annotation marks that draw themselves in | `brand/Annotate.tsx`, one per view |
| Hydra | a mascot with attitude, speech bubbles, flat colour with ink outlines, microcopy that pitches | Pip, hero bubble input, empty states |
| Can't Unsee | instant reaction to every choice: press springs, counters, progress | buttons, odometer, toggles |
| Mode | a characterful display face, soft rounded speech-bubble containers | Bricolage (R-1; Playfair Display since 2026-12-04), bubbles, radii |
| Crew by Tubik | bold illustrated character, scroll-told story | Pip, the welcome page's three beats |
| Pitch | the site behaves like the product: the welcome demo is the real grid component | welcome beat 2 uses `GridBlock` |
| Metadrop | racing progress bars and live activity | per-lead-type bars, the ticker |
| Enpower, Ventriloc | data drawn into the page, animated | the map filling, the workbook unfolding |
| The Web Can Do What!? | cards that tilt with perspective | lead-type stickers |
| Depo Studio | a tile collage that shifts; a playful 404 | sticker collage, Pip lost on the map |
