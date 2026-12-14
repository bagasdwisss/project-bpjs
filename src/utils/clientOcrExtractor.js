// src/utils/clientOcrExtractor.js - Client-Side Image Quality Pre-Check & Receipt Metadata Helper
// Never fabricates fake bank/nominal values and always revokes object URLs cleanly.

const KNOWN_BANKS = [
  'BCA', 'MANDIRI', 'BRI', 'BNI', 'BSI', 'CIMB', 'PERMATA',
  'DANA', 'OVO', 'GOPAY', 'SHOPEEPAY', 'QRIS', 'ALFAMART', 'INDOMARET'
];
const VALID_BPU_AMOUNTS = [16800, 33600, 36800, 44000, 50400, 100000];

const EXT_TO_MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf'
};

function normalizeDataUrlMime(dataUrl, fallbackMime) {
  const str = String(dataUrl || '');
  if (!str.startsWith('data:')) return str;
  const commaIdx = str.indexOf(',');
  if (commaIdx === -1) return str;
  const header = str.slice(5, commaIdx);
  const currentMime = (header.split(';')[0] || '').toLowerCase().trim();
  const validMimes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf']);
  if (validMimes.has(currentMime)) return str;
  const safeMime = fallbackMime || 'image/jpeg';
  return `data:${safeMime};base64,${str.slice(commaIdx + 1)}`;
}

/**
 * Validates and compresses image files client-side so smartphone photos (up to 15 MB raw)
 * stay crisp yet compact (< 1.1 MB Base64) and well below Vercel's 4.5 MB serverless body limit.
 * PDF files are capped at 3 MB raw (~4.0 MB Base64) and normalized for reliable MIME headers.
 */
export function prepareUploadFileDataUrl(
  file,
  { maxImageBytes = 15 * 1024 * 1024, maxPdfBytes = 3 * 1024 * 1024, compressAboveBytes = 400 * 1024 } = {}
) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('Berkas belum dipilih.'));
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/pjpeg', 'image/png', 'image/webp', 'application/pdf'];
    const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
    const allowedExts = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];
    const isPdf = file.type === 'application/pdf' || ext === 'pdf';
    const isImage = (file.type && file.type.startsWith('image/')) || ['jpg', 'jpeg', 'png', 'webp'].includes(ext);

    if (!allowedTypes.includes(file.type) && !allowedExts.includes(ext)) {
      reject(new Error('Format berkas tidak didukung. Gunakan file JPG, PNG, WEBP, atau PDF.'));
      return;
    }

    if (isPdf && file.size > maxPdfBytes) {
      const maxMb = (maxPdfBytes / (1024 * 1024)).toFixed(0);
      reject(new Error(`Ukuran file PDF terlalu besar (${(file.size / (1024 * 1024)).toFixed(2)} MB). Maksimal ${maxMb} MB.`));
      return;
    }

    if (isImage && file.size > maxImageBytes) {
      const maxMb = (maxImageBytes / (1024 * 1024)).toFixed(0);
      reject(new Error(`Ukuran foto terlalu besar (${(file.size / (1024 * 1024)).toFixed(2)} MB). Maksimal ${maxMb} MB.`));
      return;
    }

    const inferredMime = EXT_TO_MIME[ext] || (file.type === 'image/pjpeg' ? 'image/jpeg' : file.type) || (isPdf ? 'application/pdf' : 'image/jpeg');
    const isCompressibleImage = isImage && file.type !== 'image/gif' && file.size > compressAboveBytes;

    if (!isCompressibleImage) {
      const reader = new FileReader();
      reader.onload = () => resolve(normalizeDataUrlMime(reader.result, inferredMime));
      reader.onerror = () => reject(new Error('Gagal membaca berkas dari perangkat Anda.'));
      reader.readAsDataURL(file);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const attempts = [
          { maxDim: 1600, quality: 0.80 },
          { maxDim: 1280, quality: 0.68 },
          { maxDim: 1024, quality: 0.56 }
        ];
        const targetMaxChars = 1.45 * 1024 * 1024; // ~1.08 MB binary
        let compressed = '';

        for (const step of attempts) {
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;
          if (width > step.maxDim || height > step.maxDim) {
            const ratio = Math.min(step.maxDim / width, step.maxDim / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          compressed = canvas.toDataURL('image/jpeg', step.quality);
          if (compressed.length <= targetMaxChars) break;
        }

        URL.revokeObjectURL(objectUrl);
        resolve(compressed);
      } catch {
        URL.revokeObjectURL(objectUrl);
        const reader = new FileReader();
        reader.onload = () => resolve(normalizeDataUrlMime(reader.result, inferredMime));
        reader.onerror = () => reject(new Error('Gagal memproses gambar bukti.'));
        reader.readAsDataURL(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gambar tidak valid atau rusak. Pilih file gambar lain.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Performs safe client-side image quality pre-check without fabricating bank/nominal data.
 */
export async function extractReceiptData(imageSource) {
  return new Promise((resolve) => {
    let createdObjectUrl = null;
    const cleanup = () => {
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
        createdObjectUrl = null;
      }
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        const width = Math.min(img.naturalWidth || img.width || 800, 1200);
        const height = Math.max(1, Math.round(((img.naturalHeight || img.height || 600) / Math.max(1, img.naturalWidth || img.width || 800)) * width));
        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);

        const imgData = ctx.getImageData(0, 0, width, height);
        const pixels = imgData.data;

        let totalBrightness = 0;
        let whitePixels = 0;
        let samplePoints = 0;

        for (let i = 0; i < pixels.length; i += 16) {
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];
          const brightness = (r * 299 + g * 587 + b * 114) / 1000;
          totalBrightness += brightness;
          if (brightness > 240) whitePixels++;
          samplePoints++;
        }

        const avgBrightness = totalBrightness / Math.max(1, samplePoints);
        const whiteRatio = whitePixels / Math.max(1, samplePoints);

        const fileNameUpper = (typeof imageSource === 'object' && imageSource?.name) ? String(imageSource.name).toUpperCase() : '';
        const detectedBank = KNOWN_BANKS.find((b) => fileNameUpper.includes(b)) || null;
        const matchedAmount = VALID_BPU_AMOUNTS.find((amt) => fileNameUpper.includes(String(amt))) || null;

        const warnings = [];
        let isSuspectedFake = false;

        if (avgBrightness < 28) {
          isSuspectedFake = true;
          warnings.push('Gambar terlalu gelap atau tidak terbaca.');
        } else if (whiteRatio > 0.96) {
          isSuspectedFake = true;
          warnings.push('Gambar terlalu polos atau kemungkinan tangkapan layar kosong.');
        }

        if (width < 200 || height < 200) {
          warnings.push('Resolusi bukti gambar rendah (< 200px); pastikan nominal dan nomor referensi tetap jelas.');
        }

        cleanup();
        resolve({
          nominal: matchedAmount,
          bank: detectedBank,
          refNumber: null,
          date: typeof imageSource === 'object' && imageSource?.lastModified
            ? new Intl.DateTimeFormat('id-ID').format(new Date(imageSource.lastModified))
            : null,
          confidence: isSuspectedFake ? 0.25 : 0.8,
          isSuspectedFake,
          requiresManualVerification: true,
          ocrMode: 'CLIENT_IMAGE_QUALITY_PRECHECK',
          warnings,
          rawMetrics: {
            avgBrightness: Math.round(avgBrightness),
            whiteRatio: Number(whiteRatio.toFixed(2)),
            resolution: `${width}x${height}`
          }
        });
      } catch {
        cleanup();
        resolve({
          nominal: null,
          bank: null,
          refNumber: null,
          date: null,
          confidence: 0.5,
          isSuspectedFake: false,
          requiresManualVerification: true,
          ocrMode: 'CLIENT_IMAGE_QUALITY_PRECHECK',
          warnings: []
        });
      }
    };

    img.onerror = () => {
      cleanup();
      resolve({
        nominal: null,
        bank: null,
        refNumber: null,
        date: null,
        confidence: 0.4,
        isSuspectedFake: false,
        requiresManualVerification: true,
        ocrMode: 'CLIENT_IMAGE_QUALITY_PRECHECK',
        warnings: ['Pratinjau gambar tidak dapat dianalisis otomatis; berkas tetap dapat diverifikasi manual oleh Koordinator.']
      });
    };

    if (imageSource instanceof File || imageSource instanceof Blob) {
      createdObjectUrl = URL.createObjectURL(imageSource);
      img.src = createdObjectUrl;
    } else if (typeof imageSource === 'string') {
      img.src = imageSource;
    } else {
      resolve({
        nominal: null,
        bank: null,
        refNumber: null,
        date: null,
        confidence: 0,
        isSuspectedFake: false,
        requiresManualVerification: true,
        warnings: []
      });
    }
  });
}
