// Keep colour samples only. Image metadata and the source effect package
// never enter storage. A denied transaction leaves the look usable in memory.
import { safeName } from "./color.js?v=900";
export const budget = 32 * 1024 ** 2;

function transaction(mode, work) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("mira.luts", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("colors", { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("colors", mode);
        tx.onabort = () => reject(tx.error);
        const result = work(tx.objectStore("colors"));
        tx.oncomplete = () => resolve(result?.result);
      } catch (err) {
        reject(err);
      } finally {
        db.close();
      }
    };
  });
}

export async function savedLuts() {
  const colors = await transaction("readonly", (store) => store.getAll());
  let total = 0;
  return colors.reverse().filter(({ id, name, table, size }) => {
    try {
      total += table.byteLength;
      return (
        /^lut\d+-\d+$/.test(id) &&
        safeName(name) === name &&
        (table instanceof Uint8Array || table instanceof Float32Array) &&
        Number.isInteger(size) &&
        size >= 2 &&
        size <= 65 &&
        table.length === 3 * size ** 3 &&
        total <= budget
      );
    } catch {
      return false;
    }
  });
}

export function persistLuts(looks) {
  return transaction("readwrite", (store) => {
    // Account for imports from another tab inside this same transaction.
    let used = looks.reduce((sum, look) => sum + look.table.byteLength, 0);
    if (used > budget) return store.transaction.abort();
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        for (const look of looks) store.add(look);
        return;
      }
      used += cursor.value.table.byteLength;
      if (used > budget) store.transaction.abort();
      else cursor.continue();
    };
  });
}
export function eraseLut(id) {
  return transaction("readwrite", (store) => store.delete(id));
}
