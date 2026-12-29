import { parsePreset } from "./presets.js?v=713";

// The stored array contains portable v2 files, never session IDs. A photo or
// its undo history can still refer to a color after its card is removed.
export function createPresetStore(storage = () => localStorage) {
  const key = "mira.presets";
  const presets = [];
  const archive = new Map();
  let seq = 0;
  function register(item) {
    const entry = { ...parsePreset(item), item, id: "user" + seq++ };
    archive.set(entry.id, entry);
    return entry;
  }

  // Another tab may have saved a preset since this editor opened. Read
  // again at confirmation and match complete records, not names or indexes.
  function latest() {
    const items = JSON.parse(storage().getItem(key) ?? "[]");
    if (!Array.isArray(items)) throw new TypeError("Invalid preset list");
    const unmatched = new Map();
    for (const entry of presets) {
      if (entry.temporary) continue;
      const value = JSON.stringify(entry.item);
      if (!unmatched.has(value)) unmatched.set(value, []);
      unmatched.get(value).push(entry);
    }
    const rows = items.map((item) => ({
      item,
      entry: unmatched.get(JSON.stringify(item))?.shift(),
    }));
    return { rows, unmatched };
  }

  function display(rows) {
    const visible = presets.filter((entry) => entry.temporary);
    for (const { item, entry } of rows) {
      try {
        visible.push(entry ?? register(item));
      } catch {
        // Preserve unreadable or newer formats on disk without rendering them.
      }
    }
    presets.length = 0;
    for (const entry of visible) presets.push(entry);
  }

  function commit(rows) {
    storage().setItem(key, JSON.stringify(rows.map((row) => row.item)));
    display(rows);
  }

  function add(item) {
    const entry = register(item);
    try {
      const { rows } = latest();
      commit([{ item, entry }, ...rows]);
    } catch {
      // A large LUT can still be tried or downloaded in this tab.
      entry.temporary = true;
      presets.unshift(entry);
    }
    return entry;
  }

  function remove(entry) {
    const index = presets.indexOf(entry);
    if (index < 0) return "changed";
    if (entry.temporary) {
      presets.splice(index, 1);
      return "removed";
    }
    try {
      const { rows, unmatched } = latest();
      // If even one byte-identical copy disappeared elsewhere, don't risk
      // removing another copy with an out-of-date confirmation.
      if (unmatched.get(JSON.stringify(entry.item))?.length) {
        display(rows);
        return "changed";
      }
      commit(rows.filter((row) => row.entry !== entry));
      return "removed";
    } catch {
      return "failed";
    }
  }

  try {
    display(latest().rows);
  } catch {
    // Private browsing can deny reads as well as writes.
  }
  return { presets, archive, add, remove };
}
