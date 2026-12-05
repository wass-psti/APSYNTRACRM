/**
 * CP-TL-NATIVE-01 — TradeLink semantic renderer entrypoint.
 *
 * The existing TradeLink application renderer owns the source-aligned
 * semantic HTML and remains the single presentation implementation.
 * This module exposes that renderer through the explicit *-ui.js contract
 * used by the TimeTracker native integration. Host state and all domain
 * events remain in frontend/app.js.
 */
export * from './tradelink-application.js?v=cp-tl-account-approval-01-20261202-01-cp-crm-dropdown-02a1-20261205';
