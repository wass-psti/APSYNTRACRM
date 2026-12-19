/** Presentation-only classification of authoritative approval and bank evidence.
 * Legacy DONE means finance approved, not necessarily released.
 * Never use this projection to authorize a financial mutation.
 */
export function projectFRTApprovalStage(detail, bank) {
  if (!detail || !['PENDING_APPROVAL','IN_PROGRESS','DONE','BLOCKED','CLOSED','REJECTED'].includes(detail.status) ||
      typeof detail.financeApproved !== 'boolean' || typeof detail.transferConfirmed !== 'boolean') return null;
  if (detail.status === 'REJECTED') return 'rejected';
  if (detail.status === 'BLOCKED') return 'blocked';
  const financeAt = detail.financeApprovedAt == null ? NaN : Date.parse(detail.financeApprovedAt);
  const transferAt = detail.transferConfirmedAt == null ? NaN : Date.parse(detail.transferConfirmedAt);
  if (detail.financeApproved !== Number.isFinite(financeAt) ||
      detail.transferConfirmed !== Number.isFinite(transferAt) ||
      (detail.transferConfirmed && (!detail.financeApproved || transferAt < financeAt))) return null;
  if (!detail.financeApproved) return detail.transferConfirmed || bank?.recorded === true || detail.status === 'CLOSED' ? null : 'pending_finance_approval';
  // Only an explicit signed policy projection may waive GM verification.
  // Missing policy data retains the legacy GM-required workflow.
  if (detail.gmApprovalRequired !== undefined && typeof detail.gmApprovalRequired !== 'boolean') return null;
  const gmRequired = detail.gmApprovalRequired !== false;
  if (gmRequired && !detail.transferConfirmed) return bank?.recorded === true || detail.status === 'CLOSED' ? null : 'pending_gm_approval';
  if (!bank || typeof bank.recorded !== 'boolean') return null;
  if (!bank.recorded) return bank.source === 'NO_BANK_EXECUTION' && bank.executedAt === null && bank.deadlineAt === null && detail.status !== 'CLOSED' ? 'approved_for_release' : null;
  if (bank.source !== 'STAFF_RECORDED_BANK_EVIDENCE' ||
      typeof bank.executedAt !== 'string' || typeof bank.deadlineAt !== 'string') return null;
  const executed = Date.parse(bank.executedAt);
  const deadline = Date.parse(bank.deadlineAt);
  if (!Number.isFinite(executed) || !Number.isFinite(deadline) ||
      deadline - executed !== 72 * 60 * 60 * 1000 ||
      executed < financeAt || (detail.transferConfirmed && executed < transferAt)) return null;
  return detail.status === 'CLOSED' ? 'closed' : 'released';
}
