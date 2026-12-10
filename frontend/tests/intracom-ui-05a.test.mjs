import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const nativePortal = read("../apps/Intracom/ui/NativePortal.js");
const nativeRepository = read("../apps/Intracom/native-repository.js");
const personalStateMigration = read(
  "../../supabase/migration-candidates/intracom-follow-read-notification.sql",
);
const personalStateSqlTest = read(
  "../../scripts/sql/intracom-follow-read-notification-test.sql",
);
const personalStateDocumentation = read("../../docs/CP-INTRACOM-06A.1.md");
const registeredPersonalStateMigration = read(
  "../../supabase/migrations/20261210023703_cp_intracom_06a1_follow_read_notification.sql",
);
const notificationMigration = read(
  "../../supabase/migration-candidates/intracom-notification-inbox.sql",
);
const registeredNotificationMigration = read(
  "../../supabase/migrations/20261210040000_cp_intracom_06a2_notification_inbox.sql",
);
const notificationSqlTest = read(
  "../../scripts/sql/intracom-notification-inbox-test.sql",
);
const notificationDocumentation = read("../../docs/CP-INTRACOM-06A.2.md");
const notificationShell = read("../../scripts/intracom-native-gotrue.sh");
const nativeEntry = read("../apps/Intracom/native-portal.js");
const contracts = read("../apps/Intracom/contracts.js");
const app = read("../apps/Intracom/ui/IntracomApp.js");
const host = read("../intracom-host.js");
const builder = read("../../scripts/build-intracom-react-host.mjs");
const gotrue = read("../../scripts/intracom-native-gotrue.mjs");
const workflow = read("../../.github/workflows/cp-ic-crm-03a-persistence.yml");
const activation = read(
  "../../docs/CP-CRM-RELEASE-COORDINATION-01B-INTRACOM-ACTIVATION.md",
);
const rosterMigration = read(
  "../../supabase/applied-only/20261208135043_cp_intracom_native_01a1_ordinary_posting_roster.sql",
);
const migrationManifest = JSON.parse(
  read("../../supabase/migration-source-manifest.json"),
);

test("native portal is rendered by the shared React host and existing repository", () => {
  assert.match(app, /NativePortal/);
  assert.match(nativePortal, /export function NativePortal/);
  assert.match(nativePortal, /createIntracomRepository/);
  assert.match(nativePortal, /repository\.submit/);
  assert.match(nativeEntry, /export \{ NativePortal \}/);
  assert.match(nativePortal, /from "\.\.\/contracts\.js"/);
  assert.match(contracts, /export const TYPES/);
  assert.match(contracts, /export const PRIORITIES/);
  assert.match(contracts, /export const STATUSES/);
  assert.match(contracts, /export const OUTCOMES/);
  assert.doesNotMatch(
    nativePortal,
    /\.innerHTML|dangerouslySetInnerHTML|localStorage|createDemoStorage|DEMO_ACTOR|mountNativeIntracom/,
  );
  assert.doesNotMatch(
    host,
    /import\("\.\/apps\/Intracom\/native-portal\.js"\)/,
  );
  assert.match(host, /INTRACOM_NATIVE_ENABLED = true/);
  assert.match(
    nativePortal,
    /item\.id !== "new" \|\| postingDepartments\.length > 0/,
  );
  assert.match(nativePortal, /postingDepartments\.length > 0\s*\?\s*h\(/);
  assert.match(
    nativePortal,
    /actions:\s*postingDepartments\.length > 0\s*\?\s*h\(/,
  );
});

test("all existing native lifecycle commands have matching React entry points", () => {
  const actions = [
    "create",
    "edit",
    "reply",
    "hide-reply",
    "update",
    "transfer",
    "request-close",
    "close",
    "request-reopen",
    "reopen",
    "pin",
  ];
  for (const action of actions) {
    assert.ok(
      nativePortal.includes('submitForm("' + action + '"') ||
        nativePortal.includes('kind: "' + action + '"') ||
        nativePortal.includes('mutate("' + action + '"'),
      "Missing native UI action: " + action,
    );
  }
  assert.match(nativePortal, /requestId: globalThis\.crypto\.randomUUID\(\)/);
  assert.match(nativePortal, /pendingRef\.current\.command/);
  assert.match(nativePortal, /Retry the unchanged submission/);
  assert.match(nativePortal, /data-native-target/);
  assert.match(nativePortal, /const ownerField = \(prefix\)/);
  assert.doesNotMatch(nativePortal, /submitIcon: "filter"/);
});

test("06A.1 adds persistent follow/read state and an atomic notification outbox without a new public RPC", () => {
  for (const action of ["follow", "unfollow", "mark-read", "mark-unread"]) {
    assert.ok(nativeRepository.includes("'" + action + "'"));
    assert.ok(
      nativePortal.includes('mutate("' + action + '"') ||
        nativePortal.includes('"' + action + '"'),
    );
  }
  assert.match(nativePortal, /personalState\.isFollowing/);
  assert.match(nativePortal, /personalState\.isUnread/);
  assert.match(
    nativePortal,
    /await mutate\("mark-read", \{\}, value\.thread\)/,
  );
  assert.match(nativeRepository, /value\.personalState===undefined/);
  assert.match(nativePortal, /detail\.personalState\s*\?/);
  assert.match(host, /cp-intracom-06a2-20261210-notifications/);
  assert.equal(
    personalStateMigration,
    registeredPersonalStateMigration,
    "The disposable candidate and registered migration must remain byte-for-byte identical.",
  );
  const personalStateEntry = migrationManifest.forward_migrations.find(
    (entry) => entry.version === "20261210023703",
  );
  assert.ok(
    personalStateEntry,
    "The 06A.1 migration must be registered in the source manifest.",
  );
  assert.match(
    personalStateDocumentation,
    /The registered candidate is \d+ UTF-8 bytes/,
    "The implementation record must distinguish UTF-8 byte length from character count.",
  );
  assert.match(
    personalStateDocumentation,
    /450 registered migrations, latest `20261210023703`/,
    "The implementation record must use the current read-only production migration ledger.",
  );
  assert.match(
    personalStateDocumentation,
    /35 rows, 35 `can_post`, 0 `can_moderate`/,
    "The implementation record must preserve the current department-grant snapshot.",
  );
  assert.equal(
    personalStateEntry.bytes,
    Buffer.byteLength(registeredPersonalStateMigration),
  );
  assert.equal(
    personalStateEntry.sha256,
    createHash("sha256").update(registeredPersonalStateMigration).digest("hex"),
  );
  assert.doesNotMatch(
    personalStateSqlTest,
    /\bdo \$(?!\$)/i,
    "Every PostgreSQL DO block must use a complete dollar-quote delimiter.",
  );
  assert.equal(
    (personalStateSqlTest.match(/\bdo \$\$/gi) || []).length,
    (personalStateSqlTest.match(/\bend \$\$;/gi) || []).length,
    "The PostgreSQL acceptance script must close every DO block.",
  );
  assert.match(
    personalStateMigration,
    /with ordinality as entry\(item, ordinality\)/i,
  );
  assert.match(personalStateMigration, /order by entry\.ordinality/i);
  assert.match(gotrue, /expectedVersion:\s*2,\s*action:\s*['"]mark-read['"]/);
  assert.match(gotrue, /Unread · 1/);
  assert.match(
    gotrue,
    /Opening the new reply must advance the sales read cursor/,
  );
  assert.match(personalStateMigration, /create table intracom\.thread_follow/i);
  assert.match(personalStateMigration, /if new\.event_kind='create' then/i);
  assert.match(personalStateMigration, /new\.after_state->>'owner_id'/i);
  assert.match(personalStateMigration, /new\.before_state->>'owner_id'/i);
  assert.match(
    personalStateMigration,
    /create table intracom\.thread_read_state/i,
  );
  assert.match(
    personalStateMigration,
    /create table intracom\.notification_outbox/i,
  );
  assert.match(
    personalStateMigration,
    /after insert on intracom\.thread_event/i,
  );
  assert.doesNotMatch(
    personalStateMigration,
    /create function public\.intracom_/i,
  );
  assert.doesNotMatch(
    personalStateMigration,
    /grant execute on function public\.intracom_/i,
  );
});
test("06A.1 uses the existing private Realtime topic for native discussion invalidation", () => {
  const platformSync = read("../../frontend/platform-sync.js");
  assert.match(nativePortal, /subscribePrivateTopic/);
  assert.match(nativePortal, /realtimeRefreshRef/);
  assert.match(nativePortal, /event\.change_type/);
  assert.match(nativePortal, /event\.event_version/);
  assert.match(platformSync, /intracom-change/);
  assert.match(platformSync, /change_type:change\.change_type/);
  assert.match(host, /realtime/);
  assert.match(personalStateMigration, /realtime\.send/);
  assert.match(personalStateMigration, /'intracom-change'/);
  assert.match(personalStateMigration, /'chatroom:user:'\|\|recipient::text/);
  assert.match(personalStateMigration, /'chatroom:user:'\|\|u::text/);
});

test("production native activation uses the approved shared React host and signed repository", () => {
  assert.match(host, /INTRACOM_NATIVE_ENABLED = true/);
  assert.match(host, /load = \(\) => Promise\.resolve\(null\)/);
  assert.match(builder, /intracom_submit_v1/);
  assert.ok(
    builder.includes("assert.doesNotMatch(bundle, /mountNativeIntracom/)"),
  );
  assert.match(workflow, /cp-intracom-ui-05a-react-native-20261208/);
  assert.match(gotrue, /INTRACOM_REAL_GOTRUE_NATIVE_BROWSER_PASS/);
  for (const viewport of [
    "desktop",
    "tablet-portrait",
    "tablet-landscape",
    "mobile",
  ]) {
    assert.ok(
      new RegExp("name:\\s*['\"]" + viewport + "['\"]").test(gotrue),
      "Missing viewport: " + viewport,
    );
  }
  assert.match(gotrue, /light\/dark theme parity/);
  assert.match(gotrue, /INTRACOM_M11_RESPONSIVE_ALL_PAGES_PASS/);
  for (const surface of [
    "discussion-feed",
    "new-thread",
    "thread-detail",
    "department-workspaces",
    "daily-toolbox",
    "management-reports",
    "notification-inbox",
  ]) {
    assert.ok(
      new RegExp("name:\\s*['\"]" + surface + "['\"]").test(gotrue),
      "Missing responsive acceptance surface: " + surface,
    );
  }
  assert.match(activation, /CP-INTRACOM-UI-05A/);
  assert.match(activation, /CP-INTRACOM-NATIVE-01A\.1/);
});

test("the four approved SQL candidates remain byte-for-byte unchanged", () => {
  const candidates = [
    {
      path: "../../supabase/migration-candidates/intracom-core-persistence.sql",
      bytes: 19685,
      sha256:
        "2b612356376d39643c49c5e3db6924195f829d70a929ad74a9137a9a1bd6a9b9",
    },
    {
      path: "../../supabase/migration-candidates/intracom-core-read.sql",
      bytes: 14229,
      sha256:
        "783cb6f0e042c17827caadc93b368978d226e2d7e6d0971953e3d429ab786688",
    },
    {
      path: "../../supabase/migration-candidates/intracom-signed-rpc.sql",
      bytes: 14707,
      sha256:
        "f819269bbc690387ea149a392710b5b025b5869734d65496a74f5151628d8bfe",
    },
    {
      path: "../../supabase/migration-candidates/intracom-directory-reconciliation.sql",
      bytes: 6163,
      sha256:
        "5eb16470b1ccaacb1c70f7e676e4b12ee5a903ff4865d4d37b6e0fff024a3bae",
    },
  ];
  for (const candidate of candidates) {
    const content = readFileSync(new URL(candidate.path, import.meta.url));
    assert.equal(
      content.byteLength,
      candidate.bytes,
      candidate.path + " byte length",
    );
    assert.equal(
      createHash("sha256").update(content).digest("hex"),
      candidate.sha256,
      candidate.path + " fingerprint",
    );
  }
});

test("01A.1 archives exactly 35 ordinary posting grants without moderator or reporting grants", () => {
  const rows = [
    ...rosterMigration.matchAll(
      /^\s*\('([0-9a-f-]{36})'::uuid,'(ENG|FIN|GA|IT|ML|SALES)'::text\),?$/gm,
    ),
  ];
  const approvedRoster = new Map(
    rows.map(([, userId, departmentId]) => [userId, departmentId]),
  );
  assert.equal(approvedRoster.size, 35);
  const counts = [...approvedRoster.values()].reduce((result, departmentId) => {
    result[departmentId] = (result[departmentId] || 0) + 1;
    return result;
  }, {});
  assert.deepEqual(counts, { ENG: 21, FIN: 3, GA: 1, IT: 3, ML: 5, SALES: 2 });
  assert.match(
    rosterMigration,
    /can_post,can_moderate\)\s*select v_workspace, approved\.user_id, approved\.department_id, true, false/i,
  );
  assert.doesNotMatch(
    rosterMigration,
    /insert\s+into\s+intracom\.group_grant/i,
  );
  assert.match(
    rosterMigration,
    /where workspace_id=v_workspace and \(not can_post or can_moderate\)/i,
  );
  const archived = migrationManifest.applied_only.find(
    (entry) => entry.version === "20261208135043",
  );
  assert.ok(
    archived,
    "The production-specific roster migration must be archived as applied-only.",
  );
  assert.equal(
    archived.file,
    "20261208135043_cp_intracom_native_01a1_ordinary_posting_roster.sql",
  );
  assert.equal(Buffer.byteLength(rosterMigration), archived.bytes);
  assert.equal(
    createHash("sha256").update(rosterMigration).digest("hex"),
    archived.sha256,
  );
});

test("06A.2 notification inbox is additive, idempotent and keeps the seven public RPC contracts", () => {
  const entry = migrationManifest.forward_migrations.find(
    (item) => item.version === "20261210040000",
  );
  assert.ok(
    entry,
    "06A.2 migration must be registered in the source manifest.",
  );
  assert.equal(
    notificationMigration,
    registeredNotificationMigration,
    "Candidate and registered 06A.2 migration must be byte-for-byte identical.",
  );
  assert.equal(entry.bytes, Buffer.byteLength(registeredNotificationMigration));
  assert.equal(
    entry.sha256,
    createHash("sha256").update(registeredNotificationMigration).digest("hex"),
  );
  assert.match(
    nativePortal,
    /id: "notifications", label: "Notification Inbox"/,
  );
  assert.match(nativePortal, /function renderNotifications\(\)/);
  assert.match(nativePortal, /repository\.loadNotifications/);
  assert.match(nativePortal, /notificationUnreadCount/);
  assert.match(nativePortal, /notificationTarget\(notification\)/);
  assert.match(nativePortal, /if \(value\.personalState\?\.isUnread\)/);
  assert.match(nativePortal, /options\.keepPage/);
  assert.match(nativeRepository, /async loadNotifications/);
  assert.match(nativeRepository, /notificationInbox:true/);
  assert.match(
    notificationMigration,
    /create table intracom\.notification_inbox/i,
  );
  assert.match(
    notificationMigration,
    /create trigger zzz_intracom_notification_fanout/i,
  );
  assert.match(
    notificationMigration,
    /create or replace function intracom\.signed_list/i,
  );
  assert.match(
    notificationMigration,
    /create or replace function intracom\.set_thread_personal_state/i,
  );
  assert.match(
    notificationMigration,
    /on conflict \(workspace_id,recipient_id,thread_id,event_version\) do nothing/i,
  );
  assert.match(notificationMigration, /update intracom\.notification_outbox/i);
  assert.doesNotMatch(
    notificationMigration,
    /create function public\.intracom_/i,
  );
  assert.doesNotMatch(notificationMigration, /create policy .*realtime/i);
  assert.match(notificationSqlTest, /INTRACOM_06A2_NOTIFICATION_INBOX_PASS/);
  assert.match(notificationSqlTest, /rolled back notification fixture/);
  assert.match(
    notificationDocumentation,
    /Live private Realtime acceptance on an isolated Supabase Auth\/PostgREST\/Realtime stack/,
  );
  assert.doesNotMatch(notificationDocumentation, /Hosted Realtime acceptance/);
  assert.match(notificationShell, /intracom-notification-inbox/);
  assert.match(nativePortal, /id: "unread", label: "Unread"/);
  assert.match(nativePortal, /function loadMoreNotifications\(\)/);
  assert.match(nativePortal, /notificationHasMore/);
  assert.match(nativePortal, /refreshNotificationCount/);
  assert.match(nativeRepository, /p_cursor:cursor/);
  assert.match(notificationMigration, /notification_kind='unread'/);
  assert.match(notificationMigration, /nextCursor',next_cursor/);
});

test("06A.2 reconciles the current portal page after the shared private topic reconnects", () => {
  const platformSync = read("../../frontend/platform-sync.js");
  assert.match(nativePortal, /realtimeReconnectRef/);
  assert.match(nativePortal, /onReconnect:\s*\(\)\s*=>/);
  assert.match(nativePortal, /await refreshPageData\(\)/);
  assert.match(platformSync, /subscription\.onReconnect\(\)/);
});
