import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createIntracomRepository } from "../apps/Intracom/native-repository.js";
import { WORK_MANAGEMENT_WORKSPACE_ID as workspaceId } from "../workspace-identity.js";

const userId = "00000000-0000-4000-8000-000000000011";
const threadId = "00000000-0000-4000-8000-000000000101";
const envelope = (contract, fields = {}) => ({
  contract,
  workspaceId,
  ...fields,
});

const schedule = {
  contract: "intracom-toolbox-settings-v1",
  workspaceId,
  timezone: "Asia/Manila",
  scheduleTime: "07:00",
  workdays: [1, 2, 3, 4, 5],
  enabled: true,
  canConfigure: false,
  canReadHr: false,
};

const row = {
  id: threadId,
  reference: "IC-0101",
  departmentId: "SALES",
  departmentName: "Sales and Marketing",
  type: "Issue",
  title: "Morning briefing fixture",
  status: "Open",
  priority: "High",
  ownerId: null,
  ownerName: null,
  createdAt: "2026-12-10T22:00:00.000Z",
  lastActivity: "2026-12-10T22:30:00.000Z",
  targetDate: "2026-12-11",
  nextAction: "Assign an owner",
  waitingOn: null,
  waitingFor: null,
  waitingSince: null,
  waitingDays: null,
  outcome: null,
  resolutionSummary: null,
  closedAt: null,
  recentlyClosed: false,
};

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
    calls,
    repository: createIntracomRepository({ auth, api, workspaceId }),
  };
}

function briefing(fields = {}) {
  return envelope("intracom-toolbox-briefing-v1", {
    audience: "group",
    mode: "snapshot",
    briefingDate: "2026-12-11",
    asOf: "2026-12-10T23:00:00.000Z",
    previousBriefingAt: "2026-12-10T23:00:00.000Z",
    liveAsOf: "2026-12-10T23:10:00.000Z",
    counts: { Open: 1, "In Progress": 0, "Waiting for Input": 0, Closed: 0 },
    highPriority: 1,
    dueOrOverdue: 1,
    unassigned: 1,
    waitingForInput: 0,
    rows: [row],
    schedule,
    lastError: null,
    lastAttemptAt: null,
    ...fields,
  });
}

test("Daily Toolbox briefing uses the existing signed RPC and validates the snapshot contract", async () => {
  const f = fixture(() => briefing());
  const result = await f.repository.loadToolboxBriefing({
    audience: "group",
    departmentId: "SALES",
    ownerId: null,
    live: false,
  });

  assert.equal(result.rows[0].id, threadId);
  assert.equal(result.counts.Open, 1);
  assert.equal(result.schedule.timezone, "Asia/Manila");
  assert.deepEqual(f.calls, [
    {
      name: "intracom_toolbox_briefing_v1",
      args: {
        p_workspace_id: workspaceId,
        p_audience: "group",
        p_department_id: "SALES",
        p_owner_id: null,
        p_live: false,
      },
    },
  ]);
});

test("Daily Toolbox supports explicit HR scope and a separate live view", async () => {
  const hrSchedule = { ...schedule, canReadHr: true };
  const f = fixture((name, args) =>
    briefing({
      audience: args.p_audience,
      mode: args.p_live ? "live" : "fallback",
      schedule: hrSchedule,
      briefingDate: args.p_live ? null : "2026-12-10",
      asOf: args.p_live ? null : "2026-12-10T23:00:00.000Z",
    }),
  );

  const hr = await f.repository.loadToolboxBriefing({
    audience: "hr",
    live: false,
  });
  const live = await f.repository.loadToolboxBriefing({
    audience: "group",
    live: true,
  });

  assert.equal(hr.audience, "hr");
  assert.equal(hr.mode, "fallback");
  assert.equal(live.mode, "live");
  assert.deepEqual(
    f.calls.map((call) => call.args.p_audience),
    ["hr", "group"],
  );
  assert.deepEqual(
    f.calls.map((call) => call.args.p_live),
    [false, true],
  );
});

test("Daily Toolbox rejects malformed rows, counts and schedule contracts", async () => {
  const malformedRows = fixture(() =>
    briefing({ rows: [{ ...row, status: "Unknown" }] }),
  );
  await assert.rejects(
    malformedRows.repository.loadToolboxBriefing(),
    /Invalid INTRACOM toolbox briefing response/,
  );

  const malformedCounts = fixture(() =>
    briefing({
      counts: { Open: -1, "In Progress": 0, "Waiting for Input": 0, Closed: 0 },
    }),
  );
  await assert.rejects(
    malformedCounts.repository.loadToolboxBriefing(),
    /Invalid INTRACOM toolbox briefing response/,
  );

  const malformedSchedule = fixture(() =>
    briefing({
      schedule: { ...schedule, workdays: [1, 1, 8] },
    }),
  );
  await assert.rejects(
    malformedSchedule.repository.loadToolboxBriefing(),
    /Invalid INTRACOM toolbox briefing response/,
  );

  const wrongAudience = fixture(() => briefing({ audience: "hr" }));
  await assert.rejects(
    wrongAudience.repository.loadToolboxBriefing({ audience: "group" }),
    /Invalid INTRACOM toolbox briefing response/,
  );
});

test("IT schedule save validates time and workdays and calls the signed RPC", async () => {
  const configured = {
    ...schedule,
    canConfigure: true,
    canReadHr: true,
    scheduleTime: "08:15",
    workdays: [1, 3, 5],
  };
  const f = fixture(() => envelope("intracom-toolbox-settings-v1", configured));

  const result = await f.repository.saveToolboxSettings({
    scheduleTime: "08:15",
    workdays: [5, 1, 3],
  });

  assert.equal(result.scheduleTime, "08:15");
  assert.deepEqual(f.calls, [
    {
      name: "intracom_toolbox_settings_save_v1",
      args: {
        p_workspace_id: workspaceId,
        p_schedule_time: "08:15",
        p_workdays: [1, 3, 5],
      },
    },
  ]);

  await assert.rejects(
    f.repository.saveToolboxSettings({ scheduleTime: "8:15", workdays: [1] }),
    /valid briefing time/,
  );
  await assert.rejects(
    f.repository.saveToolboxSettings({
      scheduleTime: "08:15",
      workdays: [1, 1],
    }),
    /valid briefing time/,
  );
});

test("schedule save is accepted only when the signed server confirms IT configuration access", async () => {
  const f = fixture(() => envelope("intracom-toolbox-settings-v1", schedule));
  await assert.rejects(
    f.repository.saveToolboxSettings({
      scheduleTime: "08:15",
      workdays: [1, 2, 3, 4, 5],
    }),
    /did not confirm the schedule update/,
  );
});

test("Daily Toolbox UI retains the live compatibility fallback and exposes snapshot, HR and presentation controls", () => {
  const portal = readFileSync(
    new URL("../apps/Intracom/ui/NativePortal.js", import.meta.url),
    "utf8",
  );
  const css = readFileSync(
    new URL("../apps/Intracom/ui/portal.css", import.meta.url),
    "utf8",
  );

  assert.match(portal, /isMissingToolboxBriefingRpc/);
  assert.match(portal, /renderLegacyToolbox/);
  assert.match(portal, /HR & Administration/);
  assert.match(portal, /All Group Workspaces/);
  assert.match(portal, /Open live view/);
  assert.match(portal, /Presentation mode/);
  assert.match(portal, /Scheduled briefing needs attention/);
  assert.match(css, /ic-toolbox-row/);
  assert.match(css, /ic-portal--toolbox-presentation/);
});
