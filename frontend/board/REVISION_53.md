# Board Revision 53 — Compact item terminology modal

Based on Revision 52. CSS-only change: cap desktop dialog at 500px with 408px minimum height when viewport permits, reduce internal padding and radio row spacing, use 14px option labels, and compact the footer. Retain existing hover, selection, close, and apply behavior. On narrow/short viewports, keep the modal within viewport bounds and allow vertical scrolling when necessary.

Isolated Chromium checks using the actual modal JavaScript and stylesheet (minimal board markup and mocked localStorage): desktop dimensions 500 × 408 at 1280 × 800 and 768 × 600; viewport containment and no horizontal overflow at 390 × 844, 320 × 568 and 900 × 350. Disabled/enabled Change, Change hover color and Cancel dismissal checked at desktop size. Full CRM integration and server-side terminology persistence are not verified; Revision 52 integration limitations remain.
