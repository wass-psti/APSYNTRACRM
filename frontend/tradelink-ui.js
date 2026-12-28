/**
 * CP-TL-NATIVE-01 — TradeLink semantic renderer entrypoint.
 *
 * The existing TradeLink application renderer owns the source-aligned
 * semantic HTML and remains the single presentation implementation.
 * This module exposes that renderer through the explicit *-ui.js contract
 * used by the TimeTracker native integration. Host state and all domain
 * events remain in frontend/app.js.
 */
export * from './tradelink-application.js?v=cp-tl-account-approval-01-20261202-01-cp-crm-dropdown-02a2-20261205-cp-tl-shared-visibility-02-20261210-cp-tl-use-time-02a-20261210-cp-tl-use-time-ui-01-20261210-cp-tl-use-time-03a-20261210-cp-tl-react-02a-20261210-cp-signed-context-01a-cp-tl-repeat-document-01a-cp-tl-print-shared-01a-20261216-cp-tl-row-actions-02-cp-tl-monday-form-parity-01-cp-tl-party-picker-01-cp-tl-payment-banks-01-cp-tl-quote-layout-01-cp-tl-rich-desc-01-cp-global-refresh-02b-cp-global-refresh-02c';
