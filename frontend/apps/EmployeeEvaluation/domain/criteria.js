// Original blueprint IDs are retained. Department scope distinguishes reused IDs.
// Leadership titles were supplied without IDs; index IDs are explicit and version-scoped.
// Descriptions/indicators and the seven Quick Evaluation criteria remain unverified.
export const CATALOG_VERSION = 'v3-title-catalog-1';
const departments = {
  "ENG": [
    [
      "tech_competence",
      "Technical Competence & Engineering Skills"
    ],
    [
      "fieldwork",
      "Fieldwork Execution & Commissioning Skills"
    ],
    [
      "documentation",
      "Documentation & Reporting"
    ],
    [
      "team_client",
      "Team Coordination & Client Interaction"
    ],
    [
      "initiative",
      "Initiative & Professional Attitude"
    ]
  ],
  "FIN": [
    [
      "accuracy",
      "Financial Accuracy & Compliance"
    ],
    [
      "timeliness",
      "Timeliness of Financial Deliverables"
    ],
    [
      "documentation",
      "Documentation, Filing & Record Integrity"
    ],
    [
      "coordination",
      "Cross-Department Coordination"
    ],
    [
      "ethics",
      "Ethical Standards & Confidentiality"
    ]
  ],
  "HR": [
    [
      "hr_compliance",
      "HR & Administrative Compliance"
    ],
    [
      "support",
      "Employee Support & Responsiveness"
    ],
    [
      "documentation",
      "Documentation, Memos & Policy Management"
    ],
    [
      "organization",
      "Organizational Management"
    ],
    [
      "confidentiality",
      "Confidentiality & Ethics"
    ]
  ],
  "ML": [
    [
      "procurement",
      "Procurement Efficiency"
    ],
    [
      "inventory",
      "Inventory & Warehouse Management"
    ],
    [
      "delivery",
      "Delivery & Logistics Execution"
    ],
    [
      "coordination",
      "Coordination with Engineering & Finance"
    ],
    [
      "ethics",
      "Work Ethics & Reliability"
    ]
  ],
  "SALES": [
    [
      "performance",
      "Sales Performance & Target Achievement"
    ],
    [
      "technical",
      "Technical Understanding of Automation Products"
    ],
    [
      "proposals",
      "Proposal Preparation & Presentation Quality"
    ],
    [
      "customer",
      "Customer Service & Client Interaction"
    ],
    [
      "market",
      "Market Development & Initiative"
    ]
  ]
};
const universal = [
  [
    "attendance",
    "Attendance & Reliability"
  ],
  [
    "compliance",
    "Compliance with Company Policies"
  ],
  [
    "teamwork",
    "Teamwork & Collaboration"
  ],
  [
    "communication",
    "Communication Skills"
  ],
  [
    "problem_solving",
    "Problem-Solving Ability & Initiative"
  ]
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

function criteria(entries, scope) {
  return entries.map(([id,title])=>({id,title,scope}));
}
export function getStaffCriteria(departmentId) {
  if (!Object.hasOwn(departments, departmentId)) return null;
  return [...criteria(departments[departmentId], departmentId), ...criteria(universal, 'universal')];
}
export function getLeadershipCriteria() {
  return leadership.map((title,index)=>({id:'leadership-'+(index+1),title,scope:'leadership'}));
}
