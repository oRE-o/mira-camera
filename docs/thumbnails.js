// Only decode a source for a visible cell, one at a time. Neither thumbnail
// canvases nor originals are persisted beyond the in-memory album.
export function createThumbnails() {
  const queue = new Set(),
    cache = new Map(),
    keys = new WeakMap();
  let busy = false,
    generation = 0;
  const side = 224;

  const observer =
    typeof IntersectionObserver !== "undefined" &&
    new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting && target.isConnected) {
            if (target.width !== side) queue.add(target);
          } else {
            queue.delete(target);
            target.width = target.height = 1;
          }
        }
        pump();
      },
      { rootMargin: "160px" },
    );

  async function pump() {
    if (busy) return;
    busy = true;
    try {
      while (queue.size) {
        const cv = queue.values().next().value;
        const url = keys.get(cv);
        if (!cv.isConnected || !url) {
          queue.delete(cv);
          continue;
        }
        let tile = cache.get(url);
        if (!tile) {
          const id = generation;
          const image = new Image();
          try {
            await new Promise((resolve, reject) => {
              image.onload = resolve;
              image.onerror = reject;
              image.decoding = "async";
              image.src = url;
            });
            if (id !== generation || !queue.has(cv) || !cv.isConnected) continue;
            const w = image.naturalWidth,
              h = image.naturalHeight,
              edge = Math.min(w, h);
            tile = document.createElement("canvas");
            tile.width = tile.height = side;
            tile
              .getContext("2d")
              .drawImage(image, (w - edge) * 0.5, (h - edge) * 0.22, edge, edge, 0, 0, side, side);
          } catch {
            if (id === generation) {
              queue.delete(cv);
              cv.parentElement?.classList.add("badThumb");
            }
            continue;
          } finally {
            image.removeAttribute("src");
          }
        }
        cache.delete(url);
        if (cache.size >= 36) cache.delete(cache.keys().next().value);
        cache.set(url, tile);
        queue.delete(cv);
        cv.width = cv.height = side;
        cv.getContext("2d").drawImage(tile, 0, 0);
        if (queue.size) await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } finally {
      busy = false;
    }
  }

  return {
    attach(canvas, url) {
      keys.set(canvas, url);
      if (observer) observer.observe(canvas);
      else {
        queue.add(canvas);
        pump();
      }
    },
    album(container, url) {
      const old = container.querySelector("canvas");
      if (!url || (old && keys.get(old) === url)) return;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      old?.remove();
      container.prepend(canvas);
      keys.set(canvas, url);
      queue.add(canvas);
      pump();
    },
    detach() {
      generation++;
      queue.clear();
      if (observer) observer.disconnect();
    },
    clear() {
      this.detach();
      cache.clear();
    },
  };
}
