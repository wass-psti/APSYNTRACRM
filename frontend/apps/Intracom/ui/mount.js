import { IntracomApp } from "./IntracomApp.js";
import { mountReactHost } from "../../../react/host/mount-react-host.js";

export function mountIntracomReactHost(
  container,
  { module, mode = "demo", props = {} } = {},
) {
  return mountReactHost(container, IntracomApp, { module, mode, props });
}
