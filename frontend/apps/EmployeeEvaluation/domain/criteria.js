// Source-derived criterion titles only. Descriptions and indicators remain outstanding.
// Stable IDs are scoped to the catalog version; unsupported departments have no fallback.
export const CATALOG_VERSION = 'v3-title-catalog-1';
const departments = {
  "ENG": [
    "Technical Competence & Engineering Skills",
    "Fieldwork Execution & Commissioning Skills",
    "Documentation & Reporting",
    "Team Coordination & Client Interaction",
    "Initiative & Professional Attitude"
  ],
  "FIN": [
    "Financial Accuracy & Compliance",
    "Timeliness of Financial Deliverables",
    "Documentation, Filing & Record Integrity",
    "Cross-Department Coordination",
    "Ethical Standards & Confidentiality"
  ],
  "HR": [
    "HR & Administrative Compliance",
    "Employee Support & Responsiveness",
    "Documentation, Memos & Policy Management",
    "Organizational Management",
    "Confidentiality & Ethics"
  ],
  "ML": [
    "Procurement Efficiency",
    "Inventory & Warehouse Management",
    "Delivery & Logistics Execution",
    "Coordination with Engineering & Finance",
    "Work Ethics & Reliability"
  ],
  "SALES": [
    "Sales Performance & Target Achievement",
    "Technical Understanding of Automation Products",
    "Proposal Preparation & Presentation Quality",
    "Customer Service & Client Interaction",
    "Market Development & Initiative"
  ]
};
const universal = [
  "Attendance & Reliability",
  "Compliance with Company Policies",
  "Teamwork & Collaboration",
  "Communication Skills",
  "Problem-Solving Ability & Initiative"
];
const leadership = [
  "Leadership Capability & Influence",
  "Task Delegation & Resource Management",
  "Team Development & Coaching",
  "Planning, Scheduling & Execution",
  "Decision-Making & Judgment",
  "Problem-Solving & Crisis Management",
  "Compliance with Company Policies & Safety Standards",
  "Documentation Quality & Reporting Rigor",
  "Team Output Quality & Commissioning Efficiency",
  "Client/Supplier Handling & Professionalism",
  "Cross-Department Collaboration",
  "Communication & Direction Clarity",
  "Integrity, Fairness & Ethical Conduct",
  "Professional Attitude, Discipline & Composure",
  "Initiative, Innovation & Continuous Process Improvement"
];

function criteria(prefix, titles) {
  return titles.map((title, index) => ({id: prefix + '-' + (index + 1), title}));
}

export function getStaffCriteria(departmentId) {
  if (!Object.hasOwn(departments, departmentId)) return null;
  return [...criteria('staff-' + departmentId, departments[departmentId]), ...criteria('staff-universal', universal)];
}

export function getLeadershipCriteria() {
  return criteria('leadership', leadership);
}
