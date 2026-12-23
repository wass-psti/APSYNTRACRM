/** Small request identity helpers for the signed TradeLink Activity read. */
export function beginTradeLinkActivityRequest(state) {
  const previousRunId = Number.isSafeInteger(state.tradeLinkActivityRunId)
    ? state.tradeLinkActivityRunId
    : 0;
  const runId = previousRunId + 1;
  state.tradeLinkActivityRunId = runId;
  state.tradeLinkActivityBusy = true;
  state.tradeLinkActivityError = "";
  return runId;
}

export function finishTradeLinkActivityRequest(state, runId) {
  if (state.tradeLinkActivityRunId !== runId) return false;
  state.tradeLinkActivityBusy = false;
  return true;
}
