// CP-FRT-ROLE-CONSOLIDATION-01A.1
// Keep the signed backend vocabulary unchanged. These are application role
// choices, not new grants or platform roles.
export const FRT_MODULE_ID = 'fund-released-tracker';
export const FRT_ROLE_CHOICES = Object.freeze([
  'GENERAL_MANAGER', 'FINANCE_MANAGER', 'REQUESTOR'
]);

const labels = Object.freeze({
  GENERAL_MANAGER: 'System Admin',
  FINANCE_MANAGER: 'Finance / Executive',
  FINANCE_APPROVER: 'Finance / Executive',
  REQUESTOR: 'Employee / Requestor'
});

export function frtRoleDisplayLabel(role) {
  return Object.hasOwn(labels, role) ? labels[role] : role;
}

export function frtRoleChoice(role) {
  return role === 'FINANCE_APPROVER' ? 'FINANCE_MANAGER' :
    FRT_ROLE_CHOICES.includes(role) ? role : null;
}

// Re-selecting Finance / Executive for an existing legacy approver retains
// the exact signed role; a new finance assignment uses Finance Manager.
// Unknown values are not mapped to a valid role.
export function frtRoleForSelection(choice, storedRole) {
  if (!FRT_ROLE_CHOICES.includes(choice)) {
    throw new TypeError('Select a supported Fund Tracker role.');
  }
  return choice === 'FINANCE_MANAGER' && storedRole === 'FINANCE_APPROVER'
    ? storedRole : choice;
}
