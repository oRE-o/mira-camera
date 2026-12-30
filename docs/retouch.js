// All geometry is local to the current preview. Pixels outside the selected
// face never enter the output patch. No face descriptors are saved.
const unit = (v) => Math.min(1, Math.max(0, v));
const ramp = (v) => {
  const t = unit(v);
  return t * t * (3 - 2 * t);
};

export function skinPatch(head, w, h) {
  const span = (head.rx * w) / 0.9;
  const radius = Math.max(1, Math.min(24, Math.round(span * 0.014)));
  const cx = head.x * w,
    cy = head.y * h;
  const edge = Math.max(head.rx, head.ry) * w * 0.74 + radius + 1;
  const left = Math.max(0, Math.floor(cx - edge)),
    top = Math.max(0, Math.floor(cy - edge));
  const width = Math.min(w, Math.ceil(cx + edge)) - left;
  const height = Math.min(h, Math.ceil(cy + edge)) - top;
  return { left, top, width, height, cx: cx - left, cy: cy - top, span, radius, w, h };
}

// Delimit the visible contour by scanline. Landmarks use frame-width units
// for both axes so rotated, mirrored and cropped faces need no special case.
function contour(outline, box) {
  if (!outline || outline.length < 8) return;
  const { height, left, top, w } = box;
  const low = new Float32Array(height).fill(Infinity),
    high = new Float32Array(height).fill(-Infinity);
  let a = outline.at(-1);
  for (const b of outline) {
    const ax = a[0] * w - left,
      ay = a[1] * w - top;
    const bx = b[0] * w - left,
      by = b[1] * w - top;
    const end = Math.min(height, Math.max(ay, by) - 0.5);
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by) - 0.5)); y < end; y++) {
      const x = ax + ((y + 0.5 - ay) * (bx - ax)) / (by - ay);
      low[y] = Math.min(low[y], x);
      high[y] = Math.max(high[y], x);
    }
    a = b;
  }
  return { low, high };
}

// Local linear smoothing. The residual is attenuated only in low-variance
// neighbourhoods. Two rolling sums give a constant cost per pixel regardless
// of export resolution. Keep only a small ring of original rows.
export function retouch(data, box, map, settings, protect) {
  const { span, cx, cy, w, h, width, height, radius: r, left, top } = box;
  if (!map.face || width <= 2 * r || height <= 2 * r || span < 9) return;
  const head = map.face[0],
    bounds = contour(head.rig?.outline, box);
  const co = Math.cos(head.angle),
    sn = Math.sin(head.angle);
  const eyes = (map.eyes || []).map((eye) => [eye.x * w - left, eye.y * h - top]);
  const mouth = map.lips?.[0];
  const soft = (settings.soft || 0) / 100,
    light = (settings.glow || 0) * 0.000008;
  const eps = 60 + 265 * soft,
    side = 2 * r + 1,
    inv = 1 / (side * side);
  const cols = new Float64Array(4 * width),
    rows = new Uint8Array(4 * width * side);
  const rx = 1 / (head.rx * w * 0.615),
    ry = 1 / (head.ry * w * 0.627);
  const inset = Math.max(2, span * 0.074);
  const mx = mouth ? mouth.x * w - left : 0,
    my = mouth ? mouth.y * h - top : 0;
  function append(row) {
    const p = row * width * 4,
      slot = (row % side) * width * 4;
    for (let j = 0; j < width * 4; j += 4) {
      const i = p + j,
        k = slot + j;
      const lum = (data[i] + data[i + 1] * 2 + data[i + 2]) / 4;
      const prev = (rows[k] + rows[k + 1] * 2 + rows[k + 2]) / 4;
      cols[j] += data[i] - rows[k];
      cols[j + 1] += data[i + 1] - rows[k + 1];
      cols[j + 2] += data[i + 2] - rows[k + 2];
      cols[j + 3] += lum * lum - prev * prev;
    }
    rows.set(data.subarray(p, p + width * 4), slot);
  }
  if (soft) for (let y = 0; y < side - 1; y++) append(y);
  for (let y = r; y < height - r; y++) {
    if (soft) append(y + r);
    let red = 0,
      green = 0,
      blue = 0,
      energy = 0;
    if (soft)
      for (let j = 0; j < side * 4; j += 4) {
        red += cols[j];
        green += cols[j + 1];
        blue += cols[j + 2];
        energy += cols[j + 3];
      }
    for (let x = r; x < width - r; x++) {
      if (soft && x > r) {
        const a = 4 * (x - r - 1),
          b = 4 * (x + r);
        red += cols[b] - cols[a];
        green += cols[b + 1] - cols[a + 1];
        blue += cols[b + 2] - cols[a + 2];
        energy += cols[b + 3] - cols[a + 3];
      }
      const dx = x + 0.5 - cx,
        dy = y + 0.5 - cy;
      const u = co * dx + sn * dy,
        v = co * dy - sn * dx;
      let opacity = ramp((1 - (u * rx) ** 2 - (v * ry) ** 2) * 2.65);
      if (bounds) opacity *= ramp(Math.min(x - bounds.low[y], bounds.high[y] - x) / inset);
      if (settings.maskAssist) opacity *= ramp((-v / span - 0.08) * 11);
      if (!opacity) continue;
      for (let i = 0; i < eyes.length; i++) {
        const ex = x - eyes[i][0],
          ey = y - eyes[i][1];
        const eu = (co * ex + sn * ey) / span,
          ev = (co * ey - sn * ex) / span;
        opacity *= ramp((eu * eu * 53 + ev * ev * 173 - 0.86) * 1.3);
      }
      if (mouth) {
        const ex = x - mx,
          ey = y - my;
        const mu = (co * ex + sn * ey) / span,
          mv = (co * ey - sn * ex) / span;
        opacity *= ramp(mu * mu * 29 + mv * mv * 146 - 0.93);
      }
      if (protect) opacity *= protect(dx, dy);
      if (!opacity) continue;
      const i = (y * width + x) * 4;
      const avg = ((red + green * 2 + blue) * inv) / 4;
      const variance = Math.max(0, energy * inv - avg * avg);
      const blend = (opacity * 0.92 * soft * eps) / (eps + variance);
      for (let c = 0; c < 3; c++) {
        const value = data[i + c],
          mean = (c === 0 ? red : c === 1 ? green : blue) * inv;
        data[i + c] = value + blend * (mean - value) + opacity * light * value * (255 - value);
      }
    }
  }
}
