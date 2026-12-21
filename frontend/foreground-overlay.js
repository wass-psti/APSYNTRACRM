/**
 * CP-CRM-DROPDOWN-02A — shared viewport positioning for foreground menus.
 * Menus remain in their original DOM hierarchy and use the browser top layer.
 * Measured CSSOM rules keep positioning compatible with style-src-attr 'none'.
 */
import {
  registerOpenDropdown, getOpenDropdownDismiss
} from './dropdown-manager.js?v=cp-crm-dropdown-02a2-20261205';

const KINDS = new Set(['select', 'action', 'search', 'menu']);
const POSITION_TOLERANCE = 34;
const VIEWPORT_PADDING = 10;
let surfaceSequence = 0;

function supportsCssAnchorPositioning(doc) {
  const css = doc?.defaultView?.CSS;
  return !!css?.supports?.('position-anchor', 'auto') &&
    !!css?.supports?.('position-area', 'bottom span-left') &&
    !!css?.supports?.('position-try-fallbacks', 'flip-block,flip-inline');
}

function isMenuInsideViewport(menu, viewport) {
  if (!menu || !viewport) return false;
  const left = Number(viewport.left) || 0;
  const top = Number(viewport.top) || 0;
  return menu.left >= left - 1 && menu.top >= top - 1 &&
    menu.right <= left + viewport.width + 1 &&
    menu.bottom <= top + viewport.height + 1;
}

function isMenuAdjacentToAnchor(anchor, menu, tolerance = 16) {
  if (!anchor || !menu) return false;
  const horizontalOverlap = Math.min(menu.right, anchor.right) -
    Math.max(menu.left, anchor.left);
  if (!Number.isFinite(horizontalOverlap) || horizontalOverlap <= 0) return false;
  const belowGap = menu.top - anchor.bottom;
  const aboveGap = anchor.top - menu.bottom;
  return (belowGap >= -1 && belowGap <= tolerance) ||
    (aboveGap >= -1 && aboveGap <= tolerance);
}

export function isForegroundPositionValid(anchor, menu, viewport = null) {
  if (!anchor || !menu) return false;
  const values = [anchor.left, anchor.right, anchor.top, anchor.bottom,
    menu.left, menu.right, menu.top, menu.bottom, menu.width, menu.height];
  if (!values.every(Number.isFinite) || menu.width <= 0 || menu.height <= 0 ||
      anchor.right <= anchor.left || anchor.bottom <= anchor.top) return false;
  const horizontalOverlap = menu.right >= anchor.left - POSITION_TOLERANCE &&
    menu.left <= anchor.right + POSITION_TOLERANCE;
  const verticalGap = Math.min(Math.abs(menu.top - anchor.bottom),
    Math.abs(menu.bottom - anchor.top));
  if (!horizontalOverlap || verticalGap > POSITION_TOLERANCE) return false;
  if (viewport && Number.isFinite(viewport.width) && Number.isFinite(viewport.height)) {
    const left = Number(viewport.left) || 0;
    const top = Number(viewport.top) || 0;
    if (menu.right < left || menu.bottom < top ||
        menu.left > left + viewport.width || menu.top > top + viewport.height) return false;
  }
  return true;
}

/** Shared collision-aware placement for every custom dropdown family. */
export function calculateMenuPlacement(anchor, menu, viewport, {
  gap = 8, padding = VIEWPORT_PADDING, maxHeight = 370, align = 'start'
} = {}) {
  if (!anchor || !menu || !viewport) return null;
  const values = [anchor.left, anchor.top, anchor.right, anchor.bottom,
    menu.width, menu.height, viewport.width, viewport.height];
  if (!values.every(Number.isFinite) || anchor.right <= anchor.left ||
      anchor.bottom <= anchor.top || menu.width <= 0 || menu.height <= 0 ||
      viewport.width <= 2 * padding || viewport.height <= 2 * padding) return null;

  const left = (Number(viewport.left) || 0) + padding;
  const top = (Number(viewport.top) || 0) + padding;
  const right = (Number(viewport.left) || 0) + viewport.width - padding;
  const bottom = (Number(viewport.top) || 0) + viewport.height - padding;
  if (anchor.right <= left || anchor.left >= right ||
      anchor.bottom <= top || anchor.top >= bottom) return null;

  const width = Math.min(menu.width, right - left);
  const below = Math.max(0, bottom - anchor.bottom - gap);
  const above = Math.max(0, anchor.top - top - gap);
  const desiredHeight = Math.min(menu.height, maxHeight);
  const onTop = below < desiredHeight && above > below;
  const available = onTop ? above : below;
  if (available < 40) return null;

  const height = Math.min(menu.height, available, maxHeight);
  const preferredLeft = align === 'end' ? anchor.right - width : anchor.left;
  const x = Math.max(left, Math.min(preferredLeft, right - width));
  const y = onTop ? anchor.top - gap - height : anchor.bottom + gap;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

  return Object.freeze({
    left: Math.round(x * 100) / 100,
    top: Math.round(y * 100) / 100,
    width: Math.round(width * 100) / 100,
    maxHeight: Math.round(available * 100) / 100,
    placement: (onTop ? 'top-' : 'bottom-') + (align === 'end' ? 'end' : 'start')
  });
}

/** Backwards-compatible action-menu placement helper. */
export function calculateActionMenuPlacement(anchor, menu, viewport, {
  gap = 8, padding = VIEWPORT_PADDING
} = {}) {
  return calculateMenuPlacement(anchor, menu, viewport, {
    gap, padding, maxHeight: 370, align: 'end'
  });
}

/** Backwards-compatible select placement helper. */
export function calculateSelectMenuPlacement(anchor, menu, viewport, {
  gap = 7, padding = 9, maxHeight = 360
} = {}) {
  return calculateMenuPlacement(anchor, menu, viewport, {
    gap, padding, maxHeight, align: 'start'
  });
}

function currentViewport(win) {
  const visual = win?.visualViewport;
  return {
    left: visual?.offsetLeft ?? 0,
    top: visual?.offsetTop ?? 0,
    width: visual?.width ?? win?.innerWidth,
    height: visual?.height ?? win?.innerHeight
  };
}

/** CSSOM writes only to the existing same-origin bundled stylesheet.
 * This preserves the existing strict CSP and never adds inline style attributes.
 */
function getPlacementSheet(doc) {
  const sheets = Array.from(doc?.styleSheets || []);
  for (const sheet of sheets) {
    let url;
    try { url = new URL(String(sheet?.href || ''), doc.baseURI); }
    catch { continue; }
    if (url.origin !== doc.defaultView?.location?.origin ||
        !/^\/(?:APSYNTRACRM\/)?frontend\/(?:foreground-overlay|apsyntra-styles\.bundle)\.css$/.test(url.pathname)) continue;
    try {
      if (sheet.cssRules && typeof sheet.insertRule === 'function' &&
          typeof sheet.deleteRule === 'function') return sheet;
    } catch { /* A restricted stylesheet is not a positioning target. */ }
  }
  return null;
}

function validMenuId(menu) {
  const id = String(menu?.id || '');
  return /^[A-Za-z][A-Za-z0-9_-]{0,120}$/.test(id) ? id : null;
}

function createPlacementRule(doc, menu, maxHeight) {
  const sheet = getPlacementSheet(doc);
  const id = validMenuId(menu);
  if (!sheet || !id) return null;
  const inApp = menu.closest?.('#app');
  const dialog = menu.closest?.('dialog,[role="dialog"],.modal-backdrop');
  if (!inApp && !dialog) return null;
  // CRM form dialogs are rendered beside #app, not inside it. Use the same
  // viewport positioning without moving descendants out of their modal.
  const selector = inApp
    ? '#app #' + id + ':popover-open'
    : ':root #' + id + '#' + id + ':popover-open';
  const limit = Math.max(80, Math.min(1000, Number(maxHeight) || 370));
  // Measured viewport coordinates must not inherit an anchor area's containing
  // block or its flips; only the native-anchor fallback uses those properties.
  const ruleText = selector + '{position:fixed!important;position-anchor:none!important;' +
    'position-area:none!important;position-try-fallbacks:none!important;' +
    'inset:auto!important;left:-10000px!important;top:-10000px!important;' +
    'right:auto!important;bottom:auto!important;margin:0!important;' +
    'box-sizing:border-box!important;overflow-y:auto!important;' +
    'overscroll-behavior:contain!important;max-height:' + limit + 'px!important;}';

  let rule;
  try {
    const index = sheet.insertRule(ruleText, sheet.cssRules.length);
    rule = sheet.cssRules[index];
    if (!rule?.style?.setProperty) throw Error('CSSStyleDeclaration unavailable');
  } catch {
    if (rule) {
      try {
        const index = Array.from(sheet.cssRules).indexOf(rule);
        if (index >= 0) sheet.deleteRule(index);
      } catch { /* Do not alter another rule during failed cleanup. */ }
    }
    return null;
  }

  let disposed = false;
  let last = null;
  return {
    place(position) {
      if (disposed || !position) return false;
      try {
        // Internal list scrolling must not invalidate the entire stylesheet.
        if (last && last.top === position.top && last.left === position.left &&
            last.width === position.width && last.maxHeight === position.maxHeight) return true;
        rule.style.setProperty('top', position.top + 'px', 'important');
        rule.style.setProperty('left', position.left + 'px', 'important');
        rule.style.setProperty('width', position.width + 'px', 'important');
        rule.style.setProperty('max-height',
          Math.min(position.maxHeight, limit) + 'px', 'important');
        last = position;
        return true;
      } catch { return false; }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        const index = Array.from(sheet.cssRules).indexOf(rule);
        if (index >= 0) sheet.deleteRule(index);
      } catch { /* Never mutate other stylesheet rules on cleanup. */ }
    }
  };
}

/** Detect the Popover API; measured CSSOM placement is primary, with one
 * explicitly guarded native-anchor fallback for legacy TradeLink menus.
 */
export function supportsForegroundPopover(doc = globalThis.document) {
  if (!doc?.createElement) return false;
  const probe = doc.createElement('div');
  return typeof probe?.showPopover === 'function';
}

/** Open one independently managed surface without dismissing other surfaces. */
export function showForegroundPopover(menu, trigger, {
  kind = 'menu',
  onDismiss = null,
  onPlaced = null,
  onPlacementFailure = null,
  placement = null,
  gap = null,
  padding = null,
  maxHeight = 370,
  groupSide = false,
  allowAnchorFallback = false
} = {}) {
  const doc = menu?.ownerDocument;
  const win = doc?.defaultView || globalThis.window;
  if (!menu?.isConnected || !trigger?.isConnected || !KINDS.has(kind) ||
      typeof menu.showPopover !== 'function') return null;

  if (getOpenDropdownDismiss(doc, menu)) return null;
  if (!supportsForegroundPopover(doc)) return null;

  const resolvedGap = Number.isFinite(gap) ? gap : (kind === 'select' ? 7 : 8);
  const resolvedPadding = Number.isFinite(padding) ? padding :
    (kind === 'select' ? 9 : VIEWPORT_PADDING);
  const previousPopover = menu.getAttribute('popover');
  const previousId = menu.getAttribute('id');
  if (!menu.id) menu.id = 'aps-foreground-' + (++surfaceSequence);
  const resolvedPlacement = placement || (kind === 'action' ? 'bottom-end' : 'bottom-start');
  const align = resolvedPlacement.endsWith('-end') ? 'end' : 'start';
  if (groupSide) maxHeight = 1000;
  const placementRule = createPlacementRule(doc, menu, maxHeight);
  const anchorFallback = !placementRule && kind === 'menu' &&
    allowAnchorFallback && supportsCssAnchorPositioning(doc);
  // CSSOM measurement is the primary path. A legacy anchor surface may opt
  // into a hidden-until-validated fallback; all other components use their
  // existing Floating UI or native disclosure fallback.
  if (!placementRule && !anchorFallback) {
    if (previousId === null) menu.removeAttribute('id');
    else menu.setAttribute('id', previousId);
    return null;
  }

  let disposed = false;
  let raf = null;
  let observer = null;
  let unregisterDropdown = () => {};
  const canValidate = typeof win?.requestAnimationFrame === 'function' &&
    typeof trigger.getBoundingClientRect === 'function' &&
    typeof menu.getBoundingClientRect === 'function';

  if (!canValidate) {
    placementRule?.dispose();
    if (previousId === null) menu.removeAttribute('id');
    else menu.setAttribute('id', previousId);
    return null;
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    if (raf !== null && typeof win?.cancelAnimationFrame === 'function')
      win.cancelAnimationFrame(raf);
    raf = null;
    observer?.disconnect();
    observer = null;
    doc.removeEventListener?.('scroll', schedule, true);
    win?.removeEventListener?.('resize', schedule);
    win?.visualViewport?.removeEventListener?.('resize', schedule);
    win?.visualViewport?.removeEventListener?.('scroll', schedule);
    try {
      if (menu.matches?.(':popover-open')) menu.hidePopover();
    } catch { /* The menu may have been removed during a route change. */ }
    placementRule?.dispose();
    menu.classList.remove('aps-foreground-surface', 'aps-foreground-menu',
      'aps-foreground-' + kind, 'aps-foreground-pending');
    trigger.classList.remove('aps-foreground-anchor-' + kind);
    if (previousPopover === null) menu.removeAttribute('popover');
    else menu.setAttribute('popover', previousPopover);
    if (previousId === null) menu.removeAttribute('id');
    else menu.setAttribute('id', previousId);
    unregisterDropdown?.();
  }

  function placementFailed() {
    cleanup();
    if (typeof onPlacementFailure === 'function') onPlacementFailure();
  }

  function schedule(event) {
    if (event?.type === 'scroll' && menu.contains?.(event.target)) return;
    if (disposed || !canValidate || raf !== null) return;
    raf = win.requestAnimationFrame(() => {
      raf = null;
      measureAndReveal();
    });
  }

  function measureAndReveal() {
    if (disposed) return;
    if (!menu.isConnected || !trigger.isConnected) {
      cleanup();
      return;
    }
    const anchor = trigger.getBoundingClientRect();
    const before = menu.getBoundingClientRect();
    const viewport = currentViewport(win);
    if (placementRule) {
      const position = groupSide ? calculateGroupMenuPlacement(anchor,before,viewport) : calculateMenuPlacement(anchor, before, viewport, {
        gap: resolvedGap, padding: resolvedPadding, maxHeight, align
      });
      if (!position || !placementRule.place(position)) {
        placementFailed();
        return;
      }
    }
    const after = menu.getBoundingClientRect();
    const validPosition = anchorFallback
      ? isMenuAdjacentToAnchor(anchor, after) &&
        isMenuInsideViewport(after, viewport)
      : (groupSide ? groupMenuPositionValid(anchor,after,viewport) : isForegroundPositionValid(anchor, after, viewport)) &&
        isMenuInsideViewport(after, viewport);
    if (validPosition) {
      menu.classList.remove('aps-foreground-pending');
      const ready = onPlaced;
      onPlaced = null;
      ready?.();
      return;
    }
    placementFailed();
  }

  const dismiss = reason => {
    cleanup();
    if (typeof onDismiss === 'function') onDismiss(reason);
  };

  unregisterDropdown = registerOpenDropdown(trigger, menu, dismiss);
  if (!unregisterDropdown) {
    cleanup();
    return null;
  }
  trigger.classList.add('aps-foreground-anchor-' + kind);
  menu.classList.add('aps-foreground-surface', 'aps-foreground-menu',
    'aps-foreground-' + kind);
  if (canValidate) menu.classList.add('aps-foreground-pending');
  menu.setAttribute('popover', 'manual');

  try {
    menu.showPopover({source: trigger});
  } catch {
    // The measured CSSOM rule is already installed, so the optional source
    // anchor is not required for safe placement in this fallback.
    try { menu.showPopover(); }
    catch {
      cleanup();
      return null;
    }
  }

  if (canValidate) {
    doc.addEventListener?.('scroll', schedule, true);
    win.addEventListener?.('resize', schedule, {passive: true});
    win.visualViewport?.addEventListener?.('resize', schedule, {passive: true});
    win.visualViewport?.addEventListener?.('scroll', schedule, {passive: true});
    if (typeof win.ResizeObserver === 'function') {
      observer = new win.ResizeObserver(schedule);
      observer.observe(trigger);
      observer.observe(menu);
    }
    // Finish opening after the caller registers cleanup and before the first
    // paint. Later resize and scroll updates still share one animation frame.
    if (placementRule && (kind === 'action' || kind === 'menu') &&
        typeof win.queueMicrotask === 'function')
      win.queueMicrotask(measureAndReveal);
    else schedule();
  }
  return cleanup;
}
export function calculateGroupMenuPlacement(anchor,menu,viewport,{padding=10}={}){
 if(!anchor||!menu||!viewport)return null;
 const nums=[anchor.left,anchor.top,anchor.right,anchor.bottom,menu.width,menu.height,viewport.width,viewport.height];
 if(!nums.every(Number.isFinite)||anchor.right<=anchor.left||anchor.bottom<=anchor.top||menu.width<=0||menu.height<=0)return null;
 const left=(Number(viewport.left)||0)+padding,top=(Number(viewport.top)||0)+padding;
 const right=left+viewport.width-2*padding,bottom=top+viewport.height-2*padding;
 if(right-left<menu.width-1||bottom-top<40||anchor.right<=left||anchor.left>=right||anchor.bottom<=top||anchor.top>=bottom)return null;
 const height=Math.min(menu.height,bottom-top);
 const x=anchor.right+menu.width<=right?anchor.right:anchor.left-menu.width>=left?anchor.left-menu.width:Math.max(left,Math.min(anchor.right,right-menu.width));
 const y=Math.max(top,Math.min(anchor.top,bottom-height));
 return Object.freeze({left:Math.round(x*100)/100,top:Math.round(y*100)/100,maxHeight:Math.round((bottom-top)*100)/100,width:menu.width,placement:'group-side'});
}
function groupMenuPositionValid(anchor,menu,viewport){
 const expected=calculateGroupMenuPlacement(anchor,menu,viewport);
 return !!expected&&Math.abs(menu.left-expected.left)<=2&&Math.abs(menu.top-expected.top)<=2&&menu.height<=expected.maxHeight+2;
}

