import { WORK_MANAGEMENT_BOARD_APPLICATIONS } from './workspace-application-ownership.js';
import { nativeRoleModuleForApplication } from './native-access-policy.js?v=cp-native-access-split-02d';
import { EMPLOYEE_EVALUATION_SECTION } from './employee-evaluation-route.js';
import { TOOL_TRACEABILITY_SECTION } from './tool-traceability-route.js';

export const APPLICATION_ROLE_TAB_MODULES = Object.freeze(
  WORK_MANAGEMENT_BOARD_APPLICATIONS.map((application) =>
    Object.freeze({
      applicationId: application.id,
      label: application.label,
      boardId: application.boardId,
      moduleId: nativeRoleModuleForApplication(application),
    }),
  ),
);

const STANDALONE_APPLICATION_MODULES = Object.freeze([
  ['ttStandalone', 'time-tracker'],
  ['frtStandalone', 'fund-released-tracker'],
  ['tlStandalone', 'tradelink'],
  ['fuelTrackStandalone', 'fueltrack-plus'],
  ['fuelTransStandalone', 'fueltrans'],
]);

/** Resolve only the registered application represented by the current route state. */
export function applicationRoleModuleForState(state) {
  if (!state || typeof state !== 'object') return null;

  if (state.view === TOOL_TRACEABILITY_SECTION) return 'tool-traceability';
  if (state.view === EMPLOYEE_EVALUATION_SECTION) return 'employee-eval';
  if (state.view === 'order-intake') return 'order-intake';
  if (state.view === 'talkbox') return 'toolbox-issues';

  for (const [flag, moduleId] of STANDALONE_APPLICATION_MODULES) {
    if (state[flag] === true) return moduleId;
  }

  if (state.view !== 'board') return null;

  const application = APPLICATION_ROLE_TAB_MODULES.find(
    (entry) => entry.boardId === state.boardId,
  );
  return application?.moduleId ?? null;
}

/** Resolve the auxiliary entry only when the selected route and mounted view agree. */
export function auxiliaryAccessModuleForState(state,application){
 const views={
  'fm1-ticketing':'fm1','paseo-de-lomboy':'paseo','chatroom':'chatroom',
  'daily-department-activity':'daily-department-activity','intracom':'intracom','inventory':'inventory'
 };
 const id=application?.id;
 return application?.routeKind==='auxiliary'&&Object.hasOwn(views,id)&&
  state?.view===views[id]?id:null;
}
