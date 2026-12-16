# Revision 26 — Discussion popup refinements

Based on Revision 25. Generic formatting menu rows have no persistent selection background; selection remains accessible via aria-current. Hover highlights are preserved. List popups have 8px top/bottom padding. The active formatting buttons and calendar date highlights remain unchanged.

Discussion popovers use fixed viewport-relative positioning, measured drawer/viewport bounds, and resize observation. Native date, time, month, and year controls opt out of shared CRM field enhancers. The calendar uses constrained grid columns and vertical scrolling on short viewports.

Verification: existing 28 targeted Node tests passed against the supplied CRM frontend; module import and integration checks passed. Isolated Chromium fixtures with the original bundled CRM stylesheet and revised board stylesheet passed light/dark checks at 1560x860, 390x780, 320x500, and 260x400. Checks covered hover-only format selection, menu padding, bold active state, calendar geometry, navigation, and disabled Schedule. Avatar rendering was stubbed in the browser fixture. Live authenticated CRM and actual shared-enhancer runtime were not tested. Scheduling and discussion publishing remain unavailable without backend support.
