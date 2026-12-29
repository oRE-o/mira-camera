import test from "node:test";
import assert from "node:assert/strict";
import { makePreset, starterPresets } from "../docs/presets.js";
import { createPresetStore } from "../docs/preset-store.js";

const item = (i) => makePreset("Silver & Gold", starterPresets[i].settings, starterPresets[i]);
const [a, b, c] = [0, 1, 2].map(item);
function disk(data) {
  return {
    value: JSON.stringify(data),
    getItem(key) {
      assert.equal(key, "mira.presets");
      return this.value;
    },
    setItem(key, value) {
      assert.equal(key, "mira.presets");
      if (this.full) throw new Error("Storage full");
      this.value = value;
    },
  };
}

test("two editors with same-name presets only change the selected record", () => {
  const saved = disk([a, b]);
  const first = createPresetStore(() => saved);
  const second = createPresetStore(() => saved);
  const [shared, selected] = first.presets;
  second.add(c);
  assert.equal(first.remove(selected), "removed");
  assert.deepEqual(JSON.parse(saved.value), [c, a]);
  assert.equal(first.presets[1], shared);
  assert.equal(first.archive.get(selected.id), selected, "old photo colors survive deletion");
  second.add(a);
  assert.deepEqual(JSON.parse(saved.value), [a, c, a], "saving cannot resurrect a deleted preset");
  assert.equal(second.remove(second.presets[0]), "removed");
  assert.deepEqual(JSON.parse(saved.value), [c, a]);
});

test("a stale confirmation never deletes a second identical copy or a same-name replacement", () => {
  const saved = disk([a, a, b]);
  const store = createPresetStore(() => saved);
  const [first, , other] = store.presets;
  saved.value = JSON.stringify([a, b]);
  assert.equal(store.remove(first), "changed");
  assert.deepEqual(JSON.parse(saved.value), [a, b]);
  assert.equal(store.presets[1], other);
  saved.value = JSON.stringify([a, c]);
  assert.equal(store.remove(other), "changed");
  assert.deepEqual(JSON.parse(saved.value), [a, c]);
  assert.deepEqual(store.presets.map((p) => p.item), [a, c]);
});

test("a failed write leaves the selected card available for retry, including its original id", () => {
  const saved = disk([a, b]);
  const store = createPresetStore(() => saved);
  const [first, second] = store.presets;
  saved.full = true;
  assert.equal(store.remove(second), "failed");
  assert.deepEqual(store.presets, [first, second]);
  assert.deepEqual(JSON.parse(saved.value), [a, b]);
  const temporary = store.add(b);
  assert.equal(temporary.temporary, true);
  assert.equal(store.remove(temporary), "removed");
  assert.deepEqual(JSON.parse(saved.value), [a, b]);
  saved.full = false;
  assert.equal(store.remove(second), "removed");
  assert.deepEqual(store.presets, [first]);
  assert.deepEqual(JSON.parse(saved.value), [a]);
});

test("unknown records survive edits and a damaged list is never treated as an empty list", () => {
  const newer = { format: "mira.look", version: 3 };
  const saved = disk([newer, a, null]);
  const store = createPresetStore(() => saved);
  assert.equal(store.presets.length, 1);
  store.add(b);
  assert.deepEqual(JSON.parse(saved.value), [b, newer, a, null]);
  assert.equal(store.remove(store.presets[1]), "removed");
  assert.deepEqual(JSON.parse(saved.value), [b, newer, null]);
  saved.value = "{";
  assert.equal(store.remove(store.presets[0]), "failed");
  assert.equal(store.add(c).temporary, true);
  assert.equal(saved.value, "{");
  assert.equal(createPresetStore(() => saved).presets.length, 0);
});
