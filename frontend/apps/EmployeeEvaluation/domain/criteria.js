// IDs, titles and available descriptions recovered from the original V2.0 analysis.
// Leadership pillar descriptions and exact Quick Evaluation definitions remain unrecovered.
// Scope qualifies reused IDs (e.g. "documentation") across departments.
export const CATALOG_VERSION = 'v3-source-catalog-2';
const departments = {
  "ENG": [
    [
      "tech_competence",
      "Technical Competence & Engineering Skills",
      "Proficiency in PLC/SCADA programming (Siemens TIA Portal, Step 7, WinCC, Danfoss/Vacon VFDs, Modbus, Profinet, HMI design), troubleshooting electrical and automation control systems, wiring diagrams, P&ID, loop diagrams, I/O maps."
    ],
    [
      "fieldwork",
      "Fieldwork Execution & Commissioning Skills",
      "Site measurements, termination quality, panel wiring, systematic diagnosis of system faults under site conditions, execution of testing & commissioning procedures, strict adherence to PPE/LOTO."
    ],
    [
      "documentation",
      "Documentation & Reporting",
      "Service reports, FAT/SAT documents, technical assessments submitted within 24 hours. Version control and password-free submission of PLC/HMI/SCADA programs."
    ],
    [
      "team_client",
      "Team Coordination & Client Interaction",
      "Cross-departmental coordination with logistics/sales/finance. Professional communication when explaining technical issues to clients during site inspections."
    ],
    [
      "initiative",
      "Initiative & Professional Attitude",
      "Task ownership, proactive fault diagnosis before escalation, willingness to take on out-of-town, weekend, or emergency troubleshooting assignments."
    ]
  ],
  "FIN": [
    [
      "accuracy",
      "Financial Accuracy & Compliance",
      "Correctness in ledger entries, journal postings, liquidation reviews, tax computations (BIR, SSS, PhilHealth, Pag-IBIG), zero disbursement computation errors."
    ],
    [
      "timeliness",
      "Timeliness of Financial Deliverables",
      "Punctuality in payroll processing, billing issuance, collection follow-ups, monthly financial statements, and statutory compliance schedules."
    ],
    [
      "documentation",
      "Documentation, Filing & Record Integrity",
      "Maintenance of vouchers, receipts, invoices, and audit-ready archives following strict naming conventions."
    ],
    [
      "coordination",
      "Cross-Department Coordination",
      "Collaboration with engineering on project costing and billable hours, logistics on PO payments, and admin on payroll."
    ],
    [
      "ethics",
      "Ethical Standards & Confidentiality",
      "Protection of confidential payroll data, cash handling integrity, and adherence to internal audit procedures."
    ]
  ],
  "HR": [
    [
      "hr_compliance",
      "HR & Administrative Compliance",
      "Processing employee records, 201 files, contracts, memos, disciplinary actions in accordance with the Philippine Labor Code; HRMIS/timekeeping tracking."
    ],
    [
      "support",
      "Employee Support & Responsiveness",
      "Timely resolution of employee queries, neutral and fair mediation of disputes, smooth onboarding/exit procedures."
    ],
    [
      "documentation",
      "Documentation, Memos & Policy Management",
      "Drafting formal notices, employee handbook policies, memorandum releases, and meeting minutes."
    ],
    [
      "organization",
      "Organizational Management",
      "Office supplies, facilities management, travel arrangements, permits, and cross-departmental site mobilizations."
    ],
    [
      "confidentiality",
      "Confidentiality & Ethics",
      "Zero tolerance for data leaks, personal bias, or favoritism in HR interventions."
    ]
  ],
  "ML": [
    [
      "procurement",
      "Procurement Efficiency",
      "Execution of PR/PO process, enforcement of 3-quotation rule, supplier price negotiation, and material specification verification."
    ],
    [
      "inventory",
      "Inventory & Warehouse Management",
      "Accurate stock logging, issuance control, bin location management, quarterly audit integrity, and clean warehouse maintenance."
    ],
    [
      "delivery",
      "Delivery & Logistics Execution",
      "Preparation of Delivery Receipts (DR), on-time dispatch, safe handling of fragile automation equipment, and mobilization planning."
    ],
    [
      "coordination",
      "Coordination with Engineering & Finance",
      "Validating material specifications with engineers and coordinating payment terms with finance."
    ],
    [
      "ethics",
      "Work Ethics & Reliability",
      "Responsible use of company vehicles and fuel cards, honest scrap/waste handling, and dependability during emergency site mobilizations."
    ]
  ],
  "SALES": [
    [
      "performance",
      "Sales Performance & Target Achievement",
      "Achievement of monthly/quarterly sales quotas, quotation pipeline management, and lead conversion rates."
    ],
    [
      "technical",
      "Technical Understanding of Automation Products",
      "Understanding VFDs, PLCs, SCADA, electrical panels, and instrumentation to prepare accurate technical scopes."
    ],
    [
      "proposals",
      "Proposal Preparation & Presentation Quality",
      "Accurate quotation packages using approved pricing templates, clear scope definitions, and client demonstrations."
    ],
    [
      "customer",
      "Customer Service & Client Interaction",
      "Prompt response times to client inquiries, objection handling, and relationship management through project completion."
    ],
    [
      "market",
      "Market Development & Initiative",
      "Identifying new accounts, expanding existing client automation needs, and participating in industrial trade expos."
    ]
  ]
};
const universal = [
  [
    "attendance",
    "Attendance & Reliability",
    "Reporting on time for mobilizations, toolbox meetings, client site visits; minimal unexcused absences."
  ],
  [
    "compliance",
    "Compliance with Company Policies",
    "Adherence to safety protocols (PPE, LOTO), tool checkouts, vehicle usage rules, and HR policies."
  ],
  [
    "teamwork",
    "Teamwork & Collaboration",
    "Interpersonal cooperation, cross-department support, and constructive attitude under pressure."
  ],
  [
    "communication",
    "Communication Skills",
    "Clear, structured email updates, written site service reports, and professional client dialogue."
  ],
  [
    "problem_solving",
    "Problem-Solving Ability & Initiative",
    "Accurate root-cause diagnosis, logical recommendations, and independent problem-solving."
  ]
];
const leadership = [
  [
    "leadership",
    "Leadership Capability & Influence"
  ],
  [
    "delegation",
    "Task Delegation & Resource Management"
  ],
  [
    "development",
    "Team Development & Coaching"
  ],
  [
    "planning",
    "Planning, Scheduling & Execution"
  ],
  [
    "decision_making",
    "Decision-Making & Judgment"
  ],
  [
    "problem_solving",
    "Problem-Solving & Crisis Management"
  ],
  [
    "compliance",
    "Compliance with Company Policies & Safety Standards"
  ],
  [
    "documentation",
    "Documentation Quality & Reporting Rigor"
  ],
  [
    "team_output",
    "Team Output Quality & Commissioning Efficiency"
  ],
  [
    "client_handling",
    "Client/Supplier Handling & Professionalism"
  ],
  [
    "collaboration",
    "Cross-Department Collaboration"
  ],
  [
    "communication",
    "Communication & Direction Clarity"
  ],
  [
    "integrity",
    "Integrity, Fairness & Ethical Conduct"
  ],
  [
    "attitude",
    "Professional Attitude, Discipline & Composure"
  ],
  [
    "initiative",
    "Initiative, Innovation & Continuous Process Improvement"
  ]
];

function criteria(entries,scope) {
  return entries.map(([id,title,description])=>({
    id,title,scope,...(description?{description}:{})
  }));
}
export function getStaffCriteria(departmentId) {
  if (!Object.hasOwn(departments,departmentId)) return null;
  return [...criteria(departments[departmentId],departmentId), ...criteria(universal,'universal')];
}
export function getLeadershipCriteria() {
  return criteria(leadership,'leadership');
}
