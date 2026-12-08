import { WORK_MANAGEMENT_WORKSPACE_ID } from "../../workspace-identity.js";
// Release remains inactive until separately approved production activation.
export const PROJECT_LEADS_ENABLED = false;
export const PROJECT_LEADS_APPLICATION = Object.freeze({
 id:"project-leads",moduleId:"project-leads",name:"Project Leads Pre-Design Engineering",
 route:"#/project-leads",ownerWorkspaceId:WORK_MANAGEMENT_WORKSPACE_ID,
 label:"Project Leads Pre-Design Engineering",routeKind:"auxiliary",moduleKey:null,boardId:null,navigationOrder:190,
 roles:Object.freeze(["admin","sales_estimator","engineer","viewer"]),defaultRole:"viewer",
});
