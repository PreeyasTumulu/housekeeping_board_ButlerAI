# UI audit — cervo.swiss (reference site)

Audited 2026-12-16 from the live site (`/en`, `/en/rooms`, `/en/events`, `/en/opening-hours`), at desktop width and at 375px.
Values below were read from the browser's computed styles and the site's own stylesheet, not guessed from screenshots.

**Verdict: yes, it helps, but only its materials, not its layout.** Cervo is a scrolling brand site for a mountain hotel. Our board is a working screen staff use many times a shift. We take its palette, its square flat surfaces, its outlined button and its open/closed status dot. We do not take its all-monospace, all-caps, wide-tracked type, which is hard to read at small sizes on a phone.

---

## 1. Typography

| Face | Where | Weights | Licence |
|---|---|---|---|
| **Maison Neue Mono** (registered on the site as `MaisonNeue`) | Everything: nav, headings, labels, buttons | 400, 700 | Commercial (Milieu Grotesque). **We can't use it.** |
| **Cutive Mono** (Google Fonts) | Long body paragraphs, typewriter feel | 400 | Free (OFL). It failed to load in our test, so the page fell back to Courier New. |

The whole site is monospace. That is its signature.

### Type scale in use

| Role | Size / line height | Tracking | Case |
|---|---|---|---|
| Wordmark on the hero | 90 / 130px | 0.33em (29.7px) | UPPER |
| Page title (`h1`) | 60 / 80px, 45 / 65px | 0.2em | UPPER |
| Section title | 30 / 40px | 0.03em | as written |
| Sub-heads, room names | 20 / 25px | 0.2em | UPPER |
| Nav, buttons, labels | 14–16 / 20–30px | 0.2em | UPPER |
| Body (desktop) | 16 / 20px | 0.025em | sentence |
| Body (phone) | 12–15px / 15–18px | 0.02em | sentence |
| Most-used size on the page | **12 / 30px, tracked 0.12em, UPPER** (102 elements) | | |

Observations
- Wide tracking (0.2em) on almost every label. Beautiful on a poster, slow to read in a list.
- Body line height of 20px on 16px text (1.25) is tight for paragraphs.
- Phone body text drops to 12px, below what we want for staff on the move.

## 2. Colour

| Name | Hex | Role on Cervo | Contrast notes |
|---|---|---|---|
| Forest | `#384133` | Main text, borders, button outline, filled sections | 9.3:1 on cream, 7.0:1 on blush |
| Ink | `#232323` | Body text | 13.7:1 on cream |
| Cream | `#F3EFEC` | Page ground (inner pages), text on forest | — |
| Blush | `#E5CCC1` | Page ground (home page, menu) | — |
| Terracotta | `#DB9075` | "Closed" dot | 2.2:1 on cream: **fails as text**, fine as a dot next to a word |
| Sage | `#8CB985` | "Open" dot | 1.9:1 on cream: **fails as text**, fine as a dot next to a word |
| Mint | `#EBF4EA` | Vegetarian menu ground | — |
| Scrim | `rgba(0,0,0,.4)` | Over hero video | — |

Five or six colours in all, warm and earthy, no pure white or black anywhere in the brand. Colour sits in large flat fields; there are **no gradients and no shadows**.

## 3. Components

| Component | How it's built | Use for us? |
|---|---|---|
| **Top bar** | Hamburger left, small wordmark, outlined "BOOK NOW" right. White, fixed. | Yes, the shape: name left, one action right. |
| **Button** | `1px solid #384133`, padding 10px 20px, square corners, uppercase tracked text. Hover: fills forest, text turns cream, `scale(1.05)`. | Yes, without the scale (feels jumpy on touch) and with sentence case. |
| **Status dot** (`.openclose`) | 1em circle after the label: terracotta = closed, sage = open. | **Yes, this is the best find.** Direct model for room status. |
| **Announcement bar** | Forest strip pinned to the bottom with a close ×. | Yes, for the error banner / "Needs review" notice. |
| **Full-screen menu** | Blush sheet, search field + columns of uppercase links, language switch. | Partly: the full-screen sheet idea for the room detail on phone. |
| **Framed boxes** | Text inside 1.5px forest borders (Events page). | Light version: 1px borders on cards. |
| **Line icons** | Hand-drawn outline pictograms, one stroke weight, forest. | Yes, the style: one outline set, one colour. |
| **Filters** (events, food menu) | Text toggles; the food menu switches its ground colour when a filter is on. | Idea only. |
| **Cookie banner** (Termly) | White, black filled buttons, a different sans. Covers about half the phone screen. | No. It's the one piece that breaks the brand. |

Shape language: **0px radius everywhere**, no shadows, borders 0.8–2.4px in forest. Breakpoints: 600, 900, 1200, 1800px.

## 4. Motion

- One signature curve: `cubic-bezier(0.77, 0.2, 0.05, 1)` at 0.5s, used for the menu sliding in. A fast start and a long soft landing.
- Everything else is short opacity/colour fades, 0.1–0.5s.
- **No `prefers-reduced-motion` rule** in the stylesheet.

We'll use the curve for the bottom sheet, and add a reduced-motion fallback.

## 5. Accessibility and quality findings

| Check | Result |
|---|---|
| `lang="en"`, viewport meta | Present |
| `h1` count on the home page | **8 `h1`s** (should be one) |
| Images | 65 total; 32 with empty `alt`, 1 with no `alt` |
| Links with no accessible name | 4 (Spotify links, partner logos) |
| Focus | `outline: none` appears twice in the CSS |
| Reduced motion | Not handled |
| Fonts | Cutive Mono failed to load here; falls back to Courier New |
| Weight | ~2.9 MB of images on first load, 4 autoplay videos, no `loading="lazy"` on images |
| Third parties | Google Tag Manager, GA, Facebook Pixel, Termly |
| Load (our test) | TTFB 267ms, DOM ready 485ms, load 1.0s |
| Cookie banner on phone | Covers about half the screen; "Accept" is first and filled |

None of these are things we'd copy. They tell us what to do better: one `h1`, real alt text, visible focus, reduced motion, nothing heavy.

## 6. Fit for the housekeeping board

| Cervo trait | Keep / adapt / drop | Why |
|---|---|---|
| Cream ground, forest ink | **Keep** | Calm, warm, high contrast (9.3:1). Matches the PRD's "clear and calm". |
| Blush | **Adapt**: one field only (the guest page) | As a full app ground it gets tiring over a shift. |
| Terracotta / sage dots | **Keep as dots**, add darker text tones | The light tones fail contrast as text. |
| Square corners, no shadows, thin borders | **Keep** | Flat and quiet, works for a working screen. Shadows only on the sheet that floats. |
| All-monospace type | **Adapt**: monospace only for room numbers and counts | Room numbers line up and look like door plates; body text stays readable in a grotesk. |
| Uppercase, 0.2em tracked labels | **Drop** (one exception: the wordmark) | Slow to read at 12px; the PRD wants no-instructions clarity. |
| Outlined button | **Keep** for secondary; filled forest for the one primary action | The thumb needs one obvious target per sheet. |
| Signature ease curve | **Keep** for the sheet | |
| Big hero video / photography | **Drop** | Not a marketing page. |

A note on the design skill we used (`design-taste-frontend`): it treats "cream with terracotta" and tracked uppercase labels as generated-UI clichés. That is why terracotta appears only as a small status dot, and the labels are sentence case. The palette still reads as Cervo because of the forest green and the warm cream, which are its strongest colours.

## 7. Fonts we can use instead

| Need | Pick | Why |
|---|---|---|
| Text (UI, body) | **Geist** (Google Fonts, OFL) | Neutral grotesk, good at 14–16px, closest in feel to the Maison Neue family |
| Room numbers, counts | **Geist Mono** (Google Fonts, OFL) | Same family as Geist, tabular figures, gives the Cervo monospace look where it helps |
| Alternative pair | DM Sans + DM Mono | If we want a slightly softer look |

Cutive Mono is skipped: thin strokes, poor at small sizes, and it didn't even load reliably on Cervo.

See [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) for the tokens and components, and [ui-preview/board.html](ui-preview/board.html) for a static mock of the board.
