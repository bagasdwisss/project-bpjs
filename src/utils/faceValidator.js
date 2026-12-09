// src/utils/faceValidator.js
// Real-time client-side face & anti-black-screen validator (100% CSP-safe, zero eval/CDN).

let cachedNativeDetector = null;
let nativeDetectorChecked = false;

function getNativeFaceDetector() {
  if (nativeDetectorChecked) return cachedNativeDetector;
  nativeDetectorChecked = true;
  try {
    if (typeof window !== 'undefined' && typeof window.FaceDetector === 'function') {
      cachedNativeDetector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 3 });
    }
  } catch {
    cachedNativeDetector = null;
  }
  return cachedNativeDetector;
}

const ANALYSIS_W = 160;
const ANALYSIS_H = 120;
let analysisCanvas = null;
let analysisCtx = null;

function getAnalysisContext() {
  if (!analysisCanvas && typeof document !== 'undefined') {
    analysisCanvas = document.createElement('canvas');
    analysisCanvas.width = ANALYSIS_W;
    analysisCanvas.height = ANALYSIS_H;
    analysisCtx = analysisCanvas.getContext('2d', { willReadFrequently: true });
  }
  return analysisCtx;
}

/**
 * Analyzes a live HTMLVideoElement frame to strictly reject:
 * 1. Pitch-black / dark / covered camera lenses
 * 2. Blank / solid-color / low-detail surfaces
 * 3. Frames without a human face centered in the guide oval
 */
export async function analyzeVideoFrameForFace(video) {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    return {
      valid: false,
      status: 'initializing',
      message: 'Menyiapkan tampilan kamera...'
    };
  }

  const ctx = getAnalysisContext();
  if (!ctx) {
    return {
      valid: false,
      status: 'error',
      message: 'Kanvas analisis kamera tidak tersedia.'
    };
  }

  ctx.drawImage(video, 0, 0, ANALYSIS_W, ANALYSIS_H);
  const imgData = ctx.getImageData(0, 0, ANALYSIS_W, ANALYSIS_H);
  const data = imgData.data;

  // Luminance buffer for gradient/edge calculation
  const lumaBuf = new Float32Array(ANALYSIS_W * ANALYSIS_H);

  let frameLumaSum = 0;
  let ovalLumaSum = 0;
  let ovalLumaSqSum = 0;
  let ovalPixels = 0;
  let ovalSkinPixels = 0;
  let ovalUpperPixels = 0;
  let ovalUpperSkinPixels = 0;
  let outerSkinPixels = 0;
  let outerPixels = 0;

  const cx = ANALYSIS_W / 2;
  const cy = ANALYSIS_H / 2;
  const rx = ANALYSIS_W * 0.28;
  const ry = ANALYSIS_H * 0.37;

  for (let y = 0; y < ANALYSIS_H; y++) {
    for (let x = 0; x < ANALYSIS_W; x++) {
      const idx = (y * ANALYSIS_W + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      // BT.601 YCbCr
      const Y = 0.299 * r + 0.587 * g + 0.114 * b;
      const Cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const Cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

      lumaBuf[y * ANALYSIS_W + x] = Y;
      frameLumaSum += Y;

      // Inclusive human skin-tone envelope (diverse skin tones under warm/cool lighting)
      const isSkin =
        Y > 38 &&
        Y < 245 &&
        Cb >= 75 &&
        Cb <= 130 &&
        Cr >= 131 &&
        Cr <= 178 &&
        r > b &&
        Math.abs(r - g) >= 4;

      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const inOval = dx * dx + dy * dy <= 1.0;

      if (inOval) {
        ovalPixels++;
        ovalLumaSum += Y;
        ovalLumaSqSum += Y * Y;
        if (isSkin) ovalSkinPixels++;
        if (y < cy) {
          ovalUpperPixels++;
          if (isSkin) ovalUpperSkinPixels++;
        }
      } else {
        outerPixels++;
        if (isSkin) outerSkinPixels++;
      }
    }
  }

  const totalPixels = ANALYSIS_W * ANALYSIS_H;
  const frameMeanLuma = frameLumaSum / totalPixels;
  const ovalMeanLuma = ovalLumaSum / Math.max(1, ovalPixels);
  const ovalVariance = Math.max(0, ovalLumaSqSum / Math.max(1, ovalPixels) - ovalMeanLuma * ovalMeanLuma);
  const ovalStdDev = Math.sqrt(ovalVariance);

  // Compute gradient edge energy inside center oval (eyes, brows, nose, mouth create clear edges)
  let edgeSum = 0;
  let edgeCount = 0;
  let upperEdgeSum = 0;
  let upperEdgeCount = 0;

  for (let y = 1; y < ANALYSIS_H - 1; y++) {
    for (let x = 1; x < ANALYSIS_W - 1; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy > 1.0) continue;

      const gx = Math.abs(lumaBuf[y * ANALYSIS_W + (x + 1)] - lumaBuf[y * ANALYSIS_W + (x - 1)]);
      const gy = Math.abs(lumaBuf[(y + 1) * ANALYSIS_W + x] - lumaBuf[(y - 1) * ANALYSIS_W + x]);
      const mag = (gx + gy) * 0.5;
      edgeSum += mag;
      edgeCount++;
      if (y < cy + ry * 0.1) {
        upperEdgeSum += mag;
        upperEdgeCount++;
      }
    }
  }

  const ovalEdgeEnergy = edgeSum / Math.max(1, edgeCount);
  const upperEdgeEnergy = upperEdgeSum / Math.max(1, upperEdgeCount);
  const ovalSkinRatio = ovalSkinPixels / Math.max(1, ovalPixels);
  const outerSkinRatio = outerSkinPixels / Math.max(1, outerPixels);
  const upperSkinRatio = ovalUpperSkinPixels / Math.max(1, ovalUpperPixels);

  const metrics = {
    frameMeanLuma: Math.round(frameMeanLuma),
    ovalMeanLuma: Math.round(ovalMeanLuma),
    ovalStdDev: Math.round(ovalStdDev * 10) / 10,
    ovalEdgeEnergy: Math.round(ovalEdgeEnergy * 10) / 10,
    ovalSkinRatio: Math.round(ovalSkinRatio * 1000) / 1000
  };

  // GATE 1: Hard rejection of pitch-black / covered / severely underexposed camera
  if (ovalMeanLuma < 32 || frameMeanLuma < 24) {
    return {
      valid: false,
      status: 'dark',
      message: 'Kamera gelap / tertutup — pastikan pencahayaan cukup',
      metrics
    };
  }

  // GATE 2: Hard rejection of flat / uniform / solid-color / blurry-covered lens
  if (ovalStdDev < 13 || ovalEdgeEnergy < 5.5) {
    return {
      valid: false,
      status: 'no_detail',
      message: 'Wajah tidak terdeteksi — arahkan wajah ke dalam lingkaran',
      metrics
    };
  }

  // GATE 3: Use native browser FaceDetector API when available (Chrome/Edge/Android WebView)
  const nativeDetector = getNativeFaceDetector();
  if (nativeDetector) {
    try {
      const faces = await nativeDetector.detect(video);
      if (Array.isArray(faces) && faces.length > 0) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const validFace = faces.some((f) => {
          const box = f.boundingBox;
          if (!box) return false;
          const minSizeOk = box.width >= vw * 0.14 && box.height >= vh * 0.16;
          const faceCx = box.x + box.width / 2;
          const faceCy = box.y + box.height / 2;
          const centeredOk =
            faceCx >= vw * 0.18 &&
            faceCx <= vw * 0.82 &&
            faceCy >= vh * 0.12 &&
            faceCy <= vh * 0.88;
          return minSizeOk && centeredOk;
        });

        if (validFace) {
          return {
            valid: true,
            status: 'detected',
            message: 'Wajah Terdeteksi ✓',
            metrics
          };
        }
        return {
          valid: false,
          status: 'off_center',
          message: 'Posisikan wajah di tengah lingkaran',
          metrics
        };
      }

      return {
        valid: false,
        status: 'no_face',
        message: 'Wajah tidak terdeteksi — hadapkan wajah ke kamera',
        metrics
      };
    } catch {
      // Fall through to multi-cue heuristic if native detector throws at runtime
    }
  }

  // GATE 4: Multi-cue human face heuristic (skin cluster + facial structural edge contrast)
  const hasSkinCluster = ovalSkinRatio >= 0.16 && ovalSkinRatio <= 0.88 && upperSkinRatio >= 0.12;
  const hasFacialStructure = ovalStdDev >= 16 && upperEdgeEnergy >= 6.5;
  // Reject scenes where the entire frame is uniformly skin-colored (e.g. blank beige wall / hand over lens)
  const notUniformWall = !(outerSkinRatio > 0.82 && ovalStdDev < 24);

  if (hasSkinCluster && hasFacialStructure && notUniformWall) {
    return {
      valid: true,
      status: 'detected',
      message: 'Wajah Terdeteksi ✓',
      metrics
    };
  }

  return {
    valid: false,
    status: 'no_face',
    message: 'Wajah tidak terdeteksi — posisikan wajah di dalam lingkaran',
    metrics
  };
}

export default { analyzeVideoFrameForFace };
