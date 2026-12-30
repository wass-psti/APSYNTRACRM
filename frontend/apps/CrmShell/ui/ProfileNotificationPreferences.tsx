import { useEffect, useRef, useState } from "react";
import { AtSign, Bell, BellOff, ShieldCheck } from "lucide-react";
import {
  decodeMentionPreferences,
  mentionPreferenceConflict,
} from "./profile-notification-contract";
import type {
  MentionPreferences,
  MentionPreferencesApi,
} from "./profile-notification-contract";
import "./profile-notification-preferences.css";

type Pending = { enabled: boolean; boardId: string | null };
export function ProfileNotificationPreferences({
  api,
  boardId = null,
  boardName = "",
  onOpenAll,
}: {
  api: MentionPreferencesApi;
  boardId?: string | null;
  boardName?: string;
  onOpenAll?: () => void;
}) {
  const [snapshot, setSnapshot] = useState<MentionPreferences | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [conflict, setConflict] = useState(false);
  const [message, setMessage] = useState("Loading notification preferences…");
  const version = useRef(0);
  async function load(more = false, resetScope = false) {
    if (!resetScope && (busy || saving)) return;
    const request = ++version.current;
    setBusy(true);
    setMessage("Loading notification preferences…");
    const old = more ? snapshot : null;
    try {
      const result = decodeMentionPreferences(
        await api.read(boardId, old?.mutedBoards.at(-1)?.id ?? null),
        api,
        boardId,
      );
      if (request !== version.current) return;
      if (old && result.revision !== old.revision) {
        setConflict(true);
        setMessage("Preferences changed. Reload the list before continuing.");
        return;
      }
      setSnapshot(
        old
          ? {
              ...result,
              mutedBoards: [
                ...old.mutedBoards,
                ...result.mutedBoards.filter(
                  (b) => !old.mutedBoards.some((known) => known.id === b.id),
                ),
              ],
            }
          : result,
      );
      setConflict(false);
      setMessage(
        pending && !resetScope
          ? "Latest preferences loaded. Review your retained change before retrying."
          : "",
      );
    } catch {
      if (request === version.current)
        setMessage(
          "Notification preferences could not be loaded. Existing alerts are unchanged.",
        );
    } finally {
      if (request === version.current) setBusy(false);
    }
  }
  useEffect(() => {
    setSnapshot(null);
    setPending(null);
    setConflict(false);
    setSaving(false);
    void load(false, true);
    return () => {
      version.current++;
    };
  }, [api, boardId]);
  const choose = (choice: Pending) => {
    setPending(choice);
    setMessage("");
  };
  const isSame = (choice: Pending | null, model: MentionPreferences | null) =>
    !choice ||
    !model ||
    (choice.boardId === null
      ? choice.enabled === model.mentionsEnabled
      : model.boardId === choice.boardId
        ? choice.enabled === !model.boardMuted
        : false);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!snapshot || !pending || busy || saving) return;
    if (conflict) {
      setMessage(
        "Reload the latest preferences before retrying. Your change is retained.",
      );
      return;
    }
    if (isSame(pending, snapshot)) {
      setPending(null);
      setMessage("No changes to save.");
      return;
    }
    const request = ++version.current;
    setSaving(true);
    setMessage("Saving notification preferences…");
    try {
      const result = decodeMentionPreferences(
        await api.save(snapshot.revision, pending.enabled, pending.boardId),
        api,
        pending.boardId,
      );
      if (request !== version.current) return;
      if (
        result.revision < snapshot.revision ||
        (pending.boardId === null
          ? result.mentionsEnabled !== pending.enabled
          : result.boardMuted === pending.enabled)
      )
        throw new Error(
          "Notification preference receipt could not be verified.",
        );
      if (boardId === null && pending.boardId !== null) {
        // The muted board is restored by the signed receipt; preserve the other
        // visible rows and allow pagination without an additional request.
        setSnapshot({
          ...snapshot,
          revision: result.revision,
          mentionsEnabled: result.mentionsEnabled,
          mutedBoards: snapshot.mutedBoards.filter(
            (b) => b.id !== pending.boardId,
          ),
        });
      } else setSnapshot(result);
      setPending(null);
      setMessage("Notification preferences saved.");
      api.afterSave();
    } catch (error) {
      if (request !== version.current) return;
      const stale = mentionPreferenceConflict(error);
      setConflict(stale);
      setMessage(
        stale
          ? "Preferences changed in another session. Your change is retained; reload before saving."
          : "Notification preferences could not be saved. Your change is retained.",
      );
    } finally {
      if (request === version.current) setSaving(false);
    }
  }
  const globalChoice =
    pending?.boardId === null ? pending.enabled : snapshot?.mentionsEnabled;
  const boardChoice =
    pending?.boardId === boardId && boardId !== null
      ? pending.enabled
      : !snapshot?.boardMuted;
  return (
    <div className="profile-notification-preferences" data-aps-dark-skip="">
      <section className="profile-notification-card">
        <header>
          <Bell size={21} aria-hidden="true" />
          <div>
            <h3>
              {boardId
                ? boardName || "Board mention settings"
                : "In-app notifications"}
            </h3>
            <p>Personal to your account in the current workspace.</p>
          </div>
        </header>
        <div className="profile-notification-note">
          <ShieldCheck size={18} aria-hidden="true" />
          <span>
            These preferences affect only Board mention alerts in the CRM bell.
            Approval, assignment, action-required, explicit reminders and other
            operational notifications are unchanged. Update Feed subscriptions
            and Chatroom mutes are separate.
          </span>
        </div>
        {snapshot && (
          <form onSubmit={save} aria-label="Board mention alert preferences">
            {boardId === null ? (
              <>
                <div className="profile-notification-row">
                  <div>
                    <AtSign size={20} aria-hidden="true" />
                    <span>
                      <strong>Board update mentions</strong>
                      <small>
                        Show notifications when someone mentions you in an
                        update or reply.
                      </small>
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(globalChoice)}
                    aria-label="Board update mentions"
                    className="profile-notification-switch"
                    disabled={saving || busy}
                    onClick={() =>
                      choose({ enabled: !globalChoice, boardId: null })
                    }
                  >
                    <span />
                  </button>
                </div>
                <div className="profile-notification-muted">
                  <h3>Muted Boards</h3>
                  <p>
                    Restore mentions from a muted Board here. Muting is
                    available from its Board options menu.
                  </p>
                  {snapshot.mutedBoards.map((board) => (
                    <div className="profile-notification-row" key={board.id}>
                      <div>
                        <BellOff size={18} aria-hidden="true" />
                        <span>{board.name}</span>
                      </div>
                      <button
                        type="button"
                        disabled={busy || saving}
                        className="profile-notification-button"
                        onClick={() =>
                          choose({ enabled: true, boardId: board.id })
                        }
                      >
                        {pending?.boardId === board.id
                          ? "Restore selected"
                          : "Restore mentions"}
                      </button>
                    </div>
                  ))}
                  {!snapshot.mutedBoards.length && (
                    <p>No muted Boards in this list.</p>
                  )}
                  {snapshot.hasMore && snapshot.mutedBoards.length === 0 && (
                    <button
                      className="profile-notification-button"
                      type="button"
                      disabled={busy || saving || Boolean(pending)}
                      onClick={() => void load()}
                    >
                      Refresh muted Boards
                    </button>
                  )}
                  {snapshot.hasMore && (
                    <button
                      className="profile-notification-button"
                      type="button"
                      disabled={
                        busy ||
                        saving ||
                        conflict ||
                        Boolean(pending) ||
                        !snapshot.mutedBoards.length
                      }
                      onClick={() => void load(true)}
                    >
                      Load more
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <p>
                  Global Board mentions:{" "}
                  <strong>{snapshot.mentionsEnabled ? "On" : "Off"}</strong>
                </p>
                <div className="profile-notification-row">
                  <div>
                    <AtSign size={20} aria-hidden="true" />
                    <span>
                      <strong>Mentions from this Board</strong>
                      <small>
                        {snapshot.mentionsEnabled
                          ? "Receive alerts when someone mentions you."
                          : "Global Board mentions are off. This setting applies when they are enabled again."}
                      </small>
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Mentions from this Board"
                    aria-checked={Boolean(boardChoice)}
                    disabled={busy || saving}
                    className="profile-notification-switch"
                    onClick={() => choose({ enabled: !boardChoice, boardId })}
                  >
                    <span />
                  </button>
                </div>
                {onOpenAll && (
                  <button
                    className="profile-notification-button"
                    type="button"
                    disabled={saving || busy || Boolean(pending)}
                    onClick={onOpenAll}
                  >
                    All notification settings
                  </button>
                )}
              </>
            )}
            {conflict && !pending && (
              <button type="button" className="profile-notification-button" disabled={busy || saving} onClick={() => void load()}>Reload latest preferences</button>
            )}
            {pending && (
              <div className="profile-notification-actions">
                {conflict && (
                  <button
                    type="button"
                    disabled={busy || saving}
                    className="profile-notification-button"
                    onClick={() => void load()}
                  >
                    Reload latest preferences
                  </button>
                )}
                <button
                  type="button"
                  className="profile-notification-button"
                  disabled={saving || busy}
                  onClick={() => {
                    setPending(null);
                    setConflict(false);
                    setMessage("");
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="profile-notification-button profile-notification-primary"
                  disabled={saving || busy}
                >
                  {saving ? "Saving…" : "Save preferences"}
                </button>
              </div>
            )}
          </form>
        )}
        {message && <p role="status">{message}</p>}
        {!snapshot && !busy && (
          <button
            type="button"
            className="profile-notification-button"
            onClick={() => void load()}
          >
            Retry
          </button>
        )}
      </section>
    </div>
  );
}
