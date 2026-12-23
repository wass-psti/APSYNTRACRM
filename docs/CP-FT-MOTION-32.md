# CP-FT-MOTION-32 — page entrance animations

## Problem

In the Monday original, moving to a menu item plays the new page in: most pages
rise into place, and Ticket Queue arrives from the left. The CRM port swapped
`#main-content.innerHTML` and the new page simply appeared.

## What the original does

The original has **no page-level transition wrapper** — `App.jsx` renders the
active tab straight into `<main>`. What the recording shows is a whole view
mounting with the original's own entrance curve, from
`src/generated/theme-tokens.css`:

```css
@keyframes fade-up-in { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: translateY(0) } }
.animate-fade-up-in { animation: fade-up-in 220ms cubic-bezier(0.25, 1, 0.5, 1) both }
```

### Measured from the recording

Frame-by-frame cross-correlation of the content area against its settled
position. Correlation is opacity-independent, which matters: naive edge
detection drifts while a view fades in, because anti-aliased pixels cross the
threshold late and fake a movement that is not there.

| Transition | Horizontal | Vertical | Settle |
|---|---|---|---|
| Create Ticket (×3 entries) | **0 throughout** | +27 px → 0 | ~380 ms |
| Global L1 queue | **0 throughout** | +12 px → 0 | ~300 ms |
| Ticket Queue | −14 px → 0 | **0 throughout** | ~190 ms |

Two further findings:

- **The page title does not move.** It only fades. Measured separately: offset 0
  on every frame while its ink rose from 164k to 405k.
- **There is no stagger.** Slicing the Create Ticket card into header, logo
  strip, fields and footer and tracking each gave identical offsets at identical
  times — the view translates as one piece.

## Change

- `frontend/fueltrans/view-motion32.js` — which axis a route enters on, and
  tagging the rendered blocks.
- `frontend/fueltrans/view-motion32.css` — the two keyframes, the tokens and the
  reduced-motion opt-out.
- `frontend/fueltrans/app.js` — two call sites in `layout()`.
- `frontend/fueltrans-native.js` — loads the stylesheet into the shadow root.

Ticket Queue enters from the left; every other route rises. A ticket detail route
keeps the default, so opening a ticket out of the queue does not slide sideways
again.

### Why the class goes on the children

`#main-content` is **reused** across renders — `layout()` swaps its `innerHTML`
rather than replacing the element — so an animation bound to it would never
re-trigger. Its children are new nodes on every render, so a class on them starts
the animation exactly once.

### Why it does not replay on every refresh

The portal auto-refreshes. The tag is applied only when
`presentationChanged && markupChanged`:

- `presentationChanged` alone would fire on a route change that produced no new
  nodes.
- `markupChanged` alone would replay the entrance every time polled data arrived
  — the page would twitch every few seconds.

Because the next ordinary refresh writes markup *without* the class, a data
refresh cannot replay it even accidentally.

The live region (`#feedback`) is shell furniture, not part of the view, and is
never tagged.

## Tokens

Distance and duration are CSS custom properties on `:host`, because the
amplitudes above were read from a compressed recording and are estimates. The
axis per route — which is what the eye actually registers — is not an estimate.

```css
--ft-view-enter-duration: 300ms;
--ft-view-enter-distance-y: 22px;   /* the rise travels further */
--ft-view-enter-distance-x: 14px;   /* than the sideways entry */
--ft-view-enter-ease: cubic-bezier(0.25, 1, 0.5, 1);   /* the original's curve */
```

No `will-change`: a permanent compositor hint on every block of every page costs
more than the 300 ms it would save.

## Verified in a real browser

Headless Chrome, sampling the computed transform of an animating block every
frame — the same quantity measured off the original recording:

| Elapsed | Original (Create Ticket) | This change |
|---|---|---|
| ~45 ms | 78 % of travel remaining | 80 % |
| ~80 ms | 48 % | 48 % |
| ~115 ms | 37 % | 27 % |
| ~150 ms | 26 % | 14 % |
| ~245 ms | ~6 % | 1 % |

Matched through the first half, settling slightly sooner in the tail.

Also confirmed in the browser: Create Ticket animates on Y with `dx = 0` on every
frame; Ticket Queue animates on X with `dy = 0` on every frame; `#feedback` is
never tagged; and under `prefers-reduced-motion: reduce` the computed
`animation-name` is `none`, transform is `none` and opacity is 1 from the first
frame.

## Tests

`frontend/tests/fueltrans-view-motion32.test.mjs` — 11 cases: Ticket Queue is the
only horizontal route; a ticket detail keeps the default; unknown, empty and
missing routes fall back to rising; the class names match the stylesheet; every
top-level block is tagged with the same axis; the live region is skipped; a
missing or empty main is a no-op; a child without a `classList` does not stop the
rest; the entrance is bound to `presentationChanged && markupChanged`, not to
either alone; the stylesheet carries the original's easing, both keyframes, a
reduced-motion block and no `will-change`; and the sheet is loaded into the
shadow root.

Suite: `node --test frontend/tests/fueltrans-*.test.mjs` — 164 pass.
