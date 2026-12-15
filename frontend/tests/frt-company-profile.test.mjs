import test from "node:test";
import assert from "node:assert/strict";
import {
  projectFRTCompanyProfile,
  loadFRTCompanyProfile,
  saveFRTCompanyProfile,
  uploadFRTCompanyLogo,
  saveFRTCompanyProfileWithLogo,
  loadFRTCompanyLogoDataUrl,
  renderFRTCompanyProfileEditor,
  renderFRTCompanyManagementTabs,
  hydrateFRTCompanyProfileForm,
  hasUnsavedFRTCompanyProfileChanges,
  switchFRTCompanyProfile,
} from "../frt-company-profile.js";
import { projectFRTVoucherSnapshot } from "../frt-voucher.js";
import { renderFRTVoucherDocument } from "../frt-voucher-document.js";
import { buildFRTVoucherDefinition } from "../frt-voucher-pdf.js";

const workspaceId = "00000000-0000-4000-8000-000000000001";
const requestId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const companyCode = "WASS";
const company = (overrides = {}) => ({
  workspace_id: workspaceId,
  code: companyCode,
  name: "Watchdog Automation Sales & Services",
  short_name: "WASS",
  registered_address: null,
  contact_phone: null,
  contact_email: null,
  tax_id_number: null,
  logo_path: null,
  ...overrides,
});
const auth = {
  userId,
  isSignedIn: true,
  getVerifiedUser: async () => ({ id: userId }),
  token: async () => "signed-token",
};
const apiFor = (companies) => ({
  context: async () => ({
    user_id: userId,
    workspace_id: workspaceId,
    profile: { status: "active" },
  }),
  rpc: async (name, args) => {
    if (name === "frt_bootstrap")
      return {
        membership: {
          user_id: userId,
          workspace_id: workspaceId,
          enabled: true,
          status: "active",
          role: "REQUESTOR",
        },
        companies,
      };
    if (name === "frt_update_company_profile_v2") {
      const row = companies.find((item) => item.code === args.p_company_code);
      Object.assign(row, {
        name: args.p_legal_name,
        short_name: args.p_short_name,
        registered_address: args.p_registered_address || null,
        contact_phone: args.p_contact_phone || null,
        contact_email: args.p_contact_email || null,
        tax_id_number: args.p_tax_id_number || null,
        logo_path: args.p_logo_path,
      });
      return { saved: true, company: { code: row.code, shortName: row.short_name } };
    }
    throw new Error("Unexpected RPC " + name);
  },
});

test("company profile projection preserves nullable metadata and uses existing legal company name", () => {
  const result = projectFRTCompanyProfile(company(), {
    workspaceId,
    companyCode,
  });
  assert.equal(result.legalName, "Watchdog Automation Sales & Services");
  assert.equal(result.shortName, "WASS");
  assert.equal(result.registeredAddress, "");
  assert.equal(result.logoPath, null);
  assert.equal(
    projectFRTCompanyProfile(company({ code: "WAO" }), {
      workspaceId,
      companyCode,
    }),
    null,
  );
});

test("newly provisioned company rows without a short name fall back to their company code", () => {
  const result = projectFRTCompanyProfile(company({ short_name: null }), {
    workspaceId,
    companyCode,
  });
  assert.equal(result.shortName, "WASS");
});

test("signed company profile read works with the existing FRT REQUESTOR membership", async () => {
  const row = company({ registered_address: "Mandaue City, Cebu" });
  const result = await loadFRTCompanyProfile({
    auth,
    api: apiFor([row]),
    workspaceId,
    companyCode,
  });
  assert.equal(result.registeredAddress, "Mandaue City, Cebu");
});

test("company profile save persists and verifies exact readback without a new role tier", async () => {
  const row = company(),
    api = apiFor([row]);
  const result = await saveFRTCompanyProfile({
    auth,
    api,
    workspaceId,
    companyCode,
    profile: {
      shortName: "WASS Sales",
      legalName: "WASS Legal Entity",
      registeredAddress: "Cebu, Philippines",
      contactPhone: "+63 32 555 0100",
      contactEmail: "finance@example.com",
      taxIdNumber: "211-258-356-00000",
      logoPath: null,
    },
  });
  assert.equal(result.shortName, "WASS Sales");
  assert.equal(result.legalName, "WASS Legal Entity");
  assert.equal(result.contactEmail, "finance@example.com");
  assert.equal(result.taxIdNumber, "211-258-356-00000");
});

test("company profile projection and save validation reject invalid email and oversized address", async () => {
  assert.equal(
    projectFRTCompanyProfile(company({ contact_email: "not-an-email" }), {
      workspaceId,
      companyCode,
    }),
    null,
  );
  await assert.rejects(
    saveFRTCompanyProfile({
      auth,
      api: apiFor([company()]),
      workspaceId,
      companyCode,
      profile: {
        legalName: "Valid Name",
        registeredAddress: "x".repeat(501),
        contactPhone: "",
        contactEmail: "",
        logoPath: null,
      },
    }),
    /Registered address must not exceed 500/,
  );
  await assert.rejects(
    saveFRTCompanyProfile({
      auth,
      api: apiFor([company()]),
      workspaceId,
      companyCode,
      profile: {
        legalName: "Valid Name",
        registeredAddress: "Cebu, Philippines",
        contactPhone: "",
        contactEmail: "",
        taxIdNumber: "x".repeat(33),
        logoPath: null,
      },
    }),
    /Tax identification number must not exceed 32/,
  );
});

test("private logo upload validates image signature and uses the existing FRT attachment bucket", async () => {
  const calls = [];
  const png = Object.assign(
    new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1])], {
      type: "image/png",
    }),
    { name: "logo.png" },
  );
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200, json: async () => ({ Key: "uploaded" }) };
  };
  const path = await uploadFRTCompanyLogo({
    auth,
    api: apiFor([company()]),
    workspaceId,
    companyCode,
    file: png,
    fetchImpl,
  });
  assert.match(
    path,
    new RegExp("^" + workspaceId + "/company-profiles/WASS/.+\\.png$"),
  );
  assert.match(calls[0].url, /\/storage\/v1\/object\/frt-attachments\//);
  assert.equal(calls[0].options.headers.apikey !== undefined, true);
  assert.equal(calls[0].options.headers["x-upsert"], "false");
  const bad = Object.assign(new Blob(["not a png"], { type: "image/png" }), {
    name: "bad.png",
  });
  await assert.rejects(
    uploadFRTCompanyLogo({
      auth,
      api: apiFor([company()]),
      workspaceId,
      companyCode,
      file: bad,
      fetchImpl,
    }),
    /bytes do not match/,
  );
});

test("private logo retrieval creates a short-lived signed URL and returns a validated data URL", async () => {
  const logoPath =
    workspaceId +
    "/company-profiles/WASS/33333333-3333-4333-8333-333333333333.png";
  const row = company({ logo_path: logoPath });
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (options.method === "POST")
      return {
        ok: true,
        status: 200,
        json: async () => ({
          signedURL:
            "/object/sign/frt-attachments/" +
            encodeURIComponent(logoPath) +
            "?token=short",
        }),
      };
    const blob = new Blob(
      [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1])],
      { type: "image/png" },
    );
    return {
      ok: true,
      status: 200,
      headers: { get: () => "image/png" },
      blob: async () => blob,
    };
  };
  const data = await loadFRTCompanyLogoDataUrl({
    auth,
    api: apiFor([row]),
    workspaceId,
    companyCode,
    logoPath,
    fetchImpl,
  });
  assert.match(data, /^data:image\/png;base64,/);
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /\/storage\/v1\/object\/sign\/frt-attachments\//);
  assert.equal(calls[1].options.credentials, "omit");
});

test("company profile form hydration overwrites browser-restored values with persisted company data", () => {
  const values = new Map(
    ["shortName", "legalName", "registeredAddress", "contactPhone", "contactEmail", "taxIdNumber"].map(
      (name) => [name, { value: "browser-restored-value" }],
    ),
  );
  const attributes = new Map();
  const form = {
    setAttribute: (name, value) => attributes.set(name, value),
    elements: { namedItem: (name) => values.get(name) },
  };
  assert.equal(
    hydrateFRTCompanyProfileForm(form, {
      shortName: "Watchdog OPC",
      legalName: "Watchdog Automation OPC",
      registeredAddress: "",
      contactPhone: "+63 917 888 3003",
      contactEmail: "info@plcsystems.com.ph",
      taxIdNumber: "010-737-641-000",
    }),
    true,
  );
  assert.equal(attributes.get("autocomplete"), "off");
  assert.deepEqual(
    Object.fromEntries([...values].map(([name, field]) => [name, field.value])),
    {
      shortName: "Watchdog OPC",
      legalName: "Watchdog Automation OPC",
      registeredAddress: "",
      contactPhone: "+63 917 888 3003",
      contactEmail: "info@plcsystems.com.ph",
      taxIdNumber: "010-737-641-000",
    },
  );
});

test("company profile editor escapes persisted values and exposes all required fields", () => {
  const html = renderFRTCompanyProfileEditor({
    companyCode: "WASS",
    shortName: "WASS",
    legalName: "WASS <script>",
    registeredAddress: "Cebu & Mandaue",
    contactPhone: "",
    contactEmail: "",
    taxIdNumber: "211-258-356-00000",
    logoPath: null,
    logoDataUrl: null,
  });
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /WASS &lt;script&gt;/);
  assert.match(html, /Short company name/);
  assert.match(html, /name="shortName" autocomplete="off"/);
  assert.match(html, /Company address/);
  assert.match(html, /data-frt-company-profile-form autocomplete="off"/);
  for (const field of ["legalName", "registeredAddress", "contactPhone", "contactEmail"])
    assert.match(html, new RegExp('name="' + field + '" autocomplete="off"'));
  assert.match(html, /Official contact telephone/);
  assert.match(html, /Official contact email/);
  assert.match(html, /Company address/);
  assert.doesNotMatch(html, /Registered company address/);
  assert.match(html, /Tax Identification Number \(TIN\)/);
  assert.match(html, /name="taxIdNumber" autocomplete="off"/);
  assert.match(html, /companyLogo/);
  assert.match(html, /Save Company Profile/);
});

test("voucher projection maps the persisted company profile fields without changing the voucher identity", () => {
  const raw = {
    workspaceId,
    requestId,
    company: {
      code: "WASS",
      name: "WASS",
      address: "Registered address",
      phone: "+63 32 555 0100",
      email: "finance@example.com",
      taxIdNumber: "211-258-356-00000",
      logoPath: workspaceId + "/company-profiles/WASS/logo.webp",
    },
    voucherNumber: "DV-WASS-202611-001",
    voucherDate: "2026-11-16T02:00:00Z",
    requestReference: { orderIntakeNo: "", checkNo: "" },
    title: "Office supplies",
    department: "Operations",
    fundSource: "Operating Fund",
    payee: "Supplier",
    payeeBank: "Bank",
    dateNeeded: "2026-11-20",
    description: "Office supplies",
    totalAmount: "10.00",
    requestStatus: "DONE",
    liquidationStatus: "NOT_SUBMITTED",
    preparedBy: null,
    preparedAt: "2026-11-16T02:00:00Z",
    financeApproval: { approvedBy: null, approvedAt: null },
    gmVerification: { verifiedBy: null, verifiedAt: null, reference: "" },
    items: [{ category: "Office", description: "Paper", amount: "10.00" }],
    itemsTotal: "10.00",
    reconciled: true,
    accounting: {
      revision: 1,
      lines: [
        {
          lineNumber: 1,
          accountCode: "1010",
          accountName: "Cash",
          description: "Debit",
          debit: "10.00",
          credit: "0.00",
        },
        {
          lineNumber: 2,
          accountCode: "2010",
          accountName: "Payable",
          description: "Credit",
          debit: "0.00",
          credit: "10.00",
        },
      ],
      debitTotal: "10.00",
      creditTotal: "10.00",
      debitCents: 1000,
      creditCents: 1000,
      requestTotalCents: 1000,
      balanced: true,
    },
  };
  const result = projectFRTVoucherSnapshot(raw, {
    workspaceId,
    requestId,
    companyCode: "WASS",
  });
  assert.equal(result.company.address, "Registered address");
  assert.equal(result.company.phone, "+63 32 555 0100");
  assert.equal(result.company.email, "finance@example.com");
  assert.equal(result.company.logoPath, raw.company.logoPath);
  assert.equal(result.voucherNumber, "DV-WASS-202611-001");
});

test("voucher HTML and A4 PDF embed persisted company profile and logo data", () => {
  const raw = {
    workspaceId,
    requestId,
    company: {
      code: "WASS",
      name: "WASS Legal Name",
      address: "Registered address",
      phone: "+63 32 555 0100",
      email: "finance@example.com",
      taxIdNumber: "211-258-356-00000",
      logoPath: null,
    },
    voucherNumber: "DV-WASS-202611-001",
    voucherDate: "2026-11-16T02:00:00Z",
    requestReference: { orderIntakeNo: "OI-TEST", checkNo: "CHK-TEST" },
    title: "Office supplies",
    department: "Operations",
    fundSource: "Operating Fund",
    payee: "Supplier",
    payeeBank: "Bank",
    dateNeeded: "2026-11-20",
    description: "Office supplies",
    totalAmount: "10.00",
    requestStatus: "DONE",
    liquidationStatus: "NOT_SUBMITTED",
    preparedBy: null,
    preparedAt: "2026-11-16T02:00:00Z",
    financeApproval: { approvedBy: null, approvedAt: null },
    gmVerification: { verifiedBy: null, verifiedAt: null, reference: "" },
    items: [{ category: "Office", description: "Paper", amount: "10.00" }],
    itemsTotal: "10.00",
    reconciled: true,
    accounting: {
      revision: 1,
      lines: [
        {
          lineNumber: 1,
          accountCode: "1010",
          accountName: "Cash",
          description: "Debit",
          debit: "10.00",
          credit: "0.00",
        },
        {
          lineNumber: 2,
          accountCode: "2010",
          accountName: "Payable",
          description: "Credit",
          debit: "0.00",
          credit: "10.00",
        },
      ],
      debitTotal: "10.00",
      creditTotal: "10.00",
      debitCents: 1000,
      creditCents: 1000,
      requestTotalCents: 1000,
      balanced: true,
    },
  };
  const projected = projectFRTVoucherSnapshot(raw, {
    workspaceId,
    requestId,
    companyCode: "WASS",
  });
  const voucher = {
    ...projected,
    company: {
      ...projected.company,
      logoDataUrl: "data:image/png;base64,iVBORw0KGgo=",
    },
  };
  const html = renderFRTVoucherDocument(voucher);
  assert.match(html, /Company address/);
  assert.match(html, /Telephone:/);
  assert.match(html, /Email:/);
  assert.match(html, /data:image\/png;base64/);
  const definition = buildFRTVoucherDefinition(voucher);
  assert.equal(definition.pageSize, "A4");
  assert.equal(
    definition.content[1].columns[0].image,
    "data:image/png;base64,iVBORw0KGgo=",
  );
  assert.match(JSON.stringify(definition.content[1]), /Company address/);
  assert.match(JSON.stringify(definition.content[1]), /TIN: 211-258-356-00000/);
});


test("company profile logo is linked before signed readback and voucher reuse", async () => {
  const events = [];
  const row = company();
  const api = apiFor([row]);
  const originalRpc = api.rpc;
  api.rpc = async (name, args) => {
    if (name === "frt_update_company_profile_v2") events.push("profile-save");
    return originalRpc(name, args);
  };
  const png = Object.assign(
    new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1])], {
      type: "image/png",
    }),
    { name: "watchdog-logo.png" },
  );
  let uploadedPath = "";
  const fetchImpl = async (url, options) => {
    if (options.method === "POST" && url.includes("/object/frt-attachments/")) {
      events.push("upload");
      uploadedPath = decodeURIComponent(url.split("/object/frt-attachments/")[1]);
      return { ok: true, status: 200, json: async () => ({ Key: uploadedPath }) };
    }
    if (options.method === "POST" && url.includes("/object/sign/frt-attachments/")) {
      assert.equal(row.logo_path, uploadedPath);
      events.push("signed-read");
      return {
        ok: true,
        status: 200,
        json: async () => ({
          signedURL:
            "/object/sign/frt-attachments/" +
            encodeURIComponent(uploadedPath) +
            "?token=short",
        }),
      };
    }
    if (options.method === "GET") {
      events.push("download");
      return {
        ok: true,
        status: 200,
        headers: { get: () => "image/png" },
        blob: async () =>
          new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1])], {
            type: "image/png",
          }),
      };
    }
    throw new Error("Unexpected storage request " + options.method + " " + url);
  };
  const saved = await saveFRTCompanyProfileWithLogo({
    auth,
    api,
    workspaceId,
    companyCode,
    file: png,
    profile: {
      legalName: row.name,
      registeredAddress: "",
      contactPhone: "+63 917 888 3003",
      contactEmail: "info@example.com",
      logoPath: null,
    },
    fetchImpl,
    baseUrl: "https://supabase.example.test",
  });
  assert.deepEqual(events, ["upload", "profile-save", "signed-read", "download"]);
  assert.equal(saved.logoPath, uploadedPath);
  assert.match(saved.logoDataUrl, /^data:image\/png;base64,/);
  assert.equal(saved.logoLoadError, "");
});

test("company profile save failure removes only the newly uploaded unlinked logo", async () => {
  const events = [];
  const row = company();
  const api = apiFor([row]);
  api.rpc = async (name) => {
    if (name === "frt_bootstrap")
      return {
        membership: { user_id: userId, workspace_id: workspaceId, enabled: true, status: "active", role: "REQUESTOR" },
        companies: [row],
      };
    if (name === "frt_update_company_profile_v2") {
      events.push("profile-save");
      throw new Error("profile save failed");
    }
    throw new Error("Unexpected RPC " + name);
  };
  const png = Object.assign(
    new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1])], {
      type: "image/png",
    }),
    { name: "watchdog-logo.png" },
  );
  let uploadedPath = "";
  const fetchImpl = async (url, options) => {
    if (options.method === "POST") {
      events.push("upload");
      uploadedPath = decodeURIComponent(url.split("/object/frt-attachments/")[1]);
      return { ok: true, status: 200, json: async () => ({ Key: uploadedPath }) };
    }
    if (options.method === "DELETE") {
      events.push("cleanup");
      assert.match(url, /\/storage\/v1\/object\/frt-attachments$/);
      assert.deepEqual(JSON.parse(options.body), { prefixes: [uploadedPath] });
      assert.equal(row.logo_path, null);
      return { ok: true, status: 200, json: async () => ({}) };
    }
    throw new Error("Unexpected storage request " + options.method + " " + url);
  };
  await assert.rejects(
    saveFRTCompanyProfileWithLogo({
      auth,
      api,
      workspaceId,
      companyCode,
      file: png,
      profile: {
        legalName: row.name,
        registeredAddress: "",
        contactPhone: "",
        contactEmail: "",
        logoPath: null,
      },
      fetchImpl,
      baseUrl: "https://supabase.example.test",
    }),
    /profile save failed/,
  );
  assert.deepEqual(events, ["upload", "profile-save", "cleanup"]);
  assert.equal(uploadedPath.startsWith(workspaceId + "/company-profiles/WASS/"), true);
  assert.equal(row.logo_path, null);
});


test("company profile readback retries one transient signed-context generation change", async () => {
  const row = company();
  const api = apiFor([row]);
  let contextCalls = 0;
  api.context = async () => {
    contextCalls += 1;
    if (contextCalls === 2)
      throw new Error("Signed workspace context changed during loading.");
    return {
      user_id: userId,
      workspace_id: workspaceId,
      profile: { status: "active" },
    };
  };
  const saved = await saveFRTCompanyProfile({
    auth,
    api,
    workspaceId,
    companyCode,
    profile: {
      legalName: row.name,
      registeredAddress: "",
      contactPhone: "+63 917 888 3003",
      contactEmail: "info@example.com",
      logoPath: null,
    },
  });
  assert.equal(saved.contactPhone, "+63 917 888 3003");
  assert.equal(saved.contactEmail, "info@example.com");
  assert.equal(contextCalls, 3);
});

test("short company name is required and bounded to 80 characters", async () => {
  const row = company();
  await assert.rejects(
    saveFRTCompanyProfile({
      auth,
      api: apiFor([row]),
      workspaceId,
      companyCode,
      profile: {
        shortName: "   ",
        legalName: "Valid Legal Name",
        registeredAddress: "",
        contactPhone: "",
        contactEmail: "",
        taxIdNumber: "",
        logoPath: null,
      },
    }),
    /Short company name must contain 1 to 80 characters/,
  );
  await assert.rejects(
    saveFRTCompanyProfile({
      auth,
      api: apiFor([row]),
      workspaceId,
      companyCode,
      profile: {
        shortName: "x".repeat(81),
        legalName: "Valid Legal Name",
        registeredAddress: "",
        contactPhone: "",
        contactEmail: "",
        taxIdNumber: "",
        logoPath: null,
      },
    }),
    /Short company name must contain 1 to 80 characters/,
  );
});

test("Manage Companies tabs render WAO, WASS and PSTI in source order with the selected company", () => {
  const html = renderFRTCompanyManagementTabs(
    [
      { code: "PSTI", name: "Process Solutions Technology Inc.", short_name: "PSTI Name" },
      { code: "WASS", name: "Watchdog Automation Sales & Services", short_name: "WASS Sales" },
      { code: "WAO", name: "Watchdog Automation OPC", short_name: "WAO Operations" },
    ],
    "WASS",
  );
  const wao = html.indexOf('data-code="WAO"');
  const wass = html.indexOf('data-code="WASS"');
  const psti = html.indexOf('data-code="PSTI"');
  assert.ok(wao >= 0 && wass > wao && psti > wass);
  assert.match(html, /data-code="WAO" aria-pressed="false"/);
  assert.match(html, /data-code="WASS" aria-pressed="true"/);
  assert.match(html, /data-code="PSTI" aria-pressed="false"/);
  assert.match(html, /WASS Sales/);
  assert.match(html, /Saving a profile does not change the active company/);
});


test("company profile dirty-state detection covers every editable field and logo changes", () => {
  const profile = {
    shortName: "WASS Sales",
    legalName: "Watchdog Automation Sales & Services",
    registeredAddress: "Mandaue City, Cebu",
    contactPhone: "+63 32 555 0100",
    contactEmail: "finance@example.test",
    taxIdNumber: "000-000-000-000",
  };
  const values = { ...profile };
  assert.equal(
    hasUnsavedFRTCompanyProfileChanges({ values, profile }),
    false,
  );
  for (const field of Object.keys(profile)) {
    assert.equal(
      hasUnsavedFRTCompanyProfileChanges({
        values: { ...values, [field]: profile[field] + " changed" },
        profile,
      }),
      true,
      field + " changes must be detected",
    );
  }
  assert.equal(
    hasUnsavedFRTCompanyProfileChanges({
      values,
      profile,
      pendingLogoFile: { name: "new-logo.png" },
    }),
    true,
  );
  assert.equal(
    hasUnsavedFRTCompanyProfileChanges({ values, profile, removeLogo: true }),
    true,
  );
  assert.equal(
    hasUnsavedFRTCompanyProfileChanges({ values, profile: null }),
    false,
  );
});

test("company profile switching requires explicit discard confirmation when edits or logo changes are pending", async () => {
  const companies = [{ code: "WAO" }, { code: "WASS" }, { code: "PSTI" }];
  const loaded = [];
  const base = {
    nextCode: "PSTI",
    currentCode: "WASS",
    companies,
    loadCompanyProfile: async (code) => loaded.push(code),
  };
  const cancelled = await switchFRTCompanyProfile({
    ...base,
    hasUnsavedChanges: () => true,
    confirmDiscard: () => false,
  });
  assert.equal(cancelled, false);
  assert.deepEqual(loaded, []);

  const confirmed = await switchFRTCompanyProfile({
    ...base,
    hasUnsavedChanges: () => true,
    confirmDiscard: () => true,
  });
  assert.equal(confirmed, true);
  assert.deepEqual(loaded, ["PSTI"]);
});

test("company profile switching ignores same-company, unknown-company and busy requests", async () => {
  const companies = [{ code: "WAO" }, { code: "WASS" }, { code: "PSTI" }];
  const loaded = [];
  const options = {
    companies,
    currentCode: "WASS",
    hasUnsavedChanges: () => false,
    loadCompanyProfile: async (code) => loaded.push(code),
  };
  assert.equal(
    await switchFRTCompanyProfile({ ...options, nextCode: "WASS" }),
    false,
  );
  assert.equal(
    await switchFRTCompanyProfile({ ...options, nextCode: "OTHER" }),
    false,
  );
  assert.equal(
    await switchFRTCompanyProfile({ ...options, nextCode: "PSTI", busy: true }),
    false,
  );
  assert.deepEqual(loaded, []);
});
