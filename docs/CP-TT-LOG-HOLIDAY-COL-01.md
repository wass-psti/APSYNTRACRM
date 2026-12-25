# CP-TT-LOG-HOLIDAY-COL-01 + CP-TT-LOG-RANGE-02: Log holiday column and Date Range popover

## Holiday column

The holiday badge ("Regular holiday", "Special non-working", "Special working") used to sit under the clock-in time and crowded the Clock In cell. It now has its own **Holiday** column, the last column after **Status**:

- the badge, colored as before (red, amber, grey);
- the holiday's name underneath (for example "Christmas Day");
- the full detail (type, office and basis) on hover;
- nothing for days that are not holidays.

The Holiday card in the record details and the CSV "Holiday" column are unchanged. The column can be resized like the others.

Widths: Arrival keeps 10% for "Shift change" notes. Holiday takes 10%, made up from Employee, Working Location, Department, Clock Out, Regular and OT. The table's minimum width grows from 1500 px to 1640 px; it scrolls sideways on smaller screens, as before.

## Date Range

The Log had a "Dates" select (Any date, Today, …) next to two loose date boxes, which read as two separate date filters. It is now one **Date Range** button, in the same pattern as the FuelTrans support queue:

- the button shows the current range ("Date Range", "This week", "Dec 2 – Dec 20, 2026", "From Dec 2, 2026");
- its popover has a **Select range** heading, **From** and **To** side by side, then quick picks (Today, Yesterday, Last 7 days, This week, Last week, This month, Last month) and **Clear dates**;
- a quick pick or Clear applies and closes the popover. Changing From or To applies and keeps it open, so both can be set in one go;
- it closes on an outside click or Escape (the shared dropdown manager), and fits a 390 px phone screen.

Filtering is unchanged: inclusive Philippine days, and typed dates that match a quick pick show as that pick.

## Database

None. Holidays already come from the HR holiday list (CP-TT-HOLIDAYS-01), and column widths are only kept in the browser for the visit. No migration is needed.
