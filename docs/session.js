// In-memory only. Drafts store edit values keyed by the original blob URL.
// No face embeddings, tracking results, decoded bitmaps or files in this map.
export function editSession(limit = 12) {
  const drafts = new Map();
  let color = null;
  return {
    remember(key, state, past, future, panel) {
      if (!key || !key.startsWith("blob:")) return;
      drafts.delete(key);
      if (!past.length && !future.length) return;
      drafts.set(key, JSON.stringify({ state, past, future, panel }));
      if (drafts.size > limit) drafts.delete(drafts.keys().next().value);
    },
    has(key) {
      return drafts.has(key);
    },
    recall(key) {
      return drafts.has(key) ? JSON.parse(drafts.get(key)) : null;
    },
    clear() {
      drafts.clear();
      color = null;
    },
    get canPaste() {
      return Boolean(color);
    },
    carryPreset({ look, pack }) {
      // A preset can also be the source of a color-only copy.
      // Never restore its face, body, sticker or pin data on the next photo.
      return Boolean(pack && pack === look && color?.look !== look);
    },
    copy({ look, strength, adjust }) {
      color = { look, strength, adjust: [...adjust] };
    },
    paste(state) {
      if (!color) return false;
      Object.assign(state, color, { adjust: [...color.adjust] });
      return true;
    },
  };
}
