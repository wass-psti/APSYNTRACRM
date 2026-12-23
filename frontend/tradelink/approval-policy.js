import {isQuotationApprovalPolicy,quotationRequiredStages,validQuotationApprovalProjection} from './quotation-approval-projection.js';
// Revision-bound policy values returned by the signed TradeLink backend.
// Never infer an exemption from a missing review or an editable form field.
export const STANDARD_APPROVAL_POLICY = 'standard-dual-v1';
export const GM_SALES_EXEMPT_POLICY = 'gm-sales-supervisor-exempt-v1';

export const GM_CREATOR_APPROVAL_FREE_POLICY = 'gm-creator-approval-free-v1';
export const DSENAGAN_MANAGEMENT_SINGLE_POLICY = 'dsenagan-management-single-v1';

export function requiredTradeLinkReviewStages(policy = STANDARD_APPROVAL_POLICY) {
  if (policy === STANDARD_APPROVAL_POLICY) return ['primary', 'secondary'];
  if (policy === GM_SALES_EXEMPT_POLICY) return ['secondary'];
  if (policy === GM_CREATOR_APPROVAL_FREE_POLICY) return [];
  if (policy === DSENAGAN_MANAGEMENT_SINGLE_POLICY) return ['secondary'];
  if (isQuotationApprovalPolicy(policy)) return quotationRequiredStages(policy);
  throw new Error('Unknown TradeLink approval policy.');
}

export function tradeLinkReviewEvidenceComplete(policy, primaryAt, secondaryAt, quotationApproval=null) {
  if(isQuotationApprovalPolicy(policy))return primaryAt==null&&secondaryAt==null&&validQuotationApprovalProjection(quotationApproval,policy,quotationApproval?.revision)&&quotationApproval.complete;
  const validTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
  const required = requiredTradeLinkReviewStages(policy);
  if (required.length === 0) return primaryAt == null && secondaryAt == null;
  if (!validTime(secondaryAt)) return false;
  return required.includes('primary') ? validTime(primaryAt) : primaryAt == null;
}

// Presentation only. The database computes and persists the actual policy on save.
export function tradeLinkGmApprovalPreview(actorEmail, actorModuleRole) {
  return String(actorEmail ?? '').trim().toLowerCase() === 'asenagan@watchdogautomation.com.ph' &&
    actorModuleRole === 'General Manager';
}
