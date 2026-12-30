// View coordinates are fractions of the fitted photo. Only the preview plane
// moves, so a zoom or pan can never change the crop, history or exported file.
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export function frameView(scale, x, y) {
  scale = clamp(scale, 1, 8);
  const edge = 0.5 / scale;
  return { scale, x: clamp(x, edge, 1 - edge), y: clamp(y, edge, 1 - edge) };
}

export function focusView(boxes, aspect) {
  if (!boxes.length) return frameView(2, 0.5, 0.5);
  const left = Math.min(...boxes.map((b) => b.x - b.rx));
  const right = Math.max(...boxes.map((b) => b.x + b.rx));
  const top = Math.min(...boxes.map((b) => b.y - b.ry * aspect));
  const bottom = Math.max(...boxes.map((b) => b.y + b.ry * aspect));
  const scale = 0.78 / Math.max(right - left, bottom - top);
  return frameView(Math.max(1.45, scale), (left + right) / 2, (top + bottom) / 2);
}

// Anchor the old midpoint to the moving fingers, including a change from two
// fingers to one. Rebase after each move so hitting an edge never traps a pan.
export function moveView(view, start, end) {
  const scale = clamp(view.scale * (end.span / start.span), 1, 8);
  return frameView(
    scale,
    view.x + (start.x - 0.5) / view.scale - (end.x - 0.5) / scale,
    view.y + (start.y - 0.5) / view.scale - (end.y - 0.5) / scale,
  );
}

export function detailView({ frame, plane, canvas, enabled, focus, label, placement, place }) {
  const contacts = new Map();
  let view = frameView(1, 0.5, 0.5);
  let tracking, source, crop, start, action, moved;
  const zoomed = () => view.scale > 1;
  function draw(next) {
    const changed = zoomed() !== (next.scale > 1);
    view = next;
    const { scale, x, y } = view;
    // Resize the plane rather than stretching its strokes and pin borders.
    plane.style.width = plane.style.height = zoomed() ? scale * 100 + "%" : "";
    plane.style.transform = zoomed()
      ? "translate(" + (0.5 / scale - x) * 100 + "%, " + (0.5 / scale - y) * 100 + "%)"
      : "";
    if (changed) {
      frame.classList.toggle("detail", zoomed());
      label(zoomed());
    }
  }
  function clear() {
    contacts.clear();
    frame.classList.remove("panning", "aiming");
    action = null;
  }
  function reset() {
    clear();
    tracking = null;
    draw(frameView(1, 0.5, 0.5));
  }
  function follow() {
    const { key, boxes } = focus();
    tracking = key;
    draw(focusView(boxes, canvas.width / canvas.height));
  }
  function sync(image, framing) {
    if (image !== source || framing !== crop || !enabled()) reset();
    source = image;
    crop = framing;
    if (tracking && tracking !== focus().key && !contacts.size) follow();
  }
  function center() {
    const [a, b = a] = contacts.values();
    const r = frame.getBoundingClientRect();
    return {
      x: ((a.clientX + b.clientX) / 2 - r.left) / r.width,
      y: ((a.clientY + b.clientY) / 2 - r.top) / r.height,
      span: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
    };
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || contacts.size >= 2) return;
    if (!contacts.size) {
      start = e;
      action = placement();
      moved = false;
    } else {
      action = null;
      frame.classList.remove("aiming");
    }
    canvas.setPointerCapture(e.pointerId);
    contacts.set(e.pointerId, e);
  };
  canvas.onpointermove = (e) => {
    if (!contacts.has(e.pointerId)) return;
    if (contacts.size === 1 && !moved && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < 5)
      return;
    const from = center();
    contacts.set(e.pointerId, e);
    moved = true;
    if (enabled() && (zoomed() || contacts.size === 2)) {
      action = null;
      tracking = null;
      frame.classList.add("panning");
      draw(moveView(view, from, center()));
    } else if (action === "pin") {
      const { x, y } = center();
      frame.classList.add("aiming");
      frame.style.setProperty("--aim-x", clamp(x, 0, 1) * 100 + "%");
      frame.style.setProperty("--aim-y", clamp(y, 0, 1) * 100 + "%");
    }
  };
  canvas.onpointerup = (e) => {
    if (!contacts.delete(e.pointerId) || contacts.size) return;
    const target = action;
    clear();
    if (target && target === placement() && (!moved || target === "pin")) place(target, e);
  };
  canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
    if (contacts.has(e.pointerId)) clear();
  };
  canvas.addEventListener("wheel", (e) => {
    if (!enabled() || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const r = frame.getBoundingClientRect();
    const p = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, span: 1 };
    tracking = null;
    draw(moveView(view, p, { ...p, span: Math.exp(-clamp(e.deltaY, -100, 100) * 0.01) }));
  }, { passive: false });
  return {
    reset, sync, zoomed,
    toggle() {
      if (zoomed()) reset();
      else if (enabled()) follow();
    },
  };
}
