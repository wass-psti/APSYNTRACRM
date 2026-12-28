import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArrowUpDown,
  Check,
  ChevronDown,
  CircleDot,
  ClipboardList,
  Copy,
  Download,
  EllipsisVertical,
  Eye,
  FileText,
  Info,
  MessageSquare,
  Paperclip,
  RefreshCw,
  RotateCcw,
  Search,
  SquareCheck,
  SquarePen,
  Trash2,
  TriangleAlert,
  Upload,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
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
} from "../registry-model.js";
import { frtRoleDisplayLabel } from "../../../frt-role-choices.js";
import type {
  FrtReferenceActionItem,
  FrtRegistryModel,
  FrtRequestRow,
  FrtResult,
} from "./types";

const count = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) >= 0 ? String(value) : "—";

const iconMap: Record<string, LucideIcon> = {
  archive: Archive,
  "arrow-up-down": ArrowUpDown,
  check: Check,
  "chevron-down": ChevronDown,
  "circle-dot": CircleDot,
  "clipboard-list": ClipboardList,
  copy: Copy,
  download: Download,
  "ellipsis-vertical": EllipsisVertical,
  eye: Eye,
  "file-text": FileText,
  info: Info,
  "message-square": MessageSquare,
  paperclip: Paperclip,
  refresh: RefreshCw,
  "refresh-cw": RefreshCw,
  "rotate-ccw": RotateCcw,
  search: Search,
  "square-check": SquareCheck,
  "square-pen": SquarePen,
  "trash-2": Trash2,
  "triangle-alert": TriangleAlert,
  upload: Upload,
};

function AppIcon({
  name,
  size = 18,
  className,
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  const Icon = iconMap[name] || CircleDot;
  return <Icon size={size} className={className} aria-hidden="true" />;
}

function RequestActions({
  row,
  role,
  detailBusy,
}: {
  row: FrtRequestRow;
  role: string;
  detailBusy?: boolean;
}) {
  const actions = frtReferenceActions(row, role, detailBusy) as {
    quick: FrtReferenceActionItem[];
    menu: FrtReferenceActionItem[];
  };
  const requestId = row.requestId || "";

  const renderAction = (item: FrtReferenceActionItem, quick = false) => (
    <button
      type="button"
      data-slot="button"
      className={"frt-reference-action" + (item.tone ? " is-" + item.tone : "")}
      data-action={item.action || undefined}
      data-request-id={item.action ? requestId : undefined}
      data-frt-section={item.section}
      disabled={item.disabled === true}
      title={item.title || item.label}
      aria-label={item.ariaLabel || item.label}
      key={item.label}
    >
      {quick ? (
        <AppIcon
          name={item.icon}
          className="aps-action-icon frt-reference-icon"
          size={18}
        />
      ) : (
        <span className="frt-reference-menu-label">
          <AppIcon
            name={item.icon}
            className="aps-action-icon frt-reference-icon"
            size={18}
          />
          <span>{item.label}</span>
        </span>
      )}
    </button>
  );

  return (
    <div className="frt-ref-row-actions">
      {actions.quick.map((item: FrtReferenceActionItem) => renderAction(item, true))}
      <details className="frt-ref-more">
        <summary aria-label="Request actions">
          <AppIcon
            name="ellipsis-vertical"
            className="aps-action-icon aps-ellipsis-icon"
          />
        </summary>
        <div className="frt-ref-more-menu">
          {actions.menu.map((item: FrtReferenceActionItem) => renderAction(item))}
        </div>
      </details>
    </div>
  );
}

function RegistryRow({
  row,
  result,
  model,
  detailBusy,
  selected,
  onSelect,
}: {
  row: FrtRequestRow;
  result: FrtResult;
  model: FrtRegistryModel;
  detailBusy?: boolean;
  selected: boolean;
  onSelect: (selected: boolean) => void;
}) {
  const filed = row.filingStatus === "FILED";
  const overdue = model.overdueIds?.includes(row.requestId) || false;
  const liquidation = registryLiquidationLabel(row);
  const age = registryAgeDays(row.dateNeeded);
  const [copied, setCopied] = useState(false);

  const copyVoucher = async () => {
    try {
      await navigator.clipboard.writeText(row.voucher);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access can be refused; the voucher remains selectable.
    }
  };

  return (
    <tr
      data-frt-solid-request={row.requestId || ""}
      data-frt-origin-company={row.companyCode || result.companyCode}
      className={
        (overdue ? "is-overdue" : "") + (selected ? " is-selected" : "")
      }
    >
      <td className="frt-ref-select">
        <input
          type="checkbox"
          name="frt-select"
          data-frt-select
          data-request-id={row.requestId || ""}
          checked={selected}
          onChange={(event) => onSelect(event.currentTarget.checked)}
          aria-label={"Select " + row.title}
        />
      </td>
      <td className="frt-ref-request-name" title={row.companyName || ""}>
        <div>
          {overdue && (
            <span className="frt-ref-overdue-mark" aria-hidden="true">
              <AppIcon name="triangle-alert" size={17} />
            </span>
          )}
          <button
            type="button"
            data-slot="button"
            className="frt-ref-request-open"
            data-action="frt-finance-detail"
            data-request-id={row.requestId || ""}
            disabled={detailBusy}
          >
            {row.title}
          </button>
        </div>
      </td>
      <td className="frt-ref-amount">
        {registryAmountLabel(row, result.role)}
      </td>
      <td className="frt-ref-voucher">
        <span>{row.voucher}</span>
        {row.voucher !== "—" && (
          <button
            type="button"
            data-frt-local
            className={"frt-ref-copy" + (copied ? " is-copied" : "")}
            onClick={copyVoucher}
            aria-label={(copied ? "Copied " : "Copy ") + row.voucher}
            title={copied ? "Copied" : "Copy voucher number"}
          >
            <AppIcon name={copied ? "check" : "copy"} size={15} />
          </button>
        )}
      </td>
      <td>
        <span className="frt-ref-pills">
          <span className={"frt-ref-status is-" + registryStatusTone(row)}>
            {registryStatusLabel(row)}
          </span>
          {overdue && <span className="frt-ref-overdue">Overdue</span>}
        </span>
      </td>
      <td>
        {liquidation === "—" ? (
          <span className="frt-ref-none">—</span>
        ) : (
          <span
            className={"frt-ref-liquidation is-" + registryLiquidationTone(row)}
          >
            {liquidation}
          </span>
        )}
      </td>
      <td>
        <button
          type="button"
          data-slot="button"
          className={"frt-ref-filing " + (filed ? "is-filed" : "is-unfiled")}
          data-action="frt-filing-toggle"
          data-request-id={row.requestId || ""}
          title="Click to update filing status"
        >
          {filed && <AppIcon name="square-check" size={14} />}
          {filed ? "Filed" : "Not Filed"}
        </button>
      </td>
      <td className="frt-ref-date">
        <span>{registryDateLabel(row.dateNeeded)}</span>
        {age > 0 && (
          <small className={age >= 14 ? "is-late" : ""}>{age}d ago</small>
        )}
      </td>
      <td className="frt-ref-requestor">
        {row.requestor ? (
          <div>
            <i aria-hidden="true">
              <span data-avatar-initials="">{frtInitials(row.requestor)}</span>
              {row.requestorId && model.requestorAvatars?.[row.requestorId] && (
                <img
                  data-avatar-current=""
                  data-avatar-path={model.requestorAvatars[row.requestorId]}
                  data-avatar-user-id={row.requestorId}
                  alt=""
                  hidden
                />
              )}
            </i>
            <span>
              {row.requestor}
              {row.onBehalfOf && <small>For {row.onBehalfOf}</small>}
            </span>
          </div>
        ) : (
          <span className="frt-ref-none">Unresolved requestor{row.onBehalfOf && <small>For {row.onBehalfOf}</small>}</span>
        )}
      </td>
      <td>
        <RequestActions row={row} role={result.role} detailBusy={detailBusy} />
      </td>
    </tr>
  );
}

const archiveStatusLabel = (value?: string) => friendlyStatus(value || "—");
const archiveDateLabel = (value?: string) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
};

function ArchivedRequests({ model, role }: { model: FrtRegistryModel; role: string }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const requests = model.archive?.requests || [];
  const query = search.trim().toLowerCase();
  const rows = requests.filter((row: FrtRequestRow) => {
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
      (!query || text.includes(query)) && (!status || rowStatus === status)
    );
  });
  const detailed = requests.some((row: FrtRequestRow) => row.amount !== undefined);
  const statuses = Array.from(
    new Set<string>(
      requests
        .map((row: FrtRequestRow) => String(row.status || "").toUpperCase())
        .filter(Boolean),
    ),
  ).sort();

  return (
    <section
      className="frt-archive-panel frt-archive-workspace"
      aria-label="Archived Fund Tracker requests"
      data-frt-solid-archive
    >
      <header className="frt-archive-header">
        <div className="frt-archive-heading">
          <span className="frt-archive-mark">
            <AppIcon name="archive" />
          </span>
          <div>
            <p className="frt-archive-eyebrow">
              Fund Tracker · Record retention
            </p>
            <h3>Archived Fund Requests</h3>
            <p>
              Review retained requests without mixing them into the active
              register.
            </p>
          </div>
        </div>
        <div className="frt-archive-stat">
          <strong>{count(rows.length)}</strong>
          <span>Archived requests</span>
        </div>
      </header>
      <div className="frt-archive-note">
        <AppIcon name="info" />
        <p>
          Archived requests for{" "}
          <strong>{model.companyFilter || "All companies"}</strong> are hidden
          from the active tracker but still count in OPEX Analytics. Voucher,
          liquidation and audit history are retained.
        </p>
      </div>
      {model.archive?.error && (
        <p className="frt-archive-error" role="alert">
          {model.archive.error}
        </p>
      )}
      {model.archive?.busy && !model.archive?.loaded && (
        <p className="frt-ref-loading" role="status">
          Loading archived requests…
        </p>
      )}
      {model.archive?.loaded && !model.archive?.busy && rows.length === 0 && (
        <p className="frt-archive-empty" role="status">
          No archived requests match the current filters.
        </p>
      )}
      <div className="frt-archive-toolbar">
        <label className="frt-archive-search" htmlFor="frt-archive-search">
          <span>Search archive</span>
          <span className="frt-archive-search-control">
            <AppIcon name="search" />
            <input
              id="frt-archive-search"
              type="search"
              data-aps-search-native=""
              maxLength={120}
              placeholder="Request name, voucher or status"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
            />
          </span>
        </label>
        <label
          className="frt-archive-status-filter"
          htmlFor="frt-archive-status"
        >
          <span>Request status</span>
          <select
            id="frt-archive-status"
            value={status}
            onChange={(event) => setStatus(event.currentTarget.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((item) => (
              <option value={item} key={item}>
                {archiveStatusLabel(item)}
              </option>
            ))}
          </select>
        </label>
        <p className="frt-archive-results" role="status" aria-live="polite">
          Showing {rows.length} of {requests.length} archived requests
        </p>
      </div>
      <div
        className="frt-archive-table-scroll"
        role="region"
        tabIndex={0}
        aria-label="Archived requests table"
      >
        <table className="frt-archive-table">
          <thead>
            <tr>
              <th scope="col">Request</th>
              {!model.companyFilter && <th scope="col">Company</th>}
              {detailed ? (
                <th scope="col">Amount</th>
              ) : (
                <>
                  <th scope="col">Voucher</th>
                  <th scope="col">Status</th>
                  <th scope="col">Liquidation</th>
                  <th scope="col">Date needed</th>
                </>
              )}
              <th scope="col">Archived</th>
              {detailed && <th scope="col">By</th>}
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row: FrtRequestRow) => (
              <tr
                data-frt-archive-row
                data-frt-origin-company={row.companyCode}
                key={row.requestId}
              >
                <td data-label="Request">
                  <strong>{row.title || "Untitled request"}</strong>
                  {detailed && (
                    <small>
                      {row.voucher || "—"} · {archiveStatusLabel(row.status)}
                    </small>
                  )}
                </td>
                {!model.companyFilter && (
                  <td data-label="Company">{row.companyCode || "—"}</td>
                )}
                {detailed ? (
                  <td data-label="Amount" className="frt-archive-amount">
                    {registryAmountLabel(row, role)}
                  </td>
                ) : (
                  <>
                    <td data-label="Voucher">
                      <span className="frt-archive-voucher">
                        {row.voucher || "—"}
                      </span>
                    </td>
                    <td data-label="Status">
                      <span
                        className={
                          "frt-archive-status-badge is-" +
                          registryStatusTone({ status: row.status })
                        }
                      >
                        {archiveStatusLabel(row.status)}
                      </span>
                    </td>
                    <td data-label="Liquidation">
                      <span className="frt-archive-secondary">
                        {archiveStatusLabel(row.liquidationStatus)}
                      </span>
                    </td>
                    <td data-label="Date needed">{row.dateNeeded || "—"}</td>
                  </>
                )}
                <td data-label="Archived">
                  {archiveDateLabel(row.archivedAt)}
                </td>
                {detailed && <td data-label="By">{row.archivedBy || "—"}</td>}
                <td data-label="Action">
                  {(
                    detailed ? frtFinanceRole(role) : role === "GENERAL_MANAGER"
                  ) ? (
                    <>
                      <button
                        type="button"
                        className="frt-archive-restore"
                        data-action="frt-archive-restore"
                        data-request-id={row.requestId}
                        data-company-code={row.companyCode}
                        aria-label={
                          "Restore " +
                          (row.voucher || row.title || "archived request")
                        }
                      >
                        <AppIcon name="rotate-ccw" />
                        <span>Recover</span>
                      </button>
                      {detailed && (
                        <button
                          type="button"
                          className="frt-archive-remove"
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
                          <AppIcon name="trash-2" size={17} />
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="frt-archive-readonly">View only</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

type SortKey = "name" | "amount" | "status" | "date";
const columns: Array<{ label: string; sort?: SortKey; class?: string }> = [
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

export function FundTrackerReactRegistry({
  result,
  model,
  detailBusy,
  busy,
}: {
  result: FrtResult;
  model: FrtRegistryModel;
  detailBusy?: boolean;
  busy?: boolean;
}) {
  const [sort, setSort] = useState<{ key: SortKey; direction: "asc" | "desc" }>(
    {
      key: "date",
      direction: "desc",
    },
  );
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const defaultOrder = sort.key === "date" && sort.direction === "desc";

  const shown: FrtRequestRow[] = useMemo(() => {
    if (defaultOrder) return model.shown || [];
    const start = model.currentPage * model.pageSize;
    return (sortRegistryRows(
      model.filteredRows || [],
      sort.key,
      sort.direction,
      result.role,
    ) as FrtRequestRow[]).slice(start, start + model.pageSize);
  }, [defaultOrder, model, result.role, sort]);

  const chosen = shown.filter((row: FrtRequestRow) => selected.has(row.requestId)).length;
  const changeSort = (key: SortKey) =>
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : {
            key,
            direction: key === "name" || key === "status" ? "asc" : "desc",
          },
    );
  const select = (ids: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const found = model.archived
    ? (model.archive?.requests?.length || 0) + " archived requests"
    : model.unified && !model.registerAvailable
      ? "Requests unavailable — refresh to retry"
      : model.filteredRows.length +
        (model.filteredRows.length === 1
          ? " request found"
          : " requests found");
  const empty =
    model.unified && !model.registerAvailable
      ? "Requests could not be loaded. Refresh to retry."
      : "No requests match the current filters.";
  const firstRow = model.filteredRows.length
    ? model.currentPage * model.pageSize + 1
    : 0;
  const lastRow = Math.min(
    (model.currentPage + 1) * model.pageSize,
    model.filteredRows.length,
  );
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = chosen > 0 && chosen < shown.length;
    }
  }, [chosen, shown.length]);

  return (
    <section
      className="frt-ref-table-card"
      data-frt-solid-registry
      data-frt-react-registry
    >
      <header className="frt-ref-table-heading">
        <div>
          <h3>{model.archived ? "Archived Fund Requests" : "Fund Requests"}</h3>
          <p>
            <span>{found}</span>
            {model.updated && <small>Updated {model.updated}</small>}
          </p>
        </div>{" "}
        <div className="frt-ref-table-tools">
          {chosen > 0 && (
            <span className="frt-ref-selected" data-frt-selected role="status">
              {chosen} selected
            </span>
          )}
          {!model.archived && (
            <>
              <button
                type="button"
                data-slot="button"
                className="frt-ref-action"
                data-action="frt-bulk-approve"
                title="Review selected approvals"
                disabled={!!busy || !result.requests?.length}
              >
                <AppIcon name="square-check" size={16} />
                Bulk Approval
              </button>{" "}
              <button
                type="button"
                data-slot="button"
                className="frt-ref-action"
                data-action="frt-batch-liquidate"
                title="Select eligible requests and submit liquidation sequentially"
                disabled={!!busy || !result.requests?.length}
              >
                <AppIcon name="clipboard-list" size={16} />
                Batch Liquidate
              </button>
            </>
          )}
          <span className="frt-ref-role">
            {frtRoleDisplayLabel(result.role)}
          </span>
        </div>
      </header>
      {model.archived ? (
        <div className="frt-register-archive" data-frt-register-archive>
          <ArchivedRequests model={model} role={result.role} />
        </div>
      ) : (
        <>
          {!model.registerComplete &&
            !result.register?.canLoadMore &&
            !!result.register?.limitedCompanies?.length && (
              <p className="frt-lifecycle-note" role="status">
                Complete pagination is unavailable for{" "}
                {result.register?.limitedCompanies?.join(", ") ||
                  result.companyCode}
                . Showing the legacy bounded result; the register is not marked
                complete.
              </p>
            )}
          <div
            className="frt-ref-table-scroll"
            role="region"
            tabIndex={0}
            aria-label="Fund requests table"
          >
            <table className="frt-ref-table" data-frt-solid-table>
              <thead>
                <tr>
                  <th scope="col" className="frt-ref-select">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      name="frt-select-all"
                      aria-label="Select all requests on this page"
                      checked={shown.length > 0 && chosen === shown.length}
                      disabled={!shown.length}
                      onChange={(event) =>
                        select(
                          shown.map((row: FrtRequestRow) => row.requestId),
                          event.currentTarget.checked,
                        )
                      }
                    />
                  </th>
                  {columns.map((column) => (
                    <th
                      scope="col"
                      className={
                        (column.class || "") +
                        (column.sort === sort.key ? " is-sorted" : "")
                      }
                      aria-sort={
                        column.sort
                          ? column.sort === sort.key
                            ? sort.direction === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                          : undefined
                      }
                      key={column.label}
                    >
                      {column.sort ? (
                        <button
                          type="button"
                          data-frt-local
                          className="frt-ref-sort"
                          onClick={() => changeSort(column.sort!)}
                        >
                          {column.label}
                          <AppIcon
                            name={
                              column.sort === sort.key
                                ? "chevron-down"
                                : "arrow-up-down"
                            }
                            size={13}
                            className={
                              "frt-ref-sort-icon" +
                              (column.sort === sort.key &&
                              sort.direction === "asc"
                                ? " is-asc"
                                : "")
                            }
                          />
                        </button>
                      ) : (
                        column.label
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.length > 0 ? (
                  shown.map((row: FrtRequestRow) => (
                    <RegistryRow
                      key={row.requestId}
                      row={row}
                      result={result}
                      model={model}
                      detailBusy={detailBusy}
                      selected={selected.has(row.requestId)}
                      onSelect={(on) => select([row.requestId], on)}
                    />
                  ))
                ) : (
                  <tr>
                    <td colSpan={columns.length + 1} className="frt-ref-empty">
                      {empty}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {result.register?.canLoadMore && (
            <div className="frt-ref-load-more">
              <button
                type="button"
                data-slot="button"
                className="frt-ref-action"
                data-action="frt-register-more"
                disabled={!!busy}
              >
                Load More
              </button>
              <span>
                {result.register.requests.length} of {result.register.matching}{" "}
                loaded
              </span>
            </div>
          )}
          <footer className="frt-ref-table-footer">
            <div>
              Showing {firstRow}–{lastRow} of {model.filteredRows.length}
            </div>
            <nav className="frt-ref-pagination" aria-label="Fund request pages">
              <button
                type="button"
                data-slot="button"
                className="frt-ref-action"
                data-action="frt-finance-page"
                data-page={Math.max(0, model.currentPage - 1)}
                disabled={model.currentPage === 0}
              >
                Previous
              </button>
              <span>
                Page {model.currentPage + 1} of {model.pageCount}
              </span>
              <button
                type="button"
                data-slot="button"
                className="frt-ref-action"
                data-action="frt-finance-page"
                data-page={Math.min(model.pageCount - 1, model.currentPage + 1)}
                disabled={model.currentPage >= model.pageCount - 1}
              >
                Next
              </button>
            </nav>
          </footer>
        </>
      )}
    </section>
  );
}
