/**
 * Routes native application role changes through the existing application-specific
 * assignment services. Individual and bulk workflows share this mapping so they
 * cannot drift into different persistence contracts.
 */
import { SCOPED_SIX_MODULE_IDS } from "./user-role-management.js";
import { fueltransClientAccessAllowed } from "./native-access-policy.js?v=cp-native-access-split-02d";

function assignmentFor(snapshot, userId, moduleId) {
  return (
    snapshot?.moduleAssignments?.find(
      (item) => item.userId === userId && item.moduleId === moduleId,
    ) || null
  );
}

export async function writeNativeApplicationRoleAssignment(
  manager,
  {
    workspaceId,
    userId,
    moduleId,
    role,
    enabled,
    expectedUpdatedAt = null,
    expectedRevision = null,
    expectedProjectUserId = null,
    snapshot,
    operation = "legacy",
  } = {},
) {
  if (
    !manager ||
    typeof manager.mutate !== "function" ||
    typeof workspaceId !== "string" ||
    typeof userId !== "string" ||
    typeof moduleId !== "string" ||
    typeof role !== "string" ||
    typeof enabled !== "boolean"
  )
    throw Error("Invalid native application role change");
  const common = { workspaceId, userId, role, enabled };

  if (moduleId === "project-leads") {
    const record = assignmentFor(snapshot, userId, moduleId);
    if (
      operation !== "access" ||
      snapshot?.projectLeadsAccessAvailable !== true ||
      !record ||
      record.role !== role ||
      record.revision !== expectedRevision ||
      record.projectUserId !== expectedProjectUserId ||
      !Number.isInteger(expectedRevision) ||
      expectedRevision < 1
    )
      throw Error("Project Leads signed access mapping or revision changed.");
    return manager.setProjectLeadsAccess({ workspaceId, record, enabled });
  }
  if (
    moduleId === "toolbox-issues" &&
    operation === "role" &&
    snapshot?.toolboxRoleOnlyAvailable === true
  ) {
    return manager.setToolboxRoleOnly({
      ...common,
      expectedUpdatedAt,
      record: assignmentFor(snapshot, userId, moduleId),
    });
  }
  if (moduleId === "fueltrans") {
    if (snapshot?.fueltransWorkspaceAvailable !== true)
      throw Error("FuelTrans workspace role contract is unavailable.");
    const record = assignmentFor(snapshot, userId, moduleId);
    if (operation === "role" && snapshot.fueltransSeparatedAvailable === true) {
      return manager.setFueltransSeparated({
        ...common,
        operation,
        expectedUpdatedAt,
        record,
      });
    }
    if (record?.clientManaged === true && operation === "access") {
      if (!fueltransClientAccessAllowed(snapshot, record, enabled))
        throw Error("FuelTrans client access contract is unavailable.");
      return manager.setFueltransSeparated({
        ...common,
        operation,
        expectedUpdatedAt,
        record,
      });
    }
    return manager.setFueltransWorkspaceRole({ ...common, expectedUpdatedAt });
  }
  if (moduleId === "charter-navigator") {
    if (snapshot?.charterWorkspaceAvailable !== true)
      throw Error("Charter workspace role backend is not activated.");
    const current = assignmentFor(snapshot, userId, moduleId);
    return manager.setCharterWorkspaceRole({
      ...common,
      expectedUpdatedAt:
        current?.scopedSource === true ? expectedUpdatedAt : null,
    });
  }
  if (
    SCOPED_SIX_MODULE_IDS.includes(moduleId) &&
    snapshot?.scopedSixAvailable === true
  ) {
    const current = assignmentFor(snapshot, userId, moduleId);
    return manager.setScopedSixRole({
      ...common,
      moduleId,
      expectedUpdatedAt:
        current?.scopedSource === true ? expectedUpdatedAt : null,
    });
  }
  if (moduleId === "fund-released-tracker") {
    if (snapshot?.frtWorkspaceAvailable !== true)
      throw Error("Fund Tracker workspace membership is not installed yet.");
    const current = assignmentFor(snapshot, userId, moduleId);
    return manager.setFrtWorkspaceRole({
      ...common,
      expectedUpdatedAt:
        current?.scopedSource === true ? expectedUpdatedAt : null,
    });
  }
  if (moduleId === "tool-traceability") {
    if (snapshot?.toolTraceabilityWorkspaceAvailable !== true)
      throw Error(
        "Tool Traceability workspace membership is not installed yet.",
      );
    return manager.setToolTraceabilityWorkspaceRole({
      ...common,
      expectedUpdatedAt,
    });
  }
  return manager.mutate({
    ...common,
    scope: "module",
    resourceId: moduleId,
    expectedUpdatedAt,
  });
}

/** Confirm an assignment only from a freshly retrieved authoritative snapshot. */
export function nativeApplicationRoleAssignmentPersisted(
  snapshot,
  {
    userId,
    moduleId,
    role,
    enabled,
    clientManaged,
    expectedRevision,
    expectedProjectUserId,
  } = {},
) {
  if (
    !snapshot ||
    !Array.isArray(snapshot.moduleAssignments) ||
    typeof userId !== "string" ||
    typeof moduleId !== "string" ||
    typeof enabled !== "boolean"
  )
    return false;
  const current = assignmentFor(snapshot, userId, moduleId);
  // A disabled record must still exist with the original stored role.
  return (
    current?.enabled === enabled &&
    current.role === role &&
    (moduleId !== "project-leads" ||
      (current.revision === expectedRevision &&
        current.projectUserId === expectedProjectUserId)) &&
    (clientManaged === undefined || current.clientManaged === clientManaged)
  );
}
