// Shared INTRACOM value sets. This module contains no demo people or records.
export const TYPES = Object.freeze(["Topic", "Issue", "Request", "Decision"]);
export const PRIORITIES = Object.freeze(["Low", "Normal", "High"]);
export const STATUSES = Object.freeze([
  "Open",
  "In Progress",
  "Waiting for Input",
  "Closed",
]);
export const OUTCOMES = Object.freeze([
  "Resolved",
  "Decision Recorded",
  "Discussion Completed",
  "Duplicate",
  "Withdrawn",
]);
export const QUALIFYING = Object.freeze(OUTCOMES.slice(0, 3));
