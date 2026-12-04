---
name: Fieldbook
description: The surveyor's notebook at first light (Amber Walnut Morning). Every search is an expedition across a map that fills in tile by tile.
colors:
  ink: "#2e1f15"
  ink-2: "#5e4a3a"
  paper: "#fbf3e6"
  paper-2: "#f3e6d2"
  surface: "#fffaf2"
  rule: "#e6d5bd"
  rule-strong: "#8a7158"
  outline: "#2e1f15"
  navy: "#8a4b12"
  on-navy: "#ffffff"
  tangerine: "#f39a6b"
  tangerine-soft: "#fbdcc8"
  tangerine-deep: "#9a3d12"
  mint: "#9cc18a"
  mint-soft: "#dcebd2"
  mint-deep: "#3d6a2c"
  sky: "#8fb3d9"
  sky-soft: "#dbe7f3"
  sky-deep: "#2f5a86"
  sunflower: "#efc76a"
  sunflower-soft: "#f8eac6"
  sunflower-deep: "#755000"
  on-accent: "#2e1f15"
  cream: "#fff4dc"
  score-low: "#ffc6bb"
  score-mid: "#ffe596"
  score-high: "#bdeccd"
  on-score: "#2e1f15"
  sun: "#fbe2b4"
  night-ink: "#f6ead8"
  night-ink-2: "#d4bfa3"
  night-paper: "#2b1d14"
  night-paper-2: "#34241a"
  night-surface: "#3e2b1f"
  night-rule: "#4e3828"
  night-rule-strong: "#9a8068"
  night-outline: "#1a110b"
  night-navy: "#f2b24c"
  night-on-navy: "#2b1d14"
  night-tangerine: "#eea27c"
  night-tangerine-soft: "#4a2c1f"
  night-tangerine-deep: "#f4b796"
  night-mint: "#a9c69a"
  night-mint-soft: "#2f3424"
  night-mint-deep: "#bcd6ad"
  night-sky: "#9fb9d6"
  night-sky-soft: "#2b2f38"
  night-sky-deep: "#b6cbe2"
  night-sunflower: "#e6cf8e"
  night-sunflower-soft: "#41331d"
  night-sunflower-deep: "#ead59c"
  night-on-accent: "#2b1d14"
  night-cream: "#fff1d6"
  night-sun: "#4a2f17"
typography:
  display:
    fontFamily: "Josefin Sans Variable, Noto Sans Devanagari, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "clamp(2.75rem, 6vw + 1rem, 5.75rem)"
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Josefin Sans Variable, Noto Sans Devanagari, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 3vw + 1.25rem, 3.75rem)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Josefin Sans Variable, Noto Sans Devanagari, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title-sm:
    fontFamily: "Josefin Sans Variable, Noto Sans Devanagari, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "-0.005em"
  lead:
    fontFamily: "Josefin Sans Variable, Noto Sans Devanagari, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "Josefin Sans Variable, Noto Sans Devanagari, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Josefin Sans Variable, Noto Sans Devanagari, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.4
  data:
    fontFamily: "Atkinson Hyperlegible Mono Variable, Noto Sans Devanagari, Noto Sans Arabic, ui-monospace, monospace"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.4
    fontFeature: "tnum"
  stamp:
    fontFamily: "Josefin Sans Variable, Noto Sans Devanagari, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.5
    letterSpacing: "0.06em"
rounded:
  tile: "6px"
  sm: "8px"
  md: "14px"
  lg: "22px"
  xl: "32px"
  pill: "999px"
spacing:
  graph: "28px"
  gutter: "16px"
  gutter-wide: "24px"
  card: "20px"
  stack: "20px"
  container: "76rem"
components:
  button-primary:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.on-navy}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-primary-lg:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.on-navy}"
    rounded: "{rounded.pill}"
    padding: "0 28px"
    height: "56px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.paper-2}"
    textColor: "{colors.ink}"
  button-quiet:
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    padding: "0 4px"
    height: "44px"
  speech-bubble:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "16px"
  brief-input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "56px"
  nav-link:
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "40px"
  nav-link-active:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.on-navy}"
    rounded: "{rounded.pill}"
  chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.data}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "32px"
  chip-selected:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.on-navy}"
    rounded: "{rounded.pill}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "20px"
  sticker-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "20px"
  example-tag:
    backgroundColor: "{colors.sunflower}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  stamp:
    backgroundColor: "{colors.mint}"
    textColor: "{colors.on-accent}"
    typography: "{typography.stamp}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  tile-done:
    backgroundColor: "{colors.tangerine}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.tile}"
    height: "40px"
  tile-running:
    backgroundColor: "{colors.tangerine-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.tile}"
    height: "40px"
  tile-queued:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.tile}"
    height: "40px"
  tile-failed:
    backgroundColor: "{colors.paper-2}"
    textColor: "{colors.ink}"
    rounded: "{rounded.tile}"
    height: "40px"
  tile-not-run:
    backgroundColor: "{colors.sunflower-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.tile}"
    height: "40px"
---

# Design System: Fieldbook

## Overview

**Creative North Star: "The Surveyor's Notebook"**

Every search is an expedition, and the page is the notebook it is recorded in, open on a walnut desk at first light (UI-8, "Amber Walnut Morning"). By day the ground is oat parchment with walnut ink; by night it is the walnut itself, with cream and oat text and amber glowing like a lamp. One sunrise glow falls from the top-right corner across every page, under a fine paper grain; there are no colour clouds and no frosted glass. Thick ink outlines draw everything; four morning fills (apricot, sage, dusty blue, honey; still named tangerine, mint, sky and sunflower) colour stickers, illustrations and the map's tiles. Pip, a round plover in a bucket hat with binoculars, is the expedition guide. The mark is a surveyor's compass on one tile of the map, its needle pointing at the one explored square. The territory grid is the map being explored: tiles pop in their lead type's colour as each part finishes, running tiles pulse in a wave, counts roll like an odometer, and a finished search lands a stamp.

Two densities share one world. Persuade surfaces (the welcome page) let the notebook carry the page: large Josefin Sans headlines with one word typed in and circled by hand, Pip at full size, a dotted route through the story. Operate surfaces (Home, the shell, the grid, New search) borrow the type, palette, outlines and one signature move (the map filling) and stay calm: ruled ledgers and flat cards on paper, amber for every action, colour reserved for data.

The world rejects the grey dashboard with one accent, the generic SaaS split hero with a row of feature cards, and the purple-glow AI look. Night is composed, not inverted: the room darkens to walnut, text warms to cream, accents soften, and stickers gain a soft glow in their own hue.

**Key Characteristics:**
- Parchment and walnut grounds lit from one corner, a fine grain, ink outlines (2 to 3 px), flat morning fills, soft walnut-tinted shadows.
- Amber (the `navy` token, kept by name) is the one interaction colour; the four accents are fills with ink text on them.
- Josefin Sans everywhere, 700 for headlines and the wordmark, 400/600 for reading (with `font-size-adjust` to lift its small x-height); Atkinson Hyperlegible Mono for figures.
- Rounded everything: pill buttons and chips, 22 px cards, 32 px speech bubbles, 6 px tiles.
- Springy, short motion from one token set: typing that stops, presses, sliding indicators, drawn ticks; loops only for "working" indicators; every animation has a reduced-motion path.
- Pip and hand-drawn annotations are decoration, never data.

## Colors

A restrained warm palette: walnut ink, one amber interaction colour, four morning accents used as fills, and a parchment ground with one sunrise glow (`sun`, decoration only, but text over it must clear AA), each with a composed night counterpart (the `night-` tokens). All colours live in `web/src/styles/index.css` on `[data-theme]`; Tailwind's own palette is switched off, so nothing outside these tokens compiles.

### Primary
- **Burnt Amber** (navy, the token name kept for its role): the interaction colour, and only that. Primary buttons, the active nav pill, tab and segment indicators, selected chips, checkboxes, the compass needle's north half, and the 3 px focus ring everywhere. White text on it clears 6.8:1. At night it becomes **Glowing Amber** (night-navy) with walnut text (night-on-navy), a lamp on the walnut desk. UI-8 moved it off the workbook's header navy: a navy on parchment read cold and corporate against the warm room, and the workbook keeps its own navy.

### Secondary
- **Apricot** (tangerine): local businesses and new registrations on the map, the hand-drawn circle and dotted route, the step markers, Pip's beak and legs. Its **soft** shade fills running tiles and icon wells; its **deep** shade is the only way tangerine appears as text ("start here", the greeting's "where to next?", the empty-brief warning, the caret).
- **Sage** (mint): hiring, tenders and app store tiles; success checks; Pip's hat; the finished-search stamp.
- **Dusty Blue** (sky): funding and news, digital audit; Pip's binocular lenses and hat feather.
- **Honey** (sunflower): decision-makers and tech stack; Pip's body; the explored square of the mark; the "Example" tags; text selection; the workbook action's finish glow; "not run (key missing)" tiles (its soft fill with a dashed deep border).

### Tertiary
- **Score fills** (score-low, score-mid, score-high): red, amber and green meaning carried over from the workbook, used only for scores. They stay light with dark text (on-score) in both themes.

### Neutral
- **Walnut Ink** (ink): text and the ink of outlines. Night: warm cream (night-ink).
- **Oak** (ink-2): secondary text and captions (7.6:1 on paper). Night: oat.
- **Parchment** (paper): the page; inputs sit on it inside raised bubbles. Night: walnut.
- **Sunken Parchment** (paper-2): bands, footer, row headers, hover fills, skeletons, progress-bar tracks.
- **Card Stock** (surface): raised cards, popovers, speech bubbles, secondary buttons, the mark's tile.
- **Hairline** (rule): ruled lines, 2 px section and card borders, the ledger's dividers.
- **Pencil** (rule-strong): control boundaries that must meet 3:1 (input borders, chip borders, hatching, quiet-link underlines, the mark's survey grid).
- **Outline** (outline): sticker and illustration outlines. Night: near-black walnut, so stickers keep a dark edge.
- **Cream** (cream): Pip's belly and eye highlights only.
- **Sunrise** (sun): the colour of the one glow from the top right; never a fill for a component.

### Named Rules
**The One Interaction Colour Rule.** Amber (`navy`) marks what can be pressed, focused or selected; nothing else is amber, and no accent ever marks something clickable on its own.

**The Fills Not Text Rule.** Bright accents are fills with ink (on-accent) on them. Text in an accent hue always uses that accent's `-deep` shade.

**The Tokens Only Rule.** Components name tokens, never hex values; a test fails on any hex colour in a component, and every day token must have a night counterpart.

**The Colour Is Never Alone Rule.** Lead-type accents repeat (nine lead types, four accents), so a block always names its lead type; tile states are always a glyph shape plus a label, with the fill only adding to them.

## Typography

**Display Font:** Josefin Sans (variable weight 100 to 700, lining figures)
**Body Font:** Josefin Sans (the same family, with its true italic; Noto Sans Devanagari and Arabic by unicode-range)
**Label/Mono Font:** Atkinson Hyperlegible Mono (tabular figures in cells, counts and block summaries)

**Character:** One geometric sans with 1920s sign-painter capitals, set in two weights, makes the whole hierarchy: it reads like the lettering on a surveyor's instrument case. Its x-height is small, so the root sets `font-size-adjust: ex-height 0.44` (16 px body reads at a comfortable size without changing the scale); display text and mono figures opt out. All faces are self-hosted; only the latin roman file is preloaded.

### Hierarchy
- **Display** (700, the fluid display size, 0.98 line height, -0.02em): the welcome hero and the style guide's title only. One per page.
- **Headline** (700, fluid section size, 1.02, -0.015em): welcome-page section headings; operate-page titles sit just under it.
- **Title** (700, 1.875rem, -0.01em): section headings on operate pages ("Recent searches", the plan), the big odometer counts.
- **Title small** (700, 1.25rem): grid block titles, card names, the speech bubble's label.
- **Lead** (400, 1.25rem): the paragraph under a hero or page title, held to about 46 to 60ch.
- **Body** (400, 1rem, 1.6 line height): reading text, 65ch measure.
- **Label** (600, 0.9375rem): buttons and navigation.
- **Data** (Mono 600, 0.8125rem, tabular): tile counts, part counts, chips.
- **Stamp** (Josefin 700, 1rem, 0.06em tracking, uppercase): the "Search complete" stamp, the only uppercase text in the system.

### Named Rules
**The Big Voice Rule.** Headlines are Josefin Sans 700, set large; tracking stays near zero (-0.01 to -0.02 em), because Josefin's round letters touch when set tight.

**The Real Italic Rule.** Italic text uses Josefin's true italic, never a slanted roman.

**The Tabular Figures Rule.** Any number that updates live (counts, odometers, cells) is tabular so it never shifts the layout.

## Layout

One centred column with a 76rem maximum and 16 px gutters (24 px from small screens up); full-bleed bands (graph-paper heroes, sunken trust and footer bands) run edge to edge and place the column inside. Heroes use a 12-column grid at desktop (headline and bubble across seven, Pip across five) and collapse to a single stack on phones, with Pip shrinking to the top right beside the headline. Card lists run one, two, then three columns with 20 px gaps; cards pad 20 px (28 px for the plan panel on larger screens). Section rhythm is generous: 48 px to 96 px of vertical padding on bands, 2 px hairline borders between them. Targets are at least 40 px tall for nav and chips and 44 to 56 px for buttons and the brief field. The territory grid is a real table of 40 px tiles with a minimum width of 4.5rem each, scrolling horizontally inside its card rather than shrinking.

**The Ruled Ground Rule.** The graph-paper pattern belongs to the welcome and Home heroes (the map's own places); notebook ruling belongs to empty states; data views sit on plain paper under the one glow.

## Elevation & Depth

Depth is soft and warm: every shadow is tinted from ink (a separate rgb channel token, deeper at night) and stacks a tiny zero-blur lip under a soft, negative-spread blur, so objects read as cut paper lifted off the page. Three elevations cover the interface, plus the sticker's own shadow. At night, stickers add a glow in their accent hue; nothing else glows.

### Shadow Vocabulary
- **Resting** (shadow-sm): grid block cards and recent-search cards on the page.
- **Raised** (shadow-md): the primary button at rest, the plan panel.
- **Lifted** (shadow-lift): the hero speech bubble, popovers and menus, the primary button and sticker cards on hover.
- **Sticker** (the sticker shadow, with the night accent glow): every sticker, always with its 2.5 px ink outline.

### Named Rules
**The Lip Plus Blur Rule.** A zero-blur offset only ever appears as a small lip under a soft blur; a hard offset block shadow on its own is not part of this world.

**The No Nesting Rule.** Cards sit on paper or on bands; cards never sit inside cards.

## Shapes

Everything is rounded, and roundness scales with importance: tiles 6 px, small tags 8 px, inputs and the stamp 14 px, cards and popovers 22 px, speech bubbles and the empty state 32 px, and every button, chip, nav link and progress bar a full pill. Two silhouettes define the world:

- **The speech bubble**: card stock, a 3 px ink border, 32 px corners, the lifted shadow, and a triangular tail (an inline SVG, ink stroked) pointing at Pip. It holds Pip's lines and the hero's brief input; the tail hides below large screens.
- **The sticker**: a 2.5 px ink outline, a flat fill, the sticker shadow, and a slight tilt (about -8 to 6 degrees) where it is decorative: "Example" tags, step markers, lead-type swatches, Pip's tile island, the find cards on the welcome page and the ready-made search cards.

Illustrations (Pip, the mark, the workbook drawing, find icons) share one hand: ink outlines of 2.5 to 3 px, round caps and joins, flat accent fills. The mark is a surveyor's compass on one map tile: a card-stock tile with an ink outline and the 3 by 3 survey grid in pencil, one square explored in honey, and a needle (amber north half, hollow tail) pointing into it. Below 20 px the grid drops and the tile and needle carry it. The wordmark is the name in Josefin 700, tracked open, its "oo" drawn as binoculars.

**The Tilt Is Decoration Rule.** Rotation belongs to stickers and labels around data, never to data itself, controls or text blocks.

## Components

### Buttons
Tactile and pill-shaped; every pressable thing presses.
- **Shape:** full pill; 44 px tall (56 px large).
- **Primary:** amber fill, on-navy label at 600, raised shadow; hover lifts 1 px to the lifted shadow. One filled primary per view.
- **Secondary:** card stock with a 2 px ink border; hover fills with sunken paper. Always the outlined partner of a primary ("Try a ready-made search").
- **Quiet:** ink text with a resting pencil underline; on hover an ink underline draws in from the left over it (`link-draw`).
- **Press:** scale to 0.96 instantly on press, spring back on release with the CSS spring easing; disabled at 55 % opacity. A successful submit throws a small burst of accent flecks from the button. Reduced motion removes the scale and the burst.
- **Focus:** the global 3 px amber outline at 2 px offset, on every control.

### Chips
- **Style:** card stock, a 2 px pencil border, data-size 600 label, pill shape, 32 px tall.
- **State:** hover darkens the border to ink; selected fills amber with on-navy text. Status pills on cards use sunken paper without a border.

### Cards / Containers
- **Corner Style:** 22 px (32 px for the plan panel and empty states).
- **Background:** card stock on paper.
- **Shadow Strategy:** resting by default; sticker cards use the sticker outline and lift on hover.
- **Border:** 2 px hairline for operate cards; 2.5 px ink outline for stickers; dashed pencil for empty states.
- **Lift:** cards that open something lift 3 px and tilt up to 3 degrees toward a mouse pointer (`lift`); never on touch.
- **Ledger:** where several equal cards would sit side by side (Home's status board), they become one ruled ledger: cells divided by 2 px hairlines inside one rounded frame.
- **Empty states:** Pip speaks the title in a typed speech bubble on a ruled notebook page, with the next step beneath.
- **Internal Padding:** 20 px.

### Inputs / Fields
- **Style:** paper fill inside a card-stock bubble, a 2 px pencil border, 14 px corners, 56 px tall, large text; the placeholder types example briefs (static under reduced motion) and ends with an ellipsis.
- **Focus:** the border turns amber and the amber focus ring shows.
- **Error:** the field shakes once, and the hint line beneath switches to a deep tangerine, semibold message, announced politely; the field keeps focus.
- **Toggles and segments:** the knob slides on the CSS spring; the selected segment is an amber pill that slides between options (a Motion `layoutId`).

### Navigation
A sticky, solid header in the same sunlit paper as the page (it keeps its place through route changes) with a 2 px hairline beneath: the wordmark (the mark plays its entrance once per session, nudges its needle on hover and searches while a search runs), pill-shaped links in ink-2 at label size, and an amber pill behind the active link that springs between links (the snappy spring). Hover fills sunken paper. Below desktop the links move into a "Menu" popover (outlined pill trigger, a 22 px card-stock popover with an ink border that scales out of its trigger). The status indicator, inbox bell, sound and day/night switches sit at the right. Tabs on the run, project and Sources pages slide one amber indicator (a line, or a pill on the run page) between tabs.

### The Territory Grid (signature)
One card per lead type, its accent set as the block's accent: a tilted accent swatch and a Josefin title, a mono summary of parts, a Josefin odometer of new finds, a pill progress bar that fills in the accent, then a table of 40 px tiles. Tile states, each a glyph shape plus a label:
- **done:** accent fill, ink glyph and count; pops in (scale from 0.55 with a small overshoot).
- **exploring (running):** soft accent fill, 2 px accent border, a pulse ring staggered in a wave by position (paused off-screen).
- **waiting (queued):** card stock with a hairline border.
- **partly done:** bottom half accent, top half soft accent, accent border.
- **failed:** sunken paper with a pencil border and a crossed glyph; shakes once. A failure among finished sources is a corner triangle instead.
- **skipped (budget):** hatched with pencil lines: texture, never colour.
- **not run (key missing):** soft sunflower with a dashed deep-sunflower border and a key glyph; links to the key's setting.
- **nothing planned:** a dashed hairline outline.
At most six tiles animate per frame, tiles never animate on load, and colour changes never transition (the transform pop carries the change).

### Pip
A sunflower plover with a cream belly, tangerine beak and legs, mint bucket hat, sky binocular lenses and a 3 px outline. Five states: **idle** (blinks on mount, tilts its head on hover), **thinking** (head tilted, eyes up, a thought bubble of cycling dots), **exploring** (binoculars raised, a gentle bob), **celebrating** (wings up, a hop, sparkles, once), **oops** (worried brows, a sweat drop, one shake). Loops run only in view and never under reduced motion. Pip is aria-hidden unless its pose is the only content, never covers data and never speaks for a number.

### Annotations
Hand-drawn tangerine marks that draw themselves in once on entering the viewport: a loose circle around one word, an underline, or a dotted route (deep tangerine dots) that leads from Pip toward the thing that matters. Under reduced motion they appear already drawn.

### Celebration
When a search finishes: a mint sticker stamp lands (from 1.8 times scale and a -14 degree tilt to -6 degrees on the bouncy spring) beside the activity bar, a 28-piece confetti burst in the four accents flies once, and the workbook action rings with a sunflower glow three times. Never on reload. Reduced motion: the stamp fades in, no confetti, a still ring.

### Motion
Durations: instant 80 ms (focus, tooltips), fast 160 ms (press, hover, exits), normal 280 ms (panels, page enter, tile pop), slow 400 ms (one hero move per view, shakes, progress bars), story 700 ms (welcome beats, annotation draws), intro 1.1 s (the logo's whole entrance, the needle swinging throughout), loop 1.6 s (one cycle of a working loop). Typing: 45 ms a character in, 22 ms out, a 2.4 s hold, a 1.06 s caret blink. Tilt: 3 px lift, 3 degrees at most. Easings: enter (a fast-out curve) for arrivals, move for slides and indicators, exit (faster than entering) for leaving, and a CSS spring with one 6 % overshoot (`cssSpring`) for press release, the toggle knob and tile pop. Springs: press (500/30), snappy (380/30), gentle (170/22), bouncy (420/14, playful moments only). Lists stagger 40 ms on their first load only, never more than 300 ms in all. Page changes fade and rise 8 px through View Transitions with the header held still, never on first paint; popovers scale out of their trigger. Only transform and opacity animate (plus SVG stroke drawing). Typed text is in the DOM from the first paint, its untyped rest transparent, so nothing shifts and screen readers read it whole.

**The Working Loops Rule.** Nothing loops except indicators of work in progress (running tiles, thinking and exploring Pip, the typed placeholder, a waiting caret, the mark's needle while a search runs, skeletons), and those pause off-screen.

**The Reduced Motion Rule.** Under reduced motion there is no travel, no loops, no typing, no tilt, no bursts and no shakes; typed text shows its final words, the mark is still, and opacity and colour feedback stay, shortened to 120 ms.

## Do's and Don'ts

### Do:
- **Do** use amber (the `navy` token) for every primary action, selection and focus ring, and nothing else.
- **Do** put ink text on bright accent fills, and use the `-deep` shade whenever an accent colours text.
- **Do** name colours, radii, shadows, durations and easings through the tokens (`--fb-*`, the Tailwind theme, `motion/tokens.ts`); keep the CSS and TS motion values equal.
- **Do** pair a filled amber primary with an outlined secondary when a view offers two paths.
- **Do** show tile and status meaning as glyph shape plus label, with colour only adding to it.
- **Do** label invented demo content with a sunflower "Example" sticker and keep it free of numbers.
- **Do** give every animation a reduced-motion path and pause working loops off-screen.
- **Do** compose night deliberately: every day colour token has a night value.

### Don't:
- **Don't** use an accent to mark something clickable, or set body text in a bright accent.
- **Don't** use hex values, Tailwind palette colours or ad hoc shadows and radii in components.
- **Don't** use em-dashes in UI copy.
- **Don't** use a hard offset block shadow on its own; the zero-blur lip always sits under a soft blur.
- **Don't** set uppercase, letter-spaced labels above headings; the stamp is the only uppercase text.
- **Don't** put Pip, illustrations or tilted stickers on top of data, or let Pip stand in for a number.
- **Don't** nest cards inside cards.
- **Don't** loop decorative motion, animate tiles on load, or transition tile colours.
- **Don't** add colour clouds, frosted glass or a second glow: the one sunrise from the top right is the only gradient on the ground.
- **Don't** use smooth colour gradients or photographs in illustrations; hard-stop pattern fills (the partly-done half fill, hatching, graph ruling) are the only gradients.
