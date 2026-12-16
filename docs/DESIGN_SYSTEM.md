# Design system — Housekeeping Board

Look: **"Cervo, made for work."** Warm cream ground, forest-green ink, square flat surfaces, a status dot taken from Cervo's open/closed marker, and room numbers set in a monospace like door plates. Sources and reasons are in [UI_AUDIT_CERVO.md](UI_AUDIT_CERVO.md).

Status: **approved** 2026-12-16; implemented in `frontend/`.

---

## 1. Principles

1. **Status first.** A glance tells you how many rooms are Occupied, Dirty, Ready, and which ones.
2. **One primary action per room sheet**, filled forest, at the bottom within thumb reach.
3. **Colour means status.** Chrome stays cream, forest and grey; colour appears only on status.
4. **Status is never colour alone**: dot + icon + word (PRD §6).
5. **Flat and square.** Borders separate things; only the floating sheet has a shadow.

## 2. Colour tokens

```css
:root {
  /* ground and surfaces */
  --ground:   #F3EFEC;  /* Cervo cream: the page */
  --surface:  #FBF9F7;  /* cards, sheet: one step lighter */
  --raised:   #EAE4DF;  /* pressed / selected tab */
  --field:    #E5CCC1;  /* Cervo blush: guest page ground only */

  /* lines */
  --border:   #E0D9D2;  /* card edges, ~1.2:1 */
  --rule:     #EBE6E1;  /* rows inside a card */
  --control:  #BFB6AD;  /* inputs, outlined buttons at rest */

  /* text */
  --text:     #232323;  /* Cervo ink, 13.7:1 on ground */
  --muted:    #5E6359;  /* secondary, 5.4:1 on ground */
  --primary:  #384133;  /* Cervo forest: primary button fill, focus ring, active tab */
  --on-primary: #F3EFEC;/* 9.3:1 on forest */

  /* status: dot (graphic) / pill bg / pill text */
  --occupied-dot: #384133;  --occupied-bg: #E6E4DF;  --occupied-ink: #384133;
  --dirty-dot:    #DB9075;  --dirty-bg:    #F6E3DA;  --dirty-ink:    #7A3A24;  /* 6.9:1 */
  --ready-dot:    #8CB985;  --ready-bg:    #EBF4EA;  --ready-ink:    #2F5A2A;  /* 7.1:1 */

  /* alerts */
  --review:   #A4553A;  /* "Needs review" count badge, cream text 4.7:1 */
  --error-bg: #384133;  /* error banner: Cervo's forest announcement bar */
}
```

Rules
- Terracotta `#DB9075` and sage `#8CB985` are **never text**. They're dots, next to the dark ink of the same hue.
- No pure white, no pure black, no gradients.
- Dark mode: not in scope.

## 3. Typography

Fonts (Google Fonts, free): **Geist** for text, **Geist Mono** for room numbers and counts only.

```html
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@500&display=swap" rel="stylesheet">
```

| Token | Size / line height | Weight | Face | Used for |
|---|---|---|---|---|
| `--fs-title` | 22 / 28px | 600 | Geist | Screen title ("Rooms") |
| `--fs-room` | 28 / 32px | 500 | Geist Mono, tabular | Room number on a card |
| `--fs-room-lg` | 40 / 44px | 500 | Geist Mono | Room number in the sheet |
| `--fs-body` | 16 / 24px | 400 | Geist | Tasks, notes, buttons |
| `--fs-small` | 14 / 20px | 400–500 | Geist | Assignee, meta, tab labels |
| `--fs-label` | 12 / 16px | 500 | Geist | Pills, counts in tabs |

- Sentence case everywhere. Tracking 0.
- The only uppercase tracked text is the wordmark in the top bar (Cervo's one survivor): 14px, 0.2em.
- Nothing below 12px.

## 4. Shape, space, motion

| Token | Value |
|---|---|
| Radius | `0` on cards, buttons, inputs, sheet. Pills/dots fully round. |
| Border | 1px `--border` on cards; 1px `--control` on inputs and outlined buttons |
| Shadow | Only the bottom sheet: `0 -8px 24px rgb(35 35 35 / .12)` |
| Spacing base | 4px. Page margin 16px (phone), 24px (desktop). Card padding 16px. Card gap 8px (phone), 12px (desktop). |
| Tap target | min 44px tall; primary button 52px |
| Ease | `--ease: cubic-bezier(0.77, 0.2, 0.05, 1)` (Cervo's curve) |
| Durations | sheet 400ms, tab/press 150ms, colour 200ms |
| Reduced motion | sheet appears without travel; no scale effects |

## 5. Layout

### Phone (< 900px), the main target
```
┌──────────────────────────────┐
│ BUTLER · HOUSEKEEPING   Review(2) │  top bar 56px, cream
├──────────────────────────────┤
│ Rooms                        │  title
│ [Occupied 4][Dirty 3][Ready 3]│  segmented tabs with counts, sticky
├──────────────────────────────┤
│ ┌ 101 ──────────── ● Dirty ┐ │  room card
│ │ Ana · 1 task              │ │
│ └───────────────────────────┘ │
│ ...                          │
└──────────────────────────────┘
```
Tap a card → bottom sheet (85% height): room number, status pill, tasks, notes, assignee picker, then **one primary button** pinned to the bottom.

### Desktop (≥ 900px)
Three equal columns (Occupied, Dirty, Ready), each with its heading and count; the sheet becomes a right-side panel 420px wide. Max content width 1200px.

## 6. Components

| Component | Spec |
|---|---|
| **Top bar** | 56px, `--ground`, 1px bottom `--border`. Wordmark left; "Needs review" button right with a `--review` count badge (hidden when 0). |
| **Status tabs** | Segmented control, full width, 44px. Active: `--primary` fill, `--on-primary` text. Inactive: transparent, `--text`. Label "Dirty" + count in Geist Mono. |
| **Room card** | `--surface`, 1px `--border`, 0 radius, 16px pad, min 72px. Line 1: room number (mono 28px) left, status pill right. Line 2: assignee · open-task count in `--muted` 14px. "Arriving today" as a small outlined chip. Press: background `--raised`. |
| **Status pill** | 24px tall, round, `--x-bg` fill, 8px dot in `--x-dot`, icon 14px, word in `--x-ink` 12px/500. Icons: occupied = bed, dirty = spray/brush, ready = check. |
| **Primary button** | 52px, full width, `--primary` fill, `--on-primary` 16px/500 text, square. Pressed: 90% opacity. |
| **Secondary button** | Cervo's outlined button: 1px `--primary` border, `--primary` text, transparent. Hover/press: fills forest, text cream (no scale). |
| **Assignee picker** | Row of outlined chips with names; selected = forest fill. A "Clear" text button. |
| **Task / note rows** | Inside the sheet, separated by 1px `--rule`. Notes in `--muted` with a quote mark icon. |
| **Banner** | Cervo's announcement bar: `--error-bg` strip, cream text, "Retry" outlined in cream, close ×. |
| **Toast** (failed action) | Same strip, auto-hides after 4s. |
| **Empty group** | One muted line, centred in the column: "No dirty rooms. Nice." |
| **Skeleton** | Card outlines with `--raised` blocks, no shimmer (static, or a slow opacity pulse that respects reduced motion). |
| **Guest page** | `--field` blush ground (the one place it's used), a room select and a textarea with a 500-char counter, one primary "Send request". |
| **Focus** | 2px `--primary` outline, 2px offset, on everything focusable. |

## 7. Tailwind mapping (v4)

```css
@theme {
  --color-ground: #F3EFEC;   --color-surface: #FBF9F7;  --color-raised: #EAE4DF;
  --color-field: #E5CCC1;    --color-border: #E0D9D2;   --color-control: #BFB6AD;
  --color-ink: #232323;      --color-muted: #5E6359;    --color-forest: #384133;
  --color-cream: #F3EFEC;    --color-review: #A4553A;
  --color-dirty: #DB9075;    --color-dirty-bg: #F6E3DA; --color-dirty-ink: #7A3A24;
  --color-ready: #8CB985;    --color-ready-bg: #EBF4EA; --color-ready-ink: #2F5A2A;
  --color-occupied-bg: #E6E4DF;
  --font-sans: "Geist", system-ui, sans-serif;
  --font-mono: "Geist Mono", ui-monospace, monospace;
  --radius: 0px;
  --ease-cervo: cubic-bezier(0.77, 0.2, 0.05, 1);
}
```

shadcn/ui: usable, with `--radius: 0` and these colours mapped to its `--background`, `--foreground`, `--primary` and `--border` variables. Only the Sheet, Tabs and Button are worth pulling in.

## 8. Checks before shipping

- Contrast: every text pair above passes 4.5:1 (checked).
- One `h1` per screen; icons have labels; focus visible; reduced motion honoured.
- Run `web-design-guidelines` on the built UI and the Playwright phone smoke test.
