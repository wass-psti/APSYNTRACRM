/** Reuse the current actor's existing signed registry; no directory writes. */
export function createTradeLinkPartyDirectory(withRegistry) {
  const recognized = kind => kind === "client" || kind === "supplier";
  const primaryContact = rows => {
    const matched = Array.isArray(rows) ? rows.filter(row => row?.isPrimary === true) : [];
    const contact = matched.length === 1 ? matched[0] : null;
    return { contact: contact?.name || "", email: contact?.email || "", phone: contact?.phone || "" };
  };
  return Object.freeze({
    async search(kind, query) {
      const term = typeof query === "string" ? query.trim() : "";
      if (!recognized(kind) || term.length < 2 || term.length > 120) return [];
      return withRegistry(async repository => {
        const limit = 12;
        const option = row => ({
          id: row.id, name: row.name,
          secondary: kind === "client" && typeof row.address === "string" ? row.address : "",
        });
        if (kind === "client") {
          const { items } = await repository.clients({ query: term, limit });
          return items.map(option);
        }
        const active = new Map();
        const pageSize = 25;
        for (let offset = 0; offset < 100; offset += pageSize) {
          const { items, count } = await repository.catalog("suppliers", { query: term, limit: pageSize, offset });
          for (const row of items) if (row.status === "active") active.set(row.id, option(row));
          if (active.size >= limit || offset + items.length >= count || items.length < pageSize) break;
          if (offset + pageSize >= 100 && active.size === 0) {
            throw Object.assign(new Error("Refine the supplier search."), { code: "TL_SUPPLIER_SEARCH_LIMIT" });
          }
        }
        return [...active.values()].slice(0, limit);
      });
    },
    async read(kind, id) {
      if (!recognized(kind) || typeof id !== "string" || !id) throw Error("Unknown TradeLink directory entry.");
      return withRegistry(async repository => {
        if (kind === "supplier") {
          const { items } = await repository.catalog("suppliers", { id, limit: 1 });
          const row = items[0];
          if (row?.id !== id || row.status !== "active") throw Error("Supplier is no longer active.");
          return { id, name: row.name, ...primaryContact(row.contacts) };
        }
        const detail = await repository.clientDetail(id);
        const contacts = await repository.clientRecords(id, "contacts", { limit: 100 });
        return { id, name: detail.client.name, address: detail.client.address || "",
          ...(contacts.nextCursor === null ? primaryContact(contacts.items) : {}) };
      });
    },
  });
}
