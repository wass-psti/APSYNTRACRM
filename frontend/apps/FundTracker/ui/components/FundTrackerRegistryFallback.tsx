import { For, Show, createEffect, createMemo, createSignal } from "solid-js";
import {
  friendlyStatus,
  registryStatusLabel,
  registryStatusTone,
  frtReferenceActions,
  registryAmountLabel,
  registryLiquidationLabel,
  registryLiquidationTone,
  frtFinanceRole,
  frtInitials,
  registryDateLabel,
  registryAgeDays,
  sortRegistryRows,
} from "../../registry-model.js";
import { frtRoleDisplayLabel } from "../../../../frt-role-choices.js";
import { FundTrackerIcon } from "./FundTrackerIcon";

const count = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) >= 0 ? String(value) : "—";
const archiveStatusLabel = (value: string) => friendlyStatus(value || "—");
const archiveDateLabel = (value: string) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
};

function RequestActions(props: {
  row: any;
  role: string;
  detailBusy?: boolean;
}) {
  const id = () => props.row.requestId || "";
  const actions = () =>
    frtReferenceActions(props.row, props.role, props.detailBusy);
  const action = (item: any, quick = false) => (
    <button
      type="button"
      data-slot="button"
      class={"frt-reference-action" + (item.tone ? " is-" + item.tone : "")}
      data-action={item.action || undefined}
      data-request-id={item.action ? id() : undefined}
      data-frt-section={item.section}
      disabled={item.disabled === true}
      title={item.title || item.label}
      aria-label={item.ariaLabel || item.label}
    >
      <Show
        when={!quick}
        fallback={
          <FundTrackerIcon
            name={item.icon}
            className="aps-action-icon frt-reference-icon"
            size={18}
          />
        }
      >
        <span class="frt-reference-menu-label">
          <FundTrackerIcon
            name={item.icon}
            className="aps-action-icon frt-reference-icon"
            size={18}
          />
          <span>{item.label}</span>
        </span>
      </Show>
    </button>
  );
  return (
    <div class="frt-ref-row-actions">
      <For each={actions().quick}>{(item) => action(item, true)}</For>
      <details class="frt-ref-more">
        <summary aria-label="Request actions">
          <FundTrackerIcon
            name="ellipsis-vertical"
            className="aps-action-icon aps-ellipsis-icon"
            size={18}
          />
        </summary>
        <div class="frt-ref-more-menu">
          <For each={actions().menu}>{(item) => action(item)}</For>
        </div>
      </details>
    </div>
  );
}

function RegistryRow(props: {
  row: any;
  result: any;
  model: any;
  detailBusy?: boolean;
  selected: boolean;
  onSelect: (selected: boolean) => void;
}) {
  const filed = () => props.row.filingStatus === "FILED";
  const overdue = () => props.model.overdueIds.includes(props.row.requestId);
  const liquidation = () => registryLiquidationLabel(props.row);
  const age = () => registryAgeDays(props.row.dateNeeded);
  const [copied, setCopied] = createSignal(false);
  const copyVoucher = async () => {
    try {
      await navigator.clipboard.writeText(props.row.voucher);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* Clipboard access can be refused; the voucher stays selectable. */
    }
  };
  return (
    <tr
      data-frt-solid-request={props.row.requestId || ""}
      data-frt-origin-company={
        props.row.companyCode || props.result.companyCode
      }
      class={
        (overdue() ? "is-overdue" : "") + (props.selected ? " is-selected" : "")
      }
    >
      <td class="frt-ref-select">
        <input
          type="checkbox"
          name="frt-select"
          data-frt-select
          data-request-id={props.row.requestId || ""}
          checked={props.selected}
          onChange={(event) => props.onSelect(event.currentTarget.checked)}
          aria-label={"Select " + props.row.title}
        />
      </td>
      <td class="frt-ref-request-name" title={props.row.companyName || ""}>
        <div>
          <Show when={overdue()}>
            <span class="frt-ref-overdue-mark" aria-hidden="true">
              <FundTrackerIcon name="triangle-alert" size={17} />
            </span>
          </Show>
          <button
            type="button"
            data-slot="button"
            class="frt-ref-request-open"
            data-action="frt-finance-detail"
            data-request-id={props.row.requestId || ""}
            disabled={props.detailBusy}
          >
            {props.row.title}
          </button>
        </div>
      </td>
      <td class="frt-ref-amount">
        {registryAmountLabel(props.row, props.result.role)}
      </td>
      <td class="frt-ref-voucher">
        <span>{props.row.voucher}</span>
        <Show when={props.row.voucher !== "—"}>
          <button
            type="button"
            data-frt-local
            class={"frt-ref-copy" + (copied() ? " is-copied" : "")}
            onClick={copyVoucher}
            aria-label={(copied() ? "Copied " : "Copy ") + props.row.voucher}
            title={copied() ? "Copied" : "Copy voucher number"}
          >
            <FundTrackerIcon name={copied() ? "check" : "copy"} size={15} />
          </button>
        </Show>
      </td>
      <td>
        <span class="frt-ref-pills">
          <span class={"frt-ref-status is-" + registryStatusTone(props.row)}>
            {registryStatusLabel(props.row)}
          </span>
          <Show when={overdue()}>
            <span class="frt-ref-overdue">Overdue</span>
          </Show>
        </span>
      </td>
      <td>
        <Show
          when={liquidation() !== "—"}
          fallback={<span class="frt-ref-none">—</span>}
        >
          <span
            class={
              "frt-ref-liquidation is-" + registryLiquidationTone(props.row)
            }
          >
            {liquidation()}
          </span>
        </Show>
      </td>
      <td>
        <button
          type="button"
          data-slot="button"
          class={"frt-ref-filing " + (filed() ? "is-filed" : "is-unfiled")}
          data-action="frt-filing-toggle"
          data-request-id={props.row.requestId || ""}
          title="Click to update filing status"
        >
          <Show when={filed()}>
            <FundTrackerIcon name="square-check" size={14} />
          </Show>
          {filed() ? "Filed" : "Not Filed"}
        </button>
      </td>
      <td class="frt-ref-date">
        <span>{registryDateLabel(props.row.dateNeeded)}</span>
        <Show when={age() > 0}>
          <small class={age() >= 14 ? "is-late" : ""}>{age()}d ago</small>
        </Show>
      </td>
      <td class="frt-ref-requestor">
        <Show
          when={props.row.requestor}
          fallback={<span class="frt-ref-none">Unresolved requestor<Show when={props.row.onBehalfOf}><small>For {props.row.onBehalfOf}</small></Show></span>}
        >
          <div>
            <i aria-hidden="true">
              <span data-avatar-initials="">{frtInitials(props.row.requestor)}</span>
              <Show when={props.row.requestorId && props.model?.requestorAvatars?.[props.row.requestorId]}>
                <img
                  data-avatar-current=""
                  data-avatar-path={props.model.requestorAvatars[props.row.requestorId]}
                  data-avatar-user-id={props.row.requestorId}
                  alt=""
                  hidden
                />
              </Show>
            </i>
            <span>
              {props.row.requestor}
              <Show when={props.row.onBehalfOf}>
                <small>For {props.row.onBehalfOf}</small>
              </Show>
            </span>
          </div>
        </Show>
      </td>
      <td>
        <RequestActions
          row={props.row}
          role={props.result.role}
          detailBusy={props.detailBusy}
        />
      </td>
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
      const text = [
        row.title,
        row.voucher,
        rowStatus,
        row.liquidationStatus,
        row.dateNeeded,
        row.requestId,
      ]
        .join(" ")
        .toLowerCase();
      return (
        (!query || text.includes(query)) &&
        (!status() || rowStatus === status())
      );
    });
  };
  const detailed = () =>
    (props.model.archive?.requests || []).some(
      (row: any) => row.amount !== undefined,
    );
  const statuses = (): string[] =>
    Array.from(
      new Set<string>(
        (props.model.archive?.requests || [])
          .map((row: any) => String(row.status || "").toUpperCase())
          .filter(Boolean),
      ),
    ).sort();
  return (
    <section
      class="frt-archive-panel frt-archive-workspace"
      aria-label="Archived Fund Tracker requests"
      data-frt-solid-archive
    >
      <header class="frt-archive-header">
        <div class="frt-archive-heading">
          <span class="frt-archive-mark">
            <FundTrackerIcon name="archive" />
          </span>
          <div>
            <p class="frt-archive-eyebrow">Fund Tracker · Record retention</p>
            <h3>Archived Fund Requests</h3>
            <p>
              Review retained requests without mixing them into the active
              register.
            </p>
          </div>
        </div>
        <div class="frt-archive-stat">
          <strong>{count(rows().length)}</strong>
          <span>Archived requests</span>
        </div>
      </header>
      <div class="frt-archive-note">
        <FundTrackerIcon name="info" />
        <p>
          Archived requests for{" "}
          <strong>{props.model.companyFilter || "All companies"}</strong> are
          hidden from the active tracker but still count in OPEX Analytics.
          Voucher, liquidation and audit history are retained.
        </p>
      </div>
      <Show when={props.model.archive?.error}>
        <p class="frt-archive-error" role="alert">
          {props.model.archive.error}
        </p>
      </Show>
      <Show when={props.model.archive?.busy && !props.model.archive?.loaded}>
        <p class="frt-ref-loading" role="status">
          Loading archived requests…
        </p>
      </Show>
      <Show
        when={
          props.model.archive?.loaded &&
          !props.model.archive?.busy &&
          rows().length === 0
        }
      >
        <p class="frt-archive-empty" role="status">
          No archived requests match the current filters.
        </p>
      </Show>
      <div class="frt-archive-toolbar">
        <label class="frt-archive-search" for="frt-archive-search">
          <span>Search archive</span>
          <span class="frt-archive-search-control">
            <FundTrackerIcon name="search" />
            <input
              id="frt-archive-search"
              type="search"
              data-aps-search-native=""
              maxlength="120"
              placeholder="Request name, voucher or status"
              value={search()}
              onInput={(event) => setSearch(event.currentTarget.value)}
            />
          </span>
        </label>
        <label class="frt-archive-status-filter" for="frt-archive-status">
          <span>Request status</span>
          <select
            id="frt-archive-status"
            value={status()}
            onChange={(event) => setStatus(event.currentTarget.value)}
          >
            <option value="">All statuses</option>
            <For each={statuses()}>
              {(item) => (
                <option value={item}>{archiveStatusLabel(item)}</option>
              )}
            </For>
          </select>
        </label>
        <p class="frt-archive-results" role="status" aria-live="polite">
          Showing {rows().length} of{" "}
          {(props.model.archive?.requests || []).length} archived requests
        </p>
      </div>
      <div
        class="frt-archive-table-scroll"
        role="region"
        tabIndex={0}
        aria-label="Archived requests table"
      >
        <table class="frt-archive-table">
          <thead>
            <tr>
              <th scope="col">Request</th>
              <Show when={!props.model.companyFilter}>
                <th scope="col">Company</th>
              </Show>
              <Show
                when={detailed()}
                fallback={
                  <>
                    <th scope="col">Voucher</th>
                    <th scope="col">Status</th>
                    <th scope="col">Liquidation</th>
                    <th scope="col">Date needed</th>
                  </>
                }
              >
                <th scope="col">Amount</th>
              </Show>
              <th scope="col">Archived</th>
              <Show when={detailed()}>
                <th scope="col">By</th>
              </Show>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            <For each={rows()}>
              {(row: any) => (
                <tr
                  data-frt-archive-row
                  data-frt-origin-company={row.companyCode}
                >
                  <td data-label="Request">
                    <strong>{row.title || "Untitled request"}</strong>
                    <Show when={detailed()}>
                      <small>
                        {row.voucher || "—"} · {archiveStatusLabel(row.status)}
                      </small>
                    </Show>
                  </td>
                  <Show when={!props.model.companyFilter}>
                    <td data-label="Company">{row.companyCode || "—"}</td>
                  </Show>
                  <Show when={detailed()}>
                    <td data-label="Amount" class="frt-archive-amount">
                      {registryAmountLabel(row, props.role)}
                    </td>
                  </Show>
                  <Show when={!detailed()}>
                    <td data-label="Voucher">
                      <span class="frt-archive-voucher">
                        {row.voucher || "—"}
                      </span>
                    </td>
                    <td data-label="Status">
                      <span
                        class={
                          "frt-archive-status-badge is-" +
                          registryStatusTone({ status: row.status })
                        }
                      >
                        {archiveStatusLabel(row.status)}
                      </span>
                    </td>
                    <td data-label="Liquidation">
                      <span class="frt-archive-secondary">
                        {archiveStatusLabel(row.liquidationStatus)}
                      </span>
                    </td>
                    <td data-label="Date needed">{row.dateNeeded || "—"}</td>
                  </Show>
                  <td data-label="Archived">
                    {archiveDateLabel(row.archivedAt)}
                  </td>
                  <Show when={detailed()}>
                    <td data-label="By">{row.archivedBy || "—"}</td>
                  </Show>
                  <td data-label="Action">
                    <Show
                      when={
                        detailed()
                          ? frtFinanceRole(props.role)
                          : props.role === "GENERAL_MANAGER"
                      }
                      fallback={
                        <span class="frt-archive-readonly">View only</span>
                      }
                    >
                      <button
                        type="button"
                        class="frt-archive-restore"
                        data-action="frt-archive-restore"
                        data-request-id={row.requestId}
                        data-company-code={row.companyCode}
                        aria-label={
                          "Restore " +
                          (row.voucher || row.title || "archived request")
                        }
                      >
                        <FundTrackerIcon name="rotate-ccw" />
                        <span>Recover</span>
                      </button>
                      <Show when={detailed()}>
                        <button
                          type="button"
                          class="frt-archive-remove"
                          data-action="frt-request-delete"
                          data-request-id={row.requestId}
                          data-company-code={row.companyCode}
                          disabled={row.deleteBlock !== null}
                          title={
                            row.deleteBlock === null
                              ? "Permanently remove"
                              : "Released or liquidated requests are kept"
                          }
                          aria-label={
                            "Permanently remove " +
                            (row.voucher || row.title || "archived request")
                          }
                        >
                          <FundTrackerIcon name="trash-2" size={17} />
                        </button>
                      </Show>
                    </Show>
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
    </section>
  );
}

type SortKey = "name" | "amount" | "status" | "date";
const columns: { label: string; sort?: SortKey; class?: string }[] = [
  { label: "Request Name", sort: "name" },
  { label: "Amount", sort: "amount", class: "frt-ref-amount" },
  { label: "Voucher" },
  { label: "Status", sort: "status" },
  { label: "Liquidation" },
  { label: "BPI BizLink" },
  { label: "Date", sort: "date" },
  { label: "Requestor" },
  { label: "Actions" },
];

export function FundTrackerRegistryFallback(props: {
  result: any;
  model: any;
  detailBusy?: boolean;
  busy?: boolean;
}) {
  const model = () => props.model;
  const result = () => props.result;
  const [sort, setSort] = createSignal<{
    key: SortKey;
    direction: "asc" | "desc";
  }>({ key: "date", direction: "desc" });
  const [selected, setSelected] = createSignal<ReadonlySet<string>>(new Set());
  const defaultOrder = () =>
    sort().key === "date" && sort().direction === "desc";
  // The model already holds the default order; another order re-sorts every match, not one page.
  const shown = createMemo(() => {
    if (defaultOrder()) return model().shown;
    const start = model().currentPage * model().pageSize;
    return sortRegistryRows(
      model().filteredRows,
      sort().key,
      sort().direction,
      result().role,
    ).slice(start, start + model().pageSize);
  });
  const changeSort = (key: SortKey) =>
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : {
            key,
            direction: key === "name" || key === "status" ? "asc" : "desc",
          },
    );
  const chosen = createMemo(
    () => shown().filter((row: any) => selected().has(row.requestId)).length,
  );
  const select = (ids: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids)
        if (on) next.add(id);
        else next.delete(id);
      return next;
    });
  const found = () => {
    const current = model();
    if (current.archived)
      return (current.archive?.requests?.length || 0) + " archived requests";
    if (current.unified && !current.registerAvailable)
      return "Requests unavailable — refresh to retry";
    return current.matchingLabel||(
      current.filteredRows.length +
      (current.filteredRows.length === 1 ? " request found" : " requests found")
    );
  };
  const empty = () =>
    model().unified && !model().registerAvailable
      ? "Requests could not be loaded. Refresh to retry."
      : "No requests match the current filters.";
  const firstRow = () =>
    model().filteredRows.length
      ? model().currentPage * model().pageSize + 1
      : 0;
  const lastRow = () =>
    Math.min(
      (model().currentPage + 1) * model().pageSize,
      model().filteredRows.length,
    );
  return (
    <section class="frt-ref-table-card" data-frt-solid-registry>
      <header class="frt-ref-table-heading">
        <div>
          <h3>
            {model().archived ? "Archived Fund Requests" : "Fund Requests"}
          </h3>
          <p>
            <span>{found()}</span>
            <Show when={model().updated}>
              <small>Updated {model().updated}</small>
            </Show>
          </p>
        </div>
        <div class="frt-ref-table-tools">
          <Show when={chosen() > 0}>
            <span class="frt-ref-selected" data-frt-selected role="status">
              {chosen()} selected
            </span>
          </Show>
          <Show when={!model().archived}>
            <button
              type="button"
              data-slot="button"
              class="frt-ref-action"
              data-action="frt-bulk-approve"
              title="Review selected approvals"
              disabled={!!props.busy || !result().requests?.length}
            >
              <FundTrackerIcon name="circle-check" size={16} />
              Bulk Approval
            </button>
            <button
              type="button"
              data-slot="button"
              class="frt-ref-action"
              data-action="frt-batch-liquidate"
              title="Select eligible requests and submit liquidation sequentially"
              disabled={!!props.busy || !result().requests?.length}
            >
              <FundTrackerIcon name="clipboard-list" size={16} />
              Batch Liquidate
            </button>
          </Show>
          <span class="frt-ref-role">{frtRoleDisplayLabel(result().role)}</span>
        </div>
      </header>
      <Show
        when={model().archived}
        fallback={
          <>
            <Show
              when={
                !model().registerComplete &&
                !result().register?.canLoadMore &&
                !!result().register?.limitedCompanies?.length
              }
            >
              <p class="frt-lifecycle-note" role="status">
                Complete pagination is unavailable for{" "}
                {result().register?.limitedCompanies?.join(", ") ||
                  result().companyCode}
                . Showing the legacy bounded result; the register is not marked
                complete.
              </p>
            </Show>
            <div
              class="frt-ref-table-scroll"
              role="region"
              tabIndex={0}
              aria-label="Fund requests table"
            >
              <table class="frt-ref-table" data-frt-solid-table>
                <thead>
                  <tr>
                    <th scope="col" class="frt-ref-select">
                      <input
                        type="checkbox"
                        name="frt-select-all"
                        aria-label="Select all requests on this page"
                        checked={
                          shown().length > 0 && chosen() === shown().length
                        }
                        disabled={!shown().length}
                        ref={(element) =>
                          createEffect(() => {
                            element.indeterminate =
                              chosen() > 0 && chosen() < shown().length;
                          })
                        }
                        onChange={(event) =>
                          select(
                            shown().map((row: any) => row.requestId),
                            event.currentTarget.checked,
                          )
                        }
                      />
                    </th>
                    <For each={columns}>
                      {(column) => (
                        <th
                          scope="col"
                          class={
                            (column.class || "") +
                            (column.sort === sort().key ? " is-sorted" : "")
                          }
                          aria-sort={
                            column.sort
                              ? column.sort === sort().key
                                ? sort().direction === "asc"
                                  ? "ascending"
                                  : "descending"
                                : "none"
                              : undefined
                          }
                        >
                          <Show when={column.sort} fallback={column.label}>
                            {(key) => (
                              <button
                                type="button"
                                data-frt-local
                                class="frt-ref-sort"
                                onClick={() => changeSort(key())}
                              >
                                {column.label}
                                <FundTrackerIcon
                                  name={
                                    key() === sort().key
                                      ? "chevron-down"
                                      : "arrow-up-down"
                                  }
                                  size={13}
                                  className={
                                    "frt-ref-sort-icon" +
                                    (key() === sort().key &&
                                    sort().direction === "asc"
                                      ? " is-asc"
                                      : "")
                                  }
                                />
                              </button>
                            )}
                          </Show>
                        </th>
                      )}
                    </For>
                  </tr>
                </thead>
                <tbody>
                  <Show
                    when={shown().length > 0}
                    fallback={
                      <tr>
                        <td colSpan={columns.length + 1} class="frt-ref-empty">
                          {empty()}
                        </td>
                      </tr>
                    }
                  >
                    <For each={shown()}>
                      {(row) => (
                        <RegistryRow
                          row={row}
                          result={result()}
                          model={model()}
                          detailBusy={props.detailBusy}
                          selected={selected().has(row.requestId)}
                          onSelect={(on) => select([row.requestId], on)}
                        />
                      )}
                    </For>
                  </Show>
                </tbody>
              </table>
            </div>
            <Show when={result().register?.canLoadMore}>
              <div class="frt-ref-load-more">
                <button
                  type="button"
                  data-slot="button"
                  class="frt-ref-action"
                  data-action="frt-register-more"
                  disabled={!!props.busy}
                >
                  Load More
                </button>
                <span>
                  {model().filteredRows.length} of{" "}
                  {model().exactMatchCount??result().register.matching} loaded
                </span>
              </div>
            </Show>
            <footer class="frt-ref-table-footer">
              <div>
                Showing {firstRow()}–{lastRow()} of{" "}
                {model().exactMatchCount??model().filteredRows.length}{model().exactMatchCount>model().filteredRows.length?' (load more for remaining matches)':''}
              </div>
              <nav class="frt-ref-pagination" aria-label="Fund request pages">
                <button
                  type="button"
                  data-slot="button"
                  class="frt-ref-action"
                  data-action="frt-finance-page"
                  data-page={Math.max(0, model().currentPage - 1)}
                  disabled={model().currentPage === 0}
                >
                  Previous
                </button>
                <span>
                  Page {model().currentPage + 1} of {model().pageCount}
                </span>
                <button
                  type="button"
                  data-slot="button"
                  class="frt-ref-action"
                  data-action="frt-finance-page"
                  data-page={Math.min(
                    model().pageCount - 1,
                    model().currentPage + 1,
                  )}
                  disabled={model().currentPage >= model().pageCount - 1}
                >
                  Next
                </button>
              </nav>
            </footer>
          </>
        }
      >
        <div class="frt-register-archive" data-frt-register-archive>
          <ArchivedRequests model={model()} role={result().role} />
        </div>
      </Show>
    </section>
  );
}
