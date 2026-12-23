// CP-FT-MOTION-32: which way a page enters.
//
// In the Monday original, moving to a menu item plays the new page in: most
// pages rise into place, and Ticket Queue comes in from the left. Measured off a
// screen recording of the original (frame-by-frame cross-correlation of the
// content area against its settled position, which is opacity-independent):
//
//   Create Ticket    dy +27px -> 0 over ~380ms, dx 0 throughout   (three entries)
//   Global L1 queue  dy +12px -> 0 over ~300ms, dx 0 throughout
//   Ticket Queue     dx -14px -> 0 over ~190ms, dy 0 throughout
//
// The page title only fades; it does not move. Slices of the Create Ticket card
// (header, logo strip, fields, footer) move in lockstep, so the whole view
// translates as one piece — there is no per-element stagger.
//
// Distance and duration are CSS custom properties, because the amplitudes above
// are read from a compressed recording and are estimates; the axis per route,
// which is what the eye actually registers, is not.

/** Routes that enter from the left rather than from below. */
const HORIZONTAL_ROUTES = new Set(['tickets']);

/**
 * 'x' for a page that slides in from the left, 'y' for one that rises.
 * A ticket detail route keeps the default, so opening a ticket out of the queue
 * does not slide sideways again.
 */
export function viewEnterAxis(route) {
 return HORIZONTAL_ROUTES.has(String(route || '')) ? 'x' : 'y';
}

export const VIEW_ENTER_CLASS = 'ft-view-enter';
export function viewEnterAxisClass(route) {
 return `ft-view-enter-${viewEnterAxis(route)}`;
}

/**
 * Tag the freshly rendered top-level blocks of a view so the CSS entrance plays.
 *
 * The classes go on the children, not on #main-content: that element is reused
 * across renders and its innerHTML is swapped, so an animation bound to it would
 * never re-trigger. The children are new nodes on every render, so a class on
 * them starts the animation exactly once — and because the next ordinary refresh
 * writes markup without the class, a data refresh does not replay it.
 *
 * Returns how many blocks were tagged.
 */
export function markViewEnter(main, route) {
 if (!main?.children) return 0;
 const axis = viewEnterAxisClass(route);
 let n = 0;
 for (const child of main.children) {
  // The live region is a fixed part of the shell, not part of the view.
  if (child.id === 'feedback') continue;
  child.classList?.add(VIEW_ENTER_CLASS, axis);
  n += 1;
 }
 return n;
}
