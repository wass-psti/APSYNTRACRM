// Synthetic prototype persistence only. Never use for production discussions or credentials.
export function createDemoStorage(storage, accountId) {
  const key = accountId ? 'intracom-demo:v1:' + accountId : '';
  return {
    load() {
      if (!key) return null;
      try {
        const value = JSON.parse(storage.getItem(key));
        if (value?.version !== 1 || !Array.isArray(value.threads) ||
            !Array.isArray(value.notifications) || !Number.isSafeInteger(value.nextId) ||
            value.nextId < 7 || !value.drafts || !value.preferences) return null;
        return value;
      } catch { return null; }
    },
    save(state) {
      if (!key) return false;
      try {
        storage.setItem(key, JSON.stringify({...state, version:1}));
        return true;
      } catch { return false; }
    }
  };
}
