// Mira film series, revision 1. Presets refer to an immutable stock id, so
// sharing one of these looks does not require encoding a whole table.
// Curve samples are at equal luminance intervals, from black to white.
// Each palette contains shadow, midtone and highlight offsets, chroma,
// rotation of cool hues and strength of red/orange hue protection.
const recipes = [
  [
    "Petal",
    "셀피",
    [9, 41, 79, 118, 153, 182, 211, 235, 251],
    [12, 2, 11],
    [12, -5, 4],
    [4, -2, -5],
    0.83,
    -0.08,
    0.85,
  ],
  [
    "Polar",
    "셀피",
    [3, 31, 69, 116, 159, 191, 218, 240, 254],
    [-2, 6, 17],
    [-8, 4, 9],
    [0, -2, 6],
    0.79,
    0.13,
    0.93,
  ],
  [
    "Arcade",
    "코스튬",
    [4, 21, 49, 89, 133, 174, 212, 238, 250],
    [13, -6, 25],
    [17, -12, 16],
    [-14, 12, 15],
    1.19,
    0.28,
    0.68,
  ],
  [
    "Crimson",
    "코스튬",
    [2, 19, 47, 81, 119, 159, 203, 233, 249],
    [9, -2, 8],
    [16, -7, -5],
    [8, 2, -12],
    0.52,
    -0.14,
    0.81,
  ],
  [
    "Cine 800",
    "필름",
    [8, 24, 56, 92, 134, 175, 210, 233, 246],
    [-10, 7, 14],
    [10, 1, -11],
    [8, 0, -14],
    0.9,
    -0.18,
    0.73,
  ],
  [
    "Apricot",
    "필름",
    [14, 39, 76, 119, 151, 183, 209, 229, 245],
    [10, 4, 8],
    [12, 0, -20],
    [9, 2, -16],
    0.86,
    0.08,
    0.78,
  ],
];
const clamp = (v) => Math.min(1, Math.max(0, v));
function curve(y, points) {
  const x = y * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(x)),
    t = x - i;
  const a = points[i],
    b = points[i + 1];
  const m = (b - (points[i - 1] ?? a)) / 2,
    n = ((points[i + 2] ?? b) - a) / 2;
  return a + t * (m + t * (3 * (b - a) - 2 * m - n + t * (m + n - 2 * (b - a))));
}

function build([name, , points, low, middle, high, chroma, angle, preserve], size) {
  const table = new Float32Array(3 * size ** 3);
  let p = 0;
  for (let b = 0; b < size; b++)
    for (let g = 0; g < size; g++)
      for (let r = 0; r < size; r++) {
        const red = r / (size - 1),
          green = g / (size - 1),
          blue = b / (size - 1);
        const y = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
        const u = red - y,
          v = blue - y;
        const warm =
          clamp((red - blue) * 6) * clamp(1 - Math.abs(green - (0.42 * red + 0.58 * blue)) * 7) * preserve;
        const cool = clamp((blue - red) * 4 + 0.3);
        const sat =
          name === "Crimson"
            ? chroma + clamp((red - Math.max(green, blue)) * 4) * 0.88
            : chroma + (1 - chroma) * warm;
        const a = angle * cool,
          sin = Math.sin(a),
          cos = Math.cos(a);
        const cr = (cos * u - sin * v) * sat,
          cb = (sin * u + cos * v) * sat;
        const cg = -(0.2126 * cr + 0.0722 * cb) / 0.7152;
        const luma = curve(y, points),
          mid = 4 * y * (1 - y),
          amt = 1 - warm * 0.68;
        for (let c = 0; c < 3; c++) {
          const tint = (low[c] * (1 - y) ** 2 + middle[c] * mid + high[c] * y * y) * amt;
          const value = luma + (c === 0 ? cr : c === 1 ? cg : cb) * 255 + tint;
          // Soft toe and shoulder so pale fabric and dark wigs keep tonal variation.
          table[p++] =
            value < 16
              ? 16 * Math.exp((value - 16) / 16)
              : value > 235
                ? 255 - 20 * Math.exp((235 - value) / 20)
                : value;
        }
      }
  return table;
}

export const stocks = recipes.map((recipe, i) => {
  let table;
  const size = 25,
    stock = "film-1-" + i;
  return {
    name: recipe[0],
    group: recipe[1],
    id: stock,
    stock,
    size,
    get table() {
      table ??= build(recipe, size);
      return table;
    },
  };
});
