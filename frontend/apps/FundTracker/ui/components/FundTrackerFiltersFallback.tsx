import { For, Show } from "solid-js";
import { friendlyStatus } from "../../registry-model.js";
import { FundTrackerIcon } from "./FundTrackerIcon";

/** The register filter form keeps its native names: the CRM host reads it on submit. */
export function RegistryFiltersFallback(props: {
  model: any;
  searchQuery?: string;
}) {
  const model = () => props.model;
  const statusOptions = () =>
    model().uniqueStatusOptions.map(([value, label]: [string, string]) => [
      value,
      label === "all" ||
      model().allowedGroups.includes(value) ||
      value !== value.toUpperCase()
        ? label
        : friendlyStatus(label),
    ]);
  const filingOptions = [
    ["all", "All filing states"],
    ["FILED", "Filed"],
    ["NOT_FILED", "Not Filed"],
  ];
  return (
    <form class="frt-ref-filters frt-ui-filters" data-frt-search-form>
      <Show when={!model().archived}>
        <div class="frt-ui-field is-search">
          <label for="frt-request-search">Search</label>
          <input
            id="frt-request-search"
            name="search"
            type="search"
            maxLength={120}
            value={props.searchQuery || ""}
            placeholder="Request, voucher or requestor"
          />
        </div>
      </Show>
      <div class="frt-ui-field">
        <label for="frt-register-list">Show</label>
        <select
          id="frt-register-list"
          name="list"
          value={model().archived ? "archived" : "active"}
        >
          <option value="active">Active requests</option>
          <option value="archived">Archived requests</option>
        </select>
      </div>
      <div class="frt-ui-field">
        <label for="frt-register-company">Company</label>
        <select
          id="frt-register-company"
          name="in"
          value={model().companyFilter || ""}
        >
          <option value="">All companies</option>
          <For each={model().companies}>
            {(company: any) => (
              <option value={company.code}>{company.code}</option>
            )}
          </For>
        </select>
      </div>
      <Show when={!model().archived}>
        <div class="frt-ui-field">
          <label for="frt-requestor-filter">Requestor</label>
          <select id="frt-requestor-filter" name="requestor" value={model().requestorId||""}
            disabled={!model().exactFacets}>
            <option value="">All requestors</option>
            <For each={model().requestorOptions||[]}>{(item:any)=><option value={item.id}>
              {(item.name||"Unresolved requestor")+" ("+item.count+")"}
            </option>}</For>
          </select>
        </div>
        <div class="frt-ui-field">
          <label for="frt-perspective-filter">Intercompany Perspective</label>
          <select id="frt-perspective-filter" name="perspective" value={model().perspective||"global"}
            disabled={!model().exactFacets}>
            <option value="global">Global</option>
            <option value="lending">Lending · {model().selectedCompany?.code}</option>
            <option value="borrowing">Borrowing · {model().selectedCompany?.code}</option>
          </select>
        </div>
        <div class="frt-ui-field">
          <label for="frt-status-filter">Status</label>
          <select
            id="frt-status-filter"
            name="status"
            aria-label="Filter FRT requests by status"
            value={model().filter}
          >
            <For each={statusOptions()}>
              {(option) => <option value={option[0]}>{option[1]}</option>}
            </For>
          </select>
        </div>
        <div class="frt-ui-field">
          <label for="frt-filing-filter">BPI BizLink</label>
          <select
            id="frt-filing-filter"
            name="filing"
            value={model().filingFilter}
          >
            <For each={filingOptions}>
              {(option) => <option value={option[0]}>{option[1]}</option>}
            </For>
          </select>
        </div>
        <div class="frt-ui-field">
          <label for="frt-date-from">Needed from</label>
          <input
            id="frt-date-from"
            name="from"
            type="date"
            value={model().from}
          />
        </div>
        <div class="frt-ui-field">
          <label for="frt-date-to">Needed to</label>
          <input id="frt-date-to" name="to" type="date" value={model().to} />
        </div>
      </Show>
      <div class="frt-ui-filter-actions">
        <button
          type="button"
          data-slot="button"
          class="frt-ref-action"
          data-action="frt-finance-filter-reset"
        >
          Clear
        </button>
        <button
          type="submit"
          data-slot="button"
          class="frt-ref-action is-primary"
        >
          <FundTrackerIcon name="filter" size={16} />
          Apply filters
        </button>
      </div>
    </form>
  );
}
