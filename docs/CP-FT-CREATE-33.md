# CP-FT-CREATE-33 — Create Ticket: registry-only stations, station location panel, clearer submission

Six changes to the Create Ticket flow, requested together.

## 1. A station must come from Station Manager

The dropdown no longer offers *"Station not listed — enter manually"*, and the
free-text input behind it is gone. `stationSelectOptions()` emits registry
stations and the empty prompt, nothing else.

This is the substantive change in the set: a ticket can no longer name a station
that does not exist. The station on a ticket now always resolves to a real
record, so the registry and the ticket history cannot drift apart through a typo
or a second spelling of the same site.

**What it costs.** A role or workspace that cannot read the registry can no
longer raise a ticket at all. That was previously papered over by free text. The
picker now says which it is and who can fix it — missing migration, missing
access, or unreachable — rather than offering a way around it.

## 2. Station Name is derived, not typed

It stays a required, submitted field with the same name, length and payload, but
is read-only and filled from the chosen station.

## 3. The Station Location panel

Choosing a station shows the original's indicator above the fields: station name,
site ID and network, tinted to the client — UNIOIL amber, ARAMCO green, REPHIL
red, PETRON blue, matching the client cards directly above it.

Colour is driven by a `data-network` attribute so the palette lives in CSS and
the renderer stays data-only. The icon is the pinned Lucide `building-2` from
`frontend/lucide-icons.js`, per the APSYNTRA UI standard — no emoji as an icon
substitute. (The first draft of this used 🏢; it rendered as a colour emoji that
cannot be tinted and differs per platform.)

`stationLocationFor()` resolves through `stationOptionsFor()`, so it is scoped to
the selected client: a site ID belonging to another network never resolves.

## 4. "Retry station list" is gone

Removed along with the manual escape. In its place the picker makes **one silent
retry** 1.5 s after a failed load. Without this, a transient network error would
strand a form that no longer has any way to name a station.

## 5. Category is a dropdown

`Category` becomes a `<select>`, like Operational Impact. `System Type` and
`Priority Level` keep their button groups — only Category was asked for.

## 6. Affected Terminals / Lanes removed; submission hint visible

The field is withdrawn from the form. The payload path in
`validateSourceTicketDraft` and `buildSourceTicketRecord` is left intact so
existing tickets that carry the value still render; absent input simply yields
`null`. Saved drafts are unaffected — `ticket-draft17.js` is not wired into this
form.

The submission hint was `source-visually-hidden`, announced to screen readers
only. It is now visible on the final step and reads **"Complete all steps to
enable submission."**, turning green when every step is complete. Submit is grey
while disabled and green only once it is enabled.

## Files

- `frontend/fueltrans/station-select27.js` — manual option removed; blocking
  messages reworded; `stationLocationFor()` added.
- `frontend/fueltrans/create-ticket-view.js` — station select only, read-only
  station name, location panel, category dropdown, terminals removed, visible hint.
- `frontend/fueltrans/create-form33.css` — new; panel palette, hint, Submit states.
- `frontend/fueltrans/app.js` — picker rewritten; hint wording; `is-ready` toggles.
- `frontend/fueltrans-native.js` — loads the stylesheet into the shadow root.

## Verified in a real browser

Headless Chrome, real stylesheets, rendering the actual form:

| | |
|---|---|
| Manual station input present | **false** |
| "Retry station list" present | **false** |
| `affectedTerminals` present | **false** |
| Category element | **SELECT**, 5 options + prompt |
| Station ID element | **SELECT** |
| Station Name read-only | **true** |
| Hint text | "Complete all steps to enable submission." |
| Hint visually hidden | **false** |
| Submit, disabled | `rgb(207, 216, 230)` grey |
| Submit, ready | `rgb(17, 129, 74)` green |

Screenshots confirm all four client palettes and the tinted Lucide icon.

## Tests

`fueltrans-station-select27.test.mjs` — updated and extended: an empty registry
emits exactly one option and no manual escape; the markup offers registry
stations only; every blocking message names who can fix it and never suggests a
workaround; `stationLocationFor` describes the chosen station, returns null for
none, for an unknown ID and for a station belonging to another client.

`fueltrans-create-ticket.test.mjs` — asserts `affectedTerminals` is absent,
Category is a `select` while System Type and Priority keep their buttons, no
manual station input exists, the station select is required, Station Name is
read-only, the location container is present, and the hint is visible with the
requested wording.

Suite: `node --test frontend/tests/fueltrans-*.test.mjs` — 175 pass.
