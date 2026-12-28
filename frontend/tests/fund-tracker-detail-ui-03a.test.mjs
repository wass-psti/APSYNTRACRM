import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderFRTFinanceReadOnly } from "../frt-finance-ui.js";

test("professional detail layout retains signed actions, native form and unavailable-state semantics", () => {
  const id = "33333333-3333-4333-8333-333333333333";
  const request = {
    requestId: id,
    title: "<Synthetic>",
    voucher: "DV-1",
    status: "IN_PROGRESS",
    dateNeeded: "2026-12-11",
  };
  const result = {
    status: "PASS",
    role: "GENERAL_MANAGER",
    companyCode: "WASS",
    companies: [{ code: "WASS", name: "Example" }],
    requests: [request],
    summary: { total_requests: 1, pending: 0, in_progress: 1, completed: 0 },
  };
  const html = renderFRTFinanceReadOnly({
    result,
    selectedRequestId: id,
    detailResult: {
      status: "PASS",
      detail: { ...request, workflow: [] },
      presentation: {
        requestor: "Example",
        fundSource: "Operating Fund",
        categories: ["Office"],
      },
    },
  });
  for (const section of ["information", "transfer", "activity", "discussion"])
    assert.match(html, new RegExp('data-frt-detail-section="' + section + '"'));
  for (const marker of [
    "data-frt-detail-comment",
    "data-frt-gm-card",
    "data-frt-detail-audit",
    "data-frt-detail-comments",
    'data-action="frt-finance-detail-close"',
  ])
    assert.ok(html.includes(marker), marker);
  assert.match(html, /data-frt-detail-navigation hidden/);
  assert.match(html, /GM verification is not proof of bank transfer/);
  assert.doesNotMatch(html, /<Synthetic>/);
  const blocked = renderFRTFinanceReadOnly({
    result,
    selectedRequestId: id,
    detailResult: { status: "BLOCKED", reason: "SIGNED_SESSION_EXPIRED" },
  });
  assert.doesNotMatch(
    blocked,
    /data-frt-detail-navigation|data-frt-detail-section/,
  );
});
test("Solid detail navigation uses Solid primitives without owning financial operations", () => {
  const source = readFileSync(
    new URL(
      "../apps/FundTracker/ui/components/FundTrackerDetailNavigation.tsx",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(source, /from [\"']solid-js[\"']/);
  assert.match(source, /FundTrackerIcon/);
  assert.match(source, /\bFor\b/);
  assert.match(source, /onMount/);
  assert.doesNotMatch(source, /from [\"']react(?:-dom)?[\"']/);
  assert.doesNotMatch(source, /\brpc\(|data-action=|<form/);
});

test("Solid detail view owns request-detail presentation and preserves delegated financial actions", () => {
  const component = readFileSync(
    new URL("../apps/FundTracker/react-ui/Detail.tsx", import.meta.url),
    "utf8",
  );
  const approval = readFileSync(
    new URL(
      "../apps/FundTracker/ui/components/FundTrackerApprovalCards.tsx",
      import.meta.url,
    ),
    "utf8",
  );
  for (const marker of [
    "data-frt-detail-root",
    "data-frt-detail-comment",
    "data-frt-detail-audit",
    "data-frt-detail-comments",
    'data-action="frt-finance-action"',
    'action="frt-bank-record"',
    'action="frt-voucher-open"',
    'action="frt-liquidation-open"',
    'action="frt-detail-audit-export"',
  ])
    assert.ok(component.includes(marker) || approval.includes(marker), marker);
  assert.match(component, /function ApprovalCards/);
  assert.match(component, /projectFRTApprovalStage/);
  assert.match(approval, /data-action="frt-bank-record"/);
  assert.match(component, /from "lucide-react"/);
});
test("tracker route delegates the tracker view and detail payload to one Solid host", () => {
  const id = "33333333-3333-4333-8333-333333333333";
  const result = {
    status: "PASS",
    role: "FINANCE_MANAGER",
    companyCode: "WASS",
    companies: [{ code: "WASS", name: "Example" }],
    requests: [],
    summary: { total_requests: 0, pending: 0, in_progress: 0, completed: 0 },
  };
  const detailResult = {
    status: "PASS",
    detail: { title: "Synthetic" },
    companyCode: "WASS",
  };
  let received = null;
  const host = renderFRTFinanceReadOnly({
    result,
    selectedRequestId: id,
    detailResult,
    detailBusy: true,
    onRegistryModel: (value) => {
      received = value;
    },
  });
  assert.match(host, /data-frt-solid-host/);
  assert.equal(received.detailResult, detailResult);
  assert.equal(received.selectedRequestId, id);
  assert.equal(received.view, "tracker");
  assert.equal(received.result, result);
});

test("React GM release presentation follows the existing workflow candidate without an extra stage gate", () => {
  const source = readFileSync(
    new URL("../apps/FundTracker/react-ui/Detail.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /const gmEligible = workflow\.some\(/);
  assert.match(
    source,
    /\(item:\s*(?:any|FrtWorkflowAction)\)\s*=>\s*item\.code === "transfer" && item\.candidate === true/,
  );
  assert.doesNotMatch(source, /gmEligible = \(\) => approvalStage\(\)/);
});

test("React audit export preserves the native disabled tooltip contract", () => {
  const source = readFileSync(
    new URL("../apps/FundTracker/react-ui/Detail.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /footerHasAudit\s*\?\s*"Export the displayed request audit events"\s*:\s*undefined/s,
  );
  assert.ok(!source.includes("No audit events are available to export"));
});
