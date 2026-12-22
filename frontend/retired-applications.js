import { WORK_MANAGEMENT_BOARD_IDS } from "./workspace-application-ownership.js";

// Keep old bookmarks safe without opening the retired apps or touching their data.
export function retiredApplicationForRoute(parts) {
  if (parts[0] === "fm1") return "FM1 Ticketing";
  if (parts[0] === "talkbox" ||
      (parts[0] === "boards" && parts[1]?.toLowerCase() === WORK_MANAGEMENT_BOARD_IDS.toolbox)) {
    return "TalkBox";
  }
  return null;
}
