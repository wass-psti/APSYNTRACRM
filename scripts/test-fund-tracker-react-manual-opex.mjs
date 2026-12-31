import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { unzipSync, strFromU8 } from "fflate";

const root = process.cwd();
const assets = new Map([
  [
    "/frontend/fund-tracker-solid-host.js",
    "frontend/fund-tracker-solid-host.js",
  ],
  [
    "/frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.js",
    "frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.js",
  ],
  [
    "/frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.css",
    "frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.css",
  ],
  [
    "/frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js",
    "frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js",
  ],
  ["/frontend/fund-tracker-fonts.css", "frontend/fund-tracker-fonts.css"],
  ["/frontend/vendor/frt-pdf-engine.js", "frontend/vendor/frt-pdf-engine.js"],
  ["/frontend/apsyntra-styles.bundle.css", "frontend/apsyntra-styles.bundle.css"],
  ["/pdfjs/pdf.mjs", "node_modules/pdfjs-dist/build/pdf.mjs"],
  ["/pdfjs/pdf.worker.mjs", "node_modules/pdfjs-dist/build/pdf.worker.mjs"],
]);
const server = createServer((request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  if (assets.has(path)) {
    const file = readFileSync(resolve(root, assets.get(path)));
    response.writeHead(200, {
      "content-type": path.endsWith(".css")
        ? "text/css; charset=utf-8"
        : "text/javascript; charset=utf-8",
    });
    response.end(file);
    return;
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(
    "<!doctype html><html><head><meta charset=utf-8><meta name=viewport content=\"width=device-width, initial-scale=1\"></head><body><main id=root>native fallback</main></body></html>",
  );
});
await new Promise((resolveListen) =>
  server.listen(0, "127.0.0.1", resolveListen),
);

let browser;
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_BIN
      ? { executablePath: process.env.CHROME_BIN }
      : {}),
  });
  const address = server.address();

  const manualPage = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  manualPage.on("pageerror", (error) => errors.push(error.message));
  await manualPage.goto("http://127.0.0.1:" + address.port);
  const manual = await manualPage.evaluate(async () => {
    const bridge =
      await import("/frontend/fund-tracker-solid-host.js?v=manual");
    const root = document.querySelector("#root");
    const auth = { isSignedIn: true, userId: "manual-user" };
    if (!(await bridge.prepareFundTrackerRegistrySolid())) {
      throw new Error("Manual host preparation failed");
    }
    if (
      !bridge.mountFundTrackerRegistrySolid({
        container: root,
        result: {
          status: "PASS",
          companyCode: "WASS",
          role: "GENERAL_MANAGER",
        },
        model: {},
        auth,
        api: {},
        userId: auth.userId,
        workspaceId: "manual-workspace",
        view: "manual",
      })
    ) {
      throw new Error("Manual host mount failed");
    }
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (root.querySelector('[data-frt-react-manual="true"]')) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const manualRoot = root.querySelector('[data-frt-react-manual="true"]');
    if (!manualRoot) throw new Error("React manual did not render");
    const output = {
      company: manualRoot.getAttribute("data-company-code") === "WASS",
      roles:
        manualRoot.querySelectorAll(".frt-manual-roles article").length === 4,
      steps: manualRoot.querySelectorAll(".frt-manual-steps > li").length === 4,
      statuses:
        manualRoot.querySelectorAll(".frt-manual-statuses > p").length === 5,
      workflow: manualRoot.textContent.includes("Approval & Transfer Workflow"),
      liquidation: manualRoot.textContent.includes("Liquidation Submission"),
      opex: manualRoot.textContent.includes("OPEX Analytics Dashboard"),
      mobileNoOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
    };
    bridge.disposeFundTrackerRegistrySolid();
    return output;
  });
  await manualPage.close();

  const opexPage = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  opexPage.on("pageerror", (error) => errors.push(error.message));
  await opexPage.goto("http://127.0.0.1:" + address.port);
  const opex = await opexPage.evaluate(async () => {
    const bridge = await import("/frontend/fund-tracker-solid-host.js?v=opex");
    const root = document.querySelector("#root");
    const auth = { isSignedIn: true, userId: "opex-user" };
    const result = {
      status: "PASS",
      role: "FINANCE_MANAGER",
      companyCode: "WASS",
      summary: { pending_liquidation_count: 2 },
      analytics: {
        requestedTotal: "100000.00",
        spentTotal: "75000.00",
        topCategories: [
          { category: "Fuel", requestedAmount: "40000.00" },
          { category: "Supplies", requestedAmount: "30000.00" },
        ],
        monthlyTrend: [
          {
            month: "2026-10",
            requestedAmount: "40000.00",
            spentAmount: "30000.00",
          },
          {
            month: "2026-11",
            requestedAmount: "60000.00",
            spentAmount: "45000.00",
          },
        ],
      },
      opex: {
        from: "2026-12-01",
        to: "2026-12-19",
        departments: [
          {
            department: "Operations",
            count: 2,
            requestedAmount: "100000.00",
            spentAmount: "75000.00",
          },
        ],
      },
      agingStatus: "PASS",
      aging: {
        awaiting_bank_execution: 0,
        on_track: 0,
        due_soon: 1,
        overdue: 1,
        completed: 0,
        pending_total: 2,
      },
      icStatus: "PASS",
      icSnapshot: {
        asOfDate: "2026-12-19",
        disclosure: "Synthetic intercompany ledger acceptance fixture.",
        summary: {
          totalReceivables: "100.00",
          totalPayables: "40.00",
          netIntercompanyPosition: "60.00",
          activeLoanCount: 1,
          activeLoanBalance: "50.00",
          overdueCount: 1,
          highExposurePairCount: 0,
          exposureThreshold: "100000.00",
        },
        companies: [{ code: "WAO" }, { code: "WASS" }],
        entities: [
          {
            companyCode: "WAO",
            receivables: "100.00",
            payables: "40.00",
            netPosition: "60.00",
          },
        ],
        receivablesMatrix: [
          {
            rowCompanyCode: "WAO",
            columnCompanyCode: "WASS",
            amount: "100.00",
          },
        ],
        payablesMatrix: [
          { rowCompanyCode: "WASS", columnCompanyCode: "WAO", amount: "40.00" },
        ],
        loans: [
          {
            id: "loan-1",
            lenderCode: "WAO",
            borrowerCode: "WASS",
            originalAmount: "100.00",
            outstandingBalance: "50.00",
            issueDate: "2026-11-01",
            daysOutstanding: 48,
            maturityDate: "2026-12-01",
            riskStatus: "OVERDUE",
          },
        ],
        obligations: [
          {
            id: "obligation-1",
            reference: "IC-2026-001",
            kind: "ADVANCE",
            creditorCode: "WAO",
            debtorCode: "WASS",
            principalAmount: "100.00",
            settledAmount: "60.00",
            outstandingAmount: "40.00",
            dueOn: "2026-12-01",
            riskStatus: "OVERDUE",
          },
        ],
      },
    };
    if (!(await bridge.prepareFundTrackerRegistrySolid())) {
      throw new Error("OPEX host preparation failed");
    }
    const mount = (nextResult) =>
      bridge.mountFundTrackerRegistrySolid({
        container: root,
        result: nextResult,
        model: {},
        auth,
        api: {},
        userId: auth.userId,
        workspaceId: "opex-workspace",
        view: "opex",
      });
    if (!mount(result)) throw new Error("OPEX host mount failed");
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (root.querySelector('[data-frt-react-opex="true"]')) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const opexRoot = root.querySelector('[data-frt-react-opex="true"]');
    if (!opexRoot) throw new Error("React OPEX view did not render");
    const initialText = opexRoot.textContent || "";
    const initial = {
      fourMetricCards:
        opexRoot.querySelectorAll(".frt-opex-cards article").length === 4,
      netPosition: initialText.includes("Net position"),
      requestedTrend: initialText.includes("Requested vs. Actual Trend"),
      categoryBreakdown: initialText.includes("Category Breakdown"),
      departmentMatrix: initialText.includes("Department Performance Matrix"),
      burnRate: initialText.includes("Burn Rate Analysis"),
      aging: initialText.includes("Liquidation aging"),
      intercompany: initialText.includes("Risk-Aware IC Matrix"),
      receivablesMatrix: initialText.includes("Receivables Matrix"),
      payablesMatrix: initialText.includes("Payables Matrix"),
      loan: initialText.includes("Active Intercompany Loans"),
      obligation: initialText.includes("IC-2026-001"),
      settlementAction: !!opexRoot.querySelector(
        '[data-action="frt-ic-settle"]',
      ),
      newEntryAction: !!opexRoot.querySelector(
        '[data-action="frt-ic-new-obligation"]',
      ),
      dateRange: !!opexRoot.querySelector('[data-action="frt-opex-range"]'),
    };
    const rangeButton = Array.from(
      opexRoot.querySelectorAll('[data-action="frt-opex-range"]'),
    ).find((button) => button.textContent.includes("Quarter"));
    const rangeCheck = !!rangeButton && !!rangeButton.getAttribute("data-from");

    const unavailable = {
      ...result,
      icSnapshot: null,
      icStatus: "UNAVAILABLE",
    };
    if (!mount(unavailable)) throw new Error("OPEX unavailable update failed");
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (root.textContent.includes("Intercompany ledger unavailable")) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const unavailableCheck =
      root.textContent.includes("Intercompany ledger unavailable") &&
      !!root.querySelector('[data-action="frt-ic-retry-read"]');
    bridge.disposeFundTrackerRegistrySolid();
    return { initial, rangeCheck, unavailableCheck };
  });
  await opexPage.close();
  // Disposable signed-contract projection: coherent exact amounts and filed
  // period. The exporter must use this mounted scope, never issue another RPC.
  const exportFixture = {
    status:"PASS",role:"FINANCE_MANAGER",companyCode:"WASS",
    summary:{pending_liquidation_count:2},
    analyticsStatus:"PASS",
    analytics:{companyCode:"WASS",requestedTotal:"100000.01",spentTotal:"75000.00",
      topCategories:[{category:"Fuel & Supplies",requestedAmount:"100000.01"}],
      monthlyTrend:[{month:"2026-10",requestedAmount:"40000.00",spentAmount:"30000.00"},{month:"2026-11",requestedAmount:"60000.01",spentAmount:"45000.00"}]},
    opex:{from:"2026-10-01",to:"2026-11-30",requestCount:2,
      departments:[{department:"Operations",count:2,requestedAmount:"100000.01",spentAmount:"75000.00"}]},
    agingStatus:"PASS",aging:{awaiting_bank_execution:0,on_track:0,due_soon:1,overdue:1,completed:0,pending_total:2},
    icStatus:"UNAVAILABLE",icSnapshot:null
  };
  let exportLayouts=0;
  const reportPage=async(width,theme)=>{
    const page=await browser.newPage({viewport:{width,height:844},colorScheme:theme,isMobile:width===390,hasTouch:width===390,acceptDownloads:true});
    page.on("pageerror",error=>errors.push(error.message));
    await page.goto("http://127.0.0.1:"+address.port);
    await page.evaluate(async ({result,theme})=>{
      document.documentElement.dataset.apsMondayTheme=theme;
      const shell=document.querySelector("#root");shell.id="app";const workspace=document.createElement("div");workspace.className="frt-native";const root=document.createElement("div");root.className="frt-ref";workspace.append(root);shell.replaceChildren(workspace);
      for(const href of ["/frontend/apsyntra-styles.bundle.css","/frontend/apps/FundTracker/ui/generated/fund-tracker-solid-host.css"]){
        await new Promise((resolve,reject)=>{const link=document.createElement("link");link.rel="stylesheet";link.href=href;link.onload=resolve;link.onerror=reject;document.head.append(link);});
      }
      const module=await import("/frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js");
      const host=module.mountFundTrackerReactOpex(root,{result});
      window.updateOpex=next=>host.update({result:next});
    },{result:exportFixture,theme});
    await page.locator('[data-frt-react-opex="true"]').waitFor();
    const cssViewport=await page.evaluate(()=>({innerWidth,clientWidth:document.documentElement.clientWidth}));
    assert.deepEqual(cssViewport,{innerWidth:width,clientWidth:width},"Report test must exercise the intended CSS viewport");
    return page;
  };
  const activate=(locator,width)=>width===390?locator.tap():locator.click();
  const menuFor=page=>page.getByRole("button",{name:"Export OPEX report",exact:true});
  const openMenu=async(page,width)=>{
    await activate(page.locator('summary[aria-label="Export OPEX report"]'),width);
    await page.locator('[data-frt-report-format="csv"]').waitFor({state:"visible"});
    const bounds=await page.locator('[data-frt-report-format="csv"]').evaluate(el=>{const box=el.parentElement.getBoundingClientRect();return {left:box.left,right:box.right,width:box.width};});
    assert.ok(bounds.left>=-1&&bounds.right<=width+1&&bounds.width>0,"Report menu overflow "+JSON.stringify(bounds));
  };
  for(const [width,theme] of [[1440,"light"],[1440,"dark"],[390,"light"],[390,"dark"]]){
    const page=await reportPage(width,theme);
    let signedReads=0;
    page.on("request",request=>{if(["/rest/v1/","/auth/v1/","/storage/v1/"].some(prefix=>new URL(request.url()).pathname.startsWith(prefix)))signedReads++;});
    await openMenu(page,width);
    await page.locator('summary[aria-label="Export OPEX report"]').press("Escape");
    assert.equal(await page.locator('[data-frt-report-format="csv"]').isVisible(),false);
    for(const format of ["csv","xlsx","pdf"]){
      await openMenu(page,width);
      const [download]=await Promise.all([page.waitForEvent("download"),activate(page.locator('[data-frt-report-format="'+format+'"]'),width)]);
      assert.match(download.suggestedFilename(),new RegExp("^opex-report-WASS-[0-9]{4}-[0-9]{2}-[0-9]{2}[.]"+format+"$"));
      const bytes=readFileSync(await download.path());
      assert.ok(bytes.length>100);
      let reportText="";
      if(format==="csv"){
        reportText=bytes.toString("utf8");
        assert.ok(reportText.includes("Requested (PHP)"));
      } else if(format==="xlsx"){
        const archive=unzipSync(bytes);
        assert.ok(archive["[Content_Types].xml"]&&archive["xl/workbook.xml"]&&archive["xl/worksheets/sheet1.xml"]);
        reportText=strFromU8(archive["xl/worksheets/sheet1.xml"]);
        assert.ok(!reportText.includes("<f>"),"XLSX contains a formula cell");
      } else {
        assert.equal(bytes.subarray(0,5).toString(),"%PDF-");
        reportText=await page.evaluate(async data=>{
          const pdfjs=await import("/pdfjs/pdf.mjs");
          const worker=new Worker("/pdfjs/pdf.worker.mjs",{type:"module"});
          const bridge=pdfjs.PDFWorker.create({port:worker});
          const task=pdfjs.getDocument({data:new Uint8Array(data),worker:bridge,disableFontFace:true,useSystemFonts:false,useWasm:false});
          try{
            const doc=await task.promise,lines=[];
            for(let number=1;number<=doc.numPages;number++){const page=await doc.getPage(number);const content=await page.getTextContent();lines.push(content.items.map(item=>item.str||"").join(" "));}
            return lines.join(" ");
          }finally{await task.destroy();bridge.destroy();worker.terminate();}
        },Array.from(bytes));
        assert.match(reportText,/OPEX Analytics Report/);
      }
      for(const expected of ["WASS","2026-10","2026-11","100000.01","75000.00","25000.01","Operations"]){
        assert.ok(reportText.includes(expected),format+" is missing "+expected);
      }
      assert.ok(!reportText.includes("2026-12-01"),"Report scope leaked an unrelated month");
      await page.getByText("OPEX report downloaded.",{exact:true}).waitFor();
    }
    assert.equal(signedReads,0);
    await page.evaluate(result=>window.updateOpex({...result,analytics:null,analyticsStatus:"UNAVAILABLE"}),exportFixture);
    await menuFor(page).waitFor();
    assert.equal(await menuFor(page).isEnabled(),false);
    assert.equal(await page.locator('[data-frt-react-opex="true"]').evaluate(root=>root.scrollWidth<=innerWidth+1),true);
    exportLayouts++;
    await page.close();
  }


  // A PDF engine failure must be reported, and an old async report must never
  // download after the selected signed company/range is replaced.
  const stalePage=await reportPage(1440,"light");
  let releaseEngine, engineRequested;
  const engineStarted=new Promise(resolve=>engineRequested=resolve);
  const waitEngine=new Promise(resolve=>releaseEngine=resolve);
  let staleDownloads=0;
  stalePage.on("download",()=>staleDownloads++);
  await stalePage.route("**/frontend/vendor/frt-pdf-engine.js",async route=>{engineRequested();await waitEngine;await route.continue();});
  await openMenu(stalePage,1440);
  await stalePage.locator('[data-frt-report-format="pdf"]').click();
  await Promise.race([engineStarted,new Promise((_,reject)=>setTimeout(()=>reject(Error("Lazy PDF engine was not requested")),20000))]);
  await stalePage.evaluate(result=>window.updateOpex({...result,companyCode:"PSTI",analytics:{...result.analytics,companyCode:"PSTI"}}),exportFixture);
  releaseEngine();
  await stalePage.getByText("Report scope changed. Export the current report again.",{exact:true}).waitFor();
  assert.equal(staleDownloads,0);
  await stalePage.close();
  const failedPage=await reportPage(390,"dark");
  let failedDownloads=0;
  failedPage.on("download",()=>failedDownloads++);
  await failedPage.route("**/frontend/vendor/frt-pdf-engine.js",route=>route.fulfill({status:503,body:"Unavailable"}));
  await openMenu(failedPage,390);
  await failedPage.locator('[data-frt-report-format="pdf"]').tap();
  await failedPage.getByText("OPEX report could not be exported. Please try again.",{exact:true}).waitFor();
  assert.equal(failedDownloads,0);
  await failedPage.close();

  for (const [group, checks] of Object.entries({ manual, ...opex })) {
    if (typeof checks !== "object" || checks === null) {
      assert.equal(checks, true, group);
      continue;
    }
    for (const [name, passed] of Object.entries(checks)) {
      assert.equal(passed, true, group + "." + name);
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "FUND_TRACKER_REACT_MANUAL_OPEX_PASS " +
      JSON.stringify({
        checks: 25,
        reportExportLayouts: exportLayouts,
        views: ["manual", "opex"],
        responsiveManualViewport: "390x844",
        intercompanyStates: ["available", "unavailable"],
      }),
  );
} finally {
  await browser?.close();
  await new Promise((resolveClose) => server.close(resolveClose));
}
