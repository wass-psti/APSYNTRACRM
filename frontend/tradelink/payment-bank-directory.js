import { validUuid } from "../data.js";
import { TRADELINK_BOARD_ID } from "../tradelink-board-items.js";
import { TradeLinkDomainClient } from "../tradelink-domain-client.js?v=cp-tl-account-approval-01-20261202-01-cp-tl-use-time-03a-20261210-cp-signed-context-01a-cp-tl-payment-banks-01";
import { TRADELINK_CURRENCIES } from "../tradelink-finance.js";
import { isTradeLinkCompanyProfileId } from "../tradelink-official-templates.js";

function option(row) {
  if (!validUuid(row?.id) || !["bank", "accountName", "accountType", "lastFour"].every(key =>
    typeof row[key] === "string" && row[key].length && row[key].length <= 160
  ) || row.lastFour.length > 4) throw new Error("Invalid payment bank option.");
  return { id: row.id, bank: row.bank, accountName: row.accountName, accountType: row.accountType, lastFour: row.lastFour };
}

export function createTradeLinkPaymentBankDirectory({ api, auth, getContext, canConfigure = false }) {
  const domain = new TradeLinkDomainClient({ api, auth });
  async function run({ issuerId, currency }, operation, extra = {}) {
    if (!isTradeLinkCompanyProfileId(issuerId) || !TRADELINK_CURRENCIES.includes(currency)) {
      throw new Error("Invalid TradeLink payment bank scope.");
    }
    const start = getContext();
    const token = auth.accessToken;
    const actor = auth.userId;
    if (!start?.workspaceId || !actor || !token) throw new Error("TradeLink session changed.");
    const stillCurrent = () => {
      const current = getContext();
      return !!current && current.workspaceId === start.workspaceId && current.route === start.route &&
        auth.accessToken === token && auth.userId === actor;
    };
    const session = operation === "list"
      ? await domain.documentReadSession()
      : await domain.session({ expectedWorkspaceId: start.workspaceId });
    if (!stillCurrent() || session.workspaceId !== start.workspaceId || session.actorId !== actor ||
      (operation !== "list" && (!canConfigure || !session.canManage))) throw new Error("TradeLink payment bank access denied.");
    const value = await api.rpc("tl05_payment_banks", {
      p_board_id: TRADELINK_BOARD_ID, p_issuer: issuerId, p_currency: currency, p_operation: operation, ...extra,
    });
    if (!stillCurrent()) throw new Error("TradeLink session changed.");
    return value;
  }
  const list = async scope => {
    const rows = await run(scope, "list");
    if (!Array.isArray(rows)) throw new Error("Invalid payment bank list.");
    return rows.map(option);
  };
  if (!canConfigure) return Object.freeze({ list });
  return Object.freeze({
    list,
    create: async (scope, fields) => option(await run(scope, "create", { p_fields: fields })),
    retire: async (scope, id) => {
      if (!validUuid(id)) throw new Error("Invalid payment bank account.");
      if (option(await run(scope, "retire", { p_account_id: id })).id !== id) {
        throw new Error("Payment bank change could not be verified.");
      }
    },
  });
}
