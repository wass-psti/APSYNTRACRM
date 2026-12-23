import test from "node:test";
import assert from "node:assert/strict";
import {
  FRT_CANONICAL_EXPENSE_CATEGORY_COUNT,
  FRT_CANONICAL_FUND_SOURCE_COUNT,
  FRT_DEPARTMENT_OPTIONS,
  FRT_EXPENSE_CATEGORIES,
  FRT_EXPENSE_CATEGORY_GROUPS,
  FRT_FUND_SOURCE_GROUPS,
  FRT_FUND_SOURCE_OPTIONS,
  FRT_LEGACY_EXPENSE_CATEGORIES,
  FRT_LEGACY_FUND_SOURCE_OPTIONS,
  resolveFRTFundSourceClassification,
} from "../frt-dropdown-config.js";
import {
  renderFRTDepartmentOptions,
  renderFRTExpenseCategoryOptions,
  renderFRTFundSourceOptions,
  renderFRTRequestWizard,
} from "../frt-request-wizard.js";

const companies = [
  { code: "WASS", name: "Watchdog Automation Sales & Services" },
  { code: "PSTI", name: "PLC Systems Technik, Inc." },
  { code: "WAO", name: "Watchdog Automation OPC" },
];

test("canonical expense groups contain exactly 71 unique categories", () => {
  assert.deepEqual(
    FRT_EXPENSE_CATEGORY_GROUPS.map((group) => group.options.length),
    [3, 36, 15, 17],
  );
  assert.equal(FRT_CANONICAL_EXPENSE_CATEGORY_COUNT, 71);
  assert.equal(FRT_EXPENSE_CATEGORIES.length, 71);
  assert.equal(new Set(FRT_EXPENSE_CATEGORIES).size, 71);
  assert.equal(FRT_EXPENSE_CATEGORY_GROUPS.find(group => group.label === "EXPENSES").options.filter(option => option === "Christmas Party Expenses").length, 1);
});

test("fund sources contain ten executive and three standard options", () => {
  const executive = FRT_FUND_SOURCE_OPTIONS.filter(
    (option) => option.mode === "executive",
  );
  const standard = FRT_FUND_SOURCE_OPTIONS.filter(
    (option) => option.mode === "standard",
  );

  assert.equal(executive.length, 10);
  assert.equal(standard.length, 3);
  assert.equal(FRT_CANONICAL_FUND_SOURCE_COUNT, 13);
  assert.equal(new Set(FRT_FUND_SOURCE_OPTIONS.map((option) => option.value)).size, 13);
  assert.deepEqual(
    FRT_FUND_SOURCE_GROUPS.map((group) => group.options.length),
    [4, 4, 1, 1, 1, 1, 1],
  );
});

test("departments are exactly the six approved options in the required order", () => {
  assert.deepEqual(FRT_DEPARTMENT_OPTIONS, [
    "Engineering",
    "Sales & Marketing",
    "Materials & Logistics",
    "Finance & Accounting",
    "HR/Admin",
    "Information Technology",
  ]);
  assert.deepEqual(FRT_LEGACY_EXPENSE_CATEGORIES, ["Trainings & Seminars"]);
  assert.deepEqual(
    FRT_LEGACY_FUND_SOURCE_OPTIONS.map((option) => option.value),
    ["CASH IN BANK", "PSTI PNB", "WASS"],
  );
});

test("fund-source classification derives lender and borrower without writing accounting data", () => {
  const sameCompany = resolveFRTFundSourceClassification({
    companyCode: "WASS",
    fundSource: "CASH IN BANK – WASS – BPI",
    companies,
  });
  assert.equal(sameCompany.kind, "same-company");
  assert.match(sameCompany.message, /Watchdog Automation Sales & Services/);

  const intercompany = resolveFRTFundSourceClassification({
    companyCode: "PSTI",
    fundSource: "CASH IN BANK – WASS – BPI",
    companies,
  });
  assert.equal(intercompany.kind, "intercompany");
  assert.equal(intercompany.lenderCompanyCode, "WASS");
  assert.equal(intercompany.borrowerCompanyCode, "PSTI");
  assert.equal(intercompany.lenderCompanyName, "Watchdog Automation Sales & Services");
  assert.equal(intercompany.borrowerCompanyName, "PLC Systems Technik, Inc.");
  assert.match(intercompany.message, /Lender: WASS; Borrower: PSTI/);
  assert.match(intercompany.message, /does not create a ledger entry/);

  const legacySource = resolveFRTFundSourceClassification({
    companyCode: "WASS",
    fundSource: "PSTI PNB",
    companies,
  });
  assert.equal(legacySource.kind, "intercompany");
  assert.equal(legacySource.lenderCompanyCode, "PSTI");
  assert.equal(legacySource.borrowerCompanyCode, "WASS");

  assert.equal(
    resolveFRTFundSourceClassification({
      companyCode: "WASS",
      fundSource: "CASH ON HAND",
      companies,
    }).kind,
    "cash",
  );
  assert.equal(
    resolveFRTFundSourceClassification({
      companyCode: "WASS",
      fundSource: "CASH IN BANK",
      companies,
    }).kind,
    "legacy-unmapped",
  );
  assert.equal(
    resolveFRTFundSourceClassification({
      companyCode: "WASS",
      fundSource: "Unrecognized old value",
      companies,
    }).kind,
    "unknown",
  );
});

test("new request selectors expose only canonical options and retain legacy values for drafts", () => {
  const categories = renderFRTExpenseCategoryOptions();
  const fundSources = renderFRTFundSourceOptions();
  const departments = renderFRTDepartmentOptions();

  assert.equal((categories.match(/<option /g) || []).length, 71);
  assert.equal((categories.match(/<optgroup /g) || []).length, 4);
  assert.doesNotMatch(categories, /Trainings &amp; Seminars/);
  assert.match(categories, /DC Supplies &amp; Materials Expense/);

  assert.equal((fundSources.match(/<option /g) || []).length, 13);
  assert.equal((fundSources.match(/<optgroup /g) || []).length, 7);
  assert.match(fundSources, /Executive — WASS/);
  assert.match(fundSources, /Standard — WAO/);
  assert.doesNotMatch(fundSources, /<option value="(?:CASH IN BANK|PSTI PNB|WASS)">/);

  assert.equal((departments.match(/<option /g) || []).length, 6);
  assert.equal((departments.match(/<optgroup /g) || []).length, 1);
  assert.deepEqual(
    [...departments.matchAll(/<option value="([^"]+)"/g)].map((match) => match[1].replaceAll("&amp;", "&")),
    FRT_DEPARTMENT_OPTIONS,
  );
  assert.match(departments, /Materials &amp; Logistics/);
  assert.match(departments, /Finance &amp; Accounting/);
  assert.match(departments, /Information Technology/);

  const savedCategory = renderFRTExpenseCategoryOptions("Trainings & Seminars");
  const savedDepartment = renderFRTDepartmentOptions("Operations");
  const savedFundSource = renderFRTFundSourceOptions("PSTI PNB");
  assert.match(savedCategory, /Previously saved value/);
  assert.match(savedCategory, /Trainings &amp; Seminars/);
  assert.equal((savedDepartment.match(/<option /g) || []).length, 6);
  assert.doesNotMatch(savedDepartment, /Previously saved value|Operations/);
  assert.match(savedFundSource, /Previously saved value/);
  assert.match(savedFundSource, /PSTI PNB/);
  assert.match(renderFRTExpenseCategoryOptions("Historical category"), /Previously saved value/);
});

test("request wizard uses database company codes and starts with an empty company selection", () => {
  const html = renderFRTRequestWizard({
    companies,
    selectedCompany: "PSTI",
    requestDate: "2026-12-03",
  });

  assert.match(html, /<option value="" selected>Select company<\/option>/);
  assert.doesNotMatch(html, /<option value="PSTI" selected/);
  assert.match(html, /<option value="WASS" data-company-name="Watchdog Automation Sales &amp; Services">WASS<\/option>/);
  assert.match(html, /<option value="PSTI" data-company-name="PLC Systems Technik, Inc\.">PSTI<\/option>/);
  const companyCodes = [...html.matchAll(/<option value="(WASS|WAO|PSTI)"/g)].map((match) => match[1]);
  assert.deepEqual(companyCodes, ["WASS", "WAO", "PSTI"]);
  assert.match(html, /name="fundSource" required/);
  assert.match(html, /name="expenseCategory" required/);
  assert.match(html, /name="department" required/);
  assert.match(html, /data-frt-fund-source-preview/);
  assert.match(html, /name="requestDate" type="date" required value="2026-12-03"/);
});

test("company names are escaped and both fund-source presentation modes remain visible", () => {
  const html = renderFRTRequestWizard({
    companies: [{ code: "WASS", name: '<img src=x onerror="alert(1)">' }],
    selectedCompany: "WASS",
  });

  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.match(html, /Executive — WASS/);
  assert.match(html, /Standard — WASS/);
});
