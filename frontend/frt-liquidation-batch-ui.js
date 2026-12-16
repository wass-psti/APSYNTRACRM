/** CP-FRT-LIQUIDATION-01B — batch selection and per-request receipt presentation. */
import {
  renderFRTLiquidationForm,
  enhanceFRTLiquidationForm,
  collectFRTLiquidationForm,
} from "./frt-liquidation-ui.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const escape = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) =>
    ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character],
  );

export function renderFRTBatchSelection(requests = [], companyCode = "") {
  const rows = Array.isArray(requests)
    ? requests.filter((request) => uuid.test(request?.requestId || ""))
    : [];

  if (!rows.length)
    return '<p class="note">There are no requests in the current company register.</p>';

  return (
    '<p class="note">Select one or more requests for company ' +
    escape(companyCode) +
    ". The existing signed liquidation snapshot determines eligibility; no status is inferred from the register label.</p>" +
    '<div class="frt-liquidation-workspace frt-batch-selection-list" role="group" aria-label="Requests to liquidate">' +
    rows
      .map(
        (request) =>
          '<fieldset class="frt-receipt-row frt-batch-request-option"><legend><label><input type="checkbox" name="requestIds" value="' +
          escape(request.requestId) +
          '"> <strong>' +
          escape(request.title || "Untitled request") +
          "</strong></label></legend><p class=\"note\">" +
          escape(request.voucher || "No voucher") +
          " · " +
          escape(request.status || "Status unavailable") +
          " · Needed " +
          escape(request.dateNeeded || "—") +
          "</p></fieldset>",
      )
      .join("") +
    "</div>" +
    '<p class="note">Requests from other companies are handled in their own company context. Ineligible or unavailable requests are excluded before the batch form opens.</p>'
  );
}

export function renderFRTBatchLiquidationForm(candidates = [], excluded = []) {
  const excludedMarkup = excluded.length
    ? '<section class="frt-batch-excluded" role="status"><strong>Not included in this batch</strong><ul>' +
      excluded
        .map(
          (item) =>
            "<li><strong>" +
            escape(item.request?.title || item.request?.voucher || "Selected request") +
            "</strong> — " +
            escape(item.reason || "The signed liquidation snapshot was unavailable.") +
            "</li>",
        )
        .join("") +
      "</ul></section>"
    : "";

  return (
    '<div class="frt-batch-liquidation" data-frt-batch-liquidation>' +
    '<p class="note">Each request keeps its own receipt lines, notes, and supporting documents. Requests are submitted sequentially through the existing signed single-request contract. Partial completion is possible; each result is shown beside its request.</p>' +
    excludedMarkup +
    candidates
      .map(({ request, snapshot }) => {
        const requestId = escape(request.requestId);
        return (
          '<section class="frt-reference-card frt-batch-request-card" data-frt-batch-request-card data-request-id="' +
          requestId +
          '">' +
          '<header class="frt-reference-card-head"><div><label class="frt-batch-include"><input type="checkbox" id="frt-batch-include-' + requestId + '" name="frtBatchInclude-' + requestId + '" data-frt-batch-include checked><strong>' +
          escape(request.title || "Untitled request") +
          "</strong></label><p>" +
          escape(request.voucher || "No voucher") +
          " · " +
          escape(request.status || "Status unavailable") +
          '</p></div><span class="frt-ref-status is-working" data-frt-batch-status role="status" aria-live="polite">Ready to submit</span></header>' +
          '<div class="frt-reference-card-body">' +
          renderFRTLiquidationForm(snapshot).replace('id="frt-liquidation-documents"', 'id="frt-liquidation-documents-' + requestId + '"') +
          "</div></section>"
        );
      })
      .join("") +
    "</div>"
  );
}

const cardState = new WeakMap();
const modalBusy = new WeakMap();

export function enhanceFRTBatchLiquidationForm(modal, { downloadAttachment } = {}) {
  const cards = [...(modal?.querySelectorAll("[data-frt-batch-request-card]") || [])];

  for (const card of cards) {
    const requestId = card.dataset.requestId;
    const include = card.querySelector("[data-frt-batch-include]");
    if (!include) continue;

    enhanceFRTLiquidationForm(card, {
      downloadAttachment: (attachmentId) =>
        downloadAttachment?.(requestId, attachmentId),
    });

    const controls = [
      ...card.querySelectorAll("input, select, textarea, button"),
    ].filter((control) => control !== include);
    const originalDisabled = new Map(
      controls.map((control) => [control, control.disabled]),
    );
    cardState.set(card, { include, controls, originalDisabled });
    include.addEventListener("change", () =>
      setFRTBatchLiquidationBusy(modal, modalBusy.get(modal) === true),
    );
  }

  setFRTBatchLiquidationBusy(modal, false);
}

export function collectFRTBatchLiquidationForm(modal) {
  const cards = [...(modal?.querySelectorAll("[data-frt-batch-request-card]") || [])];
  return cards
    .filter((card) => {
      const state = cardState.get(card);
      return (
        state?.include.checked &&
        card.dataset.frtBatchCompleted !== "true" &&
        card.dataset.frtBatchNeedsRefresh !== "true"
      );
    })
    .map((card) => ({
      requestId: card.dataset.requestId,
      ...collectFRTLiquidationForm(card),
    }));
}

export function updateFRTBatchRequestStatus(modal, result) {
  const card = [
    ...(modal?.querySelectorAll("[data-frt-batch-request-card]") || []),
  ].find((item) => item.dataset.requestId === result?.requestId);
  if (!card) return;

  const status = card.querySelector("[data-frt-batch-status]");
  if (result.status === "SAVED") {
    card.dataset.frtBatchCompleted = "true";
    const state = cardState.get(card);
    if (state) state.include.checked = false;
    if (status) status.textContent = "Saved and verified";
    return;
  }

  card.dataset.frtBatchNeedsRefresh = "true";
  const state = cardState.get(card);
  if (state) state.include.checked = false;
  if (status) {
    const prefix =
      result.status === "NOT_ATTEMPTED" ? "Not attempted" : "Not confirmed";
    status.textContent =
      prefix +
      (result.message ? ": " + String(result.message).slice(0, 150) : ".") +
      " Refresh and inspect the saved receipts before submitting again.";
  }
}

export function setFRTBatchLiquidationBusy(modal, busy) {
  if (!modal || typeof modal.querySelectorAll !== "function") return;
  modalBusy.set(modal, busy === true);
  const cards = [...(modal?.querySelectorAll("[data-frt-batch-request-card]") || [])];
  for (const card of cards) {
    const state = cardState.get(card);
    if (!state) continue;

    const completed =
      card.dataset.frtBatchCompleted === "true" ||
      card.dataset.frtBatchNeedsRefresh === "true";
    if (busy) {
      state.include.disabled = true;
      state.controls.forEach((control) => {
        control.disabled = true;
      });
      continue;
    }

    state.include.disabled = completed;
    state.controls.forEach((control) => {
      control.disabled =
        completed ||
        !state.include.checked ||
        state.originalDisabled.get(control) === true;
    });
  }
}
