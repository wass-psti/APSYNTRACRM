import { Show } from "solid-js";
import { FundTrackerIcon } from "./FundTrackerIcon";

type Props = { requestId: string; financeEligible: boolean; gmEligible: boolean; bankEligible: boolean; bankInfo: string; gmApprovalRequired?: boolean; financeReleaseNote?: string };

export function FundTrackerApprovalCards(props: Props) {
  const gmApprovalRequired = () => props.gmApprovalRequired ?? true;
  const financeReleaseNote = () => props.financeReleaseNote ?? "GM approval is not required for this request.";
  return (
    <div data-frt-solid-approval class="tw:flex tw:flex-col tw:gap-3">
      <Show when={props.financeEligible}>
        <section class="frt-reference-card tw:rounded-lg tw:border tw:p-4" data-frt-approval-card>
          <h3 class="tw:flex tw:items-center tw:gap-2"><FundTrackerIcon name="circle-check" size={18} />Finance Approval Required</h3>
          <p>{gmApprovalRequired() ? "Review and endorse this fund request to GM." : "Review and authorize this fund request for release."}</p>
          <label for="frt-finance-remarks">Approval Notes</label>
          <textarea id="frt-finance-remarks" data-frt-approval-remarks="" maxLength={500} class="tw:w-full tw:rounded-md tw:border tw:p-2" />
          <button type="button" data-slot="button" data-action="frt-finance-action" data-request-id={props.requestId} data-frt-action="approve" class="frt-reference-action">
            <FundTrackerIcon name="circle-check" size={16} />{gmApprovalRequired() ? "Approve & Endorse to GM" : "Approve Fund Request"}
          </button>
        </section>
      </Show>
      <section class="frt-reference-card frt-reference-transfer tw:rounded-lg tw:border tw:p-4" data-frt-gm-card>
        <h3 class="tw:flex tw:items-center tw:gap-2"><FundTrackerIcon name="send" size={18} />Fund Release & Transfer</h3>
        <Show when={gmApprovalRequired()} fallback={<p class="frt-lifecycle-note" data-frt-finance-release-note>{financeReleaseNote()}</p>}>
          <label for="frt-gm-remarks">GM Approval Notes</label>
          <textarea id="frt-gm-remarks" data-frt-approval-remarks="" maxLength={500} disabled={!props.gmEligible} class="tw:w-full tw:rounded-md tw:border tw:p-2" />
          <button type="button" data-slot="button" class="primary frt-reference-primary tw:w-full" disabled={!props.gmEligible} data-action="frt-finance-action" data-request-id={props.requestId} data-frt-action="transfer">
            <FundTrackerIcon name="send" size={16} />Approve for Release
          </button>
        </Show>
        <p class="frt-lifecycle-note">{gmApprovalRequired() ? "GM verification is not proof of bank transfer." : "Finance authorization is not proof of bank transfer."} The liquidation deadline is calculated only from separately recorded bank-execution evidence.</p>
      </section>
      <section class="frt-reference-card tw:rounded-lg tw:border tw:p-4">
        <h3 class="tw:flex tw:items-center tw:gap-2"><FundTrackerIcon name="receipt" size={18} />Bank execution information</h3>
        <p class="frt-lifecycle-note">{props.bankInfo}</p>
        <Show when={props.bankEligible}>
          <label for="frt-transfer-details">Transfer Confirmation Details</label>
          <textarea id="frt-transfer-details" rows={5} placeholder="Actual execution timestamp (ISO 8601 with timezone), then transfer details" class="tw:w-full tw:rounded-md tw:border tw:p-2" />
          <button type="button" data-slot="button" class="primary frt-reference-primary tw:w-full" data-action="frt-bank-record" data-request-id={props.requestId}>
            <FundTrackerIcon name="receipt" size={16} />Confirm Fund Transfer
          </button>
        </Show>
      </section>
    </div>
  );
}
