# Grand Raffle • Duyan-duyan, Paseo de Lomboy

## Event day

1. Choose one address, one laptop and one regular browser profile for the whole event. In APSYNTRACRM open Paseo de Lomboy → Grand Raffle. For offline operation unzip the package, open Terminal in the GrandRaffle folder and run `node serve.mjs` with Node 22.13+ installed. Open http://127.0.0.1:4327/ and keep Terminal running. No install or internet is needed for the included build. Stop with Control-C.
2. Extend the display. Start in Rehearsal. Add synthetic names, open the projector, drag that tab to the TV, and click Fullscreen. Music and effects are independently muted on load. Check sound and visibility from the back row. Escape exits fullscreen.
3. Switch to Live and open a **new Live projector**. Check the mode on both screens. The rehearsal tab stays in rehearsal. Hide the committee screen from the audience.
4. Add names or import UTF-8 CSV with Name,Ticket,Excluded headers. Quote names containing commas. Use a different ticket or label for namesakes. Excluded accepts yes/no. Verify counts and export a roster backup. Spreadsheet protection can prefix formula-like values with an apostrophe. Check those values before reimporting.
5. Under Prizes, add as many prizes as the event requires, edit each prize name and description, remove unwanted prizes, and set the draw order before drawing. Prize configuration locks after the first draw so the announced sequence and recorded results cannot drift; use Reset Draws & Keep Participants to unlock and revise it. Repeats are off by default. Confirm one draw at a time. Winners are locked. Use Show next prize to clear the previous announcement when ready. Refresh either tab to recover a saved result. If a storage error appears, check free space and site permissions and reload the same address before proceeding.
6. Use the solid circle in the control room toolbar to configure designated recipients for eligible prizes. A blank recipient uses the existing random draw. The projector announces designated awards before, during and after the ceremonial spin, without showing the selected name until it stops. Show the next prize on stage before a later designated reveal. Recheck any unavailable recipient; a random draw never silently substitutes for a designated award. The History export records the selection method. Live and Rehearsal retain independent settings.
7. Export results from History after the event. Reset Draws & Keep Participants permanently removes the current mode’s results. It preserves IDs, manual exclusions, prize setup and repeat settings. Store CSV files privately.

Data stays in IndexedDB on this browser origin and profile. It survives normal refreshes. It does not sync to another device, profile, port or hostname. Clearing browser storage or ending a private session can erase it. Use a trusted event laptop. Anyone with access to that profile can see its local data. Avoid changing the system clock during a draw.

## Source

From this directory use Node 24 and run `npm ci`, `npm test`, then `npm run build`. Commit the resulting build directory with the source for Cloudflare. With the server running, `node tests/browser.mjs` uses an isolated Chrome profile and synthetic entries. Set CHROME to another Chromium executable if needed. Set URL to the deployed directory with a trailing slash to test hosting.
