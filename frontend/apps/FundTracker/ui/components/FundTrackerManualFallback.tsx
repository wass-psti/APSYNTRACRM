import { For } from "solid-js";
import { FundTrackerIcon } from "./FundTrackerIcon";

const roles = [
  {
    tone: "is-blue",
    role: "Requestor",
    who: "Any user with Fund Tracker access",
    can: [
      "Create fund requests",
      "Submit liquidation",
      "Upload documents",
      "View status",
    ],
  },
  {
    tone: "is-green",
    role: "Finance Approver",
    who: "Finance",
    can: [
      "Review and approve requests",
      "Bulk approve and bulk import",
      "Endorse to the General Manager",
      "Record fund transfers",
      "Archive liquidated requests, and recover or delete requests",
    ],
  },
  {
    tone: "is-purple",
    role: "General Manager",
    who: "Management",
    can: [
      "Approve releases of ₱100,000 and above",
      "Archive and recover requests",
      "Review liquidations",
    ],
  },
  {
    tone: "is-orange",
    role: "Finance Manager",
    who: "Finance",
    can: [
      "Review and approve requests",
      "Record fund transfers",
      "Review liquidations",
      "Close requests",
    ],
  },
];
const steps = [
  {
    title: "Start the Request",
    lines: [
      "Click New Fund Request on the dashboard",
      "An unfinished draft is restored for up to 24 hours",
    ],
  },
  {
    title: "Basic Information (Page 1/3)",
    lines: [
      "Select the Company Account (WASS, WAO or PSTI)",
      "Choose the Fund Source Account",
      "Add expense categories with individual amounts",
      "Set the date needed",
    ],
  },
  {
    title: "Recipient Details (Page 2/3)",
    lines: [
      "Select a saved account or enter one manually",
      "Attach a QR code to a saved recipient (optional)",
    ],
  },
  {
    title: "Description & Submit (Page 3/3)",
    lines: [
      "Select the department and describe the expense",
      "Add the Order / Project No. if applicable",
      "Click Submit Request to create the voucher",
    ],
  },
];
const statuses = [
  {
    tone: "is-orange",
    label: "Pending Finance Approval",
    text: "Awaiting Finance review",
  },
  {
    tone: "is-orange",
    label: "Pending GM Approval",
    text: "Approved by Finance, ₱100,000 and above",
  },
  {
    tone: "is-blue",
    label: "Approved for Release",
    text: "Awaiting the fund transfer",
  },
  {
    tone: "is-green",
    label: "Released",
    text: "Transferred, awaiting liquidation (3 days)",
  },
  {
    tone: "is-red",
    label: "Blocked / Rejected",
    text: "On hold or not approved",
  },
];

function Section(props: {
  tone: string;
  icon: string;
  title: string;
  children: any;
}) {
  return (
    <section class={"frt-manual-section " + props.tone}>
      <header>
        <span aria-hidden="true">
          <FundTrackerIcon name={props.icon} size={20} strokeWidth={2} />
        </span>
        <h3>{props.title}</h3>
      </header>
      {props.children}
    </section>
  );
}
function Notes(props: {
  tone: string;
  icon?: string;
  title: string;
  lines: string[];
}) {
  return (
    <div class={"frt-manual-note " + props.tone}>
      <h4>
        {props.icon ? <FundTrackerIcon name={props.icon} size={16} /> : null}
        {props.title}
      </h4>
      <ul>
        <For each={props.lines}>{(line) => <li>{line}</li>}</For>
      </ul>
    </div>
  );
}

export function FundTrackerManualFallback(_props: { companyCode: string }) {
  return (
    <section
      class="frt-manual"
      aria-label="Fund Released Tracker user manual"
      data-frt-solid-manual
    >
      <header class="frt-manual-hero">
        <span aria-hidden="true">
          <FundTrackerIcon name="book-open" size={32} />
        </span>
        <h2>Fund Release Tracker</h2>
        <p>
          Complete workflow guide from request creation to liquidation closure
        </p>
        <div>
          <b>User Manual</b>
          <em>APSYNTRA CRM</em>
        </div>
      </header>
      <Section tone="is-purple" icon="users" title="User Roles & Permissions">
        <div class="frt-manual-roles">
          <For each={roles}>
            {(item) => (
              <article class={item.tone}>
                <h4>
                  <b>{item.role}</b>
                  {item.who}
                </h4>
                <ul>
                  <For each={item.can}>
                    {(line) => (
                      <li>
                        <FundTrackerIcon name="circle-check" size={14} />
                        {line}
                      </li>
                    )}
                  </For>
                </ul>
              </article>
            )}
          </For>
        </div>
      </Section>
      <Section tone="is-blue" icon="file-text" title="Creating a Fund Request">
        <ol class="frt-manual-steps">
          <For each={steps}>
            {(step, index) => (
              <li>
                <span aria-hidden="true">{index() + 1}</span>
                <div>
                  <h4>{step.title}</h4>
                  <For each={step.lines}>{(line) => <p>{line}</p>}</For>
                </div>
              </li>
            )}
          </For>
        </ol>
      </Section>
      <Section
        tone="is-green"
        icon="circle-check"
        title="Approval & Transfer Workflow"
      >
        <Notes
          tone="is-green"
          icon="shield-check"
          title="Finance Approval"
          lines={[
            "Open the request and review its details and purpose",
            "Add approval notes (recommended)",
            "Finance approval releases requests below ₱100,000",
            "Select rows and use Bulk Approval for several requests",
          ]}
        />
        <Notes
          tone="is-purple"
          icon="philippine-peso"
          title="GM Approval & Fund Transfer"
          lines={[
            "Requests of ₱100,000 and above also need the General Manager",
            "Finance enters the transfer details and clicks Confirm Fund Transfer",
            "The 3-day liquidation deadline starts from the recorded transfer",
          ]}
        />
      </Section>
      <Section tone="is-orange" icon="receipt" title="Liquidation Submission">
        <Notes
          tone="is-orange"
          icon="clock"
          title="Timeline: Within 3 Days"
          lines={[
            "Open the released request and click Liquidation",
            "For each expense: description, date, amount and vendor",
            "Upload supporting documents (receipts, invoices)",
            "The remaining or excess balance is calculated for you",
          ]}
        />
        <Notes
          tone="is-red"
          icon="triangle-alert"
          title="Important Rules"
          lines={[
            "Overdue liquidations are highlighted red on the dashboard",
            "Finance reviews every liquidation before the request can be closed",
            "You can delete your own request until it is approved; Finance can until the money is released",
            "Deleting is permanent. Archive a request to keep a copy you can recover",
          ]}
        />
      </Section>
      <Section
        tone="is-teal"
        icon="chart-no-axes-column"
        title="OPEX Analytics Dashboard"
      >
        <div class="frt-manual-pair">
          <Notes
            tone="is-teal"
            title="Key Metrics"
            lines={[
              "Total requested vs. total liquidated",
              "Utilization and variance",
              "Pending liquidations",
            ]}
          />
          <Notes
            tone="is-teal"
            title="Features"
            lines={[
              "Month, quarter and six-month trends",
              "Intercompany receivables and payables",
              "CSV downloads",
            ]}
          />
        </div>
      </Section>
      <Section tone="is-gray" icon="arrow-right" title="Status Reference">
        <div class="frt-manual-statuses">
          <For each={statuses}>
            {(item) => (
              <p class={item.tone}>
                <b>{item.label}</b>
                {item.text}
              </p>
            )}
          </For>
        </div>
      </Section>
      <footer>APSYNTRA CRM • Fund Release Tracker</footer>
    </section>
  );
}
