
export interface OptimizedPhotoResult {
  file: File;
  previewUrl: string;
  originalSize: number;
  optimizedSize: number;
}

const MAX_DIMENSION = 1280;
const WEBP_QUALITY = 0.78;
const JPEG_QUALITY = 0.8;

/**
 * Compress and resize a field inspection photo client-side while preserving
 * readability of rack labels, indicators, and room details.
 */
export async function optimizeInspectionPhoto(file: File): Promise<OptimizedPhotoResult> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Gagal membaca file gambar'));
      image.src = objectUrl;
    });

    let targetWidth = img.naturalWidth || img.width;
    let targetHeight = img.naturalHeight || img.height;

    if (targetWidth > MAX_DIMENSION || targetHeight > MAX_DIMENSION) {
      if (targetWidth >= targetHeight) {
        targetHeight = Math.round((targetHeight * MAX_DIMENSION) / targetWidth);
        targetWidth = MAX_DIMENSION;
      } else {
        targetWidth = Math.round((targetWidth * MAX_DIMENSION) / targetHeight);
        targetHeight = MAX_DIMENSION;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia di browser');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const toBlob = (mimeType: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, quality));

    let blob = await toBlob('image/webp', WEBP_QUALITY);
    let outputMime = 'image/webp';
    let ext = 'webp';

    if (!blob || blob.type !== 'image/webp') {
      blob = await toBlob('image/jpeg', JPEG_QUALITY);
      outputMime = 'image/jpeg';
      ext = 'jpg';
    }

    if (!blob) {
      throw new Error('Gagal mengompresi foto');
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'inspection-proof';
    const optimizedFile = new File([blob], `${baseName}.${ext}`, { type: outputMime });
    const previewUrl = URL.createObjectURL(optimizedFile);

    return {
      file: optimizedFile,
      previewUrl,
      originalSize: file.size,
      optimizedSize: optimizedFile.size,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
