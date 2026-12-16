# Revision 111 — Add column toggle animation
Apply over Revision 110. The table header uses one 24 × 24 px button with an 18 px SVG plus; its expanded state rotates the SVG 45 degrees over 160 ms and colors it blue. Hover and expanded backgrounds share the same geometry and color. Closing resets the rotation and accessibility attributes. The existing separate popup close control is retained for covered/clipped header triggers and contextual-menu entry points. Reduced-motion preferences disable animation. No backend changes.

Verification: 18 targeted Node tests and isolated Chromium fixture using actual renderer, controller functions and CRM stylesheets with simulated create callback. Production build and authenticated integration not tested.
