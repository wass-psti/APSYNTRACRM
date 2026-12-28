# CP-GLOBAL-REFRESH-02B — Retire obsolete TradeLink refresh probe
The temporary six-document historical import was retired at the database
layer by the existing `scripts/tradelink-migration/six-import-retire.sql`.
The All Documents loader still called its availability RPC on every eligible
General Manager refresh, including background refresh. Remove that unavailable
client action and probe. Do not rerun the import, delete history, or change
database objects.

Acceptance: repeated authorized GM register loads issue no retired RPC,
ordinary management checks and document query results remain intact, stale
cached availability flags cannot expose the retired button, and the normal
TradeLink module graph uses consistent cache versions. Full frontend, signed
acceptance and existing hosted release checks remain mandatory.

A separate next gate should preserve the current signed page, filters,
selection and preview during TradeLink background refresh; the current
background call uses the foreground list-loading path. Test concurrent
changes before modifying this behavior.
