import "./styles.css";
import { mountReactHost } from "../../../react/host/mount-react-host.js";
import { GlobalSearchPalette } from "./GlobalSearchPalette";

export function mountGlobalSearchReactHost(container, props = {}) {
  return mountReactHost(container, GlobalSearchPalette, props);
}
