# Chatroom UI 01A

Chromium captures of the actual Chatroom host with synthetic conversations, contacts and RPC responses. Both builds used the same inputs and viewport dimensions. The comparison starts at 2fee336. No live account or message data appears here.

| Screen | Before | After |
|---|---|---|
| thread-1440-light | ![Before](before-thread-1440-light.png) | ![After](after-thread-1440-light.png) |
| inbox-390-light | ![Before](before-inbox-390-light.png) | ![After](after-inbox-390-light.png) |
| directory-768-dark | ![Before](before-directory-768-dark.png) | ![After](after-directory-768-dark.png) |
| group-390-dark | ![Before](before-group-390-dark.png) | ![After](after-group-390-dark.png) |
| details-1440-light | ![Before](before-details-1440-light.png) | ![After](after-details-1440-light.png) |
| thread-320-dark | ![Before](before-thread-320-dark.png) | ![After](after-thread-320-dark.png) |

## Reproduction

Build with `node scripts/build-chatroom-react-host.mjs`. Set CHROME_BIN to a Chromium executable and run `CAPTURE=../after node scripts/cp-chatroom-ui-01a-browser.mjs`. The harness verifies keyboard controls, focused search, filtered participant selection, unread and mention filters, local search within loaded messages, navigation, composer containment, Shift+Enter and sending. The optional --hosted flag fetches only five public static files, compares SHA-256 hashes with local files and runs the same fixture. It does not establish signed-in production delivery.

The initial run used the same typing probe before adding tests for the new controls. At 1440, 768, 390 and 320 pixels in light and dark mode, ten sequential characters with six conversations and five loaded messages created 110 Intl.DateTimeFormat instances before and zero after. All five message nodes remained mounted in both builds. The probe counts allocations, not elapsed time. JavaScript increased from 423,205 to 440,515 bytes and CSS from 23,155 to 36,081 bytes before compression.

The existing React host, CRM theme, Lucide registry, media and messaging contracts stay in place. Scoped Tailwind utilities use the existing build dependency. Native buttons retain their types and labels to support direct TypeScript tests and keyboard operation. No new packages, database changes or configuration flags are required.
