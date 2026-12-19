# CP-TT-GEOFENCE-SCOPE-01 — geofence scope indicators and Geofence tab redesign

Frontend only. No migration, no RPC change, no change to who is refused at clock-in.

## The report

> "When it says it has been enforced, does that mean these are the acceptable
> locations to its type of working location: Office-Base Duty and Local Field
> Works, or does it have to be assigned to an employee for it to take effect?"

The two working locations are enforced on different terms, and the page said so
nowhere. Every site row read **Enforced**, which invited the reading that
`Cebu Shangri-La Mactan` restricted Local Field Works for the whole workforce,
when in fact it restricted one pinned employee and nobody else.

The backend was already correct (`private.tt_geofence_evaluate`, CP-TT-GEOFENCE-01):

| Working location | Enforced for | Site used |
|---|---|---|
| Office-Base Duty | **every employee** | the pinned office, else any enabled office site |
| Local Field Works | **only a pinned employee** | that employee's field site, and only that one |
| Offsite (Home), Out of Town Assignment, International Field Assignments | nobody | not checked |

So this is a presentation fix: say out loud what the function already does.

## What changed

### 1. Scope vocabulary

One exported helper, `geofenceScopeOfWorkLocation`, maps a working location to
`universal`, `assigned` or `exempt`. Every badge, legend card and form hint is
rendered from it, so the three surfaces cannot drift apart.

### 2. "How each working location is enforced" legend

Three cards above the site table, each with its scope badge, the rule in one
sentence, and the live count from the current configuration:

- Office-Base Duty — `Universal`, plus how many office sites are enforced, and
  whether anybody is pinned to one of them.
- Local Field Works — `Assignment required`, plus how many employees are pinned.
  With none pinned it states plainly that the rule is **not in effect for anyone**.
- The three exempt locations — `Never checked`.

### 3. Site table

New **Applies to** column: `Universal · all employees` for an office site,
`Assignment required · pinned only` for a field site. An enforced field site with
nobody pinned is dimmed and labelled *Nobody pinned — not in effect*, because
"Enforced" on its own overstates what that row does.

### 4. Pinning an employee

- Renamed to "Pin an employee to a site"; the empty option now reads
  `No pin — this employee is not checked at all` for Local Field Works and
  `No pin — any enforced office site is accepted` for Office-Base Duty.
- A live scope hint under the selects restates the rule for the chosen location.
- Site options carry their radius.
- Choosing an employee loads the pin they already hold, and the form says
  *Currently pinned to X. Saving replaces it.*
- The pinned list gained **Change** and **Remove** per row. Remove calls the
  existing `geofenceAssign(..., null)` unassign path behind a confirm that spells
  out the consequence; there was previously no way to clear a pin except
  rebuilding all three selects by hand.
- The site-type select explains what the type implies, and switching it carries
  the half-typed form across the re-render instead of discarding it.

### 5. On-brand styling

The geofence block was the only part of the GPS page never given the CP-SHELL-04
treatment, so it rendered with browser-default tables, inputs and buttons against
the themed page around it. It now uses the same tokens as Calendar, Reports and My
Hours — white 14px cards on `--gps-line`, the purple `--gps-accent`, pill buttons,
tabular coordinates — in light and dark mode, with a stacked label layout under
720px. Colour stays an indicator only: purple = universal, amber = needs a pin,
grey = never checked, green = enforced.

## Not changed

Enforcement itself, the 400 m radius, the three configured sites, Mervin
Premacio's pin, the management RPCs, the audit trail, workspace-wide GPS
visibility, and HR manual attendance entry as the safety valve for a wrongly
refused clock-in.

## Tests

`frontend/tests/time-tracker-geofence-scope.test.mjs` — the scope mapping, the
legend's wording and live counts, the per-row badge and the idle-field-site case,
both scope hints in the pin form, the Change/Remove controls and their payloads,
the non-manager view (rules visible, controls absent), and that the panel is
themed from shell tokens rather than literal colour. 8 tests.

Full TimeTracker suite: 797 pass. `frontend/apsyntra-styles.bundle.css` regenerated
with `node scripts/build-priority5-styles.mjs`.

**Outstanding:** one pass over the real page on the hosted build, light and dark.
