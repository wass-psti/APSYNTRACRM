/**
 * Fund Tracker native adapter entrypoint.
 *
 * Existing FRT domain modules remain authoritative. This client is the CRM
 * application's single facade for their signed API calls and projections;
 * it does not create a parallel RPC client, state store, schema or workflow.
 */
import {
  loadFRTFinanceReadOnly,
  projectFRTAging,
  searchFRTRequestsReadOnly,
} from "./frt-finance-readonly.js?v=cp-frt-wizard-navigation-03a-20261217";
import { createSignedFRTRequest, updateSignedFRTFiling } from "./frt-filing-workflow.js?v=cp-frt-wizard-navigation-03a-20261217";
import { updateFRTRequestDate } from "./frt-board-date-edit.js";
import { loadFRTPayeeCorrection, saveFRTPayeeCorrection } from "./frt-payee-correction.js";
import { loadFRTPersonAssignment, saveFRTPersonAssignment } from "./frt-board-person-assignment.js";
import { executeFRTDomainAction, frtActionSpec } from "./frt-board-domain-actions.js";
import { loadFRTLiquidation, submitFRTLiquidation, downloadFRTLiquidationAttachment } from "./frt-liquidation.js";
import { submitFRTLiquidationBatch } from "./frt-liquidation-batch.js";
import { sendFRTLiquidationReminders } from "./frt-liquidation-followup.js";
import { loadFRTBankExecution, recordFRTBankExecution } from "./frt-bank-execution.js";
import {
  loadFRTComments,
  addFRTComment,
  loadFRTAuditPage,
  frtAuditCsv,
  projectFRTNotifications,
  loadFRTDeadlineSnapshots,
  loadFRTAgingSummary,
} from "./frt-collaboration.js";
import { loadFRTArchive, restoreFRTRequest } from "./frt-archive.js?v=cp-frt-wizard-navigation-03a-20261217";
import { archiveFRTRequest, deleteFRTRequest, importFRTRequests } from "./frt-request-controls.js";
import { loadFRTVoucher, runFRTVoucherRead } from "./frt-voucher.js?v=cp-frt-profile-identity-01-20261223";
import { loadFRTRequestDetailReadOnly } from "./frt-finance-workflow.js";
import { createFRTICObligation, recordFRTICSettlement } from "./frt-intercompany-client.js";
import {
  loadFRTCompanyProfile,
  saveFRTCompanyProfileWithLogo,
  loadFRTCompanyLogoDataUrl,
} from "./frt-company-profile.js?v=cp-frt-company-management-01a-20261216-cp-signed-context-01a-cp-frt-profile-identity-01-20261223";
import { mountFRTAccountingEditor } from "./frt-accounting.js";
import { FRTRecipientClient } from "./frt-recipient-client.js";

export { projectFRTAging };
export {
  parseFRTAccountingCents,
  formatFRTAccountingCents,
  projectFRTAccountingSnapshot,
  validateFRTAccountingLines,
} from "./frt-accounting.js";
export { projectFRTCompanyProfile } from "./frt-company-profile.js?v=cp-frt-company-management-01a-20261216-cp-signed-context-01a-cp-frt-profile-identity-01-20261223";
export { projectFRTWorkflowProgress } from "./frt-workflow-progress.js";
export { projectFRTVoucherSnapshot } from "./frt-voucher.js?v=cp-frt-profile-identity-01-20261223";
export { validateFRTReceipts } from "./frt-liquidation.js";
export { describeFRTBankExecution } from "./frt-bank-execution.js";
export { projectFRTRequestDetail } from "./frt-finance-workflow.js";

export class FundTrackerNativeClient {
  constructor({ auth, api } = {}) {
    if (!auth || !api)
      throw new TypeError("Fund Tracker requires the existing signed AuthClient and DomainApi.");
    this.auth = auth;
    this.api = api;
    this.recipients = new FRTRecipientClient({ auth, api });
  }

  snapshot({ companyCode = null, includeIntercompany = false, searchQuery = "", includeAllCompanies = false, registerLimit = 100, includeOpex = false, opexRange = null } = {}) {
    return loadFRTFinanceReadOnly({
      auth: this.auth,
      api: this.api,
      companyCode,
      includeIntercompany,
      searchQuery,
      includeAllCompanies,
      registerLimit,
      includeOpex,
      opexRange,
    });
  }

  searchRequests(query, { limit = 20 } = {}) {
    return searchFRTRequestsReadOnly({
      auth: this.auth,
      api: this.api,
      query,
      limit,
    });
  }

  createRequest(args = {}) {
    return createSignedFRTRequest({ ...args, auth: this.auth, api: this.api });
  }

  updateFiling(args = {}) {
    return updateSignedFRTFiling({ ...args, auth: this.auth, api: this.api });
  }

  updateRequestDate(args = {}) {
    return updateFRTRequestDate({ ...args, auth: this.auth, api: this.api });
  }

  loadPayeeCorrection(args = {}) {
    return loadFRTPayeeCorrection({ ...args, auth: this.auth, api: this.api });
  }

  savePayeeCorrection(args = {}) {
    return saveFRTPayeeCorrection({ ...args, auth: this.auth, api: this.api });
  }

  loadPersonAssignment(args = {}) {
    return loadFRTPersonAssignment({ ...args, auth: this.auth, api: this.api });
  }

  savePersonAssignment(args = {}) {
    return saveFRTPersonAssignment({ ...args, auth: this.auth, api: this.api });
  }

  executeAction(args = {}) {
    return executeFRTDomainAction({ ...args, auth: this.auth, api: this.api });
  }

  actionSpec(code) {
    return frtActionSpec(code);
  }

  sendLiquidationReminders(args = {}) {
    return sendFRTLiquidationReminders({ ...args, auth: this.auth, api: this.api });
  }

  loadLiquidation(args = {}) {
    return loadFRTLiquidation({ ...args, auth: this.auth, api: this.api });
  }

  submitLiquidation(args = {}) {
    return submitFRTLiquidation({ ...args, auth: this.auth, api: this.api, transport: this.recipients });
  }

  submitLiquidationBatch(args = {}) {
    return submitFRTLiquidationBatch({
      ...args,
      auth: this.auth,
      api: this.api,
      transport: this.recipients,
    });
  }

  downloadLiquidationAttachment(args = {}) {
    return downloadFRTLiquidationAttachment({ ...args, auth: this.auth, api: this.api, transport: this.recipients });
  }

  loadBankExecution(args = {}) {
    return loadFRTBankExecution({ ...args, auth: this.auth, api: this.api });
  }

  recordBankExecution(args = {}) {
    return recordFRTBankExecution({ ...args, auth: this.auth, api: this.api });
  }

  loadComments(args = {}) {
    return loadFRTComments({ ...args, auth: this.auth, api: this.api });
  }

  addComment(args = {}) {
    return addFRTComment({ ...args, api: this.api });
  }

  loadAuditPage(args = {}) {
    return loadFRTAuditPage({ ...args, auth: this.auth, api: this.api });
  }

  auditCsv(events, requestMap) {
    return frtAuditCsv(events, requestMap);
  }

  projectNotifications(args = {}) {
    return projectFRTNotifications(args);
  }

  loadDeadlineSnapshots(args = {}) {
    return loadFRTDeadlineSnapshots({ ...args, api: this.api });
  }

  loadAgingSummary(args = {}) {
    return loadFRTAgingSummary({ ...args, api: this.api });
  }

  loadArchive(args = {}) {
    return loadFRTArchive({ ...args, auth: this.auth, api: this.api });
  }

  restoreRequest(args = {}) {
    return restoreFRTRequest({ ...args, auth: this.auth, api: this.api });
  }

  deleteRequest(args = {}) {
    return deleteFRTRequest({ ...args, api: this.api, transport: this.recipients });
  }

  archiveRequest(args = {}) {
    return archiveFRTRequest({ ...args, api: this.api });
  }

  importRequests(args = {}) {
    return importFRTRequests({ ...args, api: this.api });
  }

  loadVoucher(args = {}) {
    return runFRTVoucherRead(signal => loadFRTVoucher({ ...args, auth: this.auth, api: this.api, signal }), { signal: args.signal });
  }

  loadRequestDetail(args = {}) {
    return loadFRTRequestDetailReadOnly({ ...args, auth: this.auth, api: this.api });
  }

  createIntercompanyObligation(args = {}) {
    return createFRTICObligation({ ...args, auth: this.auth, api: this.api });
  }

  recordIntercompanySettlement(args = {}) {
    return recordFRTICSettlement({ ...args, auth: this.auth, api: this.api });
  }

  loadCompanyProfile(args = {}) {
    return loadFRTCompanyProfile({ ...args, auth: this.auth, api: this.api });
  }

  saveCompanyProfileWithLogo(args = {}) {
    return saveFRTCompanyProfileWithLogo({ ...args, auth: this.auth, api: this.api });
  }

  loadCompanyLogoDataUrl(args = {}) {
    return loadFRTCompanyLogoDataUrl({ ...args, auth: this.auth, api: this.api });
  }

  mountAccountingEditor(args = {}) {
    return mountFRTAccountingEditor({ ...args, api: this.api });
  }
}
