# TradeLink: All Documents row Actions

## Reproduced failure

A real pointer or touch activation reached the Actions button and opened the HTML popover. The measured CSSOM rule supplied fixed viewport coordinates, but TradeLink's native CSS-anchor fallback still applied `position-area` and `position-try-fallbacks`. The browser treated those coordinates as offsets inside the anchor area. The resulting rectangle was outside the viewport, so the existing placement guard immediately hid the popover and reset `aria-expanded`.

For example, in the 390 px Chromium fixture the trigger was at x=296 px, while the initial computed open menu was painted at x=1068 px before the guard closed it. This happened without an intercepted pointer event or stacking-order conflict, and also reproduced in the TradeLink React host acceptance. After the fix the same fixture placed its 370 px menu within x=10–380 px, and the menu items received pointer input.

## Fix and scope

The CSSOM rule now opts measured popovers out of native anchor areas and native flip behavior. The existing geometry calculator alone handles placement, viewport clamping, and above/below choice in this mode. The native-anchor fallback remains unchanged when a measured rule cannot be installed. No menu is moved in the DOM. The existing click delegation, keyboard focus restore, outside dismiss, and action eligibility remain unchanged. No z-index override, dependency, API, permission, or data change.

## Repeat the checks

- `node scripts/cp-tl-document-actions-browser.mjs` renders All Documents with fixture rows using the bundled stylesheet and a production-style CSP. It checks mouse/touch, toggle, outside click, Tab/Escape, row replacement, nested Change status, viewport placement, ordinary-role restrictions, and delegated actions on draft and approved rows across four widths and both themes. Its local HTTP routes never contact the production API.
- `node scripts/cp-crm-dropdown-02a-browser.mjs` covers shared overlay placement, listener cleanup, independent menus, and nested dismissal.
- `npm run build:tradelink-react && node scripts/cp-tl-react-02a-browser.mjs` checks the React host and its existing detail action and dialog.
- Install the configured Chromium with `npx playwright install chromium`, or set `CHROME_BIN` to an available Chromium binary. The TradeLink document-menu GitHub workflow runs the targeted browser regression on changes to the menu and shared positioning implementation.
