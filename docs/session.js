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
    suggestPreset({ look, pack }) {
      // A copied grade does not imply an invitation to reuse personal edits.
      return pack && pack === look && color?.look !== look ? pack : null;
    },
    copy({ look, strength, adjust, sampling }) {
      color = { look, strength, adjust: [...adjust], ...(sampling ? { sampling } : {}) };
    },
    paste(state) {
      if (!color) return false;
      delete state.sampling;
      Object.assign(state, color, { adjust: [...color.adjust] });
      return true;
    },
  };
}
