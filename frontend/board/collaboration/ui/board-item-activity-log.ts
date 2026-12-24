/** Read-only helpers for the signed item Activity Log. */
export type ItemWorkspaceEvent = {
  id: string;
  eventType: string;
  message: string;
  actorName: string;
  createdAt: string;
  actorId?: string;
  columnName?: string;
  groupName?: string;
};
export type ActivityFilters = {
  query: string;
  person: string;
  eventType: string;
  column: string;
  group: string;
  from: string;
  through: string;
};
export const emptyActivityFilters: ActivityFilters = {
  query: "", person: "", eventType: "", column: "", group: "", from: "", through: "",
};

export function personKey(event: ItemWorkspaceEvent): string {
  // The signed actor identifier distinguishes two people with the same name.
  return event.actorId ? "id:" + event.actorId : "name:" + event.actorName;
}

export function activityPeople(events: ItemWorkspaceEvent[]) {
  const people = new Map<string, string>();
  for (const event of events) if (!people.has(personKey(event))) people.set(personKey(event), event.actorName);
  const names = new Map<string, number>();
  for (const name of people.values()) names.set(name, (names.get(name) ?? 0) + 1);
  return [...people].map(([key, name]) => ({
    key,
    label: (names.get(name) ?? 0) > 1
      ? name + (key.startsWith("id:") ? " · " + key.slice(-8) : " · identity unavailable")
      : name,
  })).sort((a,b) => a.label.localeCompare(b.label) || a.key.localeCompare(b.key));
}
export function activityValues(events: ItemWorkspaceEvent[], field: "columnName" | "groupName" | "eventType") {
  return [...new Set(events.map(event => event[field] ?? "").filter(Boolean))].sort((a,b) => a.localeCompare(b));
}

function activityDayStart(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const utcDate = Date.parse(value + "T00:00:00Z");
  if (!Number.isFinite(utcDate) || new Date(utcDate).toISOString().slice(0,10) !== value) return NaN;
  // Asia/Manila is UTC+08:00; the date inputs represent local calendar days.
  return Date.parse(value + "T00:00:00+08:00");
}
export function activityDaysValid(filters: Pick<ActivityFilters, "from"|"through">) {
  const start = filters.from ? activityDayStart(filters.from) : -Infinity;
  const end = filters.through ? activityDayStart(filters.through) : Infinity;
  return !Number.isNaN(start) && !Number.isNaN(end) && start <= end;
}
function subMillisecond(value:string) {
  // PostgREST can include more precision than Date.parse's milliseconds.
  return (value.match(/:\d{2}\.(\d+)/)?.[1] ?? "").padEnd(9,"0").slice(3,9);
}
export function newestActivityFirst(a: ItemWorkspaceEvent,b: ItemWorkspaceEvent) {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt)
    || subMillisecond(b.createdAt).localeCompare(subMillisecond(a.createdAt))
    || b.id.length - a.id.length
    || b.id.localeCompare(a.id);
}
export function filteredActivity(events: ItemWorkspaceEvent[], filters: ActivityFilters) {
  if (!activityDaysValid(filters)) return [];
  const from = filters.from ? activityDayStart(filters.from) : -Infinity;
  const through = filters.through ? activityDayStart(filters.through) + 86400000 : Infinity;
  const query = filters.query.trim().toLocaleLowerCase();
  return events.filter(event => {
    const time = Date.parse(event.createdAt);
    const text = [event.message,event.eventType,event.actorName,event.columnName,event.groupName].join(" ").toLocaleLowerCase();
    return time >= from && time < through &&
      (!query || text.includes(query)) &&
      (!filters.person || personKey(event) === filters.person) &&
      (!filters.eventType || event.eventType === filters.eventType) &&
      (!filters.column || event.columnName === filters.column) &&
      (!filters.group || event.groupName === filters.group);
  }).sort(newestActivityFirst);
}
export function columnChanges(events: ItemWorkspaceEvent[]) {
  // The signed backend explicitly identifies cell updates. Do not infer them
  // from unrelated item or update events, even if their messages mention a column.
  return events.filter(event => event.eventType === "item.cell_updated");
}
