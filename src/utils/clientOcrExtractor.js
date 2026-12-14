// src/utils/clientOcrExtractor.js - Client-Side Image Quality Pre-Check & Receipt Metadata Helper
// Never fabricates fake bank/nominal values and always revokes object URLs cleanly.

const KNOWN_BANKS = [
  'BCA', 'MANDIRI', 'BRI', 'BNI', 'BSI', 'CIMB', 'PERMATA',
  'DANA', 'OVO', 'GOPAY', 'SHOPEEPAY', 'QRIS', 'ALFAMART', 'INDOMARET'
];
const VALID_BPU_AMOUNTS = [16800, 33600, 36800, 44000, 50400, 100000];

/**
 * Compresses large image files (> 1.4 MB) client-side so uploads stay fast and well below serverless payload limits.
 * Non-image files (e.g. PDF) are returned unchanged as a Base64 Data URI.
 */
export function prepareUploadFileDataUrl(file, { maxSizeBytes = 4 * 1024 * 1024, compressAboveBytes = 1.4 * 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('Berkas belum dipilih.'));
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
    const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
    const allowedExts = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];
    if (!allowedTypes.includes(file.type) && !allowedExts.includes(ext)) {
      reject(new Error('Format berkas tidak didukung. Gunakan file JPG, PNG, WEBP, atau PDF.'));
      return;
    }

    if (file.size > maxSizeBytes) {
      const maxMb = (maxSizeBytes / (1024 * 1024)).toFixed(0);
      reject(new Error(`Ukuran file terlalu besar (${(file.size / (1024 * 1024)).toFixed(2)} MB). Maksimal ${maxMb} MB.`));
      return;
    }

    const isCompressibleImage =
      file.type && file.type.startsWith('image/') && file.type !== 'image/gif' && file.size > compressAboveBytes;

    if (!isCompressibleImage) {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca berkas dari perangkat Anda.'));
      reader.readAsDataURL(file);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1600;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(objectUrl);
        resolve(compressed);
      } catch {
        URL.revokeObjectURL(objectUrl);
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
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
