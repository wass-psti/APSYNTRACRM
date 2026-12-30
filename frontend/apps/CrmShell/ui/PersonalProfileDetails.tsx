import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Briefcase,
  Cake,
  CalendarDays,
  MapPin,
  Pencil,
  Phone,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";
import {
  daysInProfileMonth,
  decodePersonalSnapshot,
  draftFromSnapshot,
  normalizePersonalDraft,
  personalDetailsConflict,
  samePersonalValues,
} from "./personal-profile-contract";
import type {
  PersonalDetailsApi,
  PersonalDraft,
  PersonalSnapshot,
} from "./personal-profile-contract";
import "./personal-profile-details.css";
import { ProfileNotificationPreferences } from "./ProfileNotificationPreferences";
import type { MentionPreferencesApi } from "./profile-notification-contract";

const months = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(2000, i, 1)),
  ),
);
type Status = { text: string; error?: boolean };

function DateText({
  month,
  day,
}: {
  month: number | null;
  day: number | null;
}) {
  return (
    <>
      {month !== null && day !== null
        ? `${months[month - 1]} ${day}`
        : "Not provided"}
    </>
  );
}

export function PersonalProfileDetails({ api }: { api: PersonalDetailsApi }) {
  const [snapshot, setSnapshot] = useState<PersonalSnapshot | null>(null);
  const [draft, setDraft] = useState<PersonalDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>({
    text: "Loading your personal details…",
  });
  const [conflict, setConflict] = useState(false);
  const [reviewLatest, setReviewLatest] = useState(false);
  const version = useRef(0);
  const editButton = useRef<HTMLButtonElement>(null);
  const phoneField = useRef<HTMLInputElement>(null);
  const focusEdit = useRef(false);

  async function load(retainDraft: boolean) {
    const request = ++version.current;
    setBusy(true);
    setStatus({ text: "Loading your personal details…" });
    try {
      const result = decodePersonalSnapshot(await api.read(), api);
      if (request !== version.current) return;
      setSnapshot(result);
      setConflict(false);
      if (retainDraft) {
        setReviewLatest(true);
        setStatus({
          text: "Latest saved details are loaded. Review your retained draft before saving.",
        });
      } else {
        setDraft(null);
        setReviewLatest(false);
        setStatus({ text: "" });
      }
    } catch {
      if (request === version.current)
        setStatus({
          text: "Personal details could not be loaded. Your existing account settings are unchanged.",
          error: true,
        });
    } finally {
      if (request === version.current) setBusy(false);
    }
  }
  useEffect(() => {
    void load(false);
    return () => {
      version.current++;
    };
    // api is fixed for the lifetime of a verified account/workspace host.
  }, [api]);
  useLayoutEffect(() => {
    if (draft) phoneField.current?.focus({ preventScroll: true });
    else if (focusEdit.current) {
      focusEdit.current = false;
      editButton.current?.focus({ preventScroll: true });
    }
  }, [Boolean(draft)]);

  function edit() {
    if (!snapshot || busy) return;
    setDraft(draftFromSnapshot(snapshot));
    setConflict(false);
    setReviewLatest(false);
    setStatus({ text: "" });
  }
  function cancel() {
    if (busy) return;
    focusEdit.current = true;
    setDraft(null);
    setConflict(false);
    setReviewLatest(false);
    setStatus({ text: "" });
  }
  function update(key: keyof PersonalDraft, value: string) {
    setDraft((existing) => (existing ? { ...existing, [key]: value } : null));
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!snapshot || !draft || busy) return;
    if (conflict) {
      setStatus({
        text: "Reload the latest saved details before retrying. Your draft is retained.",
        error: true,
      });
      return;
    }
    let values;
    try {
      values = normalizePersonalDraft(draft);
    } catch (e) {
      setStatus({
        text: e instanceof Error ? e.message : "Check your personal details.",
        error: true,
      });
      return;
    }
    if (samePersonalValues(values, snapshot)) {
      focusEdit.current = true;
      setDraft(null);
      setReviewLatest(false);
      setStatus({ text: "No changes to save." });
      return;
    }
    const request = ++version.current;
    setBusy(true);
    setStatus({ text: "Saving personal details…" });
    try {
      const saved = decodePersonalSnapshot(
        await api.save(snapshot.revision, values),
        api,
      );
      if (request !== version.current) return;
      if (
        saved.revision <= snapshot.revision ||
        !samePersonalValues(saved, values)
      )
        throw new Error("Save receipt could not be verified");
      focusEdit.current = true;
      setSnapshot(saved);
      setDraft(null);
      setConflict(false);
      setReviewLatest(false);
      setStatus({ text: "Personal details saved." });
    } catch (error) {
      if (request !== version.current) return;
      const stale = personalDetailsConflict(error);
      setConflict(stale);
      setStatus({
        text: stale
          ? "Your saved details changed in another session. Reload the latest version; your draft is retained."
          : "Personal details could not be saved. Your draft is retained. Retry when ready.",
        error: true,
      });
    } finally {
      if (request === version.current) setBusy(false);
    }
  }

  const values = snapshot;
  const display = (value: string | null) => value ?? "Not provided";
  return (
    <section
      className="profile-personal-details"
      data-aps-dark-skip=""
      aria-label="Personal contact and additional information"
    >
      <header className="profile-personal-intro">
        <div>
          <h3>Contact and personal information</h3>
          <p>
            <ShieldCheck size={15} aria-hidden="true" /> Private to your
            signed-in account. These fields are not added to workspace
            directories.
          </p>
        </div>
        {values && !draft && (
          <button
            ref={editButton}
            type="button"
            className="profile-details-button"
            onClick={edit}
            disabled={busy}
          >
            <Pencil size={15} aria-hidden="true" /> Edit details
          </button>
        )}
      </header>
      {status.text && (
        <p
          className="profile-details-feedback"
          role="status"
          aria-live="polite"
          data-error={status.error ? "true" : "false"}
        >
          {status.text}
        </p>
      )}
      {!values && !busy && (
        <button
          type="button"
          className="profile-details-button"
          onClick={() => void load(false)}
        >
          Retry
        </button>
      )}
      {values && !draft && (
        <div className="profile-details-grid">
          <div className="profile-details-value">
            <Phone aria-hidden="true" size={18} />
            <span>
              <small>Phone</small>
              <strong>{display(values.phone)}</strong>
            </span>
          </div>
          <div className="profile-details-value">
            <Smartphone aria-hidden="true" size={18} />
            <span>
              <small>Mobile</small>
              <strong>{display(values.mobile)}</strong>
            </span>
          </div>
          <div className="profile-details-value">
            <MapPin aria-hidden="true" size={18} />
            <span>
              <small>Location</small>
              <strong>{display(values.location)}</strong>
            </span>
          </div>
          <div className="profile-details-value">
            <Cake aria-hidden="true" size={18} />
            <span>
              <small>Birthday (month and day)</small>
              <strong>
                <DateText month={values.birthMonth} day={values.birthDay} />
              </strong>
            </span>
          </div>
          <div className="profile-details-value">
            <CalendarDays aria-hidden="true" size={18} />
            <span>
              <small>Work anniversary (self-reported)</small>
              <strong>{display(values.workAnniversary)}</strong>
            </span>
          </div>
        </div>
      )}
      {draft && (
        <form
          className="profile-details-form"
          onSubmit={save}
          aria-label="Edit personal details"
          aria-busy={busy}
        >
          <div className="profile-details-form-grid">
            <label>
              Phone
              <input
                ref={phoneField}
                type="tel"
                autoComplete="tel"
                value={draft.phone}
                onChange={(e) => update("phone", e.target.value)}
                disabled={busy}
              />
            </label>
            <label>
              Mobile
              <input
                type="tel"
                autoComplete="tel"
                value={draft.mobile}
                onChange={(e) => update("mobile", e.target.value)}
                disabled={busy}
              />
            </label>
            <label>
              Location
              <input
                type="text"
                autoComplete="off"
                value={draft.location}
                onChange={(e) => update("location", e.target.value)}
                disabled={busy}
              />
            </label>
            <fieldset>
              <legend>Birthday (month and day)</legend>
              <div className="profile-birthday-fields">
                <label>
                  Month
                  <select
                    aria-label="Birthday month"
                    value={draft.birthMonth}
                    onChange={(e) => update("birthMonth", e.target.value)}
                    disabled={busy}
                  >
                    <option value="">None</option>
                    {months.map((m, i) => (
                      <option key={m} value={i + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Day
                  <select
                    aria-label="Birthday day"
                    value={draft.birthDay}
                    onChange={(e) => update("birthDay", e.target.value)}
                    disabled={busy}
                  >
                    <option value="">None</option>
                    {Array.from({ length: 31 }, (_, i) => (
                      <option key={i + 1} value={i + 1}>
                        {i + 1}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </fieldset>
            <label className="profile-details-anniversary">
              Work anniversary (self-reported)
              <input
                type="date"
                aria-label="Work anniversary (self-reported)"
                value={draft.workAnniversary}
                onChange={(e) => update("workAnniversary", e.target.value)}
                disabled={busy}
              />
              <small>
                Personal profile date only; does not affect employment,
                attendance, seniority, approvals or HR records.
              </small>
            </label>
          </div>
          {reviewLatest && values && (
            <div className="profile-details-review">
              <strong>Latest saved values</strong>
              <p>
                Phone: {display(values.phone)} · Mobile:{" "}
                {display(values.mobile)} · Location: {display(values.location)}
              </p>
              <p>
                Birthday:{" "}
                <DateText month={values.birthMonth} day={values.birthDay} /> ·
                Work anniversary: {display(values.workAnniversary)}
              </p>
            </div>
          )}
          <div className="profile-details-actions">
            {conflict && (
              <button
                type="button"
                className="profile-details-button"
                disabled={busy}
                onClick={() => void load(true)}
              >
                Reload latest values
              </button>
            )}
            <button
              type="button"
              className="profile-details-button"
              disabled={busy}
              onClick={cancel}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="profile-details-button profile-details-primary"
              disabled={busy}
            >
              {busy ? "Saving…" : "Save details"}
            </button>
          </div>
        </form>
      )}
      {values && (
        <section
          className="profile-details-organization"
          aria-label="Workplace information and teams"
        >
          <header>
            <h3>Workplace information</h3>
            <p>Managed through your workspace’s Teams settings.</p>
          </header>
          <div className="profile-details-grid">
            <div className="profile-details-value">
              <Briefcase size={18} aria-hidden="true" />
              <span>
                <small>Job title</small>
                <strong>{values.jobTitle ?? "Not assigned"}</strong>
              </span>
            </div>
            <div className="profile-details-value">
              <Users size={18} aria-hidden="true" />
              <span>
                <small>Department</small>
                <strong>{values.department ?? "Not assigned"}</strong>
              </span>
            </div>
            <div className="profile-details-value profile-details-teams">
              <Users size={18} aria-hidden="true" />
              <span>
                <small>Teams</small>
                {values.teams.length ? (
                  <span className="profile-team-chips">
                    {values.teams.map((team, index) => (
                      <span key={`${team}-${index}`}>{team}</span>
                    ))}
                  </span>
                ) : (
                  <strong>No teams assigned</strong>
                )}
              </span>
            </div>
          </div>
        </section>
      )}
    </section>
  );
}
export function PersonalProfileDetailsHost({
  api,
  notificationApi,
  onReady,
}: {
  api: PersonalDetailsApi;
  notificationApi: MentionPreferencesApi;
  onReady: () => void;
}) {
  const [showNotifications, setShowNotifications] = useState(false);
  useLayoutEffect(() => {
    onReady();
  }, [onReady]);
  return (
    <>
      <PersonalProfileDetails api={api} />
      <section
        className="profile-notification-preferences"
        data-aps-dark-skip=""
      >
        <button
          type="button"
          className="profile-notification-button"
          data-profile-notification-toggle=""
          aria-expanded={showNotifications}
          onClick={() => setShowNotifications((v) => !v)}
        >
          Notification preferences
        </button>
        {showNotifications && (
          <ProfileNotificationPreferences api={notificationApi} />
        )}
      </section>
    </>
  );
}
