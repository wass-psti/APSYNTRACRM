/**
 * CP-TL-NATIVE-01 — TradeLink native domain adapter entrypoint.
 *
 * The existing TradeLinkDomainClient remains the single implementation of
 * signed RPC transport, session/workspace checks, payload validation and
 * authoritative domain projections. This module gives the host application
 * the same explicit *-native.js contract used by TimeTracker without
 * introducing a second client, RPC implementation or state store.
 *
 * Keep the legacy domain-client exports available for existing consumers.
 */
export * from './tradelink-domain-client.js?v=cp-tl-account-approval-01-20261202-01-cp-tl-use-time-03a-20261210-cp-signed-context-01a-cp-tl-payment-banks-01';
export {TradeLinkDomainClient as TradeLinkNativeClient} from './tradelink-domain-client.js?v=cp-tl-account-approval-01-20261202-01-cp-tl-use-time-03a-20261210-cp-signed-context-01a-cp-tl-payment-banks-01';
