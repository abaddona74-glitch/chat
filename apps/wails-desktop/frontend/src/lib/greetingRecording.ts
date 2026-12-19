/** The user's own auto-answer greeting. It stays on this device; IndexedDB, as it is too big for localStorage. */
export type GreetingRecording = { blob: Blob; seconds: number };

const STORE = "greeting";
const KEY = "auto-answer";

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open("chat-auto-answer", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

export const loadGreeting = async (): Promise<GreetingRecording | null> =>
  (await run<GreetingRecording | undefined>("readonly", (store) => store.get(KEY))) ?? null;

export const saveGreeting = (recording: GreetingRecording | null) =>
  run<unknown>("readwrite", (store) => (recording ? store.put(recording, KEY) : store.delete(KEY)));
