import { For, Show, createSignal } from "solid-js";
import { friendlyStatus, registryStatusLabel, registryStatusTone, frtReferenceActions } from "../../registry-model.js";
import { frtRoleDisplayLabel } from "../../../../frt-role-choices.js";
import { FundTrackerIcon } from "./FundTrackerIcon";

const count = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0 ? String(value) : "—";
const archiveStatusLabel = (value: string) => friendlyStatus(value || "—");
const archiveDateLabel = (value: string) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
};

function RegistryFilters(props: { model: any; searchQuery?: string }) {
  const model = () => props.model;
  const statusOptions = () => model().uniqueStatusOptions.map(([value, label]: [string, string]) => [
    value,
    label === "all" || model().allowedGroups.includes(value) || value !== value.toUpperCase() ? label : friendlyStatus(label),
  ]);
  const filingOptions = [["all", "All filing states"], ["FILED", "Filed"], ["NOT_FILED", "Not Filed"]];
  return (
    <form class="frt-ref-filters frt-ui-filters" data-frt-search-form>
      <div class="frt-ui-field"><label for="frt-register-list">Show</label><select id="frt-register-list" name="list" value={model().archived ? "archived" : "active"}><option value="active">Active requests</option><option value="archived">Archived requests</option></select></div>
      <div class="frt-ui-field"><label for="frt-register-company">Company</label><select id="frt-register-company" name="in" value={model().companyFilter || ""}><option value="">All companies</option><For each={model().companies}>{(company: any) => <option value={company.code}>{company.code}</option>}</For></select></div>
      <Show when={!model().archived}>
        <div class="frt-ui-field"><label for="frt-request-search">Search</label><input id="frt-request-search" name="search" type="search" maxLength={120} value={props.searchQuery || ""} placeholder="Request or voucher" /></div>
        <div class="frt-ui-field"><label for="frt-status-filter">Status</label><select id="frt-status-filter" name="status" aria-label="Filter FRT requests by status" value={model().filter}><For each={statusOptions()}>{(option) => <option value={option[0]}>{option[1]}</option>}</For></select></div>
        <div class="frt-ui-field"><label for="frt-filing-filter">Filing</label><select id="frt-filing-filter" name="filing" value={model().filingFilter}><For each={filingOptions}>{(option) => <option value={option[0]}>{option[1]}</option>}</For></select></div>
        <div class="frt-ui-field"><label for="frt-date-from">Needed from</label><input id="frt-date-from" name="from" type="date" value={model().from} /></div>
        <div class="frt-ui-field"><label for="frt-date-to">Needed to</label><input id="frt-date-to" name="to" type="date" value={model().to} /></div>
      </Show>
      <div class="frt-ui-filter-actions">
        <button type="submit" data-slot="button" class="frt-ref-action is-primary"><FundTrackerIcon name="filter" size={16} />Apply filters</button>
        <button type="button" data-slot="button" class="frt-ref-action" data-action="frt-finance-filter-reset">Clear</button>
      </div>
      <span>Company and Show filter this list only. New requests use the requesting company selected above.</span>
    </form>
  );
}

function RequestActions(props: { row: any; role: string; detailBusy?: boolean }) {
  const id = () => props.row.requestId || "";
  const actions = () => frtReferenceActions(props.row, props.role, props.detailBusy);
  const action = (item: any, quick = false) => (
    <button type="button" data-slot="button" class={"frt-reference-action" + (item.tone ? " is-" + item.tone : "")}
      data-action={item.action || undefined} data-request-id={item.action ? id() : undefined}
      data-frt-section={item.section} disabled={item.disabled === true} title={item.title || item.label} aria-label={item.ariaLabel || item.label}>
      <Show when={!quick} fallback={<FundTrackerIcon name={item.icon} className="aps-action-icon frt-reference-icon" size={18} />}>
        <span class="frt-reference-menu-label"><FundTrackerIcon name={item.icon} className="aps-action-icon frt-reference-icon" size={18} /><span>{item.label}</span></span>
      </Show>
    </button>
  );
  return (
    <div class="frt-ref-row-actions">
      <For each={actions().quick}>{(item) => action(item, true)}</For>
      <details class="frt-ref-more"><summary aria-label="Request actions"><FundTrackerIcon name="ellipsis-vertical" className="aps-action-icon aps-ellipsis-icon" size={18} /></summary>
        <div class="frt-ref-more-menu"><For each={actions().menu}>{(item) => action(item)}</For></div>
      </details>
    </div>
  );
}

function RegistryRow(props: { row: any; result: any; model: any; detailBusy?: boolean }) {
  const filed = () => props.row.filingStatus === "FILED";
  const filingLabel = () => (filed() ? "✓ Filed" : "Not Filed");
  return (
    <tr data-frt-solid-request={props.row.requestId || ""} data-frt-origin-company={props.row.companyCode || props.result.companyCode}>
      <td class="frt-ref-request-name"><button type="button" data-slot="button" class="frt-ref-request-open" data-action="frt-finance-detail" data-request-id={props.row.requestId || ""} disabled={props.detailBusy}>{props.row.title}</button></td>
      <Show when={props.model.unified}><td title={props.row.companyName || ""}>{props.row.companyCode}</td></Show>
      <td class="frt-ref-private">—</td><td class="frt-ref-voucher">{props.row.voucher}</td>
      <td><span class={"frt-ref-status is-" + registryStatusTone(props.row)}>{registryStatusLabel(props.row)}</span></td>
      <td>—</td>
      <td><button type="button" data-slot="button" class={"frt-ref-filing " + (filed() ? "is-filed" : "is-unfiled")} data-action="frt-filing-toggle" data-request-id={props.row.requestId || ""} title="Click to update filing status">{filingLabel()}</button></td>
      <td>{props.row.dateNeeded}</td><td class="frt-ref-private">—</td>
      <td><RequestActions row={props.row} role={props.result.role} detailBusy={props.detailBusy} /></td>
    </tr>
  );
}

function ArchivedRequests(props: { model: any; role: string }) {
  const [search, setSearch] = createSignal("");
  const [status, setStatus] = createSignal("");
  const rows = () => {
    const query = search().trim().toLowerCase();
    return (props.model.archive?.requests || []).filter((row: any) => {
      const rowStatus = String(row.status || "").toUpperCase();
      const text = [row.title, row.voucher, rowStatus, row.liquidationStatus, row.dateNeeded, row.requestId].join(" ").toLowerCase();
      return (!query || text.includes(query)) && (!status() || rowStatus === status());
    });
  };
  const statuses = (): string[] => Array.from(new Set<string>((props.model.archive?.requests || []).map((row: any) => String(row.status || "").toUpperCase()).filter(Boolean))).sort();
  return (
    <section class="frt-archive-panel frt-archive-workspace" aria-label="Archived Fund Tracker requests" data-frt-solid-archive>
      <header class="frt-archive-header"><div class="frt-archive-heading"><span class="frt-archive-mark"><FundTrackerIcon name="archive" /></span><div><p class="frt-archive-eyebrow">Fund Tracker · Record retention</p><h3>Archived Fund Requests</h3><p>Review retained requests without mixing them into the active register.</p></div></div><div class="frt-archive-stat"><strong>{count(rows().length)}</strong><span>Archived requests</span></div></header>
      <div class="frt-archive-note"><FundTrackerIcon name="info" /><p>Archived requests for <strong>{props.model.companyFilter || "All companies"}</strong> are hidden from the active tracker. Voucher, liquidation and audit history are retained.</p></div>
      <Show when={props.model.archive?.error}><p class="frt-archive-error" role="alert">{props.model.archive.error}</p></Show>
      <Show when={props.model.archive?.busy && !props.model.archive?.loaded}><p class="frt-ref-loading" role="status">Loading archived requests…</p></Show>
      <Show when={props.model.archive?.loaded && !props.model.archive?.busy && rows().length === 0}><p class="frt-archive-empty" role="status">No archived requests match the current filters.</p></Show>
      <div class="frt-archive-toolbar">
        <label class="frt-archive-search" for="frt-archive-search"><span>Search archive</span><span class="frt-archive-search-control"><FundTrackerIcon name="search" /><input id="frt-archive-search" type="search" maxlength="120" placeholder="Request name, voucher or status" value={search()} onInput={(event) => setSearch(event.currentTarget.value)} /></span></label>
        <label class="frt-archive-status-filter" for="frt-archive-status"><span>Request status</span><select id="frt-archive-status" value={status()} onChange={(event) => setStatus(event.currentTarget.value)}><option value="">All statuses</option><For each={statuses()}>{(item) => <option value={item}>{archiveStatusLabel(item)}</option>}</For></select></label>
        <p class="frt-archive-results" role="status" aria-live="polite">Showing {rows().length} of {(props.model.archive?.requests || []).length} archived requests</p>
      </div>
      <div class="frt-archive-table-scroll" role="region" tabIndex={0} aria-label="Archived requests table">
        <table class="frt-archive-table"><thead><tr><th scope="col">Request</th><Show when={!props.model.companyFilter}><th scope="col">Company</th></Show><th scope="col">Voucher</th><th scope="col">Status</th><th scope="col">Liquidation</th><th scope="col">Date needed</th><th scope="col">Archived</th><th scope="col">Action</th></tr></thead>
          <tbody><For each={rows()}>{(row: any) => <tr data-frt-archive-row data-frt-origin-company={row.companyCode}>
            <td data-label="Request"><strong>{row.title || "Untitled request"}</strong><small>{row.requestId}</small></td>
            <Show when={!props.model.companyFilter}><td data-label="Company">{row.companyCode || "—"}</td></Show>
            <td data-label="Voucher"><span class="frt-archive-voucher">{row.voucher || "—"}</span></td>
            <td data-label="Status"><span class={"frt-archive-status-badge is-" + registryStatusTone({status: row.status})}>{archiveStatusLabel(row.status)}</span></td>
            <td data-label="Liquidation"><span class="frt-archive-secondary">{archiveStatusLabel(row.liquidationStatus)}</span></td>
            <td data-label="Date needed">{row.dateNeeded || "—"}</td><td data-label="Archived">{archiveDateLabel(row.archivedAt)}</td>
            <td data-label="Action"><Show when={props.role === "GENERAL_MANAGER"} fallback={<span class="frt-archive-readonly">View only</span>}><button type="button" class="frt-archive-restore" data-action="frt-archive-restore" data-request-id={row.requestId} data-company-code={row.companyCode} aria-label={"Restore " + (row.voucher || row.title || "archived request")}><FundTrackerIcon name="rotate-ccw" /><span>Restore</span></button></Show></td>
          </tr>}</For></tbody>
        </table>
      </div>
    </section>
  );
}

export function FundTrackerRegistry(props: { result: any; model: any; searchQuery?: string; detailBusy?: boolean }) {
  const model = () => props.model;
  const result = () => props.result;
  const subtitle = () => {
    const current = model();
    if (current.archived) return (current.archive?.requests?.length || 0) + " archived requests · " + (current.companyFilter || "All companies");
    if (current.unified) return current.registerAvailable
      ? "All sister companies · " + current.filteredRows.length + " match the current filters · " + current.rows.length + " requests loaded"
      : "All-company register unavailable — refresh to retry";
    return count(current.summary.total_requests) + " requests in " + result().companyCode + " · " + current.filteredRows.length + " match the current filters · " + current.rows.length + " recent requests loaded";
  };
  const columns = () => ["Request Name", ...(model().unified ? ["Company"] : []), "Amount", "Voucher", "Status", "Liquidation", "BPI BizLink", "Date", "Requestor", "Actions"];
  const empty = () => {
    const current = model();
    return current.unified
      ? current.registerAvailable ? "No requests found across sister companies for the current filters." : "All-company request retrieval is unavailable. Refresh to retry."
      : "No requests found for the current company and filters.";
  };
  const firstRow = () => model().filteredRows.length ? model().currentPage * model().pageSize + 1 : 0;
  const lastRow = () => Math.min((model().currentPage + 1) * model().pageSize, model().filteredRows.length);
  return (
    <section class="frt-ref-table-card" data-frt-solid-registry>
      <header class="frt-ref-table-heading"><div><h3>{model().archived ? "Archived Fund Requests" : "Fund Requests"}</h3><small>{subtitle()}</small></div><span class="frt-ref-role">{frtRoleDisplayLabel(result().role)}</span></header>
      <RegistryFilters model={model()} searchQuery={props.searchQuery} />
      <Show when={model().archived} fallback={
        <>
          <Show when={model().registerAvailable && (result().register?.limitedCompanies?.length || 0) > 0}>
            <p class="frt-lifecycle-note" role="status">Reached the {count(result().register.visibleLimitPerCompany)}-request retrieval limit for {result().register.limitedCompanies.join(", ")}. Additional requests may exist; refine the search.</p>
          </Show>
          <div class="frt-ref-table-scroll" role="region" tabIndex={0} aria-label="Fund requests table">
            <table class="frt-ref-table" data-frt-solid-table>
              <thead><tr><For each={columns()}>{(column) => <th scope="col">{column}</th>}</For></tr></thead>
              <tbody>
                <Show when={model().shown.length > 0} fallback={<tr><td colSpan={columns().length} class="frt-ref-empty">{empty()}</td></tr>}>
                  <For each={model().shown}>{(row) => <RegistryRow row={row} result={result()} model={model()} detailBusy={props.detailBusy} />}</For>
                </Show>
              </tbody>
            </table>
          </div>
          <footer class="frt-ref-table-footer">
            <div>Showing {firstRow()}–{lastRow()} of {model().filteredRows.length} matching requests. {model().unified ? "Actions apply to each request’s company. " : ""}Request actions, comments and audit history use existing signed backend contracts.</div>
            <nav class="frt-ref-pagination" aria-label="Fund request pages">
              <button type="button" data-slot="button" class="frt-ref-action" data-action="frt-finance-page" data-page={Math.max(0, model().currentPage - 1)} disabled={model().currentPage === 0}>Previous</button>
              <span>Page {model().currentPage + 1} of {model().pageCount}</span>
              <button type="button" data-slot="button" class="frt-ref-action" data-action="frt-finance-page" data-page={Math.min(model().pageCount - 1, model().currentPage + 1)} disabled={model().currentPage >= model().pageCount - 1}>Next</button>
            </nav>
          </footer>
        </>
      }>
        <div class="frt-register-archive" data-frt-register-archive><ArchivedRequests model={model()} role={result().role} /></div>
      </Show>
    </section>
  );
}
