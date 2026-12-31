/** CP-FRT-LIQUIDATION-01B — sequential batch orchestration over existing signed single-request writes. */
import { validateFRTReceipts, submitFRTLiquidation } from "./frt-liquidation.js";
import { validateLiquidationFiles } from "./frt-liquidation-attachments.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const amount = /^\d{1,12}(?:\.\d{1,2})?$/;
const cents = (value) => {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
};

function prepareBatchRequest(request, workspaceId, allowedRequestIds, seenRequests, seenKeys) {
  const requestId = request?.requestId;
  const snapshot = request?.snapshot;
  const submissionKey = request?.submissionKey;
  const notes = request?.notes ?? "";
  const files = request?.files ?? [];

  if (!uuid.test(requestId || "") || seenRequests.has(requestId))
    throw fail("Batch request IDs must be valid and unique.");
  seenRequests.add(requestId);

  if (!Array.isArray(allowedRequestIds) || !allowedRequestIds.includes(requestId))
    throw fail("A selected request is not in the signed company register.", 403);

  if (
    !uuid.test(submissionKey || "") ||
    seenKeys.has(submissionKey) ||
    snapshot?.workspaceId !== workspaceId ||
    snapshot?.requestId !== requestId ||
    snapshot?.eligible !== true ||
    snapshot?.settled !== false ||
    typeof snapshot?.remainingAmount !== "string" ||
    !amount.test(snapshot.remainingAmount) ||
    cents(snapshot.remainingAmount) <= 0n
  )
    throw fail("A selected request is not eligible or its submission identity is invalid.", 409);
  seenKeys.add(submissionKey);

  if (typeof notes !== "string" || notes.length > 2000 || !Array.isArray(files))
    throw fail("Batch notes or supporting documents are invalid.");

  if (snapshot.detailVersion !== undefined && snapshot.detailVersion !== 1)
    throw fail("The selected request uses an unsupported liquidation detail version. Refresh Fund Tracker.", 409);

  const extended = snapshot.detailVersion === 1;
  const validated = validateFRTReceipts(request.items, { extended });

  if (extended) {
    if (!Array.isArray(snapshot.attachments))
      throw fail("The supporting-document snapshot is unavailable. Refresh before submitting.", 409);
    validateLiquidationFiles(files, snapshot.attachments.length);
  } else if (files.length) {
    throw fail("Supporting documents are not available for this older liquidation record. Refresh Fund Tracker.", 409);
  }

  return {
    requestId,
    snapshot,
    items: validated.items,
    notes,
    files,
    submissionKey,
  };
}

/** Preflight duplicate files before any request is committed.
 * Different requests may legitimately share the same document. Hash only
 * files with identical name, type and size within a request, and reuse that
 * digest for a shared File instance.
 */
async function rejectDuplicateBatchDocuments(prepared) {
  const digestCache = new WeakMap();
  const digest = (file) => {
    if (!digestCache.has(file)) {
      digestCache.set(file, (async () => {
        const bytes = await file.arrayBuffer();
        if (!(bytes instanceof ArrayBuffer) || bytes.byteLength !== file.size)
          throw fail("Supporting document bytes changed.");
        const hash = await globalThis.crypto.subtle.digest("SHA-256", bytes);
        return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
      })());
    }
    return digestCache.get(file);
  };
  for (const request of prepared) {
    const groups = new Map();
    for (const file of request.files) {
      const key = JSON.stringify([file.name, file.type, file.size]);
      const group = groups.get(key) || [];
      group.push(file);
      groups.set(key, group);
    }
    for (const files of groups.values()) {
      if (files.length < 2) continue;
      const seen = new Set();
      for (const file of files) {
        const hash = await digest(file);
        if (seen.has(hash))
          throw fail("Remove the duplicate supporting document from the shared or individual selection.");
        seen.add(hash);
      }
    }
  }
}

/**
 * Submit each request independently and in order.
 *
 * All selected payloads are validated before the first financial write. A
 * request-level failure does not roll back prior submissions or prevent later
 * requests from being attempted. There is intentionally no cross-request transaction.
 * Authentication/membership failures or stale application context stop the remaining queue. No automatic retry is performed.
 */
export async function submitFRTLiquidationBatch({
  auth,
  api,
  transport,
  workspaceId,
  allowedRequestIds,
  requests,
  onResult,
  shouldContinue,
} = {}) {
  if (!uuid.test(workspaceId || "") || !Array.isArray(requests) || requests.length < 1)
    throw fail("Select at least one valid request for batch liquidation.");

  const seenRequests = new Set();
  const seenKeys = new Set();
  const prepared = requests.map((request) =>
    prepareBatchRequest(request, workspaceId, allowedRequestIds, seenRequests, seenKeys),
  );

  await rejectDuplicateBatchDocuments(prepared);

  const results = [];
  let stopQueue = false;
  let stopReason = "";

  const notify = async (result) => {
    if (typeof onResult !== "function") return;
    try {
      await onResult(result);
    } catch {
      // Presentation callbacks must not change the financial submission outcome.
    }
  };

  for (let index = 0; index < prepared.length; index += 1) {
    const request = prepared[index];

    if (stopQueue) {
      const result = {
        requestId: request.requestId,
        status: "NOT_ATTEMPTED",
        message: stopReason || "Not attempted because the signed session or membership check failed for an earlier request.",
      };
      results.push(result);
      await notify(result);
      continue;
    }

    if (typeof shouldContinue === "function") {
      let canContinue = false;
      try {
        canContinue = (await shouldContinue({
          requestId: request.requestId,
          index,
        })) === true;
      } catch {
        canContinue = false;
      }

      if (!canContinue) {
        stopQueue = true;
        stopReason =
          "Not attempted because the current company, workspace, or application context changed.";
        const result = {
          requestId: request.requestId,
          status: "NOT_ATTEMPTED",
          message: stopReason,
        };
        results.push(result);
        await notify(result);
        continue;
      }
    }

    try {
      const saved = await submitFRTLiquidation({
        auth,
        api,
        transport,
        workspaceId,
        requestId: request.requestId,
        allowedRequestIds,
        snapshot: request.snapshot,
        items: request.items,
        notes: request.notes,
        files: request.files,
        submissionKey: request.submissionKey,
      });
      const result = { requestId: request.requestId, status: "SAVED", saved };
      results.push(result);
      await notify(result);
    } catch (error) {
      const result = {
        requestId: request.requestId,
        status: "FAILED",
        statusCode: Number.isInteger(error?.status) ? error.status : null,
        message: error?.message || "Liquidation submission could not be confirmed.",
      };
      results.push(result);
      await notify(result);
      if (error?.status === 401 || error?.status === 403) {
        stopQueue = true;
        stopReason =
          "Not attempted because the signed session or membership check failed for an earlier request.";
      }
    }
  }

  const succeeded = results.filter((result) => result.status === "SAVED");
  const failed = results.filter((result) => result.status === "FAILED");
  const notAttempted = results.filter((result) => result.status === "NOT_ATTEMPTED");

  return {
    results,
    succeeded,
    failed,
    notAttempted,
    complete: failed.length === 0 && notAttempted.length === 0,
  };
}
