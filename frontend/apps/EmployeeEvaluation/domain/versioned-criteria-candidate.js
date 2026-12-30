// Versioned criteria. The new catalog is selected only by the signed server contract.
import {CATALOG_VERSION,getStaffCriteria,getLeadershipCriteria} from './criteria.js';
export const NEXT_CATALOG_VERSION = 'v3-approved-catalog-3';

// Approved department policy: General Administration does not use Staff Evaluation.
export const GENERAL_ADMINISTRATION_DEPARTMENT_ID = '22697eee-835e-47be-ab93-85fcec6f5609';
export function isStaffEvaluationExcluded(employee) {
  const departmentId=typeof employee==='string'?employee:employee?.dda_department_id;
  const departmentName=typeof employee==='string'?'':String(employee?.department||'').trim().toLowerCase();
  // CP-WS-DIRECTORY-SOURCE-07: the department keeps its id; its name now follows Teams.
  return departmentId===GENERAL_ADMINISTRATION_DEPARTMENT_ID||departmentName==='general administration'||departmentName==='general administrator (ceo)';
}
const itCriteria = [
  {
    "id": "systems",
    "title": "Systems and Application Competence",
    "scope": "IT",
    "description": "Proficiency in assigned systems, applications and technical responsibilities."
  },
  {
    "id": "troubleshooting",
    "title": "Troubleshooting and Incident Resolution",
    "scope": "IT",
    "description": "Accurate diagnosis, practical resolution and timely follow-through on technical incidents."
  },
  {
    "id": "implementation",
    "title": "Development and Implementation Quality",
    "scope": "IT",
    "description": "Correctness, maintainability and verification of delivered technical changes."
  },
  {
    "id": "maintenance",
    "title": "Technical Documentation and Maintenance",
    "scope": "IT",
    "description": "Clear technical records and dependable maintenance of assigned systems."
  },
  {
    "id": "service",
    "title": "Service Delivery and Operational Reliability",
    "scope": "IT",
    "description": "Timely support and dependable operation of assigned technology services."
  }
];
const quickCriteria = [
  {
    "id": "technical_competence",
    "title": "Technical Competence",
    "scope": "technical",
    "description": "Proficiency in assigned responsibilities."
  },
  {
    "id": "work_quality",
    "title": "Work Quality",
    "scope": "technical",
    "description": "Accuracy, completeness and consistency."
  },
  {
    "id": "problem_solving",
    "title": "Problem-Solving",
    "scope": "technical",
    "description": "Diagnosis and resolution of work-related issues."
  },
  {
    "id": "productivity",
    "title": "Productivity",
    "scope": "professional",
    "description": "Timely completion of assigned deliverables."
  },
  {
    "id": "reliability",
    "title": "Reliability",
    "scope": "professional",
    "description": "Attendance, punctuality and dependability."
  },
  {
    "id": "communication_teamwork",
    "title": "Communication and Teamwork",
    "scope": "professional",
    "description": "Effective coordination and cooperation."
  },
  {
    "id": "initiative_conduct",
    "title": "Initiative and Conduct",
    "scope": "professional",
    "description": "Ownership, discipline and professional behavior."
  }
];
const leadershipCriteria = [
  {
    "id": "leadership",
    "title": "Leadership Capability & Influence",
    "scope": "leadership",
    "description": "Ability to guide, motivate and align personnel with organizational objectives."
  },
  {
    "id": "delegation",
    "title": "Task Delegation & Resource Management",
    "scope": "leadership",
    "description": "Effective distribution of assignments and available resources."
  },
  {
    "id": "development",
    "title": "Team Development & Coaching",
    "scope": "leadership",
    "description": "Development of employee competence through guidance and feedback."
  },
  {
    "id": "planning",
    "title": "Planning, Scheduling & Execution",
    "scope": "leadership",
    "description": "Delivery of coordinated work within established schedules."
  },
  {
    "id": "decision_making",
    "title": "Decision-Making & Judgment",
    "scope": "leadership",
    "description": "Timely, practical and evidence-based decisions."
  },
  {
    "id": "problem_solving",
    "title": "Problem-Solving & Crisis Management",
    "scope": "leadership",
    "description": "Effective resolution of operational problems and unexpected disruptions."
  },
  {
    "id": "compliance",
    "title": "Compliance with Company Policies & Safety Standards",
    "scope": "leadership",
    "description": "Consistent adherence to established organizational procedures."
  },
  {
    "id": "documentation",
    "title": "Documentation Quality & Reporting Rigor",
    "scope": "leadership",
    "description": "Accuracy, completeness and timeliness of management reports."
  },
  {
    "id": "team_output",
    "title": "Team Output Quality & Commissioning Efficiency",
    "scope": "leadership",
    "description": "Quality and efficiency of team deliverables, including commissioning where applicable."
  },
  {
    "id": "client_handling",
    "title": "Client/Supplier Handling & Professionalism",
    "scope": "leadership",
    "description": "Effective and professional management of external relationships."
  },
  {
    "id": "collaboration",
    "title": "Cross-Department Collaboration",
    "scope": "leadership",
    "description": "Coordination across departments to accomplish shared objectives."
  },
  {
    "id": "communication",
    "title": "Communication & Direction Clarity",
    "scope": "leadership",
    "description": "Clear instructions, expectations and feedback."
  },
  {
    "id": "integrity",
    "title": "Integrity, Fairness & Ethical Conduct",
    "scope": "leadership",
    "description": "Consistent, impartial and responsible leadership behavior."
  },
  {
    "id": "attitude",
    "title": "Professional Attitude, Discipline & Composure",
    "scope": "leadership",
    "description": "Professional conduct and sound judgment under pressure."
  },
  {
    "id": "initiative",
    "title": "Initiative, Innovation & Continuous Process Improvement",
    "scope": "leadership",
    "description": "Identification and implementation of practical operational improvements."
  }
];

// Keep original catalogs available for existing drafts. Never reinterpret stored ratings.
export function getVersionedCriteria(version,framework,department) {
  if (version === CATALOG_VERSION) {
    if (framework === 'staff-v3') return getStaffCriteria(department);
    if (framework === 'leadership-v3') return getLeadershipCriteria();
    return null;
  }
  if (version !== NEXT_CATALOG_VERSION) return null;
  if (framework === 'staff-v3') {
    if (department === 'IT') return [...itCriteria.map(row=>({...row})),...getStaffCriteria('ENG').slice(5)];
    return getStaffCriteria(department);
  }
  if (framework === 'quick-v3') return quickCriteria.map(row=>({...row}));
  if (framework === 'leadership-v3') return leadershipCriteria.map(row=>({...row}));
  return null;
}

export function activeCatalogVersion(settings) {
  const version=settings?.assessment_catalog_version;
  if(version===undefined) return CATALOG_VERSION;
  return version===NEXT_CATALOG_VERSION?version:null;
}
export function frameworksForVersion(version) {
  if(version===CATALOG_VERSION)return ['staff-v3','leadership-v3'];
  if(version===NEXT_CATALOG_VERSION)return ['staff-v3','quick-v3','leadership-v3'];
  return [];
}
export function supportsCatalogVersion(settings,version) {
  const active=activeCatalogVersion(settings);
  return Boolean(active&&(version===CATALOG_VERSION||version===active));
}
export function frameworkLabel(framework) {
  return {'staff-v3':'Staff','quick-v3':'Quick','leadership-v3':'Leadership'}[framework]||'Unknown';
}
