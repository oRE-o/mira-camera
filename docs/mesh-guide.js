// Editor-only outlines. Use deformed coordinates, never paint on the canvas.
import { buildMesh } from "./mesh.js?v=800";
import { matteAt } from "./smart.js?v=800";
import { protectLocks } from "./anchors.js?v=713";
import { guard } from "./renderer.js?v=800";

const coord = (p) => p.u.toFixed(1) + " " + p.v.toFixed(1);
export function drawGuide(el, boxes, canvas, mask, mirror, group, target, locks) {
  const w = canvas.width,
    h = canvas.height;
  const matte = mask ? matteAt(mask, w, h, mirror) : null;
  const active = group?.find((person) => person.id === target);
  el.setAttribute("viewBox", "0 0 " + w + " " + h);
  let edge = "";
  for (const box of boxes) {
    const key = box.rig.key;
    const block = active ? guard(group, active, key, box, w, h) : null;
    const mesh = buildMesh(box, w, h, matte, protectLocks(locks, box, w, h, block));
    if (!mesh) continue;
    const { vertices, cols, rows } = mesh;
    const at = (r, c) => coord(vertices[r * cols + c]);
    const mid = (rows - 1) / 2;
    // The two short arcs frame the eyelids without crossing the pupil.
    // Leave the corners open, especially when eyes are close together.
    if (key === "eyes" || key === "nose" || key === "lips") {
      for (const sign of [-1, 1]) {
        const end = mid + sign * 2, tip = mid + sign * 6;
        edge += "M" + at(end, 3) + "C" + at(tip, 4) + " " + at(tip, 10) + " " + at(end, 11);
      }
    } else {
      for (const c of [3, cols - 4])
        for (let r = 1; r < rows - 1; r++) edge += (r === 1 ? "M" : "L") + at(r, c);
    }
  }
  el.firstElementChild.setAttribute("d", edge);
}
