import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createIntracomRepository } from "../apps/Intracom/native-repository.js";
import { WORK_MANAGEMENT_WORKSPACE_ID as workspaceId } from "../workspace-identity.js";

const userId = "00000000-0000-4000-8000-000000000011";
const announcementId = "00000000-0000-4000-8000-000000000101";
const templateId = "00000000-0000-4000-8000-000000000102";
const stepId = "00000000-0000-4000-8000-000000000103";
const assignmentId = "00000000-0000-4000-8000-000000000104";

function fixture(handler) {
  const calls = [];
  const auth = { isSignedIn: true, userId };
  const api = {
    async rpc(name, args) {
      calls.push({ name, args });
      return handler(name, args);
    },
  };
  return {
    auth,
    calls,
    repository: createIntracomRepository({ auth, api, workspaceId }),
  };
}

const envelope = (contract, fields = {}) => ({ contract, workspaceId, ...fields });

test("announcement feed uses the existing signed workspace RPC and validates pagination", async () => {
  const f = fixture(() =>
    envelope("intracom-announcements-v1", {
      total: 1,
      items: [{
        id: announcementId,
        version: 1,
        title: "Company notice",
        body: "A real persisted announcement.",
        status: "published",
        author: { name: "Fixture Employee" },
        readAt: null,
      }],
    }),
  );

  const result = await f.repository.loadAnnouncements({ status: "published", limit: 25, offset: 0 });
  assert.equal(result.items[0].id, announcementId);
  assert.deepEqual(f.calls, [{
    name: "intracom_announcements_v1",
    args: {
      p_workspace_id: workspaceId,
      p_status: "published",
      p_limit: 25,
      p_offset: 0,
    },
  }]);

  await assert.rejects(
    f.repository.loadAnnouncements({ status: "unpublished" }),
    /filter or page size/,
  );
  await assert.rejects(
    f.repository.loadAnnouncements({ limit: 101 }),
    /filter or page size/,
  );
});

test("announcement create, edit and read acknowledgement preserve the expected version and record ID", async () => {
  const f = fixture((name) => {
    if (name === "intracom_announcement_submit_v1") {
      return envelope("intracom-announcement-command-v1", {
        announcementId,
        version: 2,
        status: "published",
        replayed: false,
      });
    }
    return envelope("intracom-announcement-read-v1", {
      announcementId,
      readAt: "2026-12-09T08:00:00Z",
      acknowledgedAt: "2026-12-09T08:00:00Z",
    });
  });

  const command = await f.repository.submitAnnouncement({
    action: "edit",
    announcementId,
    expectedVersion: 1,
    record: { title: "Updated notice" },
  });
  assert.equal(command.version, 2);
  assert.deepEqual(f.calls[0], {
    name: "intracom_announcement_submit_v1",
    args: {
      p_workspace_id: workspaceId,
      p_announcement_id: announcementId,
      p_expected_version: 1,
      p_action: "edit",
      p_record: { title: "Updated notice" },
    },
  });

  const read = await f.repository.markAnnouncementRead(announcementId, { acknowledge: true });
  assert.equal(read.acknowledgedAt, "2026-12-09T08:00:00Z");
  assert.deepEqual(f.calls[1], {
    name: "intracom_announcement_read_v1",
    args: {
      p_workspace_id: workspaceId,
      p_announcement_id: announcementId,
      p_acknowledge: true,
    },
  });

  await assert.rejects(
    f.repository.submitAnnouncement({ action: "create", announcementId, record: {} }),
    /announcement version/,
  );
});

test("onboarding reads and commands use signed RPC contracts without caller-supplied actor IDs", async () => {
  const f = fixture((name) => {
    if (name === "intracom_onboarding_v1") {
      return envelope("intracom-onboarding-v1", {
        templates: [{ id: templateId, title: "Orientation", active: true }],
        steps: [{ id: stepId, templateId, title: "Meet the team", required: true }],
        assignments: [{ id: assignmentId, templateId, employeeId: userId, progress: [] }],
      });
    }
    return envelope("intracom-onboarding-command-v1", {
      action: "complete",
      result: { assignmentId, status: "completed" },
    });
  });

  const data = await f.repository.loadOnboarding();
  assert.equal(data.templates[0].id, templateId);
  assert.equal(data.steps[0].id, stepId);
  assert.equal(data.assignments[0].id, assignmentId);

  const result = await f.repository.submitOnboarding("complete", { assignmentId, stepId });
  assert.equal(result.result.status, "completed");
  assert.deepEqual(f.calls, [
    { name: "intracom_onboarding_v1", args: { p_workspace_id: workspaceId } },
    {
      name: "intracom_onboarding_submit_v1",
      args: { p_workspace_id: workspaceId, p_action: "complete", p_record: { assignmentId, stepId } },
    },
  ]);
  await assert.rejects(
    f.repository.submitOnboarding("unknown-action", {}),
    /onboarding command/,
  );
});

test("invalid server responses and session changes never fall back to demo records", async () => {
  const invalidFeed = fixture(() => envelope("intracom-announcements-v1", { total: 0, items: {} }));
  await assert.rejects(invalidFeed.repository.loadAnnouncements(), /announcement list/);

  const invalidOnboarding = fixture(() => envelope("intracom-onboarding-v1", { templates: [] }));
  await assert.rejects(invalidOnboarding.repository.loadOnboarding(), /onboarding response/);

  let resolveRequest;
  const pending = fixture(() => new Promise((resolve) => { resolveRequest = resolve; }));
  const operation = pending.repository.loadAnnouncements();
  pending.auth.isSignedIn = false;
  resolveRequest(envelope("intracom-announcements-v1", { total: 0, items: [] }));
  await assert.rejects(operation, /session changed/);
});

test("native React portal exposes both company features and keeps them on the existing repository", () => {
  const nativePortal = readFileSync(new URL("../apps/Intracom/ui/NativePortal.js", import.meta.url), "utf8");
  const announcements = readFileSync(new URL("../apps/Intracom/ui/CompanyAnnouncements.js", import.meta.url), "utf8");
  const onboarding = readFileSync(new URL("../apps/Intracom/ui/GuidedOnboarding.js", import.meta.url), "utf8");
  const repository = readFileSync(new URL("../apps/Intracom/native-repository.js", import.meta.url), "utf8");

  assert.match(nativePortal, /Company Announcements/);
  assert.match(nativePortal, /Guided Onboarding/);
  assert.match(nativePortal, /h\(CompanyAnnouncements/);
  assert.match(nativePortal, /h\(GuidedOnboarding/);
  assert.match(announcements, /repository\.submitAnnouncement/);
  assert.match(announcements, /repository\.markAnnouncementRead/);
  assert.match(onboarding, /repository\.submitOnboarding/);
  assert.match(repository, /intracom_announcements_v1/);
  assert.match(repository, /intracom_onboarding_v1/);
  assert.doesNotMatch(
    announcements + onboarding,
    /innerHTML|dangerouslySetInnerHTML|localStorage|DEMO_ACTOR|createDemoStorage/,
  );
});

test("migration reuses the active INTRACOM session and introduces no new role or training subsystem", () => {
  const migration = readFileSync(
    new URL("../../supabase/migrations/20261209073500_cp_intracom_portal_06a_announcements_onboarding.sql", import.meta.url),
    "utf8",
  );

  assert.match(migration, /intracom\.require_actor\(p_workspace_id\)/);
  assert.match(migration, /ALTER TABLE intracom\.announcement ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION[\s\S]*TO authenticated/);
  assert.doesNotMatch(migration, /CREATE ROLE|CREATE POLICY|platform_role|can_moderate|can_report/);
  assert.doesNotMatch(migration, /gradient descent|backpropagation|fine[- ]tuning|training loop|optimizer/i);
});
