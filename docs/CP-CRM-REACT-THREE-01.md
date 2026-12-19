# APSYNTRA CRM React and Three.js migration
## Direction
Use React and TypeScript for accessible controls, navigation, forms and tables. Use Three.js for a visual with a reason to be spatial, not as an application framework or a replacement for semantic HTML. Use the existing Lucide library for icons. Add libraries against a measured need, not by count. Keep signed domain clients, server authorization and public deployment behavior unchanged.

## First release
The Overview renders its existing signed dashboard immediately. A React/Three.js scene adds a decorative workspace illustration for supported desktop users after idle, with no animation loop, network data, input capture or new role checks. The existing artwork and controls remain available on phones, under reduced motion, when data saving is requested, or when WebGL cannot render. Only the visible dashboard can request the local 3D bundle. It is disposed when the route leaves and reuses the attached host when the shell preserves its DOM.

Measure: no initial Three.js request; a 240 KB compressed scene budget; no change in dashboard actions, keyboard operation, or accessible names; no production-record writes. Verify desktop rendering, context loss and route detach, phone and reduced-motion no-load, unsupported WebGL fallback, and exact hosted bytes for the new assets. Roll out only through green exact-head CI and the existing serialized deployment.

## Remaining migration
1. Replace the still-shipped Fund Tracker SolidJS views with React, beginning with a read-only presentation, then registry and filters, then approval, wizard, liquidation and voucher interactions. Remove Solid tooling only when no entry or tests still depend on it. Verify WAO/WASS/PSTI signed workflow parity including submitted values and attachment readback before rollout.
2. Replace remaining legacy app and shell DOM renderers in small slices using the existing React adapters where available. Use a route-to-renderer inventory so mixed applications are never counted as fully React. Verify direct routes, saved links, keyboard/mobile operation and the current role matrix for each slice.
3. Add Three.js only to appropriate visual surfaces across the apps. Never make routine work, authorization or fallback depend on WebGL. Maintain direct-to-main delivery after each slice clears its verified gates; retain standalone Boards and their workflows.
