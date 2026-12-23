/**
 * Proposed APSYNTRA quotation routing contract.
 * Not connected to signed save, review or approval transactions.
 * A future server implementation must resolve verified identities and compute
 * the final PHP total in centavos from the persisted quotation, not client data.
 */
import { TRADELINK_CURRENCIES } from '../tradelink-finance.js';

export const QUOTATION_APPROVAL_THRESHOLD_CENTAVOS = 100_000_000;
const departmentHeads = ['sales-head', 'rd-head', 'ifab-head'];

/**
 * Non-quotation documents return null so existing policies remain independent.
 * isApsCreator represents a verified originating identity, not an editor or role.
 * Foreign denominations take precedence and never consult an exchange rate.
 */
export function proposedQuotationApprovalRoute({
  documentType, currency, phpTotalCentavos, isApsCreator, creatorApprovalFree = false
}) {
  if (documentType !== 'quotation') return null;
  if (!TRADELINK_CURRENCIES.includes(currency)) {
    throw new RangeError('Unsupported quotation currency.');
  }
  if (typeof isApsCreator !== 'boolean') {
    throw new TypeError('Verified quotation creator classification required.');
  }
  if (typeof creatorApprovalFree !== 'boolean') {
    throw new TypeError('Verified creator exemption classification required.');
  }
  if (currency !== 'PHP') {
    if (creatorApprovalFree) return { policy: 'gm-creator-approval-free-v1', requiredApprovers: [] };
    return { policy: 'quotation-foreign-gm-v1', requiredApprovers: ['gm'] };
  }
  if (!Number.isSafeInteger(phpTotalCentavos) || phpTotalCentavos < 0) {
    throw new RangeError('PHP quotation total must be nonnegative integer centavos.');
  }
  if (creatorApprovalFree) return { policy: 'gm-creator-approval-free-v1', requiredApprovers: [] };
  if (phpTotalCentavos >= QUOTATION_APPROVAL_THRESHOLD_CENTAVOS) {
    return {
      policy: 'quotation-local-high-v1',
      requiredApprovers: [...departmentHeads, 'gm']
    };
  }
  if (isApsCreator) {
    return { policy: 'quotation-local-gm-exempt-v1', requiredApprovers: [] };
  }
  return {
    policy: 'quotation-local-heads-v1',
    requiredApprovers: [...departmentHeads]
  };
}
