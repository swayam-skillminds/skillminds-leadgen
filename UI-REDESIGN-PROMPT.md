# UI Redesign Prompt: make Fieldbook fun

> **How to use this file.** Say: *"Read UI-REDESIGN-PROMPT.md and do Phase R-1."* Later UI
> phases say: *"Read UI-BUILD-PROMPT.md and UI-REDESIGN-PROMPT.md. Do Section A + Phase UI-N."*
> **Where the two files conflict, this file wins.** Everything in `UI-BUILD-PROMPT.md` that this file
> doesn't change still applies: the backend contract, the screens, the phases, the quality bar.

---

## 0. Run in auto mode

- **Don't ask the user any questions.** When there's a choice, take the option you would recommend,
  record it in the report under "Decisions taken" (what, why, what the alternative was), and keep going.
- **No sign-off stops.** UI-1's "stop and ask the user to approve the specimen" is replaced: pick the
  type, palette, mark and mascot yourself, and show them in the report with screenshots.
- Only stop when something breaks a **hard boundary** (section 2), or when the backend can't supply
  what a screen needs and the fix is outside the phase. In that case, write it in the report.
- Commit in small steps on the phase branch. Don't push, merge or open PRs unless asked.

---

## 1. The brief

The current UI is correct but **bland**: one navy accent, cool grey paper, almost no motion. It reads
like an internal tool. Here's what we want instead:

**Fieldbook should feel like a website people enjoy opening, not a tool they have to use.**
It's for **everyday users** as well as Skillminds staff: someone who has never heard of a
"lead type" or a "work unit" should be able to land, understand it in three seconds, start a search
and enjoy watching it run.

- **Fun and engaging:** personality, illustration, playful motion and small moments of delight.
- **Alive:** things respond to the cursor, to clicks and to the run's progress. Nothing feels static.
- **Clear underneath:** the fun sits on top of a layout that is clear, fast and accessible. Being
  playful never makes the UI less usable.

Treat it as a product website plus a web app that share one identity, in the spirit of the sites in
Eleken's *50 Best Website Design Examples* (https://www.eleken.co/blog-posts/best-website-design-examples).

### 1.1 What to take from the references

| Reference | Take this |
|---|---|
| **HeyFriends!** (heyfriends.studio) | A heavy headline with one word circled by hand; a friendly tone; generous whitespace; a filled primary CTA with an outlined secondary |
| **Ellipsus** (ellipsus.com) | Hand-drawn annotation marks (underlines, circles, arrows) that draw themselves in |
| **Hydra** (hydra.so) | A mascot with attitude; speech bubbles; bold flat colour with black outlines; microcopy that *is* the pitch |
| **Can't Unsee** (cantunsee.space) | Gamified feedback: progress bar, counters, an instant reaction to every choice |
| **Mode** (mode.com) | A characterful display face; soft rounded containers and speech-bubble shapes instead of rigid boxes |
| **Crew by Tubik** (crew.tubikstudio.com) | Bold illustrated characters; scroll-driven storytelling |
| **Pitch** (pitch.com) | The site *behaves like the product*; purposeful motion; confident, jargon-free copy |
| **Metadrop** (metadrop.com) | Racing progress bars and live activity moving across the screen; ideal for the live run |
| **Enpower** (enpowertrading.co.za), **Ventriloc** (ventriloc.ca) | Data drawn into the page with animated charts, not bolted on as widgets |
| **The Web Can Do What!?** (thewebshowcase.withgoogle.com) | Cards that flip and tilt with perspective |
| **Depo Studio** (depo.studio) | A modular tile collage that shifts as you scroll, and a playful 404 |

Recurring lessons from the article to follow: **bold oversized type** as the lead visual, **one
dominant element per view**, **motion that guides attention** (never motion for its own sake),
**interactivity as content**, a clear CTA hierarchy, microcopy with a voice, and the
**3-second rule** (a newcomer knows what this is and what to click within three seconds).

---

## 2. Hard boundaries (unchanged; fun never overrides these)

From `UI-BUILD-PROMPT.md` A.2 and A.9:

1. **Pure API client.** No scoring, dedup or estimation in the browser.
2. **No CRM, no outreach.** No status, notes, "contacted" or pipeline fields.
3. **No login screens.** Secrets are write-only and local-only, and are never displayed.
4. **No fake numbers.** Every count, chart and trend is real. Illustrations and animations can be
   playful, but a number on screen comes from the API. Demo scenes on the welcome page use **no
   numbers**, or are clearly labelled "Example".
5. **WCAG 2.2 AA:** keyboard everywhere, visible focus, axe clean, contrast checked in both themes.
   **Every animation has a `prefers-reduced-motion` fallback** (instant, or a simple fade).
6. **Performance:** the 648-unit grid still updates live without jank. Animate only `transform` and
   `opacity`, and keep decorative motion off the main thread's critical path.
7. **Score fills keep their meaning** (low/mid/high, the workbook's sibling colours), and states are
   still glyph + label, never colour alone.
8. **No em-dashes in UI copy.** One product-name constant.

---

## 3. What changes from `UI-BUILD-PROMPT.md`

### A.3 Identity: replaced

- **Name:** Fieldbook (still one constant).
- **Concept: every search is an expedition.** You tell Fieldbook who you're looking for; it sets
  out across the map, uncovers businesses tile by tile, and comes back with a workbook full of
  finds. The territory grid stops being a quiet status table and becomes **the map being explored**.
- **Personality:** curious, upbeat and helpful, like a friendly field guide. Confident, never
  silly when something goes wrong.
- **Voice:** plain English, second person, short sentences. Hide jargon by default:
  "search", "places", "kinds of business", "finds" instead of "run", "localities", "categories",
  "organisations". The precise term is still one click (or a tooltip) away for power users.
- **Mascot:** design one small character, the **expedition guide** (recommended: a little surveyor
  bird or fox with binoculars, drawn in the same outline style as the illustrations). It has 4 or 5
  states, built as animated SVG: *idle*, *thinking* (estimate loading), *exploring* (run in progress),
  *celebrating* (run done), *oops* (error, blocked source). It appears in empty states, first-run
  setup, the live run and errors, and never sits on top of data.
- **Illustration:** one consistent hand-drawn style: bold outlines, flat fills, a little texture.
  Use it for empty states, onboarding, the welcome page and 404. Hand-drawn annotation marks
  (circles, underlines, arrows) draw themselves in to highlight one thing per view.

### A.4 Tokens: replaced (keep the mechanics, change the look)

- **Colour is no longer "data only".** Build a **vivid, warm palette**: an anchor dark (keep a deep
  ink-navy, so the workbook stays a sibling) plus **3 or 4 bright accents** (recommended direction:
  tangerine, mint, sky, sunflower) and a warm off-white page. Accents can mark sections, lead types,
  illustrations and celebrations. Interaction (primary action, focus, selection) still uses **one**
  consistent colour so it's always recognisable.
- **Score fills** stay red / amber / green in meaning; restyle their tints to sit in the new palette.
- **Dark mode** is a "night expedition": deep ink background, glowing accents, not just inverted.
- **Type:** a **characterful display face** for headlines and big numbers (recommended: Bricolage
  Grotesque, OFL, self-hostable via Fontsource; pick another only with a reason) at oversized
  sizes, paired with **Atkinson Hyperlegible Next** for body and data (keep it for legibility),
  with the existing Noto fallbacks.
- **Shape:** soft, generous radii; speech-bubble and sticker shapes for callouts; subtle shadows
  and layering for depth. Drop "one radius" and "no cards inside cards" where they fight the
  style, but keep the hierarchy clear.
- **Still true:** every colour is a token in `styles/index.css` (no hex in components), light and
  dark sets, system-following with a switch. Update `src/conventions.test.ts` to the new rules
  (tokens only, no em-dashes) instead of deleting it.

### A.3 Motion: replaced ("state changes only" is gone)

Motion is now part of the identity. Build a **motion system** first (tokens: durations, springs,
easings, stagger) and use it everywhere.

- **Library:** `motion` (`motion/react`) for the app: springs, layout animations, shared-element
  transitions, gestures, exit animations. GSAP + ScrollTrigger is allowed **only on the welcome
  page** for scroll storytelling, if Motion's scroll APIs aren't enough. No other animation libraries.
- **Where motion lives:**
  - **Page transitions:** a short slide or fade; shared-element moves (a template card grows into the
    new-search page; a grid cell expands into its detail).
  - **Micro-interactions:** buttons press with a spring; hover lifts and tilts cards; toggles feel
    physical; inputs respond as you type.
  - **The grid as a map:** tiles flip or pop in with a spring when a unit starts and finishes; the
    "new finds" count rolls like an odometer; a soft pulse travels across running tiles; failed
    tiles shake once.
  - **Live activity:** a ticker of what's happening now ("Checking Google Maps in Andheri"),
    racing progress bars per lead type (Metadrop), the mascot exploring.
  - **Celebration:** when a run finishes, a short confetti or stamp burst, the mascot celebrates
    and the workbook button glows. Once per run, never on reload.
  - **Annotations** draw themselves in (SVG path drawing) to point at the one thing that matters.
- **Rules:**
  - UI transitions 150 to 400 ms; one "hero" animation per view at most.
  - No scroll-jacking inside the app (the welcome page may pin sections).
  - Nothing loops forever except clear "working" indicators.
  - Reduced motion turns everything into instant changes or simple fades, and the confetti off.
  - **Sound:** optional tiny sounds (run done, error) behind a setting, **off by default**.

### A.7 Information architecture: additions

- **Welcome page** (the front door at `/` for a first-time visitor, and always reachable):
  - **Hero:** an oversized headline with one hand-circled word (e.g. "Find your next 100
    **customers**"), the mascot, and a big "Describe who you're looking for" input as the primary CTA.
    A "Try a ready-made search" secondary.
  - **Scroll story, three beats:** *Tell us who* → *We explore the map* (an animated grid filling,
    labelled "Example", no numbers) → *Get your workbook* (a workbook that unfolds).
  - **What it can find:** one illustrated, tilting card per lead type, in plain English
    ("Businesses hiring developers", "Companies that just raised money", "Public tenders").
  - **Trust:** "Free public sources only. No logins scraped. Your keys never leave your machine."
- **Home** for returning users becomes friendly: a greeting, a big "New search" CTA, recent searches
  as illustrated cards, and the status board (A.7) restyled with live mini-maps.
- **New search:** "Describe what you want" is a **conversational input** with rotating example
  prompts typed in. Templates (presets) are an illustrated gallery. The stepper shows progress as
  a path with checkpoints, and the estimate rail reacts as you change things.
- **First-run setup** (UI-6) becomes a short, skippable, mascot-guided tour.
- **Empty, loading and error states** each get an illustration or mascot pose and one clear action.
  Loading uses skeletons shaped like the real content, not spinners. Errors stay precise
  ("Google Maps blocked us, retrying in 4 min") with a friendly tone around them.
- **404 page:** playful (the mascot lost on a map) with a way home.

### A.6 Skills: replaced (use these; read each `SKILL.md` before relying on it)

**Installed from the web in this project** (`.claude/skills/`, `.claude/agents/`; 2026-10-17):
- **`impeccable`** (`pbakaus/impeccable` v4.6.0, plus its four `impeccable-*` agents): design,
  critique, polish and animate a frontend. Its commands matter here: `shape`, `bolder`, `colorize`,
  `delight`, `animate`, `onboard`, `typeset`, `critique`, `audit`, `polish`. Its setup step runs
  `scripts/impeccable context`, which downloads a checksum-verified binary from the repo's GitHub
  releases on first use; if that fails, follow the skill's "Launcher unavailable" fallback.
  Its auto-run hooks (`settings.json`) were deliberately **not** installed.
- **`web-design-guidelines`** (`vercel-labs/agent-skills`): 100+ interface rules, including reduced
  motion; it fetches the current rules from GitHub. Use it as the final review.
- **`gsap-core`, `gsap-scrolltrigger`, `gsap-react`, `gsap-timeline`, `gsap-performance`**
  (`greensock/gsap-skills`): only for the welcome page's scroll story, if GSAP is used.

**Already installed, in the order to use them:**

| Stage | Skills |
|---|---|
| Audit the current UI | `taste-skill:redesign-existing-projects` (audit-first), `agent-skills:ui-design` (Audit) |
| Direction | `impeccable` (`shape`, then `bolder` / `colorize` / `delight`), `frontend-design:frontend-design`, `taste-skill:design-taste-frontend`, `taste-skill:high-end-visual-design`, `ecc:frontend-design-direction` |
| Design system | `ecc:design-system`, `agent-skills:ui-design` (Direction) |
| Motion | `ecc:motion-foundations` (tokens, springs, reduced motion; **load first**), `ecc:motion-patterns`, `ecc:motion-advanced` (SVG path drawing, text animation, gestures), `ecc:motion-ui`, `agent-skills:ui-animation` (springs, scroll, optional sound), `taste-skill:gpt-taste` (GSAP ScrollTrigger, welcome page only) |
| Interaction and flows | `agent-skills:product-design`, `ecc:make-interfaces-feel-better` |
| Iterate on the look | `ecc:gan-design` (a generator/evaluator loop scored against section 5) |
| Verify | `agent-skills:ui-verification`, `agent-skills:typography-audit`, `ecc:accessibility`, `ecc:frontend-a11y`, `ecc:browser-qa`, Vercel `web-design-guidelines` |
| Show it off | `ecc:ui-demo` (record a short walkthrough video for the report) |

---

## 4. Phase R-1: the redesign of the foundation

**Branch:** `ui-1b/playful` from `ui-1/foundation` (UI-1 is built and unmerged).

1. **Read** the skills above (they're installed). **Audit** the current UI-1 (shell, grid, `/specimen`)
   with the audit skills and take screenshots in both themes. List what makes it bland.
2. **Write the direction** in `docs/ui-design-direction.md`: concept, palette, type, shape, motion
   tokens, mascot sheet, illustration rules, voice and microcopy examples, and for each Eleken
   reference what was borrowed.
3. **Tokens and theme:** the new palette (light and night), the display face, radii, shadows and
   motion tokens. Keep the score fills' meaning. Update the conventions test.
4. **Brand:** a new mark that matches the mascot's style (the 3×3 survey grid can stay as its root),
   the wordmark in the display face, and the mascot as an SVG component with its states.
5. **Motion system:** shared springs and variants, a `useReducedMotion` path everywhere, page
   transitions in the router, the celebration component.
6. **Restyle the shell:** playful navigation with an animated active indicator, the inbox bell
   (wiggles on a new item), the status indicator (the mascot's mood can mirror system health), and
   the theme switch as a day/night toggle.
7. **Re-skin the territory grid as the map:** tile reveal, odometer counts, running pulse, the
   per-lead-type colour accents, and the celebration on completion. Prove it still keeps up at 648
   units (measure frame times and report them).
8. **Build the welcome page** (section 3, A.7), the new empty Home, and the 404.
9. **Turn `/specimen` into a living style guide:** palette, type scale, motion tokens (with replay
   buttons), the mascot's states, every grid state, buttons and cards in every state, both themes.
10. **Iterate** with `ecc:gan-design` until the rubric in section 5 scores at least 8/10 on every line.
11. **Amend `UI-BUILD-PROMPT.md`**: in A.3, A.4 and A.6, point to this file so later phases inherit
    the new direction.

**Acceptance:**
- Backend suite, `npm run lint && npm run typecheck && npm test`, Playwright e2e and axe all green.
- Every animation verified with reduced motion on and off.
- `ui-verification` and `typography-audit` sweeps clean; Lighthouse on the welcome page:
  Performance ≥ 90, Accessibility 100.
- 648-unit grid: frame times measured and reported, no dropped frames on a mid-range laptop.
- Screenshots (desktop and phone, light and night) of the welcome page, Home, shell, grid and
  style guide, plus a short `ui-demo` video, linked from `docs/ui-1b-report.md`.
- `docs/ui-1b-report.md`: what changed, "Decisions taken", measurements and open issues.
  Update `CLAUDE.md` (web architecture, the new conventions).

## 5. The rubric (score each 1–10; ship at ≥ 8 everywhere)

1. **3-second test:** a newcomer knows what this is and what to do first.
2. **Delight:** at least one moment per screen that makes you smile, and none that gets in the way.
3. **Alive:** hover, press, load, progress and completion all respond with appropriate motion.
4. **Identity:** it could only be Fieldbook (mascot, palette, type, voice); nothing looks templated.
5. **Clarity:** one dominant element per view; the hierarchy reads at a glance; the data is easy to scan.
6. **Plain language:** an everyday user understands every label without knowing the backend.
7. **Accessible:** keyboard, focus, contrast, screen readers and reduced motion all work.
8. **Fast:** no jank in the grid, no layout shift, quick first paint.
9. **Honest:** every number is real; errors say what happened and what to do.
