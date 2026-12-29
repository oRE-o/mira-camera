import test from "node:test";
import assert from "node:assert/strict";
import { editSession } from "../docs/session.js";
import { needsSubjectChoice } from "../docs/people.js";

test("color-only paste cannot transfer personal settings or positions", () => {
  const s = editSession(),
    old = {
      look: "l9",
      strength: 34,
      adjust: [1, 2, 3, 4, 5, 6],
      shapes: { face: { pin: [0.1, 0.3] } },
      blush: 84,
    },
    next = { target: 3, blush: 16, shapes: { eyes: { width: 5 } } };
  assert.equal(s.paste(next), false);
  s.copy(old);
  old.adjust[0] = 22;
  assert.ok(s.paste(next));
  assert.deepEqual(next, {
    look: "l9",
    strength: 34,
    adjust: [1, 2, 3, 4, 5, 6],
    target: 3,
    blush: 16,
    shapes: { eyes: { width: 5 } },
  });
  next.adjust[1] = 0;
  s.paste(next);
  assert.equal(next.adjust[1], 2);
});
test("only a matching full preset can be offered in the picker, never a color copy", () => {
  const s = editSession();
  const pack = { look: "pack4", pack: "pack4", strength: 85, adjust: [5] };
  assert.equal(s.suggestPreset(pack), "pack4");
  assert.equal(s.suggestPreset({ look: "pack4", pack: null }), null);
  assert.equal(s.suggestPreset({ look: "l0", pack: "pack4" }), null);
  s.copy(pack);
  assert.equal(s.suggestPreset(pack), null);
  const next = { pack: "pack1" };
  s.paste(next);
  assert.equal(s.suggestPreset(next), null);
  s.clear();
  assert.equal(s.suggestPreset(pack), "pack4");
});
test("draft restore is isolated, bounded, and cleared with the gallery", () => {
  const s = editSession(2);
  s.remember("assets/test.webp", { look: "l0" }, ["0"], [], {});
  assert.equal(s.has("assets/test.webp"), false);
  for (const i of [1, 2, 3]) s.remember("blob:" + i, { n: i }, ["one"], ["future"], { part: "face" });
  assert.equal(s.has("blob:1"), false);
  const saved = s.recall("blob:2");
  saved.state.n = 0;
  saved.past.length = 0;
  assert.deepEqual(s.recall("blob:2"), {
    state: { n: 2 },
    past: ["one"],
    future: ["future"],
    panel: { part: "face" },
  });
  s.copy({ look: "l0", strength: 75, adjust: [1] });
  s.clear();
  assert.equal(s.recall("blob:3"), null);
  assert.equal(s.canPaste, false);
});
test("guard small distant faces low in the source frame but allow portraits and group selection", () => {
  assert.equal(needsSubjectChoice([{ size: 0.09, y: 1.2 }], 0.56), true);
  assert.equal(needsSubjectChoice([{ size: 0.09, y: 0.25 }], 0.56), false);
  assert.equal(needsSubjectChoice([{ size: 0.28, y: 1.2 }], 0.56), false);
  assert.equal(
    needsSubjectChoice(
      [
        { size: 0.09, y: 1.2 },
        { size: 0.5, y: 0.4 },
      ],
      0.56,
    ),
    false,
  );
  assert.equal(needsSubjectChoice([], 1), false);
});
