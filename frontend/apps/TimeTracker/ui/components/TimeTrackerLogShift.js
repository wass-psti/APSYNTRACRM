import { shiftChangeInfo } from "../../time-tracker-late-policy.js";
import { phtTime } from "../../../../time-tracker-log.js";

export function logShift(row, screen) {
  const access = screen.snapshot?.access;
  if (!row || row.isOjt || !access?.shiftChanges) return null;
  const change = shiftChangeInfo(row.ownerId, row.clockIn, access);
  if (!change) return null;
  const start = phtTime(change.expectedAt);
  const set = change.setAt ? " (set at " + phtTime(change.setAt) + ")" : "";
  return { label: "Shift change: " + start, detail: "Shift change · starts " + start + set };
}
