// Classic worker so the WASM loader can use importScripts in iOS and Chromium.
const root = new URL("./vendor/mediapipe/", self.location.href).href;
let runtime;
const detectors = {};
async function detect(kind, input, live) {
  // Keep only one pose model resident. Video prioritizes latency.
  const asset = kind === "pose" && live ? "lite" : kind;
  if (kind === "pose" && detectors.pose && detectors.poseAsset !== asset) {
    detectors.pose.close();
    delete detectors.pose;
  }
  if (!detectors[kind]) {
    runtime ??= import(root + "vision.js");
    const vision = await runtime;
    const Type =
      kind === "face"
        ? vision.FaceLandmarker
        : kind === "mask"
          ? vision.ImageSegmenter
          : vision.PoseLandmarker;
    const files = await vision.FilesetResolver.forVisionTasks(root.slice(0, -1));
    detectors[kind] = await Type.createFromOptions(files, {
      baseOptions: {
        modelAssetPath: root + (kind === "mask" ? "selfie.tflite" : asset + ".task"),
        delegate: "CPU",
      },
      runningMode: "IMAGE",
      ...(kind === "mask"
        ? { outputCategoryMask: false, outputConfidenceMasks: true }
        : kind === "face"
          ? { numFaces: 4, minFaceDetectionConfidence: 0.4 }
          : { numPoses: 4, minPoseDetectionConfidence: 0.45 }),
    });
    if (kind === "pose") detectors.poseAsset = asset;
  }
  if (kind === "mask") {
    // The binary selfie model returns one person-confidence plane. Copy it
    // before the callback returns, quantizing to one byte per source pixel.
    let matte;
    detectors.mask.segment(input, (result) => {
      const plane = result.confidenceMasks[0];
      const src = plane.getAsFloat32Array();
      const data = new Uint8ClampedArray(src.length);
      for (let i = 0; i < data.length; i++) data[i] = src[i] * 255;
      matte = { width: plane.width, height: plane.height, data };
    });
    return matte;
  }
  const result = detectors[kind].detect(input);
  const people = result.faceLandmarks || result.landmarks;
  const required =
    kind === "face"
      ? [
          1, 10, 33, 133, 152, 234, 263, 362, 454, 61, 291, 172, 397, 13, 14, 109, 67, 103, 127, 93, 132, 136,
          150, 176, 148, 338, 297, 332, 356, 323, 361, 365, 379, 400, 377,
          7, 163, 144, 145, 153, 154, 155, 173, 157, 158, 159, 160, 161, 246,
          382, 381, 380, 374, 373, 390, 249, 466, 388, 387, 386, 385, 384, 398,
          469, 470, 471, 472, 474, 475, 476, 477,
          // Both lip contours for makeup. 61, 291, 13 and 14 are listed above.
          185, 40, 39, 37, 0, 267, 269, 270, 409,
          78, 191, 80, 81, 82, 312, 311, 310, 415, 308,
          95, 88, 178, 87, 317, 402, 318, 324,
          146, 91, 181, 84, 17, 314, 405, 321, 375,
        ]
      : [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 23, 24, 25, 26, 27, 28];
  return people.map((points) =>
    Object.fromEntries(
      required.filter((i) => points[i]).map((i) => {
        const p = points[i];
        return [i, [p.x, p.y, p.visibility ?? 1]];
      }),
    ),
  );
}
// Tight upper-body portraits can fail the whole-frame pose pass. Retry
// around each unmatched face and return the points in original coordinates.
async function recoverPoses(input, faces, poses, live) {
  if (!faces || faces.length < 2 || !poses || poses.length >= 4) return;
  const w = input.width,
    h = input.height;
  for (const face of faces) {
    const [x, y] = face[1];
    const fw = Math.hypot((face[234][0] - face[454][0]) * w, (face[234][1] - face[454][1]) * h);
    const near = (p) => Math.hypot((p[0][0] - x) * w, (p[0][1] - y) * h) < fw * 0.6;
    if (poses.some(near) || poses.length >= 4 || fw < w * 0.085) continue;
    const span = Math.round(Math.min(0.8 * w, fw * 4.1));
    const left = Math.max(0, Math.min(w - span, Math.round(x * w - span / 2)));
    const c = new OffscreenCanvas(span, h);
    c.getContext("2d").drawImage(input, -left, 0);
    const crop = c.transferToImageBitmap();
    try {
      for (const pose of await detect("pose", crop, live)) {
        for (const point of Object.values(pose)) point[0] = (left + span * point[0]) / w;
        if (near(pose)) {
          poses.push(pose);
          break;
        }
      }
    } finally {
      crop.close();
    }
  }
}
self.onmessage = async ({ data: { input, kinds, id, faces, live } }) => {
  const results = {};
  for (const kind of kinds) {
    try {
      results[kind] = await detect(kind, input, live);
    } catch (error) {
      results[kind] = null;
      results[kind + "Error"] = String(error);
    }
  }
  try {
    await recoverPoses(input, results.face || faces, results.pose, live);
  } catch {
    // Optional second pass. Keep successful whole-frame detections.
  }
  input.close?.();
  self.postMessage({ id, results }, results.mask ? [results.mask.data.buffer] : []);
};
