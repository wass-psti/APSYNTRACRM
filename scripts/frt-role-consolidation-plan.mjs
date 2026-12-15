// CP-FRT-ROLE-CONSOLIDATION-01A: offline, non-authoritative migration inventory.
// This module must not be imported by runtime authorization or assignment code.
export const TARGET_ROLE_LABELS = Object.freeze({
  SYSTEM_ADMIN: 'System Admin',
  FINANCE_EXECUTIVE: 'Finance / Executive',
  EMPLOYEE_REQUESTOR: 'Employee / Requestor'
});

const roleMapping = new Map([
  ['GENERAL_MANAGER', 'SYSTEM_ADMIN'],
  ['FINANCE_MANAGER', 'FINANCE_EXECUTIVE'],
  ['FINANCE_APPROVER', 'FINANCE_EXECUTIVE'],
  ['REQUESTOR', 'EMPLOYEE_REQUESTOR']
]);

export function proposedFundTrackerRole(legacyRole) {
  return roleMapping.get(legacyRole) ?? null;
}

// Accept aggregate rows from one read-only source at a time. Never infer an
// effective grant from a stored row or conflate global and workspace counts.
export function summarizeFundTrackerRoleInventory(rows) {
  if (!Array.isArray(rows)) throw new TypeError('Expected aggregate rows');
  const proposed = Object.fromEntries(Object.keys(TARGET_ROLE_LABELS)
    .map(role => [role, { enabled: 0, disabled: 0 }]));
  const legacy = Object.fromEntries([...roleMapping.keys()]
    .map(role => [role, { enabled: 0, disabled: 0 }]));
  let unknown = 0;
  let total = 0;
  for (const row of rows) {
    if (!row || typeof row.role !== 'string' ||
        typeof row.enabled !== 'boolean' ||
        !Number.isSafeInteger(row.count) || row.count < 0 ||
        !Number.isSafeInteger(total + row.count)) {
      throw new TypeError('Invalid aggregate inventory row');
    }
    total += row.count;
    const target = proposedFundTrackerRole(row.role);
    if (target === null) {
      unknown += row.count;
      continue;
    }
    const state = row.enabled ? 'enabled' : 'disabled';
    legacy[row.role][state] += row.count;
    proposed[target][state] += row.count;
  }
  return {
    total, unknown, legacy, proposed,
    // Existing finance manager and approver capabilities are not equivalent.
    // Never treat this report as permission to migrate or grant approval.
    financeCapabilityReviewRequired:
      legacy.FINANCE_MANAGER.enabled > 0 || legacy.FINANCE_APPROVER.enabled > 0,
    activationApproved: false
  };
}
