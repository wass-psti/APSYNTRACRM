export type PersonalValues = {
  phone: string | null;
  mobile: string | null;
  location: string | null;
  birthMonth: number | null;
  birthDay: number | null;
  workAnniversary: string | null;
};
export type PersonalDraft = Record<keyof PersonalValues, string>;
export type PersonalSnapshot = PersonalValues & {
  revision: number;
  jobTitle: string | null;
  department: string | null;
  teams: string[];
};
export type PersonalDetailsApi = {
  actorId: string;
  workspaceId: string;
  read: () => Promise<unknown>;
  save: (revision: number, values: PersonalValues) => Promise<unknown>;
};

const keys = [
  "phone",
  "mobile",
  "location",
  "birthMonth",
  "birthDay",
  "workAnniversary",
] as const;

export function daysInProfileMonth(month: number, year = 2000): number {
  if (month === 2)
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}
function validBirthday(month: number, day: number) {
  return (
    Number.isInteger(month) &&
    month >= 1 &&
    month <= 12 &&
    Number.isInteger(day) &&
    day >= 1 &&
    day <= daysInProfileMonth(month)
  );
}
function validIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  return (
    year >= 1 &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInProfileMonth(month, year)
  );
}
function normalizeText(value: string, limit: number) {
  if (/[\u0000-\u001f\u007f-\u009f<>]/u.test(value))
    throw new Error(
      "Use readable characters without control characters or angle brackets.",
    );
  const cleaned = value.normalize("NFC").replace(/^ +| +$/g, "");
  if (Array.from(cleaned).length > limit)
    throw new Error(
      `This field must contain no more than ${limit} characters.`,
    );
  return cleaned || null;
}
export function normalizePersonalDraft(draft: PersonalDraft): PersonalValues {
  const month = draft.birthMonth === "" ? null : Number(draft.birthMonth);
  const day = draft.birthDay === "" ? null : Number(draft.birthDay);
  if (
    (month === null) !== (day === null) ||
    (month !== null && day !== null && !validBirthday(month, day))
  )
    throw new Error(
      "Choose a valid birthday month and day, or clear both fields.",
    );
  const date = draft.workAnniversary || null;
  if (date !== null && !validIsoDate(date))
    throw new Error("Choose a valid work anniversary date, or leave it blank.");
  return {
    phone: normalizeText(draft.phone, 40),
    mobile: normalizeText(draft.mobile, 40),
    location: normalizeText(draft.location, 120),
    birthMonth: month,
    birthDay: day,
    workAnniversary: date,
  };
}
export function draftFromSnapshot(snapshot: PersonalValues): PersonalDraft {
  return {
    phone: snapshot.phone ?? "",
    mobile: snapshot.mobile ?? "",
    location: snapshot.location ?? "",
    birthMonth: snapshot.birthMonth === null ? "" : String(snapshot.birthMonth),
    birthDay: snapshot.birthDay === null ? "" : String(snapshot.birthDay),
    workAnniversary: snapshot.workAnniversary ?? "",
  };
}
export function samePersonalValues(a: PersonalValues, b: PersonalValues) {
  return keys.every((key) => a[key] === b[key]);
}
function nullableText(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}
function nullableInteger(value: unknown): value is number | null {
  return (
    value === null || (typeof value === "number" && Number.isInteger(value))
  );
}
export function decodePersonalSnapshot(
  raw: unknown,
  scope: Pick<PersonalDetailsApi, "actorId" | "workspaceId">,
): PersonalSnapshot {
  if (!raw || typeof raw !== "object")
    throw new Error("Profile details response unavailable.");
  const r = raw as Record<string, unknown>;
  if (
    r.contract !== "apsyntra-own-profile-details-v1" ||
    r.actorId !== scope.actorId ||
    r.workspaceId !== scope.workspaceId ||
    typeof r.revision !== "number" ||
    !Number.isSafeInteger(r.revision) ||
    r.revision < 0 ||
    !nullableText(r.phone) ||
    !nullableText(r.mobile) ||
    !nullableText(r.location) ||
    !nullableInteger(r.birthMonth) ||
    !nullableInteger(r.birthDay) ||
    !nullableText(r.workAnniversary) ||
    !nullableText(r.jobTitle) ||
    !nullableText(r.department) ||
    !Array.isArray(r.teams) ||
    !r.teams.every((name) => typeof name === "string")
  )
    throw new Error(
      "The signed personal profile response could not be verified.",
    );
  const result: PersonalSnapshot = {
    phone: r.phone,
    mobile: r.mobile,
    location: r.location,
    birthMonth: r.birthMonth,
    birthDay: r.birthDay,
    workAnniversary: r.workAnniversary,
    revision: r.revision,
    jobTitle: r.jobTitle,
    department: r.department,
    teams: r.teams,
  };
  // Verify the saved values satisfy the same transport constraints before displaying.
  if (
    !samePersonalValues(
      result,
      normalizePersonalDraft(draftFromSnapshot(result)),
    )
  )
    throw new Error(
      "The signed personal profile response contains an invalid value.",
    );
  return result;
}
export function personalDetailsConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { status?: unknown; code?: unknown };
  return e.status === 409 || e.code === "PT409";
}
