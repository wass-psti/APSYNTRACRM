import { useEffect, useState } from "react";
import { Filter } from "lucide-react";
import { friendlyStatus } from "../registry-model.js";

type Props = { model: any; searchQuery?: string };

const filingOptions = [
  ["all", "All filing states"],
  ["FILED", "Filed"],
  ["NOT_FILED", "Not Filed"],
];

export function RegistryFilters({ model, searchQuery = "" }: Props) {
  const [search, setSearch] = useState(searchQuery);
  const [list, setList] = useState(model.archived ? "archived" : "active");
  const [company, setCompany] = useState(model.companyFilter || "");
  const [status, setStatus] = useState(model.filter || "all");
  const [filing, setFiling] = useState(model.filingFilter || "all");
  const [from, setFrom] = useState(model.from || "");
  const [to, setTo] = useState(model.to || "");

  useEffect(() => setSearch(searchQuery), [searchQuery]);
  useEffect(
    () => setList(model.archived ? "archived" : "active"),
    [model.archived],
  );
  useEffect(() => setCompany(model.companyFilter || ""), [model.companyFilter]);
  useEffect(() => setStatus(model.filter || "all"), [model.filter]);
  useEffect(() => setFiling(model.filingFilter || "all"), [model.filingFilter]);
  useEffect(() => setFrom(model.from || ""), [model.from]);
  useEffect(() => setTo(model.to || ""), [model.to]);

  const statusOptions = (model.uniqueStatusOptions || []).map(
    ([value, label]: [string, string]) => [
      value,
      label === "all" ||
      model.allowedGroups?.includes(value) ||
      value !== value.toUpperCase()
        ? label
        : friendlyStatus(label),
    ],
  );

  return (
    <form
      className="frt-ref-filters frt-ui-filters"
      data-frt-search-form
      data-frt-react-filters
    >
      {!model.archived && (
        <div className="frt-ui-field is-search">
          <label htmlFor="frt-request-search">Search</label>
          <input
            id="frt-request-search"
            name="search"
            type="search"
            maxLength={120}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder="Request, voucher or requestor"
          />
        </div>
      )}
      <div className="frt-ui-field">
        <label htmlFor="frt-register-list">Show</label>
        <select
          id="frt-register-list"
          name="list"
          value={list}
          onChange={(event) => setList(event.currentTarget.value)}
        >
          <option value="active">Active requests</option>
          <option value="archived">Archived requests</option>
        </select>
      </div>
      <div className="frt-ui-field">
        <label htmlFor="frt-register-company">Company</label>
        <select
          id="frt-register-company"
          name="in"
          value={company}
          onChange={(event) => setCompany(event.currentTarget.value)}
        >
          <option value="">All companies</option>
          {(model.companies || []).map((item: any) => (
            <option value={item.code} key={item.code}>
              {item.code}
            </option>
          ))}
        </select>
      </div>
      {!model.archived && (
        <>
          <div className="frt-ui-field">
            <label htmlFor="frt-status-filter">Status</label>
            <select
              id="frt-status-filter"
              name="status"
              aria-label="Filter FRT requests by status"
              value={status}
              onChange={(event) => setStatus(event.currentTarget.value)}
            >
              {statusOptions.map((option: string[]) => (
                <option value={option[0]} key={option[0]}>
                  {option[1]}
                </option>
              ))}
            </select>
          </div>
          <div className="frt-ui-field">
            <label htmlFor="frt-filing-filter">BPI BizLink</label>
            <select
              id="frt-filing-filter"
              name="filing"
              value={filing}
              onChange={(event) => setFiling(event.currentTarget.value)}
            >
              {filingOptions.map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="frt-ui-field">
            <label htmlFor="frt-date-from">Needed from</label>
            <input
              id="frt-date-from"
              name="from"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.currentTarget.value)}
            />
          </div>
          <div className="frt-ui-field">
            <label htmlFor="frt-date-to">Needed to</label>
            <input
              id="frt-date-to"
              name="to"
              type="date"
              value={to}
              onChange={(event) => setTo(event.currentTarget.value)}
            />
          </div>
        </>
      )}
      <div className="frt-ui-filter-actions">
        <button
          type="button"
          data-slot="button"
          className="frt-ref-action"
          data-action="frt-finance-filter-reset"
        >
          Clear
        </button>
        <button
          type="submit"
          data-slot="button"
          className="frt-ref-action is-primary"
        >
          <Filter size={16} />
          Apply filters
        </button>
      </div>
    </form>
  );
}
