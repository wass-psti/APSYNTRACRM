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
