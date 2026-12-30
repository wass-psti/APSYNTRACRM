import "./styles.css";
import { mountReactHost } from "../../../react/host/mount-react-host.js";
import { GlobalSearchPalette } from "./GlobalSearchPalette";

export function mountGlobalSearchReactHost(container, props = {}) {
  return mountReactHost(container, GlobalSearchPalette, props);
}

import { NotificationTools } from "./NotificationTools";
export function mountNotificationTools(container, props = {}) {
  return mountReactHost(container, NotificationTools, props);
}

import { Appearance } from "./Appearance";
export function mountAppearance(container, props = {}) {
  return mountReactHost(container, Appearance, props);
}

import "./profile-settings.css";
import { ProfileSettingsModal } from "./ProfileSettingsModal";
export function mountProfileSettingsModal(container, props = {}) {
  return mountReactHost(container, ProfileSettingsModal, props);
}

import { PersonalProfileDetailsHost } from "./PersonalProfileDetails";
export function mountPersonalProfileDetailsHost(container, props = {}) {
  return mountReactHost(container, PersonalProfileDetailsHost, props);
}
