import { WORK_MANAGEMENT_WORKSPACE_ID } from "../../workspace-identity.js";
// Inactive descriptor: shell wiring and separately approved activation remain pending.
export const PROJECT_LEADS_ENABLED = false;
export const PROJECT_LEADS_APPLICATION = Object.freeze({
 id:"project-leads",moduleId:"project-leads",name:"Project Leads Pre-Design Engineering",
 route:"#/project-leads",ownerWorkspaceId:WORK_MANAGEMENT_WORKSPACE_ID,
 roles:Object.freeze(["admin","sales_estimator","engineer","viewer"]),defaultRole:"viewer",
});
