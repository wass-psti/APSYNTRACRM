const freezeStringGroups = (groups) =>
  Object.freeze(
    groups.map((group) =>
      Object.freeze({
        label: group.label,
        options: Object.freeze([...group.options]),
      }),
    ),
  );

const freezeFundGroups = (groups) =>
  Object.freeze(
    groups.map((group) =>
      Object.freeze({
        ...group,
        options: Object.freeze(
          group.options.map((option) => Object.freeze({ ...option })),
        ),
      }),
    ),
  );

export const FRT_EXPENSE_CATEGORY_GROUPS = freezeStringGroups([
  {
    label: "CURRENT ASSETS",
    options: [
      "Accounts Receivable - WASS",
      "Accounts Receivable - WAO",
      "Accounts Receivable - PSTI",
    ],
  },
  {
    label: "EXPENSES",
    options: [
      "13th Month Pay",
      "Advertising & Promotional Expense",
      "Amortization Expense",
      "Bank Charges",
      "Commission Expense",
      "Consultancy Fees",
      "Custom Duties",
      "De Minimis Benefits",
      "Depreciation Expense",
      "ER SSS/HDMF/PHIC Expenses",
      "Food & Subsistence",
      "Fuel, Oil & Lubricants",
      "Income Tax Expense",
      "Insurance Expense",
      "Interest Expense",
      "Medical Expenses",
      "Miscellaneous Expense",
      "Office Supplies Expense",
      "Other Expense",
      "Penalties & Surcharges",
      "Professional Fees",
      "Rental Expense",
      "Repair & Maintenance",
      "Representation Expense",
      "Salaries & Wages",
      "Shipping Expense",
      "Sickness Benefits",
      "SSS Maternity Benefits",
      "Subscription Fees",
      "Taxes & Licenses",
      "Training & Seminar",
      "Travel & Subsistence",
      "Utilities Expense",
      "Vehicle Registration & Others",
      "Expanded Tax Expense",
    ],
  },
  {
    label: "COST OF GOODS / SERVICE",
    options: [
      "DC 13th Month Pay",
      "DC De Minimis Benefits",
      "DC ER SSS/HDMF/PHIC Expenses",
      "DC Fuel Oil & Lubricants",
      "DC Insurance Expense",
      "DC Other Benefits",
      "DC Salaries & Wages",
      "DC Supplies & Materials Expense",
      "DC Technical Service",
      "DC Travel & Subsistence",
      "DC Utilities Expense",
      "DC Other Expense",
      "Purchases",
      "Freight In",
      "Duties and Taxes",
    ],
  },
  {
    label: "LIABILITIES & EQUITY",
    options: [
      "Accounts Payable",
      "Accounts Payable - WASS",
      "Accounts Payable - APS",
      "Accounts Payable - PSTI",
      "Accounts Payable - Employee",
      "Accounts Payable - Others",
      "Accrued Expense Payable",
      "Compensation W/Tax Payable",
      "Expanded W/Tax Payable",
      "VAT Payable",
      "Income Tax Payable",
      "SSS Loan Payable",
      "HDMF Loan Payable",
      "SSS Premium Payable",
      "PHIC Premium Payable",
      "Revolving Fund",
      "Alex P. Senagan, Drawings",
    ],
  },
]);

export const FRT_LEGACY_EXPENSE_CATEGORIES = Object.freeze([
  "Trainings & Seminars",
]);

export const FRT_FUND_SOURCE_GROUPS = freezeFundGroups([
  {
    mode: "executive",
    companyCode: "WASS",
    label: "Executive — WASS",
    options: [
      {
        value: "CASH IN BANK – WASS – BPI",
        label: "CASH IN BANK – BPI",
        sourceCompanyCode: "WASS",
        bank: "BPI",
      },
      {
        value: "CASH IN BANK – WASS – BDO",
        label: "CASH IN BANK – BDO",
        sourceCompanyCode: "WASS",
        bank: "BDO",
      },
      {
        value: "CASH IN BANK – WASS – UBP",
        label: "CASH IN BANK – UBP",
        sourceCompanyCode: "WASS",
        bank: "UBP",
      },
      {
        value: "CASH IN BANK – WASS – PNB",
        label: "CASH IN BANK – PNB",
        sourceCompanyCode: "WASS",
        bank: "PNB",
      },
    ],
  },
  {
    mode: "executive",
    companyCode: "PSTI",
    label: "Executive — PSTI",
    options: [
      {
        value: "CASH IN BANK – PSTI – BPI",
        label: "CASH IN BANK – BPI",
        sourceCompanyCode: "PSTI",
        bank: "BPI",
      },
      {
        value: "CASH IN BANK – PSTI – BPI USD",
        label: "CASH IN BANK – BPI USD",
        sourceCompanyCode: "PSTI",
        bank: "BPI USD",
      },
      {
        value: "CASH IN BANK – PSTI – RCBC",
        label: "CASH IN BANK – RCBC",
        sourceCompanyCode: "PSTI",
        bank: "RCBC",
      },
      {
        value: "CASH IN BANK – PSTI – PNB",
        label: "CASH IN BANK – PNB",
        sourceCompanyCode: "PSTI",
        bank: "PNB",
      },
    ],
  },
  {
    mode: "executive",
    companyCode: "WAO",
    label: "Executive — WAO",
    options: [
      {
        value: "CASH IN BANK – WAO – BPI",
        label: "CASH IN BANK – BPI",
        sourceCompanyCode: "WAO",
        bank: "BPI",
      },
    ],
  },
  {
    mode: "executive",
    companyCode: null,
    label: "Executive — Others",
    options: [
      {
        value: "CASH ON HAND",
        label: "CASH ON HAND",
        sourceCompanyCode: null,
        bank: null,
        classification: "cash",
      },
    ],
  },
  {
    mode: "standard",
    companyCode: "WASS",
    label: "Standard — WASS",
    options: [
      {
        value: "WASS - CASH IN BANK",
        label: "CASH IN BANK",
        sourceCompanyCode: "WASS",
        bank: null,
      },
    ],
  },
  {
    mode: "standard",
    companyCode: "PSTI",
    label: "Standard — PSTI",
    options: [
      {
        value: "PSTI - CASH IN BANK",
        label: "CASH IN BANK",
        sourceCompanyCode: "PSTI",
        bank: null,
      },
    ],
  },
  {
    mode: "standard",
    companyCode: "WAO",
    label: "Standard — WAO",
    options: [
      {
        value: "WAO - CASH IN BANK",
        label: "CASH IN BANK",
        sourceCompanyCode: "WAO",
        bank: null,
      },
    ],
  },
]);

export const FRT_LEGACY_FUND_SOURCE_OPTIONS = Object.freeze([
  Object.freeze({
    value: "CASH IN BANK",
    label: "CASH IN BANK",
    sourceCompanyCode: null,
    classification: "legacy-unmapped",
  }),
  Object.freeze({
    value: "PSTI PNB",
    label: "PSTI PNB",
    sourceCompanyCode: "PSTI",
    bank: "PNB",
  }),
  Object.freeze({
    value: "WASS",
    label: "WASS",
    sourceCompanyCode: "WASS",
    bank: null,
  }),
]);

export const FRT_DEPARTMENT_OPTIONS = Object.freeze([
  "Management",
  "Accounting / Finance",
  "Human Resources",
  "Operations",
  "Technical",
  "Sales & Marketing",
]);

export const FRT_LEGACY_DEPARTMENT_OPTIONS = Object.freeze([
  "Engineering",
  "FINANCE",
  "HR/Admin",
  "Materials & Logistics",
]);

export const FRT_EXPENSE_CATEGORIES = Object.freeze(
  FRT_EXPENSE_CATEGORY_GROUPS.flatMap((group) => group.options),
);

export const FRT_FUND_SOURCE_OPTIONS = Object.freeze(
  FRT_FUND_SOURCE_GROUPS.flatMap((group) =>
    group.options.map((option) =>
      Object.freeze({
        ...option,
        mode: group.mode,
        groupLabel: group.label,
      }),
    ),
  ),
);

export const FRT_CANONICAL_EXPENSE_CATEGORY_COUNT =
  FRT_EXPENSE_CATEGORIES.length;

export const FRT_CANONICAL_FUND_SOURCE_COUNT =
  FRT_FUND_SOURCE_OPTIONS.length;

function companyName(companies, code) {
  const company = companies.find((item) => item?.code === code);
  return company?.name || code;
}

export function resolveFRTFundSourceClassification({
  companyCode = "",
  fundSource = "",
  companies = [],
} = {}) {
  const selectedSource = String(fundSource || "").trim();

  if (!selectedSource) {
    return {
      kind: "unselected",
      message: "Select a fund source to preview its classification.",
    };
  }

  const option =
    FRT_FUND_SOURCE_OPTIONS.find((item) => item.value === selectedSource) ||
    FRT_LEGACY_FUND_SOURCE_OPTIONS.find(
      (item) => item.value === selectedSource,
    );

  if (!option) {
    return {
      kind: "unknown",
      message:
        "This previously saved fund source is not mapped. No classification is inferred.",
    };
  }

  if (option.classification === "cash") {
    return {
      kind: "cash",
      sourceCompanyCode: null,
      message:
        "Cash on hand — no company-to-company lender is assigned.",
    };
  }

  if (!option.sourceCompanyCode) {
    return {
      kind: "legacy-unmapped",
      sourceCompanyCode: null,
      message:
        "Legacy fund source — the originating company is not encoded. No intercompany classification is inferred.",
    };
  }

  if (!companyCode) {
    return {
      kind: "company-unselected",
      sourceCompanyCode: option.sourceCompanyCode,
      message:
        "Select a requesting company to complete the funding classification preview.",
    };
  }

  const sourceCompanyName = companyName(
    companies,
    option.sourceCompanyCode,
  );

  if (option.sourceCompanyCode === companyCode) {
    return {
      kind: "same-company",
      sourceCompanyCode: option.sourceCompanyCode,
      sourceCompanyName,
      message:
        "Same-company funding — " +
        sourceCompanyName +
        " is both the requesting and source company. No intercompany loan is indicated.",
    };
  }

  const requestingCompanyName = companyName(companies, companyCode);

  return {
    kind: "intercompany",
    sourceCompanyCode: option.sourceCompanyCode,
    requestingCompanyCode: companyCode,
    lenderCompanyCode: option.sourceCompanyCode,
    borrowerCompanyCode: companyCode,
    lenderCompanyName: sourceCompanyName,
    borrowerCompanyName: requestingCompanyName,
    message:
      "Intercompany loan preview — Lender: " +
      option.sourceCompanyCode +
      " (" +
      sourceCompanyName +
      "); Borrower: " +
      companyCode +
      " (" +
      requestingCompanyName +
      "). This preview does not create a ledger entry.",
  };
}
