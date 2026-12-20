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
        const response = kind === "supplier"
          ? await repository.catalog("suppliers", { query: term, limit: 12 })
          : await repository.clients({ query: term, limit: 12 });
        return response.items.filter(row => kind === "client" || row.status === "active")
          .map(row => ({ id: row.id, name: row.name,
            secondary: kind === "client" && typeof row.address === "string" ? row.address : "" }));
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
