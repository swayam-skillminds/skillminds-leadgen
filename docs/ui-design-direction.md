# Fieldbook design direction (R-1, re-themed in UI-8)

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

- The **ground** is notebook paper in morning light (UI-8: oat parchment by day, walnut by night,
  one sunrise glow from the top right and a fine grain); the survey grid's graph paper is kept for
  the map's own places (the welcome and Home heroes), so the map metaphor stays the surface.
- The **grid** is the map being explored: tiles pop, pulse while being searched, fill in each lead
  type's colour, and the run ends with a stamp.
- **Illustration** is sticker-style: bold ink outlines, flat bright fills, a little rotation.
- **Annotations** are hand-drawn ink (circles, underlines, arrows) that draw themselves in, one per view.

Surface modes (impeccable): the welcome page is *Persuade* (the world carries the page); Home, the
grid and the shell are *Operate* (the world lends type, palette, density and one signature move:
the map filling).

## 3. Palette

**UI-8, Amber Walnut Morning (branch `ui-8/amber-walnut`, 2026-12-04).** This replaces the ui-7 pastel
lavender and plum. Night is a walnut-panelled study at first light: walnut grounds, cream and oat
text, and amber glowing like a lamp in the interaction colour's place. Day is the same room in full
morning sun: an oat parchment ground, walnut ink, and burnt amber for actions. The ground is lit
from **one corner**: one radial sunrise glow (`--fb-sunlight`, from the top right, under the
header too) plus a fine paper grain (`--fb-grain-image`, an SVG noise tinted walnut by day and
cream by night). The five wash blobs and the frosted header are gone (see `docs/ui-8-report.md`,
anti-slop findings).

Strategy: **restrained warm palette with one interaction colour.** Token names are kept, so every
component re-themes without edits: `navy` is still the role "action, focus, selection", even though
it is amber now. The four accents become morning colours: apricot, sage, dusty blue and honey.
Accents are **fills only**, with ink text on them; text in an accent hue uses its `-deep` shade.

| Token | Day | Night | Role |
|---|---|---|---|
| `ink` | `#2e1f15` | `#f6ead8` | text, outlines (walnut ink / warm cream) |
| `ink-2` | `#5e4a3a` | `#d4bfa3` | secondary text (7.6:1 on paper by day) |
| `paper` | `#fbf3e6` | `#2b1d14` | page (oat parchment / walnut) |
| `paper-2` | `#f3e6d2` | `#34241a` | sunken bands, headers |
| `surface` | `#fffaf2` | `#3e2b1f` | raised cards, popovers |
| `rule` | `#e6d5bd` | `#4e3828` | hairlines, ruled lines |
| `rule-strong` | `#8a7158` | `#9a8068` | control borders (≥ 3:1) |
| `outline` | `#2e1f15` | `#1a110b` | sticker and illustration outlines |
| `navy` | `#8a4b12` | `#f2b24c` | **the interaction colour**: burnt amber by day (white text, 6.8:1), glowing amber by night (walnut text) |
| `on-navy` | `#ffffff` | `#2b1d14` | text on the interaction colour |
| `tangerine` / `-soft` / `-deep` | `#f39a6b` / `#fbdcc8` / `#9a3d12` | `#eea27c` / `#4a2c1f` / `#f4b796` | apricot: local businesses, the circled word |
| `mint` / `-soft` / `-deep` | `#9cc18a` / `#dcebd2` / `#3d6a2c` | `#a9c69a` / `#2f3424` / `#bcd6ad` | sage: hiring, done, success |
| `sky` / `-soft` / `-deep` | `#8fb3d9` / `#dbe7f3` / `#2f5a86` | `#9fb9d6` / `#2b2f38` / `#b6cbe2` | dusty morning blue: funding and news |
| `sunflower` / `-soft` / `-deep` | `#efc76a` / `#f8eac6` / `#755000` | `#e6cf8e` / `#41331d` / `#ead59c` | honey: Pip, the explored tile in the mark, "key missing" |
| `sun` | `#fbe2b4` | `#4a2f17` | the sunrise glow's colour (decoration only) |
| `score-low` / `-mid` / `-high` | `#ffc6bb` / `#ffe596` / `#bdeccd` | same, with walnut text | score fills only (red / amber / green meaning kept) |

- **Text over the glow:** `sun` counts as a ground in `src/conventions.test.ts`, so `ink`, `ink-2`,
  every `-deep` and the interaction colour must clear AA on it as well as on paper and surface.
- **Night** is composed, not inverted: the walnut deepens toward the bottom-left corner away from the
  sun, the accents are lit and desaturated, and stickers keep their soft accent glow.
- **Lead-type accents** are unchanged in mapping (local businesses apricot, hiring sage, funding
  and news blue, decision-makers honey, …); the block title always names the lead type.
- Contrast for every pair is asserted by `src/conventions.test.ts` and shown live on `/specimen`.

## 4. Type

**UI-8:** one family, **Josefin Sans** (variable `wght` 100–700 plus its real italic, OFL, Fontsource,
self-hosted), for display, body and the wordmark. It replaces Playfair Display and Atkinson
Hyperlegible Next. Josefin's geometric, 1920s-sign-painter capitals suit a surveyor's notebook, and
one family set in several weights makes the hierarchy instead of two faces.

| Role | Face | Setting |
|---|---|---|
| Display (headlines, big numbers) | Josefin Sans 700 | lining figures; tracking −0.01 em (Josefin is already narrow-spaced in its capitals, so tight tracking makes the round letters touch) |
| Wordmark | Josefin Sans 700 | tracked open, +0.015 em, with the "oo" drawn as binoculars (§11) |
| Body and data | Josefin Sans 400/600 | **`font-size-adjust: ex-height 0.44`** on the root, line height 1.6, 65 ch measure |
| Figures in data | **Atkinson Hyperlegible Mono** | tabular counts in cells and tables (`font-size-adjust: none`) |
| Fallbacks | Noto Sans Devanagari, Noto Sans Arabic | by `unicode-range`, only when such a name is on screen |

Why `font-size-adjust`: Josefin's x-height is small (about 0.37 of the em), so 16 px Josefin reads
like 14 px of most sans faces. Adjusting the body to an ex-height of 0.44 raises every lowercase
letter to a comfortable reading size without changing the type scale or any layout; display text
(`font-display`) and the mono figures opt out (`font-size-adjust: none`) because they are already
large or tabular. Only the latin roman `wght` file is preloaded (`FIRST_VIEWPORT_FONTS` in
`web/vite.config.ts`).

Scale (rem): unchanged from R-1 (0.8125 small · 1 body · 1.25 lead · 1.875 block title ·
`clamp(2.25, 3vw+1.25, 3.75)` section heading · `clamp(2.75, 6vw+1, 5.75)` display).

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
`defaultViewTransition`) for route changes, with the header named `fb-header` so it stays put
while the page beneath crossfades. No GSAP. Every value is in `web/src/motion/tokens.ts` and
mirrored as a `--fb-…` custom property; `src/motion/motion.test.ts` asserts that they are equal.

| Token | Value | Use |
|---|---|---|
| `instant` | 80 ms | focus, tooltips, badge digits, stagger step for the mark's grid lines |
| `fast` | 160 ms | press, hover, chips, exits |
| `normal` | 280 ms | panels, page enter, tile pop |
| `slow` | 400 ms | the view's one hero move |
| `story` | 700 ms | welcome-page beats |
| `intro` | 1100 ms | the logo's whole entrance and the needle's swing (under the 1.2 s cap) |
| `loop` | 1600 ms | one cycle of a working loop (tile pulse, the mark's search) |
| `type-char` / `type-erase` | 45 ms / 22 ms | typing one character in / out |
| `type-hold` / `type-blink` | 2400 ms / 1060 ms | a typed placeholder holds before it erases; the waiting caret's blink |
| `tilt-lift` / `tilt-degrees` | 3 px / 3° | a card's lift and its largest tilt toward the pointer |
| ease `enter` / `move` / `exit` | unchanged from R-1 | arrivals, slides and indicators, leaving |
| ease `spring` (CSS) | `cssSpring`, a `linear()` curve with one 6 % overshoot | button press release, the toggle knob, tile pop |
| springs | `press` (500/30), `snappy` (380/30), `gentle` (170/22), `bouncy` (420/14) | Motion components |
| stagger | 40 ms, total ≤ 300 ms | lists on their first load |

Rules: transform and opacity only (plus SVG stroke-dashoffset for drawn lines); one hero animation
per view; nothing loops except working indicators (running tiles, the thinking and exploring Pip,
the ticker, the mark's needle while a search runs, a waiting caret), and those pause off-screen
and in hidden tabs. Everything a visitor can start is interactive at once: no animation blocks
input, and none lasts longer than 300 ms except the logo's entrance, the hero typing and the
welcome beats, which run once. **Reduced motion**: `MotionConfig reducedMotion="user"` removes
spatial travel from Motion; the CSS block stops loops, typing, tilt, shakes, bursts and the
logo's entrance; typed text shows its final words with no caret (`src/motion/typed-reduced.test.tsx`).

Where motion lives (UI-8 additions in bold):
- **the logo**: its entrance once per session (the grid lines draw in, the explored tile pops, the
  needle swings in and settles), a needle nudge on hover, a spring press, and a slow needle
  search while a search runs (from `GET /queue`);
- **typing**: the welcome headline's last word and Home's "where to next?" type once per session
  with a caret that stops; the brief's placeholder types example briefs and erases them character
  by character; Pip speaks in a typed bubble in every empty state. The whole text is in the DOM
  from the first paint (the untyped rest is transparent), so screen readers and page searches
  read it at once and nothing shifts;
- **feedback**: buttons press on a spring; the toggle knob and the segment pill slide; tabs slide
  their indicator (one Motion `layoutId` per tab list); quiet links draw their underline in; cards
  lift and tilt toward a fine pointer (CSS variables set by one delegated listener, desktop only);
  a tick draws itself when a key is saved or a toast succeeds; a small burst of accent flecks
  marks a successful submit; an invalid field shakes once; the bell rings once on a new item;
- **lists**: Home's recent searches rise in a 40 ms stagger on their first load in a tab, never on
  a refetch;
- unchanged from R-1: page enter, the nav pill, the day/night knob, tile pops, pulses and shakes,
  odometer counts, racing progress bars, the ticker, Pip, the stamp and the one-time confetti, and
  annotations drawing in.

Kept rules over requests: the sliding nav indicator is the R-1 nav pill (a shared `layoutId`); a
tilt on touch would fight scrolling, so tilt is mouse-only; the typed placeholder stops while the
field has focus or text, so it never competes with typing.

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
| Mode | a characterful display face, soft rounded speech-bubble containers | Bricolage (R-1), Playfair Display (ui-7), Josefin Sans (UI-8); bubbles, radii |
| Crew by Tubik | bold illustrated character, scroll-told story | Pip, the welcome page's three beats |
| Pitch | the site behaves like the product: the welcome demo is the real grid component | welcome beat 2 uses `GridBlock` |
| Metadrop | racing progress bars and live activity | per-lead-type bars, the ticker |
| Enpower, Ventriloc | data drawn into the page, animated | the map filling, the workbook unfolding |
| The Web Can Do What!? | cards that tilt with perspective | `lift` cards (UI-8: mouse pointers only) |
| Depo Studio | a tile collage that shifts; a playful 404 | sticker collage, Pip lost on the map |

## 11. The logo (UI-8)

**The mark is a surveyor's compass on one tile of the map.** The tile is a rounded square of
`surface` with an `outline` border and the 3×3 survey grid drawn in `rule-strong`; one square, top
right, is explored in honey (`sunflower`); a compass needle, its north half in the interaction
colour and its tail hollow, points from the centre into that square. It says "where to next" in one
glyph and belongs with Pip (the expedition guide, drawn in the same ink outlines and flat fills)
and with the territory grid (the tile is one of its tiles). Drawn in tokens only, so both themes
come for free; below 20 px the grid lines drop and the needle carries the mark (the favicon,
`web/public/mark.svg`, is the same drawing with a dark-mode media query, since a favicon can't read
the page's tokens).

**The wordmark** is the name in Josefin Sans 700, tracked open (+0.015 em), with its "oo" drawn as
**binoculars**: two lenses on a hinge at x-height, with a glint of amber in one lens (Pip's own
binoculars, set as letters). The visual name is `aria-hidden` and a plain `sr-only` name is read
instead; a name without "oo" is set plainly (`brand/name.ts` is the one constant).

Directions studied (shown side by side at 16, 32 and 64 px on `/specimen`, "The mark"):

| Direction | Idea | Verdict |
|---|---|---|
| A, the route | the R-1 grid redrawn with a dotted route to a flag | at 16 px the route and flag melt into noise, and it reads as a board game more than a map |
| **B, the compass tile (shipped)** | the needle points into the explored square | the only one that holds at 16 px (tile + needle), at hero size it shows the survey grid, and it moves naturally: the needle settles, nudges and searches |
| C, the notebook | a notebook with a ribbon and a route | the most literal (it says book, not field), a plain rectangle at 16 px, and it competes with the workbook drawing on the tour |

Motion: the entrance plays once per browser session and lasts 1.1 s (the grid lines draw in at
80 ms steps and the explored square pops, while the needle, there from the first frame, swings through most of a turn and settles
with one overshoot); on hover the needle turns 16° and springs back, and the header link presses like every
button; while any search runs (`GET /queue`, polled every 10 s by the header) the needle searches,
a slow swing that pauses off-screen and in hidden tabs. Under reduced motion the mark is still.

