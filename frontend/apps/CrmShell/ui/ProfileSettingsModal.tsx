import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Activity,
  Bell,
  LockKeyhole,
  Palette,
  UserRound,
  X,
} from "lucide-react";
import { Appearance } from "./Appearance";
import { PersonalProfileDetails } from "./PersonalProfileDetails";
import { ProfileNotificationPreferences } from "./ProfileNotificationPreferences";
import type { MentionPreferencesApi } from "./profile-notification-contract";
import type { PersonalDetailsApi } from "./personal-profile-contract";

const smallScreen = () => window.matchMedia("(max-width:760px)").matches;
function subscribeSmallScreen(onChange: () => void) {
  const query = window.matchMedia("(max-width:760px)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
type Section =
  "profile" | "appearance" | "notifications" | "password" | "diagnostics";
type Props = {
  profile: HTMLElement;
  personalApi: PersonalDetailsApi;
  notificationApi: MentionPreferencesApi;
  initialSection?: "profile" | "notifications";
  notificationBoard?: { id: string; name: string } | null;
  password: HTMLElement;
  diagnostics: HTMLElement | null;
  onClose: () => void;
  onChoose: (theme: string) => void;
  onReady: () => void;
};
const sections = [
  { id: "profile", label: "Personal info", icon: UserRound },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "password", label: "Password", icon: LockKeyhole },
  { id: "diagnostics", label: "Diagnostics", icon: Activity },
] as const;

// Existing signed form nodes are mounted once and retained when changing tabs.
// React owns the dialog chrome and navigation; account contracts stay in the CRM.
function FormSlot({ content }: { content: HTMLElement | null }) {
  const slot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (slot.current && slot.current.firstElementChild !== content) {
      slot.current.replaceChildren(...(content ? [content] : []));
    }
  }, [content]);
  return <div ref={slot} className="profile-settings-form-slot" />;
}

export function ProfileSettingsModal({
  profile,
  personalApi,
  notificationApi,
  initialSection = "profile",
  notificationBoard = null,
  password,
  diagnostics,
  onClose,
  onChoose,
  onReady,
}: Props) {
  const [selected, setSelected] = useState<Section>(initialSection);
  const [visited, setVisited] = useState<Set<Section>>(
    () => new Set([initialSection]),
  );
  const [boardScope, setBoardScope] = useState(notificationBoard);
  const choose = (section: Section) => {
    setVisited((previous) =>
      previous.has(section) ? previous : new Set([...previous, section]),
    );
    setSelected(section);
  };
  const mobile = useSyncExternalStore(subscribeSmallScreen, smallScreen);
  const tabs = sections.filter(
    (entry) => entry.id !== "diagnostics" || diagnostics,
  );
  const active =
    selected === "diagnostics" && !diagnostics ? "profile" : selected;
  const nav = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    onReady();
  }, [onReady]);
  return (
    <div className="profile-settings-frame">
      <header className="profile-settings-header">
        <h1 id="profile-settings-title">Profile</h1>
        <button
          type="button"
          className="profile-settings-close"
          aria-label="Close profile settings"
          onClick={onClose}
        >
          <X size={22} aria-hidden="true" />
        </button>
      </header>
      <div className="profile-settings-layout">
        <nav
          className="profile-settings-nav"
          data-aps-dark-skip=""
          aria-label="Profile settings"
          role="tablist"
          aria-orientation={mobile ? "horizontal" : "vertical"}
          ref={nav}
          onKeyDown={(event) => {
            if (
              ![
                "ArrowUp",
                "ArrowDown",
                "ArrowLeft",
                "ArrowRight",
                "Home",
                "End",
              ].includes(event.key)
            )
              return;
            event.preventDefault();
            const index = tabs.findIndex((entry) => entry.id === active);
            const step =
              event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 1;
            const next =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? tabs.length - 1
                  : (index + step + tabs.length) % tabs.length;
            choose(tabs[next].id);
            nav.current
              ?.querySelector<HTMLElement>(
                `#profile-settings-tab-${tabs[next].id}`,
              )
              ?.focus();
          }}
        >
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              id={`profile-settings-tab-${id}`}
              role="tab"
              aria-selected={id === active}
              aria-controls={`profile-settings-panel-${id}`}
              tabIndex={id === active ? 0 : -1}
              onClick={() => choose(id)}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="profile-settings-content aps-settings">
          <div role="status" aria-live="polite" data-profile-settings-status />
          {tabs.map(({ id, label }) => (
            <section
              key={id}
              role="tabpanel"
              id={`profile-settings-panel-${id}`}
              aria-labelledby={`profile-settings-tab-${id}`}
              hidden={id !== active}
              className="profile-settings-panel"
              tabIndex={0}
            >
              <h2 className="profile-settings-section-title">{label}</h2>
              {id === "profile" && (
                <>
                  <FormSlot content={profile} />
                  {visited.has("profile") && (
                    <PersonalProfileDetails api={personalApi} />
                  )}
                </>
              )}
              {id === "appearance" && (
                <div
                  className="profile-settings-appearance"
                  data-aps-dark-skip=""
                >
                  <p>Choose a theme for this browser.</p>
                  <Appearance onReady={() => {}} onChoose={onChoose} />
                </div>
              )}
              {id === "notifications" && visited.has("notifications") && (
                <ProfileNotificationPreferences
                  api={notificationApi}
                  boardId={boardScope?.id ?? null}
                  boardName={boardScope?.name ?? ""}
                  onOpenAll={() => setBoardScope(null)}
                />
              )}
              {id === "password" && <FormSlot content={password} />}
              {id === "diagnostics" && <FormSlot content={diagnostics} />}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
