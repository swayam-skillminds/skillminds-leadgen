---
version: 1
slug: "web-src"
primary_target: "web/src"
related_targets: []
---

# Surface: the Fieldbook web app (welcome, Home, shell, territory grid, style guide)

Scope: `web/src` for Phase R-1. Visitor modes: the welcome page is Persuade; Home, shell and grid are Operate.
Audience and job: everyday users and Skillminds staff start a search, watch it explore the map, download the workbook.
Constraints: pure API client, no CRM, no fake numbers (demo scenes unnumbered or labelled Example), WCAG 2.2 AA, reduced motion, 648-tile grid without jank.
Direction pinned by UI-REDESIGN-PROMPT.md (expedition, Pip, vivid palette, Bricolage + Atkinson, Motion). The direction roll was run for the record after the finish review; a brief-pinned direction beats the roll, so its assignment was not taken.
Build path: code-led (no image generation on this machine).

## Direction contract

THESIS: every search is an expedition and the page is the surveyor's notebook; the territory grid is the map being explored. It refuses the grey dashboard with one accent and the generic SaaS split hero with a row of feature cards.

OWN-WORLD: warm graph-paper ground (night: deep ink-blue sky), ink-navy text and outlines, four bright fills (tangerine, mint, sky, sunflower) on stickers and tiles, navy as the only interaction colour, Bricolage Grotesque 800 display at oversized sizes, Atkinson for body and data, speech bubbles and stickers with soft tinted shadows, hand-drawn tangerine annotations, Pip the plover.

STORY: a newcomer reads "Find your next customers" with the last word circled, types who they want into Pip's speech bubble, sees in three beats how the map gets explored, and leaves knowing it is free, public and polite. A returning user gets a greeting, a big New search and their real recent searches as mini-maps.

FIRST VIEWPORT: welcome, desktop: the headline set at display size across the left two thirds on graph paper, the circled word drawing in; beneath it the speech-bubble input with the filled "Start exploring" button and an outlined "Try a ready-made search"; Pip at the right on a tile island with binoculars, a dotted route from Pip to the input. Phone: headline, Pip small at the top right, input full width.

FORM: pinned by the brief (the pinned direction beats the roll; the dealt assignment, index 6, was not taken). seed:f9a81f801fffae01

Signature interaction: the map filling, a tile pops in its lead type's colour as each part finishes, running tiles pulse in a wave, counts roll like an odometer, and the finished search lands a stamp with Pip celebrating.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
