// Keep recipe keys independent of the language and order of the controls.
// 'size' is the original linked face dial. 'scale' is a separate uniform
// adjustment, so resetting it never erases an eye width or a lip shape.
export const controls = {
  face: { size: "얼굴 크기", width: "얼굴 폭", height: "얼굴 길이", cheek: "광대 폭" },
  eyes: {
    scale: "눈 크기",
    width: "눈 폭",
    height: "눈 뜨임",
    tilt: "눈꼬리",
    spacing: "눈 간격",
    lift: "눈 높이",
  },
  jaw: { width: "턱 너비", height: "턱 길이", chin: "턱끝 폭" },
  nose: { scale: "코 크기", width: "코 폭", bridge: "콧대 폭", height: "코 길이", tip: "코끝 높이" },
  lips: {
    scale: "입 크기",
    width: "입 너비",
    height: "입술 두께",
    smile: "입꼬리",
    upperLip: "윗입술",
    lowerLip: "아랫입술",
    lift: "입 위치",
  },
  shoulders: { width: "어깨 너비", slope: "어깨 각도", height: "어깨 두께" },
  chest: { scale: "가슴 볼륨", lift: "가슴 위치", width: "가슴 폭", height: "가슴 높이" },
  waist: { width: "허리 폭", curve: "허리 굴곡", height: "허리 길이" },
  hips: { width: "골반 너비", lift: "힙업", height: "골반 높이" },
  arms: { width: "팔 굵기", taper: "팔꿈치 위", height: "팔 길이" },
  thighs: { width: "허벅지 굵기", taper: "무릎 위", height: "허벅지 길이" },
  calves: { width: "종아리 굵기", taper: "발목 위", height: "종아리 길이" },
  free: { width: "가로 확대", height: "세로 확대" },
};
export const firstDial = (part) => Object.keys(controls[part])[0];
const details = Object.fromEntries(
  Object.entries(controls).map(([part, dials]) => [
    part,
    Object.keys(dials).filter((name) => !["size", "width", "height"].includes(name)),
  ]),
);
const detailKeys = [...new Set(Object.values(details).flat())];
export const hasDetail = (shape) => detailKeys.some((key) => !!shape[key]);
export const detailFields = (part, shape) => details[part].filter((key) => Object.hasOwn(shape, key));

// Local axes follow the head, torso or individual limb. q is signed in
// half-widths and t runs from -1 (top) to +1 (bottom). The caller supplies
// the edge falloff, protection masks and the final no-fold constraint.
function smooth(x) {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
}
function band(x, center, radius) {
  return 1 - smooth(Math.abs(x - center) / radius);
}
export function sculpt(detail, q, t, span, depth, outward, offset) {
  const side = Math.max(-1, Math.min(q, 1));
  const edge = smooth(Math.abs(side));
  let x = 0,
    y = 0;
  if (detail.scale) {
    x += side * 0.0028 * detail.scale;
    y += t * 0.0028 * detail.scale;
  }
  if (detail.spacing) x += outward * detail.spacing * 0.0019;
  if (detail.tilt) y -= smooth((q * outward - 0.18) / 0.82) * detail.tilt * 0.00195;
  if (detail.tip) y -= detail.tip * 0.00145 * (1 - edge) * band(t, 0, 0.49);
  if (detail.lift) y -= detail.lift * 0.00185;
  if (detail.smile) y -= edge * detail.smile * 0.00225;
  if (detail.upperLip) y -= detail.upperLip * 0.00125 * band(t, -0.33, 0.33) * (1 - edge);
  if (detail.lowerLip) y += detail.lowerLip * 0.0014 * band(t, 0.33, 0.33) * (1 - edge);
  if (detail.cheek) x += side * edge * detail.cheek * 0.0016 * band(t, 0.04, 0.32);
  if (detail.chin) x += side * detail.chin * 0.00255 * band(t, 0.36, 0.38);
  if (detail.bridge) x += side * detail.bridge * 0.0027 * band(t, -0.4, 0.44);
  if (detail.slope) y -= edge * detail.slope * 0.0021;
  if (detail.curve) x -= side * edge * detail.curve * 0.002 * band(t, 0, 0.64);
  if (detail.taper) x += side * detail.taper * 0.0032 * band(t, 0.49, 0.49);
  offset.x = span * x;
  offset.y = depth * y;
}
