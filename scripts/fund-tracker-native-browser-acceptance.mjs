import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { renderFundTrackerNative } from "../frontend/fund-tracker-ui.js";
import { renderFRTActionReview } from "../frontend/frt-finance-ui.js";
import { renderFRTArchive } from "../frontend/frt-archive-ui.js";
import {
  renderFRTCompanyManagementTabs,
  renderFRTCompanyProfileEditor,
} from "../frontend/frt-company-profile.js";

const requestId = "33333333-3333-4333-8333-333333333333";
const report = {
  status: "PASS",
  role: "GENERAL_MANAGER",
  companyCode: "WASS",
  companies: [
    { code: "WASS", name: "Watchdog Automation Sales & Services", short_name: "WASS Sales" },
    { code: "PSTI", name: "Process Solutions Technology Inc.", short_name: "PSTI" },
    { code: "WAO", name: "Watchdog Automation OPC", short_name: "WAO" },
  ],
  summary: {
    total_requests: 40,
    pending: 9,
    in_progress: 18,
    completed: 13,
    pending_liquidation_count: 7,
  },
  agingStatus: "PASS",
  aging: {
    pending_total: 4,
    awaiting_bank_execution: 1,
    on_track: 1,
    due_soon: 1,
    overdue: 1,
    completed: 2,
  },
  analytics: {
    companyCode: "WASS",
    requestedTotal: "1234567.89",
    spentTotal: "456789.12",
    topCategories: [{ category: "Operating Expenses", requestedAmount: "1234567.89" }],
    monthlyTrend: [{ month: "2026-11", requestedAmount: "1234567.89", spentAmount: "456789.12" }],
  },
  requests: [{
    requestId,
    title: "Operating Supplies",
    voucher: "DV-WASS-202611-009",
    status: "PENDING_APPROVAL",
    dateNeeded: "2026-11-13",
    filingStatus: "NOT_FILED",
  }],
};
report.register = {
  status: "PASS", visibleLimitPerCompany: 100, limitedCompanies: [],
  requests: report.companies.map((company, index) => ({
    ...report.requests[0],
    requestId: index === 0 ? requestId : "33333333-3333-4333-8333-" + String(index).padStart(12, "0"),
    title: index === 0 ? report.requests[0].title : "Synthetic " + company.code + " request",
    companyCode: company.code, companyName: company.name,
  })),
};
execFileSync(process.execPath, ["scripts/build-fund-tracker-solid-host.mjs"], { stdio: "inherit" });
execFileSync(process.execPath, ["scripts/build-fund-tracker-react-dashboard.mjs"], { stdio: "inherit" });
const solidBundle = readFileSync("frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.js", "utf8");
const reactDashboardBundle = readFileSync("frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js", "utf8");
const solidStyles = readFileSync("frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.css", "utf8");
const styles = readFileSync("frontend/apsyntra-styles.bundle.css", "utf8") + solidStyles;
const html = renderFundTrackerNative({ result: report, view: "tracker" });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}) });

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  // Mount the actual shared modal around native Fund Tracker review markup.
  const appSource = readFileSync("frontend/app.js", "utf8");
  const modalStart = appSource.indexOf("function openModal(");
  const modalEnd = appSource.indexOf("function openFRTCollabPanel(", modalStart);
  assert.ok(modalStart >= 0 && modalEnd > modalStart);
  const openModal = appSource.slice(modalStart, modalEnd);
  for (const width of [320, 390, 834, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"]) {
      await page.setContent('<!doctype html><html data-aps-monday-theme="' + theme + '"><body><div id="app"></div></body></html>');
      await page.addStyleTag({ content: styles });
      for (const label of ["Archive Request", "Delete Request", "Permanently Remove"]) {
        const fields = renderFRTActionReview({ label, title: "Fixture request", voucher: "DV-TEST", status: "PENDING_APPROVAL" });
        const destructive = label !== "Archive Request";
        await page.evaluate(({ openModal, fields, label, destructive }) => {
          const mount = new Function(`
            let modal;
            const root = document.getElementById("app"), e = String;
            const hideModal = () => { modal?.remove(); modal = null; };
            const isOverlayDismissClick = (event, view, selector) =>
              view.contains(event.target.closest(selector));
            ${openModal}
            return openModal;
          `)();
          window.reviewFixtureSubmits = 0;
          mount(label, fields, () => { window.reviewFixtureSubmits++; }, { submitLabel: label, destructive });
        }, { openModal, fields, label, destructive });
        const dialog = page.getByRole("dialog", { name: label, exact: true });
        const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
        const submit = dialog.getByRole("button", { name: label, exact: true });
        assert.equal(await cancel.evaluate(button => document.activeElement === button), true);
        assert.equal(await submit.evaluate(button => button.classList.contains("board-modal-danger")), destructive);
        const measurements = await dialog.locator(".modal-actions > button").evaluateAll(buttons => buttons.map(button => {
          const rect = button.getBoundingClientRect();
          const style = getComputedStyle(button);
          return [rect.height, style.fontSize, style.fontWeight, style.paddingInline,
            rect.left >= 0 && rect.right <= innerWidth + 1 && button.scrollWidth <= button.clientWidth + 1];
        }));
        const context = label + " " + width + " " + theme;
        assert.equal(measurements.length, 2, context);
        assert.deepEqual(measurements[0], measurements[1], context);
        const [height, font, weight, padding, fits] = measurements[0];
        assert.ok(height >= (width <= 720 ? 44 : 40), context);
        assert.deepEqual([font, weight, padding, fits], ["13px", "650", "12px", true], context);
        await cancel.click();
        await dialog.waitFor({ state: "detached" });
        assert.equal(await page.evaluate(() => window.reviewFixtureSubmits), 0);
      }
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log("Fund Tracker review modal: 24 layouts, danger treatment and cancel without writes verified.");

  await page.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
      '<div id="app"><div class="aps-board-shell">' + html + "</div></div>" +
      "</body></html>",
    { waitUntil: "domcontentloaded" },
  );
  await page.addStyleTag({ content: styles });

  const heading = page.locator(".frt-app-header h1");
  await heading.waitFor({ state: "visible" });
  assert.match(await heading.innerText(), /Fund Tracker/);
  assert.equal(await page.locator(".frt-app-role").innerText(), "System Admin");
  assert.equal(await page.locator(".frt-ref-role").innerText(), "System Admin");
  assert.equal(
    await page.locator(".frt-app-context strong").innerText(),
    "Watchdog Automation Sales & Services",
  );
  assert.ok(await page.locator('[data-action="frt-finance-view"]').count() >= 4);
  assert.ok(await page.locator('[data-action="frt-finance-refresh"]').count() >= 1);
  assert.equal(await page.locator('[data-frt-section="archive"]').count(), 1);
  const registerList = page.locator('[data-frt-search-form] select[name="list"]');
  assert.equal(await registerList.inputValue(), "active");
  assert.deepEqual(await registerList.locator("option").allTextContents(), ["Active requests", "Archived requests"]);
  await registerList.selectOption("archived");
  assert.equal(await registerList.inputValue(), "archived");
  assert.equal(await page.locator('[data-frt-search-form] select[name="in"]').inputValue(), "");
  await registerList.selectOption("active");
  assert.equal(await page.locator('[data-frt-search-form]').count(), 1);
  assert.equal(await page.locator('[data-frt-search-form] input[name="search"]').count(), 1);
  assert.equal(await page.locator('[data-frt-search-form] select[name="status"]').count(), 1);
  assert.equal(await page.locator('[data-frt-search-form] input[name="from"]').count(), 1);
  assert.equal(await page.locator('[data-action="frt-finance-page"]').count(), 2);
  assert.ok(await page.locator('[data-action="frt-finance-filter-status"]').count() >= 6);
  assert.ok(await page.locator('[data-action="frt-finance-detail"]').count() >= 1);

  const managerProfile = renderFRTCompanyProfileEditor({
    companyCode: "WASS",
    shortName: "WASS Sales",
    legalName: "Watchdog Automation Sales & Services",
    registeredAddress: "Mandaue City, Cebu",
    contactPhone: "+63 32 555 0100",
    contactEmail: "finance@example.test",
    taxIdNumber: "000-000-000-000",
    logoPath: null,
    logoDataUrl: null,
  });
  const managerTabs = renderFRTCompanyManagementTabs(report.companies, "WASS")
    .replace(
      '<div class="frt-collab-empty" role="status">Loading persisted company profile…</div>',
      managerProfile,
    );
  await page.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
      '<div class="frt-collab-panel"><div class="frt-collab-panel-body">' +
      managerTabs +
      "</div></div></body></html>",
    { waitUntil: "domcontentloaded" },
  );
  await page.addStyleTag({ content: styles });
  const companyTabs = page.locator("[data-frt-company-profile-select]");
  assert.equal(await companyTabs.count(), 3, "Manage Companies exposes WAO, WASS and PSTI");
  assert.deepEqual(await companyTabs.locator("[data-frt-company-tab-name]").allTextContents(), [
    "WAO",
    "WASS Sales",
    "PSTI",
  ]);
  assert.equal(await companyTabs.nth(0).getAttribute("aria-pressed"), "false");
  assert.equal(await companyTabs.nth(1).getAttribute("aria-pressed"), "true");
  assert.equal(await companyTabs.nth(2).getAttribute("aria-pressed"), "false");
  for (const field of ["shortName", "legalName", "registeredAddress", "contactPhone", "contactEmail", "taxIdNumber"]) {
    assert.equal(await page.locator('[data-frt-company-profile-form] [name="' + field + '"]').count(), 1);
  }
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 320, height: 640 },
  ]) {
    await page.setViewportSize(viewport);
    const geometry = await page.locator(".frt-company-management").evaluate((element) => ({
      left: element.getBoundingClientRect().left,
      right: element.getBoundingClientRect().right,
      width: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
    }));
    assert.ok(geometry.left >= -1 && geometry.right <= geometry.width + 1);
    assert.ok(geometry.documentWidth <= geometry.width + 1);
  }
  await page.locator("html").evaluate((element) =>
    element.setAttribute("data-aps-monday-theme", "dark"),
  );
  assert.ok(
    await page.locator(".frt-company-management-tab[aria-pressed=true]").count() === 1,
    "Manage Companies retains one active company in dark mode",
  );
  console.log("Fund Tracker Manage Companies: three company profiles, fields, responsive layout and active state verified.");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
      '<div id="app"><div class="aps-board-shell">' + html + "</div></div>" +
      "</body></html>",
    { waitUntil: "domcontentloaded" },
  );
  await page.addStyleTag({ content: styles });

  const register = page.locator(".frt-ref-table");
  assert.equal(await register.locator("tbody tr").count(), 3);
  const originCompanies=()=>register.locator("tbody tr").evaluateAll(rows=>rows.map(row=>row.dataset.frtOriginCompany));
  assert.equal((await register.locator("thead th").nth(1).innerText()).toUpperCase(), "REQUEST NAME");
  assert.deepEqual(await originCompanies(), ["WASS","PSTI","WAO"]);
  for (const [index, company] of ["WASS","PSTI","WAO"].entries()){
    const row=register.locator("tbody tr").nth(index);
    assert.equal(await row.getByRole("button", {name:"Open in "+company}).count(),0);
    assert.equal(await row.locator('[data-action="frt-filing-toggle"]').count(),1);
    await row.getByLabel("Request actions").click();
    assert.ok(await row.getByRole("button",{name:"View Details"}).isVisible());
    assert.ok(await row.getByRole("button",{name:"Editable Disbursement Voucher"}).isEnabled());
    await row.getByLabel("Request actions").click();
  }

  await page.evaluate(() => {
    document.addEventListener("click", (event) => {
      const action = event.target.closest("[data-action]");
      if (!action) return;
      window.__fundTrackerAction = action.dataset.action;
      window.__fundTrackerView = action.dataset.view || null;
      window.__fundTrackerStatus = action.dataset.status || null;
    });
    document.addEventListener("submit", (event) => {
      if (!event.target.matches("[data-frt-search-form]")) return;
      event.preventDefault();
      window.__fundTrackerFilters = Object.fromEntries(new FormData(event.target));
    });
  });
  await page.locator('[data-action="frt-finance-view"][data-view="executive"]').click();
  assert.equal(await page.evaluate(() => window.__fundTrackerAction), "frt-finance-view");
  assert.equal(await page.evaluate(() => window.__fundTrackerView), "executive");
  await page.locator('[data-action="frt-finance-filter-status"][data-status="pending"]').first().click();
  assert.equal(await page.evaluate(() => window.__fundTrackerStatus), "pending");
  const filterForm = page.locator('[data-frt-search-form]');
  await filterForm.locator('input[name="search"]').fill("DV-WASS");
  await filterForm.locator('select[name="status"]').selectOption("pending");
  await filterForm.locator('select[name="filing"]').selectOption("NOT_FILED");
  await filterForm.locator('input[name="from"]').fill("2026-11-01");
  await filterForm.locator('input[name="to"]').fill("2026-11-30");
  await filterForm.locator('button[type="submit"]').click();
  assert.deepEqual(await page.evaluate(() => window.__fundTrackerFilters), {
    list: "active",
    in: "",
    search: "DV-WASS",
    status: "pending",
    filing: "NOT_FILED",
    from: "2026-11-01",
    to: "2026-11-30",
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.setViewportSize({ width: 360, height: 844 });
  await page.locator("html").evaluate((element) =>
    element.setAttribute("data-aps-monday-theme", "dark"),
  );
  assert.deepEqual(await originCompanies(), ["WASS","PSTI","WAO"]);
  assert.ok(await page.locator(".frt-ref-table-scroll").evaluate(element=>element.scrollWidth > element.clientWidth),
    "Narrow mobile retains horizontal access to all register columns");
  const wao=register.locator("tbody tr").nth(2);
  await wao.getByLabel("Request actions").click();
  assert.ok(await wao.getByRole("button",{name:"Repeat This Request"}).isEnabled());

  // Liquidation aging lives on the Executive Dashboard and OPEX Analytics.
  const trackerTheme = (theme) => page.locator("html").evaluate((element, value) => element.setAttribute("data-aps-monday-theme", value), theme);
  for (const view of ["executive", "opex"]) {
    await page.setContent('<!doctype html><html><head><meta charset="utf-8"></head><body><div id="app"><div class="aps-board-shell">' +
      renderFundTrackerNative({ result: report, view }) + "</div></div></body></html>", { waitUntil: "domcontentloaded" });
    await page.addStyleTag({ content: styles });
    const cards = page.locator(".frt-exec-aging-card");
    assert.equal(await cards.count(), 5);
    const contrast = (selector) => page.locator(selector).first().evaluate((element) => {
      const context = document.createElement("canvas").getContext("2d");
      const rgb = (color) => { context.clearRect(0, 0, 1, 1); context.fillStyle = color; context.fillRect(0, 0, 1, 1); return [...context.getImageData(0, 0, 1, 1).data]; };
      let surface = element, background = [0, 0, 0, 0];
      while (surface && background[3] < 255) { background = rgb(getComputedStyle(surface).backgroundColor); surface = surface.parentElement; }
      const light = ([red, green, blue]) => [red, green, blue].map((value) => value / 255).map((value) => value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
        .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
      const [high, low] = [light(rgb(getComputedStyle(element).color)), light(background)].sort((a, b) => b - a);
      return (high + 0.05) / (low + 0.05);
    });
    for (const theme of ["light", "dark"]) {
      await trackerTheme(theme);
      for (const selector of [".frt-exec-aging-label", ".frt-exec-aging-value", ".frt-exec-aging-disclosure"])
        assert.ok(await contrast(selector) >= 4.5, view + " " + theme + " aging text stays readable: " + selector);
    }
    for (const width of [1440, 768, 390, 360]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await cards.evaluateAll((items) => items.every((item) => item.getBoundingClientRect().right <= innerWidth + 1)), view + " aging cards fit " + width);
    }
  }
  console.log("Fund Tracker liquidation aging: executive and OPEX layout and contrast verified in light and dark themes.");

  const detailResult={status:'PASS',detail:{
    voucher:report.requests[0].voucher,title:report.requests[0].title,dateNeeded:report.requests[0].dateNeeded,
    status:'IN_PROGRESS',liquidationStatus:'NOT_SUBMITTED',financeApproved:true,financeApprovedAt:'2026-12-01T00:00:00Z',liquidationSettled:false,transferConfirmed:false,transferConfirmedAt:null,closed:false,
    workflow:[{code:'transfer',label:'General Manager verification',candidate:true}]
  },bankRelease:{workspaceId:'22222222-2222-4222-8222-222222222222',requestId,recorded:false,eligible:false,source:'NO_BANK_EXECUTION',executedAt:null,deadlineAt:null,liquidationSettled:false,submissionCount:0,reconciliationState:'NOT_SUBMITTED'},presentation:{requestor:'Fixture Requestor',fundSource:'Operating Fund',categories:['Office supplies']},
  collaboration:{comments:[],audit:{events:[],requests:[],hasMore:false}}};
  const responsiveCompanies=["WAO","WASS","PSTI"];
  const responsiveViewports=[
    {name:"desktop",width:1440,height:900},
    {name:"tablet",width:768,height:1024},
    {name:"mobile",width:360,height:844}
  ];
  let responsiveCombinations=0;
  for(const companyCode of responsiveCompanies){
    const company=report.companies.find(item=>item.code===companyCode);
    assert.ok(company,"Missing responsive company fixture "+companyCode);
    const companyRequest={
      ...report.requests[0],
      companyCode:company.code,
      companyName:company.name,
      voucher:"DV-"+company.code+"-RESPONSIVE",
      title:company.code+" responsive approval detail"
    };
    const companyReport={
      ...report,
      companyCode:company.code,
      requests:[companyRequest],
      register:{...report.register,requests:[companyRequest]}
    };
    const companyDetailResult={
      ...detailResult,
      companyCode:company.code,
      detail:{...detailResult.detail,voucher:companyRequest.voucher,title:companyRequest.title},
      bankRelease:{...detailResult.bankRelease,requestId:companyRequest.requestId}
    };
    for(const viewport of responsiveViewports){
      await page.setViewportSize({width:viewport.width,height:viewport.height});
      await page.setContent('<!doctype html><html><head><meta charset="utf-8"></head><body><div id="app">'+
        renderFundTrackerNative({result:companyReport,view:"tracker",detailResult:companyDetailResult,selectedRequestId:companyRequest.requestId})+'</div></body></html>');
      await page.addStyleTag({content:styles});
      const detail=page.getByRole('dialog',{name:'Fund Request Details'});
      assert.equal(await detail.count(),1,company.code+" "+viewport.name+" detail is rendered");
      assert.ok((await detail.locator('.frt-detail-context').innerText()).includes(company.code),
        company.code+" "+viewport.name+" company context is visible");
      const geometry=await detail.evaluate(panel=>{
        const box=panel.getBoundingClientRect(),body=panel.querySelector('.frt-reference-detail-body');
        const head=panel.querySelector('.frt-reference-detail-head'),foot=panel.querySelector('.frt-reference-detail-footer');
        const before=[head.getBoundingClientRect().top,foot.getBoundingClientRect().bottom];
        body.scrollTop=body.scrollHeight;
        return {left:box.left,right:box.right,top:box.top,bottom:box.bottom,width:innerWidth,height:innerHeight,
          scrollable:body.scrollHeight>body.clientHeight,scrolled:body.scrollTop>0,
          fixed:before[0]===head.getBoundingClientRect().top&&before[1]===foot.getBoundingClientRect().bottom};
      });
      assert.ok(geometry.left>=-1&&geometry.top>=-1&&geometry.right<=geometry.width+1&&geometry.bottom<=geometry.height+1,
        company.code+" "+viewport.name+" detail fits viewport");
      assert.ok(geometry.scrollable&&geometry.scrolled&&geometry.fixed,
        company.code+" "+viewport.name+" detail scrolls independently with fixed header/footer");
      for(const label of ['Fund Request Information','Fund Release & Transfer','Activity Timeline','Add Comment'])
        assert.equal(await detail.getByRole('heading',{name:label,exact:true}).count(),1);
      assert.equal(await detail.locator('[data-frt-approval-stage]').getAttribute('data-frt-approval-stage'),'pending_gm_approval');
      assert.equal(await detail.getByRole('button',{name:'Approve for Release',exact:true}).isEnabled(),true);
      assert.equal(await detail.getByRole('button',{name:'Post Comment',exact:true}).isDisabled(),true);
      assert.equal(await detail.getByRole('button',{name:'Export Audit Trail',exact:true}).isDisabled(),true);
      assert.equal(await detail.locator('.frt-reference-lifecycle li').count(),5);
      assert.equal(await detail.locator('[data-frt-detail-section]').count(),4);
      assert.equal(await detail.locator('.frt-detail-grid').evaluate(grid=>getComputedStyle(grid).gridTemplateColumns.split(' ').length),viewport.width>1000?2:1);
      const releaseButton=detail.getByRole('button',{name:'Approve for Release',exact:true});
      const primaryMetrics = button => {
        const {width, height} = button.getBoundingClientRect();
        const {fontSize, fontWeight, paddingInline} = getComputedStyle(button);
        return {width, height, fontSize, fontWeight, paddingInline};
      };
      const releaseClass=await releaseButton.getAttribute("class");
      const releaseMetrics=await releaseButton.evaluate(primaryMetrics);
      const releaseWidth=releaseMetrics.width;
      const endorseResult={...companyDetailResult,detail:{...companyDetailResult.detail,
        status:'PENDING_APPROVAL',financeApproved:false,financeApprovedAt:null,gmApprovalRequired:true,
        workflow:[{code:'approve',label:'Finance approval',candidate:true}]}};
      await page.setContent('<!doctype html><html><head><meta charset="utf-8"></head><body><div id="app">'+
        renderFundTrackerNative({result:{...companyReport,role:"FINANCE_APPROVER"},view:"tracker",detailResult:endorseResult,selectedRequestId:companyRequest.requestId})+'</div></body></html>');
      await page.addStyleTag({content:styles});
      const endorseDetail=page.getByRole('dialog',{name:'Fund Request Details'});
      const endorseButton=endorseDetail.getByRole('button',{name:'Approve & Endorse to GM',exact:true});
      assert.equal(await endorseButton.isEnabled(),true);
      assert.equal(await endorseButton.getAttribute("class"),releaseClass);
      assert.equal(await endorseDetail.getByRole('button',{name:'Approve for Release',exact:true}).isDisabled(),true);
      assert.deepEqual(await endorseButton.evaluate(primaryMetrics),releaseMetrics,company.code+" "+viewport.name+" approval button style");

      const lowDetailResult={...companyDetailResult,detail:{...companyDetailResult.detail,gmApprovalRequired:false,workflow:[]},bankRelease:{...companyDetailResult.bankRelease,eligible:true}};
      await page.setContent('<!doctype html><html><head><meta charset="utf-8"></head><body><div id="app">'+
        renderFundTrackerNative({result:{...companyReport,role:"FINANCE_APPROVER"},view:"tracker",detailResult:lowDetailResult,selectedRequestId:companyRequest.requestId})+'</div></body></html>');
      await page.addStyleTag({content:styles});
      const lowDetail=page.getByRole('dialog',{name:'Fund Request Details'});
      assert.equal(await lowDetail.locator('[data-frt-approval-stage]').getAttribute('data-frt-approval-stage'),'approved_for_release');
      assert.equal(await lowDetail.getByLabel('GM Approval Notes').count(),0);
      assert.equal(await lowDetail.getByRole('button',{name:'Approve for Release',exact:true}).count(),0);
      assert.equal(await lowDetail.getByText('Release authorized by Finance. GM approval is not required.',{exact:true}).count(),1);
      const confirmButton=lowDetail.getByRole('button',{name:'Confirm Fund Transfer',exact:true});
      assert.equal(await confirmButton.isEnabled(),true);
      assert.equal(await confirmButton.getAttribute('class'),'primary frt-reference-primary');
      assert.equal(await lowDetail.getByLabel('Transfer Confirmation Details').count(),1);
      assert.equal(await lowDetail.getByLabel('Transfer Confirmation Details').getAttribute('placeholder'),"Enter transfer confirmation details.");
      const confirmGeometry=await confirmButton.evaluate(button=>{const rect=button.getBoundingClientRect();return {width:rect.width,left:rect.left,right:rect.right,viewport:innerWidth};});
      assert.ok(confirmGeometry.width>0&&confirmGeometry.left>=-1&&confirmGeometry.right<=confirmGeometry.viewport+1,company.code+" "+viewport.name+" transfer button fits viewport");
      assert.ok(Math.abs(confirmGeometry.width-releaseWidth)<=2,company.code+" "+viewport.name+" primary button widths match");
      responsiveCombinations++;
    }
  }
  assert.equal(responsiveCombinations,9,"All WAO/WASS/PSTI × desktop/tablet/mobile combinations are covered");
  console.log('Fund Tracker reference detail: all nine WAO/WASS/PSTI desktop, tablet and mobile combinations verified.');

  await page.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
      '<div id="app"><div class="aps-board-shell">' +
      renderFundTrackerNative({ result: report, view: "opex" }) +
      "</div></div></body></html>",
    { waitUntil: "domcontentloaded" },
  );
  await page.addStyleTag({ content: styles });
  assert.equal(await page.locator("#frt-intercompany-ledger").count(), 1);
  assert.equal(await page.locator('[data-action="frt-finance-ledger"]').count(), 1);
  assert.equal(
    await page.locator(".frt-opex-toolbar-actions button").innerText(),
    "Open Intercompany Ledger",
  );

  await page.emulateMedia({ reducedMotion: "reduce" });
  const reducedMotion = await page.locator(".frt-app-header").evaluate(
    (element) => getComputedStyle(element).transitionDuration,
  );
  assert.ok(reducedMotion.endsWith("s"));
  assert.ok(Number.parseFloat(reducedMotion) <= 0.00001, `Unexpected reduced-motion duration: ${reducedMotion}`);


  const archiveRequests = [
    {
      requestId: "33333333-3333-4333-8333-333333333333",
      title: "<Synthetic & archive>",
      voucher: "DV-WASS-202611-009",
      status: "DONE",
      liquidationStatus: "APPROVED",
      dateNeeded: "2026-11-13",
      archivedAt: "2026-12-11T01:00:00Z",
    },
    {
      requestId: "44444444-4444-4444-8444-444444444444",
      title: "Pending archive request",
      voucher: "DV-PSTI-202612-003",
      status: "PENDING_APPROVAL",
      liquidationStatus: "NOT_SUBMITTED",
      dateNeeded: "2026-12-20",
      archivedAt: "2026-12-11T02:00:00Z",
    },
    {
      requestId: "55555555-5555-4555-8555-555555555555",
      title: "Rejected archive request",
      voucher: "DV-WAO-202612-001",
      status: "REJECTED",
      liquidationStatus: "NOT_SUBMITTED",
      dateNeeded: "2026-12-21",
      archivedAt: "2026-12-11T03:00:00Z",
    },
  ];
  const archiveHtml = renderFRTArchive({
    requests: archiveRequests,
    companyCode: "WASS",
    canRestore: true,
  });
  assert.ok(styles.includes(".frt-archive-workspace"), "Archive presentation styles are in the ordered bundle");
  await page.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
      '<div id="app"><div class="aps-board-shell">' + archiveHtml + "</div></div>" +
      "</body></html>",
    { waitUntil: "domcontentloaded" },
  );
  await page.addStyleTag({ content: styles });
  const archive = page.locator(".frt-archive-workspace");
  assert.equal(await archive.count(), 1);
  assert.equal(await archive.getAttribute("aria-label"), "Archived Fund Tracker requests");
  assert.equal(await archive.locator("[data-frt-archive-row]").count(), 3);
  assert.equal(await archive.locator('[data-action="frt-archive-restore"]').count(), 3);
  assert.equal(await archive.getByRole("searchbox", { name: "Search archived requests" }).count(), 1);
  assert.equal(await archive.getByRole("combobox", { name: "Filter archived requests by status" }).count(), 1);
  assert.equal(
    await archive.locator("[data-frt-archive-row]").first().locator("td strong").innerText(),
    "<Synthetic & archive>",
    "Archive request titles are escaped and rendered as text",
  );
  assert.equal(await archive.locator("script").count(), 0, "Archive data cannot inject script elements");
  assert.equal(
    await archive.locator("[data-frt-archive-row]").nth(1).getAttribute("data-status"),
    "PENDING_APPROVAL",
  );
  assert.equal(
    await archive.getByRole("button", { name: "Restore DV-WASS-202611-009" }).count(),
    1,
  );

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 320, height: 640 },
  ]) {
    await page.setViewportSize(viewport);
    const geometry = await archive.evaluate((panel) => {
      const box = panel.getBoundingClientRect();
      const table = panel.querySelector(".frt-archive-table-scroll");
      return {
        left: box.left,
        right: box.right,
        width: innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        tableTabIndex: table?.tabIndex,
        tableClientWidth: table?.clientWidth || 0,
        tableScrollWidth: table?.scrollWidth || 0,
      };
    });
    assert.ok(
      geometry.left >= -1 && geometry.right <= geometry.width + 1,
      "Archive panel fits viewport " + viewport.width,
    );
    assert.ok(
      geometry.documentWidth <= geometry.width + 1,
      "Archive view has no document-level horizontal overflow at " + viewport.width,
    );
    assert.equal(geometry.tableTabIndex, 0, "Archive table remains keyboard-scrollable");
    assert.ok(geometry.tableScrollWidth >= geometry.tableClientWidth);
  }
  await page.locator("html").evaluate((element) =>
    element.setAttribute("data-aps-monday-theme", "dark"),
  );
  const archiveDark = await archive.evaluate((panel) => ({
    background: getComputedStyle(panel).backgroundColor,
    color: getComputedStyle(panel).color,
  }));
  assert.ok(archiveDark.background && archiveDark.color, "Archive remains styled in dark mode");

  const readOnlyArchive = renderFRTArchive({
    requests: archiveRequests,
    companyCode: "WASS",
    canRestore: false,
  });
  await page.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
      '<div id="app"><div class="aps-board-shell">' + readOnlyArchive + "</div></div>" +
      "</body></html>",
    { waitUntil: "domcontentloaded" },
  );
  await page.addStyleTag({ content: styles });
  assert.equal(await page.locator('[data-action="frt-archive-restore"]').count(), 0);
  assert.equal(await page.locator(".frt-archive-readonly").count(), 3);
  assert.equal(await page.locator(".frt-archive-workspace").getByText("View only").count(), 3);

  const emptyArchive = renderFRTArchive({ requests: [], companyCode: "WASS" });
  await page.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
      '<div id="app"><div class="aps-board-shell">' + emptyArchive + "</div></div>" +
      "</body></html>",
    { waitUntil: "domcontentloaded" },
  );
  await page.addStyleTag({ content: styles });
  assert.equal(
    await page.locator("[data-frt-archive-empty]").innerText(),
    "No archived requests were found for this company.",
  );

  const failedArchive = renderFRTArchive({
    requests: [],
    error: "Signed archive read unavailable",
    companyCode: "WASS",
  });
  await page.setContent(
    '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
      '<div id="app"><div class="aps-board-shell">' + failedArchive + "</div></div>" +
      "</body></html>",
    { waitUntil: "domcontentloaded" },
  );
  await page.addStyleTag({ content: styles });
  assert.equal(await page.getByRole("alert").innerText(), "Signed archive read unavailable");
  console.log("Fund Tracker Archive Storage: desktop, tablet, mobile, dark theme, read-only and empty/error states verified.");


  // Compare the actual production-built SolidJS island with the native renderer.
  const {projectFundTrackerRegistry}=await import("../frontend/apps/FundTracker/registry-model.js");
  // CP-FRT-SOLIDJS-01A.3: deadline-first alerts and SolidJS archive/company filters.
  {
    const alertReport={...report,agingStatus:"PASS",aging:{pending_total:5,awaiting_bank_execution:1,on_track:1,due_soon:1,overdue:2,completed:0},
      summary:{...report.summary,pending_liquidation_count:5}};
    const archive={busy:false,requests:[
      {requestId:"55555555-5555-4555-8555-000000000001",voucher:"DV-WAO-202612-009",title:"Duplicate entry",status:"PENDING_APPROVAL",liquidationStatus:"NOT_STARTED",dateNeeded:"2026-12-11",createdAt:"2026-12-10T01:00:00Z",archivedAt:"2026-12-12T01:00:00Z",companyCode:"WAO"},
      {requestId:"55555555-5555-4555-8555-000000000002",voucher:"DV-WASS-202612-013",title:"Wrong amount",status:"DONE",liquidationStatus:"APPROVED",dateNeeded:"2026-12-09",createdAt:"2026-12-08T01:00:00Z",archivedAt:"2026-12-11T01:00:00Z",companyCode:"WASS"}]};
    for(const [name,options] of [["active",{}],["archived",{archived:true,archive}],["archived-wao",{archived:true,registerCompany:"WAO",archive}]]){
      const model=projectFundTrackerRegistry({result:alertReport,...options});
      await page.setViewportSize({width:1440,height:1000});
      await page.setContent('<html><head><style>'+styles+'</style></head><body><div id="app"><div class="frt-native"><div class="frt-ref"><div id="solid"></div></div></div></div></body></html>');
      await page.evaluate(async ({solidSource,reactSource})=>{
        const importSource=async source=>{const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));try{return await import(url);}finally{URL.revokeObjectURL(url);}};
        const [solid,react]=await Promise.all([importSource(solidSource),importSource(reactSource)]);
        window.__mountSolidRegister=solid.mountFundTrackerHost;
        window.__loadReactDashboard=()=>Promise.resolve(react);
      },{solidSource:solidBundle,reactSource:reactDashboardBundle});
      await page.evaluate(({result,model})=>{window.__solidRegister=window.__mountSolidRegister(document.querySelector("#solid"),{result,model,busy:false,detailBusy:false,searchQuery:"",view:"tracker",
        auth:{isSignedIn:true,userId:"11111111-1111-4111-8111-111111111111"},api:{},userId:"11111111-1111-4111-8111-111111111111",workspaceId:"22222222-2222-4222-8222-222222222222",loadReactDashboard:window.__loadReactDashboard});},{result:alertReport,model});
      await page.locator("#solid [data-frt-solid-registry]").waitFor();
      const alert=page.locator("#solid .frt-alert-banner");
      assert.equal(await alert.count(),1);
      assert.match(await alert.innerText(),/2 overdue/);
      assert.ok(await page.evaluate(()=>{const a=document.querySelector("#solid .frt-alert-banner"),b=document.querySelector("#solid .frt-ref-hero");return !!a&&!!b&&!!(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING);}),"deadline alert precedes the overview");
      assert.ok(await page.evaluate(()=>{const a=document.querySelector("#solid .frt-ref-analytics"),b=document.querySelector("#solid [data-frt-solid-registry]");return !!a&&!!b&&!!(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING);}),"the register follows the charts");
      assert.equal(await page.locator('#solid button[data-frt-section="notifications"], #solid button[data-frt-section="archive"]').count(),2);
      assert.deepEqual(await page.locator("#solid #frt-register-company option").allTextContents(),["All companies","WASS","PSTI","WAO"]);
      if(name==="active"){
        assert.equal(await page.locator("#solid #frt-register-list").inputValue(),"active");
        assert.equal(await page.locator("#solid [data-frt-solid-table]").count(),1);
        assert.equal(await page.locator("#solid [data-frt-solid-archive]").count(),0);
        assert.equal(await page.locator("#solid [data-frt-solid-table] tbody tr").count(),3);
      }else{
        assert.equal(await page.locator("#solid #frt-register-list").inputValue(),"archived");
        assert.equal(await page.locator("#solid [data-frt-solid-table]").count(),0);
        assert.equal(await page.locator("#solid [data-frt-solid-archive]").count(),1);
        assert.equal(await page.locator("#solid [data-frt-register-archive]").count(),1);
        assert.equal(await page.locator("#solid [data-frt-archive-row]").count(),name==="archived"?2:1);
        assert.equal(await page.locator("#solid .frt-archive-table thead th").filter({hasText:"Company"}).count(),name==="archived"?1:0);
        const restoreCompanies=await page.locator('#solid [data-action="frt-archive-restore"]').evaluateAll(buttons=>buttons.map(button=>button.getAttribute("data-company-code")));
        assert.deepEqual(restoreCompanies,name==="archived"?["WAO","WASS"]:["WAO"]);
      }
      if(process.env.FRT43_SHOT_DIR)await page.screenshot({path:process.env.FRT43_SHOT_DIR+"/frt-solid-"+name+".png",fullPage:true});
      await page.evaluate(()=>{window.__solidRegister.dispose();delete window.__mountSolidRegister;});
    }
    console.log("Fund Tracker React register in the Solid host: deadline alerts, active/archive views and company filters verified.");
  }

  const stageCases=[
    ["pending_finance_approval","PENDING_APPROVAL","Pending Finance Approval"],
    ["pending_gm_approval","IN_PROGRESS","Pending GM Approval"],
    ["approved_for_release","IN_PROGRESS","Approved for Release"],
    ["released","DONE","Released"],
    [undefined,"DONE","Done"],
    ["unknown","DONE","Approval stage unavailable"],
  ];
  const stageRows=stageCases.map(([approvalStage,status],i)=>({
    ...report.register.requests[i%3],requestId:"44444444-4444-4444-8444-"+String(i).padStart(12,"0"),
    title:"Stage fixture "+i,status,...(approvalStage===undefined?{}:{approvalStage}),
  }));
  const stageReport={...report,requests:stageRows.filter(row=>row.companyCode==="WASS"),
    register:{...report.register,requests:stageRows}};
  for(const filter of ["all",...stageCases.slice(0,4).map(row=>row[0]),"unknown"]){
    const model=projectFundTrackerRegistry({result:stageReport,statusFilter:filter});
    const expected=stageCases.filter(([stage])=>filter==="all"||stage===filter).map(row=>row[2]);
    await page.setContent('<div id="native">'+renderFundTrackerNative({result:stageReport,statusFilter:filter,view:"tracker"})+'</div><div id="solid"></div>');
    await page.evaluate(async ({solidSource,reactSource})=>{
      const importSource=async source=>{const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));try{return await import(url);}finally{URL.revokeObjectURL(url);}};
      const [solid,react]=await Promise.all([importSource(solidSource),importSource(reactSource)]);
      window.__mountStageRegistry=solid.mountFundTrackerHost;
      window.__loadReactDashboard=()=>Promise.resolve(react);
    },{solidSource:solidBundle,reactSource:reactDashboardBundle});
    await page.waitForFunction(()=>typeof window.__mountStageRegistry==="function");
    await page.evaluate(({result,model})=>{
      window.__stageMount=window.__mountStageRegistry(document.querySelector("#solid"),{
        result,model,busy:false,detailBusy:false,searchQuery:"",loadReactDashboard:window.__loadReactDashboard,
        auth:{isSignedIn:true,userId:"11111111-1111-4111-8111-111111111111"},
        api:{},userId:"11111111-1111-4111-8111-111111111111",workspaceId:"22222222-2222-4222-8222-222222222222"
      });
    },{result:stageReport,model});
    const native=page.locator("#native .frt-ref-table"),solid=page.locator("#solid [data-frt-solid-table]");
    await solid.waitFor();
    assert.deepEqual(await native.locator(".frt-ref-status").allTextContents(),expected);
    assert.deepEqual(await solid.locator(".frt-ref-status").allTextContents(),expected);
    assert.deepEqual(await native.locator(".frt-ref-status").evaluateAll(nodes=>nodes.map(node=>node.className)),
      await solid.locator(".frt-ref-status").evaluateAll(nodes=>nodes.map(node=>node.className)));
    assert.deepEqual(await native.locator("tbody tr").evaluateAll(rows=>rows.map(row=>row.dataset.frtOriginCompany)),model.shown.map(row=>row.companyCode));
    assert.deepEqual(await solid.locator("tbody tr").evaluateAll(rows=>rows.map(row=>row.dataset.frtOriginCompany)),model.shown.map(row=>row.companyCode));
    for(const root of ["#native","#solid"]){
      const select=page.locator(root+' select[name="status"]');
      assert.equal(await select.inputValue(),filter);
      if(filter!=="all")assert.equal(await select.locator("option:checked").textContent(),expected[0]);
    }
    await page.evaluate(()=>{window.__stageMount.dispose();delete window.__mountStageRegistry;});
  }
  console.log("Fund Tracker native/React approval registry parity: all stages, legacy, unknown and company scope verified.");


  // CP-FRT-LIQUIDATION-OUTSTANDING-01: use the actual shared host's overdue
  // selection with the new signed bit in all three existing renderers.
  {
    const {projectFRTControls}=await import("../frontend/frt-request-controls.js");
    const {needsDeadline}=await import("../frontend/apps/FundTracker/registry-model.js");
    const past="2026-12-20T00:00:00Z",future="2026-12-22T00:00:00Z",now=Date.parse("2026-12-21T00:00:00Z");
    const cases=[
      ["Partial approved","DONE","released","APPROVED",true,past,true],
      ["Settled approved","DONE","released","APPROVED",false,past,false],
      ["Unsubmitted","DONE","released","NOT_SUBMITTED",true,past,true],
      ["Future deadline","DONE","released","NOT_SUBMITTED",true,future,false],
      ["No execution","IN_PROGRESS","approved_for_release","NOT_SUBMITTED",true,null,false],
      ["Closed partial legacy","CLOSED","closed","APPROVED",true,past,true],
      ["Closed settled","CLOSED","closed","APPROVED",false,past,false],
      ["Rejected legacy","REJECTED","rejected","NOT_SUBMITTED",false,past,false],
      ["Settled awaiting review","DONE","released","SUBMITTED",false,past,false]
    ];
    const outstandingRows=cases.map(([title,status,approvalStage,liquidationStatus,outstanding,deadlineAt],i)=>({
      ...report.register.requests[0],requestId:"77777777-7777-4777-8777-"+String(i).padStart(12,"0"),
      title,status,approvalStage,liquidationStatus,
      ...projectFRTControls({amount:"100.00",requestor_name:"Disposable Requestor",on_behalf_of:null,
        is_own:false,attachment_count:0,delete_block:"FUNDS_RELEASED",can_archive:true,
        deadline_at:deadlineAt,liquidation_outstanding:outstanding})
    }));
    const outstandingReport={...report,requests:outstandingRows,register:{...report.register,requests:outstandingRows}};
    const start=appSource.indexOf("function fundTrackerOverdueIds("),end=appSource.indexOf("function loadFundTrackerDeadlinesIfNeeded(",start);
    assert.ok(start>=0&&end>start);
    const overdueIds=new Function("state","needsDeadline","frtHasRegister","frtDeadlines","frtDeadlineScope","now",
      appSource.slice(start,end)+"\nreturn fundTrackerOverdueIds(now);")(
        {frtFinance:outstandingReport},needsDeadline,()=>true,new Map(),()=>"",now);
    assert.deepEqual(overdueIds,cases.flatMap((entry,i)=>entry[6]?[outstandingRows[i].requestId]:[]));
    const model=projectFundTrackerRegistry({result:outstandingReport,overdueIds});
    for(const width of [1440,390])for(const theme of ["light","dark"]){
      await page.setViewportSize({width,height:900});
      await page.setContent('<html data-aps-monday-theme="'+theme+'"><head><style>'+styles+'</style></head><body><div id="native">'+
        renderFundTrackerNative({result:outstandingReport,view:"tracker",overdueIds})+
        '</div><div class="frt-native frt-ref" id="react"></div><div class="frt-native frt-ref" id="solid"></div></body></html>');
      await page.evaluate(async ({solidSource,reactSource,result,model})=>{
        const importSource=async source=>{const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));try{return await import(url);}finally{URL.revokeObjectURL(url);}};
        const [solid,react]=await Promise.all([importSource(solidSource),importSource(reactSource)]);
        const props={result,model,busy:false,detailBusy:false,searchQuery:"",view:"tracker",
          auth:{isSignedIn:true,userId:"11111111-1111-4111-8111-111111111111"},api:{},
          userId:"11111111-1111-4111-8111-111111111111",workspaceId:"22222222-2222-4222-8222-222222222222"};
        window.__outstandingReact=solid.mountFundTrackerHost(document.querySelector("#react"),{...props,loadReactDashboard:()=>Promise.resolve(react)});
        window.__outstandingSolid=solid.mountFundTrackerHost(document.querySelector("#solid"),{...props,loadReactDashboard:()=>Promise.reject(Error("Disposable React fallback check"))});
      },{solidSource:solidBundle,reactSource:reactDashboardBundle,result:outstandingReport,model});
      await page.locator("#react [data-frt-react-registry]").waitFor();
      await page.locator("#solid [data-frt-solid-registry]:not([data-frt-react-registry])").waitFor();
      for(const renderer of ["native","react","solid"]){
        const rows=page.locator("#"+renderer+' tr:has(button[data-action="frt-finance-detail"])');
        assert.equal(await rows.count(),9);
        const observed=await rows.evaluateAll(items=>items.map(r=>({
          title:r.querySelector('[data-action="frt-finance-detail"]').textContent.trim(),
          overdue:r.classList.contains("is-overdue"),mark:!!r.querySelector(".frt-ref-overdue")
        })));
        for(const row of observed){
          const expected=cases.find(entry=>entry[0]===row.title);
          assert.ok(expected);
          assert.equal(row.overdue,expected[6],row.title+" "+renderer+" "+width+" "+theme);
          assert.equal(row.mark,row.overdue);
        }
        assert.equal(observed.filter(row=>row.overdue).length,3);
      }
      await page.evaluate(()=>{window.__outstandingReact.dispose();window.__outstandingSolid.dispose();});
    }
    console.log("Fund Tracker outstanding registry: 12 renderer/viewport/theme checks, exact 3 overdue marks, no settled false positives.");
  }

  // Use the production bundle to exercise the actual SolidJS approval controls.
  await page.setContent('<div id="approval"></div>');
  await page.evaluate(async source=>{
    const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
    try{window.__approvalModule=await import(url);}finally{URL.revokeObjectURL(url);}
    window.__approvalActions=[];
    document.querySelector("#approval").addEventListener("click",event=>{
      const button=event.target.closest("button[data-action]");
      if(!button||button.disabled)return;
      const card=button.closest("[data-frt-approval-card], [data-frt-gm-card]");
      window.__approvalActions.push({action:button.dataset.action,code:button.dataset.frtAction||null,
        requestId:button.dataset.requestId,remarks:card?.querySelector("[data-frt-approval-remarks]")?.value||"",
        confirmationDetails:document.querySelector("#approval #frt-transfer-details")?.value||""});
    });
  },solidBundle);
  const approvalProps={requestId,financeEligible:true,gmEligible:false,bankEligible:false,bankInfo:"No recorded bank execution"};
  await page.evaluate(props=>{window.__approvalMount=window.__approvalModule.mountFundTrackerApprovalCards(document.querySelector("#approval"),props);},approvalProps);
  const approval=page.locator("#approval");
  await approval.getByRole("heading",{name:"Finance Approval Required"}).waitFor();
  await approval.getByLabel("Approval Notes",{exact:true}).fill("Finance reviewed");
  assert.equal(await approval.getByLabel("Approval Notes",{exact:true}).getAttribute("maxlength"),"500");
  assert.equal(await approval.getByRole("button",{name:"Approve for Release",exact:true}).isDisabled(),true);
  await approval.getByRole("button",{name:"Approve & Endorse to GM"}).click();
  assert.deepEqual(await page.evaluate(()=>window.__approvalActions),[{action:"frt-finance-action",code:"approve",requestId,remarks:"Finance reviewed",confirmationDetails:""}]);
  await page.evaluate(props=>window.__approvalMount.update(props),approvalProps);
  assert.equal(await approval.getByLabel("Approval Notes",{exact:true}).inputValue(),"Finance reviewed");
  await page.evaluate(props=>window.__approvalMount.update(props),{...approvalProps,financeEligible:false,gmEligible:true});
  assert.equal(await approval.getByRole("heading",{name:"Finance Approval Required"}).count(),0);
  await approval.getByLabel("GM Approval Notes").fill("GM reviewed");
  assert.equal(await approval.getByLabel("Transfer Confirmation Details").count(),0);
  assert.equal(await approval.getByLabel("GM Approval Notes").getAttribute("maxlength"),"500");
  await approval.getByRole("button",{name:"Approve for Release",exact:true}).click();
  assert.deepEqual((await page.evaluate(()=>window.__approvalActions)).at(-1),{action:"frt-finance-action",code:"transfer",requestId,remarks:"GM reviewed",confirmationDetails:""});
  await page.evaluate(props=>window.__approvalMount.update(props),{...approvalProps,financeEligible:false,gmEligible:false,bankEligible:true});
  const confirmationDetails="Completed";
  assert.equal(await approval.getByLabel("Transfer Confirmation Details").count(),1);
  assert.equal(await approval.getByLabel("Transfer Confirmation Details").getAttribute("placeholder"),"Enter transfer confirmation details.");
  await approval.getByLabel("Transfer Confirmation Details").fill(confirmationDetails);
  const confirmTransfer=approval.getByRole("button",{name:"Confirm Fund Transfer"});
  const approveRelease=approval.getByRole("button",{name:"Approve for Release",exact:true});
  assert.equal(await confirmTransfer.getAttribute("class"),await approveRelease.getAttribute("class"));
  assert.equal(await confirmTransfer.isEnabled(),true);
  await confirmTransfer.click();
  assert.deepEqual((await page.evaluate(()=>window.__approvalActions)).at(-1),{action:"frt-bank-record",code:null,requestId,remarks:"",confirmationDetails});
  await page.evaluate(props=>window.__approvalMount.update(props),{...approvalProps,financeEligible:false,gmEligible:false,bankInfo:"Recorded evidence"});
  assert.equal(await approval.getByRole("button",{name:"Confirm Fund Transfer"}).count(),0);
  assert.equal(await approval.getByText("Recorded evidence",{exact:true}).count(),1);
  await page.evaluate(props=>window.__approvalMount.update(props),{...approvalProps,gmApprovalRequired:false,financeEligible:true});
  assert.equal(await approval.getByLabel("GM Approval Notes").count(),0);
  assert.equal(await approval.getByRole("button",{name:"Approve for Release",exact:true}).count(),0);
  assert.equal(await approval.getByRole("button",{name:"Approve Fund Request",exact:true}).isEnabled(),true);
  assert.equal(await approval.getByText("GM approval is not required for this request.",{exact:true}).count(),1);
  assert.equal(await approval.getByRole("button",{name:"Confirm Fund Transfer"}).count(),0);
  await page.evaluate(props=>window.__approvalMount.update(props),{...approvalProps,gmApprovalRequired:false,financeEligible:false,bankEligible:true,financeReleaseNote:"Release authorized by Finance. GM approval is not required."});
  assert.equal(await approval.getByLabel("GM Approval Notes").count(),0);
  assert.equal(await approval.getByRole("button",{name:"Approve for Release",exact:true}).count(),0);
  assert.equal(await approval.getByText("Release authorized by Finance. GM approval is not required.",{exact:true}).count(),1);
  const lowTransfer=approval.getByRole("button",{name:"Confirm Fund Transfer"});
  assert.equal(await lowTransfer.isEnabled(),true);
  assert.match(await lowTransfer.getAttribute("class"),/frt-reference-primary/);
  await approval.getByLabel("Transfer Confirmation Details").fill(confirmationDetails);
  await lowTransfer.click();
  assert.deepEqual((await page.evaluate(()=>window.__approvalActions)).at(-1),{action:"frt-bank-record",code:null,requestId,remarks:"",confirmationDetails});
  await page.evaluate(()=>window.__approvalMount.dispose());
  console.log("Fund Tracker SolidJS approval cards: delegated payloads, limits, stage updates, Finance-only release and draft retention verified.");

  console.log("Fund Tracker native Chromium acceptance: PASS");
} finally {
  await browser.close();
}
