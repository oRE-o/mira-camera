// Classic worker so the WASM loader can use importScripts in iOS and Chromium.
const root = new URL("./vendor/mediapipe/", self.location.href).href;
let runtime;
const detectors = {};
async function detect(kind, input) {
  if (!detectors[kind]) {
    runtime ??= import(root + "vision.js");
    const vision = await runtime;
    const Type = kind === "face" ? vision.FaceLandmarker : vision.PoseLandmarker;
    const files = await vision.FilesetResolver.forVisionTasks(root.slice(0, -1));
    detectors[kind] = await Type.createFromOptions(files, {
      baseOptions: { modelAssetPath: root + kind + ".task", delegate: "CPU" },
      runningMode: "IMAGE",
      ...(kind === "face"
        ? { numFaces: 1, minFaceDetectionConfidence: 0.4 }
        : { numPoses: 1, minPoseDetectionConfidence: 0.45 }),
    });
  }
  const result = detectors[kind].detect(input);
  const points = (result.faceLandmarks || result.landmarks)[0];
  if (!points) return null;
  const required =
    kind === "face"
      ? [1, 10, 33, 133, 152, 234, 263, 362, 454, 61, 291, 172, 397, 13, 14]
      : [0, 2, 5, 7, 8, 11, 12, 13, 14, 23, 24, 25, 26, 27, 28];
  return Object.fromEntries(
    required.map((i) => {
      const p = points[i];
      return [i, [p.x, p.y, p.visibility ?? 1]];
    }),
  );
}
self.onmessage = async ({ data: { input, kinds, id } }) => {
  const results = {};
  for (const kind of kinds) {
    try {
      results[kind] = await detect(kind, input);
    } catch (error) {
      results[kind] = null;
      results[kind + "Error"] = String(error);
    }
  }
  input.close?.();
  self.postMessage({ id, results });
};
