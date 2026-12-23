# CP-FT-STATION-SELECT-27 — Create Ticket station picker from Station Manager

## Problem

On Create Ticket, **Station ID** was a free-text input. The only assistance was
`station-lookup18.js`, which suggests site IDs seen in *previous tickets* and is
labelled in its own header as "NOT an authoritative station directory". A station
added in **Station Manager** therefore did not appear anywhere in the ticket form,
and two operators could record the same site under different spellings.

## Change

Station ID becomes a dropdown of the stations recorded in Station Manager for the
client chosen in step 1, and picking one fills **Station Name** from the registry.

- `frontend/fueltrans/station-select27.js` — new. Pure projection of the registry
  into options for one network, plus the option markup and the fallback wording.
- `frontend/fueltrans/create-ticket-view.js` — the Station ID field now carries a
  `select` and the original `input`; exactly one is enabled at a time.
- `frontend/fueltrans/app.js` — `bindStationPicker27()` reads the registry once per
  mounted form and re-filters when the client changes.

### Behaviour

| Situation | Station ID field |
|---|---|
| Registry readable, stations exist for the client | Dropdown, `SITE — Name`, Station Name filled and read-only |
| Operator picks "Station not listed" | Reverts to free text, Station Name editable |
| No stations recorded for that client yet | Free text, with a note saying so |
| Role cannot read the registry | Free text, with a note saying so |
| Station Manager migration not applied | Free text, with a note saying so |
| Registry unreachable | Free text, with a note saying so |

The field starts as free text and is upgraded when the registry answers, so the
form is usable before and regardless of the read.

## Deliberately unchanged

- `validateSourceTicketDraft` and `validateTicketForm`. The submitted fields are
  still `stationId` and `stationName`, same lengths, same payload. A ticket created
  through the dropdown is indistinguishable from one typed by hand, so existing
  tickets, exports and the Monday-era payload contract are unaffected.
- No migration. `public.fueltrans_station_list_v1` already exists and is read-only.
- `station-lookup18.js` stays for the free-text path.

## Known limitation (not fixed here)

`CAN_CREATE` is `admin`, `call_center_specialist` and the four client roles, but
`private.fueltrans_station_role(...,'read')` admits `admin`, `fueltrans`,
`watchdog_employee`, `global_l1_support`, `local_l2_support` and
`call_center_specialist`. **The client roles can create tickets but cannot read the
registry**, so they fall back to free text. Client accounts are on hold, so this is
deferred. Closing it needs a narrow `fueltrans_station_options_v1(workspace_id,
network)` returning only `siteId` and `name`, scoped to the caller's own client —
never the full registry, which carries AnyDesk IDs and deployment data.

## Tests

`frontend/tests/fueltrans-station-select27.test.mjs` — 10 cases: client scoping,
sort order, cross-network isolation, entries too short to pass ticket validation,
case-insensitive de-duplication and lookup, empty-registry fallback, HTML escaping
of station names, stale selection, and the three fallback messages.

A jsdom check confirmed the load-bearing invariant: with two controls named
`stationId`, exactly one is submitted in each of the three modes, because disabled
controls are excluded from `FormData`.

Full suite: `node --test frontend/tests/fueltrans-*.test.mjs` — 111 pass.
