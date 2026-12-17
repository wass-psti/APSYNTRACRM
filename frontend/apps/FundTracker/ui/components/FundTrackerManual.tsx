import { For } from "solid-js";

type Props = { companyCode: string };

const sections = [
  ["1. Create a request", "Use the company selector to choose an authorized company. Open New Fund Request, complete expense categories, payee and recipient details, and provide the project purpose. Submission uses the signed central FRT writer. It starts PENDING_APPROVAL and allocates a unique voucher on creation."],
  ["2. Finance approval", "An eligible signed finance approver reviews the authoritative request. Approval, rejection and revocation are existing audited server actions; request details show candidate actions only."],
  ["3. General Manager verification", "After finance approval, the General Manager may record verification and an optional reference. This is not proof that BPI, UBP, GCash or BizLink executed a payment."],
  ["3a. Bank execution evidence", "An existing finance role can record the actual bank execution timestamp, bank and transaction reference when the signed server snapshot confirms eligibility after finance approval. GM verification is not payment evidence. The 72-hour liquidation due time is derived only from the signed bank event; it is not bank-API verification."],
  ["4. Submit and approve liquidation", "The receipt-level liquidation form uses the existing signed snapshot and revision-bound submission contract. Submission and review remain separate business events; every saved receipt is checked by signed readback."],
  ["5. Close or archive", "Closing requires the existing finance/lifecycle checks and an approved liquidation. Archive listing and restoration use the existing signed contracts; archived requests retain their financial history."],
  ["6. OPEX and intercompany", "Executive and OPEX figures use signed company aggregates. The separate Risk-Aware IC ledger is document-backed and does not infer obligations from free-text fund-source names."],
  ["7. Current parity and remaining integrations", "The CRM-native application includes the ten-minute duplicate guard, 24-hour draft recovery with a ten-second save delay, saved recipients/QR, balanced accounting, voucher PDF output, company profiles, comments, audit history, notifications, the persisted intercompany ledger and the 72-hour liquidation deadline. General request-file attachments and Purchase Order synchronization remain separate integrations. Notifications refresh on demand; no background poller is used."],
] as const;

export function FundTrackerManual(props: Props) {
  return (
    <section
      class="frt-exec-dashboard"
      aria-label="Fund Released Tracker user manual"
      data-frt-solid-manual
    >
      <header class="frt-exec-heading">
        <div>
          <span class="frt-exec-eyebrow">{props.companyCode} / HELP</span>
          <h2>Fund Released Tracker — User Manual</h2>
          <p>Signed request-to-liquidation process, adapted from the provided Monday.com workflow.</p>
        </div>
      </header>
      <div class="frt-exec-manual">
        <For each={sections}>
          {(item) => (
            <article>
              <h3>{item[0]}</h3>
              <p>{item[1]}</p>
            </article>
          )}
        </For>
      </div>
      <p class="frt-lifecycle-note">
        The operational source of truth remains APSYNTRA CRM and its existing server-authorized FRT actions. The Monday.com Board SDK, storage keys and board IDs are reference material only, not application integrations.
      </p>
    </section>
  );
}
