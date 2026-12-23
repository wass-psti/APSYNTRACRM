import { commit, initial, type Round, type Mode, type Edit } from "./selection";
let database: Promise<IDBDatabase> | undefined;
function open() {
  return (database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("PaseoGrandRaffle", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("rounds");
    request.onsuccess = () => resolve(request.result);
    request.onerror = request.onblocked = () =>
      reject(
        Error(
          "Cannot open event storage. Close older tabs and check site storage permissions.",
        ),
      );
  }));
}
// IndexedDB serializes readwrite transactions on this store across every tab.
// Publish only after the durability boundary, never on put success.
export async function transact(
  mode: Mode,
  change?: { revision: string; edit: Edit },
) {
  const db = await open();
  return new Promise<{ data: Round; message: string }>((resolve, reject) => {
    const tx = db.transaction("rounds", change ? "readwrite" : "readonly", {
      durability: "strict",
    });
    const store = tx.objectStore("rounds"),
      request = store.get(mode);
    let data: Round,
      message = "",
      failure: unknown;
    tx.onabort = () =>
      reject(
        failure ||
          Error(
            "Storage failed. Check free space and browser permissions before continuing.",
          ),
      );
    tx.oncomplete = () => resolve({ data, message });
    request.onsuccess = () => {
      try {
        data = request.result ?? initial();
        if (change) {
          message = commit(data, change.revision, change.edit) || "";
          store.put(data, mode);
        }
      } catch (e) {
        failure = e;
        tx.abort();
      }
    };
  });
}
