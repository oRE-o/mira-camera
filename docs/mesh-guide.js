// Editor-only paths, outside the rendered photo and recording surface.
import { buildMesh } from "./mesh.js?v=715";
import { matteAt } from "./smart.js";
import { protectLocks } from "./anchors.js?v=713";
import { guard } from "./renderer.js?v=715";

const coord = (p) => p.u.toFixed(1) + " " + p.v.toFixed(1);
export function drawGuide(el, boxes, canvas, mask, mirror, group, target, locks) {
  const w = canvas.width,
    h = canvas.height;
  const matte = mask ? matteAt(mask, w, h, mirror) : null;
  const active = group?.find((person) => person.id === target);
  el.setAttribute("viewBox", "0 0 " + w + " " + h);
  let fine = "",
    edge = "",
    nodes = "";
  for (const box of boxes) {
    const block = active ? guard(group, active, box.rig.key, box, w, h) : null;
    const mesh = buildMesh(box, w, h, matte, protectLocks(locks, box, w, h, block));
    if (!mesh) continue;
    const { vertices, cols, rows } = mesh;
    const at = (r, c) => vertices[r * cols + c];
    for (let r = 0; r < rows; r++) {
      if (r % 2 === 0) {
        for (let c = 3; c <= cols - 4; c++) fine += (c === 3 ? "M" : "L") + coord(at(r, c));
      }
      for (const c of [3, 5, 7, 9, 11]) {
        if (r > 0) {
          const line = "M" + coord(at(r - 1, c)) + "L" + coord(at(r, c));
          if (c === 3 || c === 11) edge += line;
          else fine += line;
        }
        if (r % 4 === 0 && (c === 3 || c === 11 || c === 7)) nodes += "M" + coord(at(r, c)) + "h0.01";
      }
    }
  }
  el.children[0].setAttribute("d", fine);
  el.children[1].setAttribute("d", edge);
  el.children[2].setAttribute("d", nodes);
}
