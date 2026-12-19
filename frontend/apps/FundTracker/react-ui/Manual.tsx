import {
  ArrowRight,
  BookOpen,
  ChartNoAxesColumn,
  CircleCheck,
  Clock3,
  FileText,
  PhilippinePeso,
  ShieldCheck,
  TriangleAlert,
  Users,
} from "lucide-react";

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

function Section({
  tone,
  icon: Icon,
  title,
  children,
}: {
  tone: string;
  icon: typeof FileText;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className={"frt-manual-section " + tone}>
      <header>
        <span aria-hidden="true">
          <Icon size={20} strokeWidth={2} />
        </span>
        <h3>{title}</h3>
      </header>
      {children}
    </section>
  );
}

function Notes({
  tone,
  icon: Icon,
  title,
  lines,
}: {
  tone: string;
  icon?: typeof FileText;
  title: string;
  lines: string[];
}) {
  return (
    <div className={"frt-manual-note " + tone}>
      <h4>
        {Icon && <Icon size={16} />}
        {title}
      </h4>
      <ul>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

export function FundTrackerReactManual({
  companyCode,
}: {
  companyCode: string;
}) {
  return (
    <section
      className="frt-manual"
      aria-label="Fund Released Tracker user manual"
      data-frt-solid-manual
      data-frt-react-manual
      data-company-code={companyCode}
    >
      <header className="frt-manual-hero">
        <span aria-hidden="true">
          <BookOpen size={32} />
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
      <Section tone="is-purple" icon={Users} title="User Roles & Permissions">
        <div className="frt-manual-roles">
          {roles.map((item) => (
            <article className={item.tone} key={item.role}>
              <h4>
                <b>{item.role}</b>
                {item.who}
              </h4>
              <ul>
                {item.can.map((line) => (
                  <li key={line}>
                    <CircleCheck size={14} />
                    {line}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </Section>
      <Section tone="is-blue" icon={FileText} title="Creating a Fund Request">
        <ol className="frt-manual-steps">
          {steps.map((step, index) => (
            <li key={step.title}>
              <span aria-hidden="true">{index + 1}</span>
              <div>
                <h4>{step.title}</h4>
                {step.lines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </Section>
      <Section
        tone="is-green"
        icon={CircleCheck}
        title="Approval & Transfer Workflow"
      >
        <Notes
          tone="is-green"
          icon={ShieldCheck}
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
          icon={PhilippinePeso}
          title="GM Approval & Fund Transfer"
          lines={[
            "Requests of ₱100,000 and above also need the General Manager",
            "Finance enters the transfer details and clicks Confirm Fund Transfer",
            "The 3-day liquidation deadline starts from the recorded transfer",
          ]}
        />
      </Section>
      <Section tone="is-orange" icon={FileText} title="Liquidation Submission">
        <Notes
          tone="is-orange"
          icon={Clock3}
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
          icon={TriangleAlert}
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
        icon={ChartNoAxesColumn}
        title="OPEX Analytics Dashboard"
      >
        <div className="frt-manual-pair">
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
      <Section tone="is-gray" icon={ArrowRight} title="Status Reference">
        <div className="frt-manual-statuses">
          {statuses.map((item) => (
            <p className={item.tone} key={item.label}>
              <b>{item.label}</b>
              {item.text}
            </p>
          ))}
        </div>
      </Section>
      <footer>APSYNTRA CRM • Fund Release Tracker</footer>
    </section>
  );
}
