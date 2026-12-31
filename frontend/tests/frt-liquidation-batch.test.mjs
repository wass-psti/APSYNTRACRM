import test from "node:test";
import assert from "node:assert/strict";
import { submitFRTLiquidationBatch } from "../frt-liquidation-batch.js";

const actor = "11111111-1111-4111-8111-111111111111";
const workspaceId = "22222222-2222-4222-8222-222222222222";
const requestIds = [
  "33333333-3333-4333-8333-333333333333",
  "55555555-5555-4555-8555-555555555555",
  "66666666-6666-4666-8666-666666666666",
];
const submissionKeys = [
  "44444444-4444-4444-8444-444444444444",
  "77777777-7777-4777-8777-777777777777",
  "88888888-8888-4888-8888-888888888888",
];

function snapshot(requestId) {
  return {
    workspaceId,
    requestId,
    eligible: true,
    settled: false,
    revision: null,
    requestedAmount: "100.00",
    spentAmount: "0.00",
    remainingAmount: "100.00",
    reconciliationState: "NOT_SUBMITTED",
    submissionCount: 0,
    latestSubmissionId: null,
    submissions: [],
    items: [],
    detailVersion: 1,
    attachments: [],
  };
}

function receipt(amount = "10.00") {
  return {
    description: "Office supplies",
    receiptDate: "2026-12-15",
    amount,
    vendor: "Example Supplier",
    orInvoiceNo: "OR-101",
    requestedAmount: "",
    vendorAddress: "",
    vendorTin: "",
  };
}

function makeRequests(ids = requestIds) {
  return ids.map((requestId, index) => ({
    requestId,
    snapshot: snapshot(requestId),
    items: [receipt(String(10 + index) + ".00")],
    notes: "",
    files: [],
    submissionKey: submissionKeys[index],
  }));
}

function fixture({ failures = new Map(), initialSaved = new Map() } = {}) {
  const saved = new Map(requestIds.map((id) => [id, initialSaved.get(id) || snapshot(id)]));
  const writes = [];
  const payloads = [];
  let activeWrites = 0;
  let maxConcurrentWrites = 0;
  const auth = {
    userId: actor,
    async getVerifiedUser() {
      return { id: actor };
    },
  };
  const api = {
    async context() {
      return {
        user_id: actor,
        workspace_id: workspaceId,
        profile: { status: "active" },
      };
    },
    async rpc(name, args) {
      if (name === "frt_bootstrap") {
        return {
          membership: {
            user_id: actor,
            workspace_id: workspaceId,
            status: "active",
            enabled: true,
          },
        };
      }
      if (name === "frt_liquidation_snapshot")
        return saved.get(args.p_request_id);

      if (name === "frt_submit_liquidation_v2") {
        const requestId = args.p_request_id;
        activeWrites += 1;
        maxConcurrentWrites = Math.max(maxConcurrentWrites, activeWrites);
        try {
          await Promise.resolve();
          writes.push(requestId);
          payloads.push({
            requestId,
            submissionKey: args.p_payload.submissionKey,
            payload: args.p_payload,
          });
          const failure = failures.get(requestId);
          if (failure)
            throw Object.assign(new Error(failure.message), {
              status: failure.status,
            });

          const items = args.p_payload.items;
          const totalCents = items.reduce((sum, item) => {
            const [whole, fraction = ""] = item.amount.split(".");
            return sum + BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
          }, 0n);
          const spentAmount =
            (totalCents / 100n).toString() +
            "." +
            (totalCents % 100n).toString().padStart(2, "0");
          const revision = "2026-12-15T23:00:00.000Z";
          const previous = saved.get(requestId);
          const previousCents = BigInt(previous.spentAmount.split(".")[0]) * 100n +
            BigInt((previous.spentAmount.split(".")[1] || "").padEnd(2, "0"));
          const cumulativeCents = previousCents + totalCents;
          const cumulativeAmount = (cumulativeCents / 100n).toString() + "." +
            (cumulativeCents % 100n).toString().padStart(2, "0");
          const outstandingCents = 10000n - cumulativeCents;
          const outstandingAmount = (outstandingCents < 0n ? "-" : "") +
            ((outstandingCents < 0n ? -outstandingCents : outstandingCents) / 100n).toString() + "." +
            ((outstandingCents < 0n ? -outstandingCents : outstandingCents) % 100n).toString().padStart(2, "0");
          const submissionId = "aaaaaaaa-aaaa-4aaa-8aaa-" +
            String(requestIds.indexOf(requestId) + 1).padStart(12, "0");
          const entry = {
            id: submissionId, revision, submittedAt: revision,
            totalSpent: spentAmount, cumulativeSpentAmount: cumulativeAmount,
            remainingAmount: outstandingAmount, reviewedAt: null, items, attachments: [],
          };
          const submissions = [...previous.submissions, entry];
          const settled = cumulativeCents >= 10000n;
          saved.set(requestId, {
            ...previous,
            revision,
            items,
            spentAmount: cumulativeAmount,
            remainingAmount: outstandingAmount,
            settled,
            eligible: !settled,
            reconciliationState: outstandingCents < 0n ? "OVERAGE_RECORDED" :
              settled ? "BALANCED" : "UNLIQUIDATED",
            submissionCount: submissions.length,
            latestSubmissionId: submissionId,
            submissions,
            attachments: [],
          });
          return {
            ok: true, submissionId, revision, submissionTotal: spentAmount,
            spentAmount: cumulativeAmount, remainingAmount: outstandingAmount,
            replayed: false, submissionCount: submissions.length,
          };
        } finally {
          activeWrites -= 1;
        }
      }
      throw new Error("Unexpected RPC " + name);
    },
  };
  return {
    auth,
    api,
    writes,
    payloads,
    saved,
    get maxConcurrentWrites() {
      return maxConcurrentWrites;
    },
  };
}

test("one, two, and multiple requests submit sequentially with distinct idempotency keys", async () => {
  for (const count of [1, 2, 3]) {
    const f = fixture();
    const selected = requestIds.slice(0, count);
    const callbackResults = [];
    const result = await submitFRTLiquidationBatch({
      auth: f.auth,
      api: f.api,
      workspaceId,
      allowedRequestIds: requestIds,
      requests: makeRequests(selected),
      onResult: (item) => callbackResults.push(item.status + ":" + item.requestId),
    });

    assert.deepEqual(f.writes, selected);
    assert.equal(result.complete, true);
    assert.equal(result.succeeded.length, count);
    assert.equal(result.failed.length, 0);
    assert.equal(result.notAttempted.length, 0);
    assert.equal(callbackResults.length, count);
    assert.ok(callbackResults.every((item) => item.startsWith("SAVED:")));
    assert.equal(f.maxConcurrentWrites, 1, "financial writes must never overlap");
    const keys = f.payloads.map((item) => item.submissionKey);
    assert.equal(new Set(keys).size, count, "each request needs its own idempotency key");
    assert.deepEqual(keys, submissionKeys.slice(0, count));
    assert.ok(f.payloads.every((item) => item.payload.submissionMode === "PARTIAL"));
  }
});

test("request-level conflict is reported while later requests continue", async () => {
  const f = fixture({
    failures: new Map([
      [requestIds[1], { status: 409, message: "Revision conflict" }],
    ]),
  });
  const result = await submitFRTLiquidationBatch({
    auth: f.auth,
    api: f.api,
    workspaceId,
    allowedRequestIds: requestIds,
    requests: makeRequests(),
  });

  assert.deepEqual(f.writes, requestIds);
  assert.deepEqual(result.succeeded.map((item) => item.requestId), [
    requestIds[0],
    requestIds[2],
  ]);
  assert.deepEqual(result.failed.map((item) => item.requestId), [requestIds[1]]);
  assert.equal(result.complete, false);
  assert.equal(f.saved.get(requestIds[0]).revision, "2026-12-15T23:00:00.000Z");
  assert.equal(f.saved.get(requestIds[1]).revision, null);
  assert.equal(f.saved.get(requestIds[2]).revision, "2026-12-15T23:00:00.000Z");
});

test("signed-session and membership failures stop the remaining queue", async () => {
  for (const status of [401, 403]) {
    const f = fixture({
      failures: new Map([
        [requestIds[1], { status, message: "Signed session unavailable" }],
      ]),
    });
    const result = await submitFRTLiquidationBatch({
      auth: f.auth,
      api: f.api,
      workspaceId,
      allowedRequestIds: requestIds,
      requests: makeRequests(),
    });

    assert.deepEqual(f.writes, requestIds.slice(0, 2));
    assert.deepEqual(result.notAttempted.map((item) => item.requestId), [
      requestIds[2],
    ]);
    assert.equal(result.complete, false);
  }
});

test("duplicate request IDs are rejected before any financial write", async () => {
  const f = fixture();
  const requests = makeRequests(requestIds.slice(0, 2));
  requests[1] = { ...requests[1], requestId: requests[0].requestId };

  await assert.rejects(
    () =>
      submitFRTLiquidationBatch({
        auth: f.auth,
        api: f.api,
        workspaceId,
        allowedRequestIds: requestIds,
        requests,
      }),
    /valid and unique/,
  );
  assert.deepEqual(f.writes, []);
});

test("invalid later payload is rejected before the first request is written", async () => {
  const f = fixture();
  const requests = makeRequests(requestIds.slice(0, 2));
  requests[1] = { ...requests[1], items: [receipt("0.00")] };

  await assert.rejects(
    () =>
      submitFRTLiquidationBatch({
        auth: f.auth,
        api: f.api,
        workspaceId,
        allowedRequestIds: requestIds,
        requests,
      }),
    /positive amount/,
  );
  assert.deepEqual(f.writes, []);
});

test("duplicate submission keys are rejected before any financial write", async () => {
  const f = fixture();
  const requests = makeRequests(requestIds.slice(0, 2));
  requests[1] = { ...requests[1], submissionKey: requests[0].submissionKey };

  await assert.rejects(
    () =>
      submitFRTLiquidationBatch({
        auth: f.auth,
        api: f.api,
        workspaceId,
        allowedRequestIds: requestIds,
        requests,
      }),
    /submission identity is invalid/,
  );
  assert.deepEqual(f.writes, []);
});

test("ineligible snapshots are rejected before any financial write", async () => {
  const f = fixture();
  const requests = makeRequests(requestIds.slice(0, 2));
  requests[1] = {
    ...requests[1],
    snapshot: { ...requests[1].snapshot, eligible: false },
  };

  await assert.rejects(
    () =>
      submitFRTLiquidationBatch({
        auth: f.auth,
        api: f.api,
        workspaceId,
        allowedRequestIds: requestIds,
        requests,
      }),
    /not eligible/,
  );
  assert.deepEqual(f.writes, []);
});

test("presentation callback errors cannot interrupt or change financial outcomes", async () => {
  const f = fixture();
  const result = await submitFRTLiquidationBatch({
    auth: f.auth,
    api: f.api,
    workspaceId,
    allowedRequestIds: requestIds,
    requests: makeRequests(),
    onResult: () => {
      throw new Error("Presentation update failed");
    },
  });

  assert.equal(result.complete, true);
  assert.deepEqual(f.writes, requestIds);
  assert.equal(f.maxConcurrentWrites, 1);
});


test("company, workspace, or application context changes stop remaining writes", async () => {
  const f = fixture();
  let checks = 0;
  const result = await submitFRTLiquidationBatch({
    auth: f.auth,
    api: f.api,
    workspaceId,
    allowedRequestIds: requestIds,
    requests: makeRequests(),
    shouldContinue: () => {
      checks += 1;
      return checks === 1;
    },
  });

  assert.deepEqual(f.writes, [requestIds[0]]);
  assert.deepEqual(result.succeeded.map((item) => item.requestId), [requestIds[0]]);
  assert.deepEqual(result.notAttempted.map((item) => item.requestId), [
    requestIds[1],
    requestIds[2],
  ]);
  assert.match(result.notAttempted[0].message, /application context changed/);

  const stale = fixture();
  const stopped = await submitFRTLiquidationBatch({
    auth: stale.auth,
    api: stale.api,
    workspaceId,
    allowedRequestIds: requestIds,
    requests: makeRequests(),
    shouldContinue: () => {
      throw new Error("Context check unavailable");
    },
  });
  assert.deepEqual(stale.writes, []);
  assert.equal(stopped.notAttempted.length, 3);
});

test("request outside the signed list is rejected before any write", async () => {
  const f = fixture();
  await assert.rejects(
    () =>
      submitFRTLiquidationBatch({
        auth: f.auth,
        api: f.api,
        workspaceId,
        allowedRequestIds: requestIds.slice(0, 1),
        requests: makeRequests(requestIds.slice(0, 2)),
      }),
    /not in the signed company register/,
  );
  assert.deepEqual(f.writes, []);
});

test("a later batch submission adds to the saved cumulative balance and retains prior history", async () => {
  const priorId = "bbbbbbbb-bbbb-4bbb-8bbb-000000000001";
  const prior = {
    id: priorId,
    revision: "2026-12-14T10:00:00.000Z",
    submittedAt: "2026-12-14T10:00:00.000Z",
    totalSpent: "30.00",
    cumulativeSpentAmount: "30.00",
    remainingAmount: "70.00",
    reviewedAt: "2026-12-14T11:00:00.000Z",
    items: [receipt("30.00")],
    attachments: [],
  };
  const initial = {
    ...snapshot(requestIds[0]),
    revision: prior.revision,
    spentAmount: "30.00",
    remainingAmount: "70.00",
    reconciliationState: "UNLIQUIDATED",
    submissionCount: 1,
    latestSubmissionId: priorId,
    submissions: [prior],
  };
  const f = fixture({ initialSaved: new Map([[requestIds[0], initial]]) });
  const requests = makeRequests([requestIds[0]]);
  requests[0].snapshot = initial;
  const result = await submitFRTLiquidationBatch({
    auth: f.auth,
    api: f.api,
    workspaceId,
    allowedRequestIds: requestIds,
    requests,
  });
  const saved = f.saved.get(requestIds[0]);
  assert.equal(result.complete, true);
  assert.equal(saved.spentAmount, "40.00");
  assert.equal(saved.remainingAmount, "60.00");
  assert.equal(saved.submissionCount, 2);
  assert.equal(saved.submissions[0].id, priorId);
  assert.equal(saved.submissions[0].reviewedAt, prior.reviewedAt);
  assert.equal(saved.submissions[1].totalSpent, "10.00");
  assert.equal(saved.submissions[1].cumulativeSpentAmount, "40.00");
});

test("settled or zero-balance requests are rejected before any batch write", async () => {
  for (const invalid of [
    { settled: true, eligible: false, remainingAmount: "0.00" },
    { settled: false, eligible: true, remainingAmount: "0.00" },
  ]) {
    const f = fixture();
    const requests = makeRequests(requestIds.slice(0, 2));
    requests[1] = {
      ...requests[1],
      snapshot: { ...requests[1].snapshot, ...invalid },
    };
    await assert.rejects(
      () => submitFRTLiquidationBatch({
        auth: f.auth,
        api: f.api,
        workspaceId,
        allowedRequestIds: requestIds,
        requests,
      }),
      /not eligible|identity is invalid/,
    );
    assert.deepEqual(f.writes, []);
  }
});


test("duplicate shared and individual receipt bytes in a later request are rejected before any batch write", async () => {
  const f = fixture();
  const requests = makeRequests(requestIds.slice(0, 2));
  requests[1].files = [
    new File(["same bytes"], "receipt.pdf", { type: "application/pdf" }),
    new File(["same bytes"], "receipt.pdf", { type: "application/pdf" }),
  ];
  await assert.rejects(() => submitFRTLiquidationBatch({
    auth: f.auth, api: f.api, workspaceId,
    allowedRequestIds: requestIds, requests,
  }), /duplicate supporting document/);
  assert.deepEqual(f.writes, []);
});
