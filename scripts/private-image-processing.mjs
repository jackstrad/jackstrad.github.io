export const MAX_SOURCE_IMAGE_BYTES = 15_000_000;
export const MAX_IMAGE_PIXELS = 48_000_000;

const PRIVATE_IMAGE_SOURCE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export function validatePrivateImageFile(file) {
  const size = Number(file?.size);
  const type = String(file?.type || '').toLowerCase();
  if (!Number.isFinite(size) || size <= 0) return { ok: false, reason: 'empty_file' };
  if (size > MAX_SOURCE_IMAGE_BYTES) return { ok: false, reason: 'source_too_large' };
  if (!PRIVATE_IMAGE_SOURCE_TYPES.has(type)) return { ok: false, reason: 'unsupported_type' };
  return { ok: true };
}

export function fitImageWithinBounds(sourceWidth, sourceHeight, maxDimension) {
  const width = Number(sourceWidth);
  const height = Number(sourceHeight);
  const limit = Number(maxDimension);
  if (!Number.isFinite(width) || !Number.isFinite(height) || !Number.isFinite(limit)
    || width <= 0 || height <= 0 || limit <= 0 || width * height > MAX_IMAGE_PIXELS) {
    const error = new Error('Image dimensions are unsafe.');
    error.code = 'image_dimensions_unsafe';
    throw error;
  }
  const scale = Math.min(1, limit / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function imageProcessingError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

async function decodeBrowserImage(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { width: bitmap.width, height: bitmap.height, source: bitmap, close: () => bitmap.close() };
    } catch {
      try {
        const bitmap = await createImageBitmap(file);
        return { width: bitmap.width, height: bitmap.height, source: bitmap, close: () => bitmap.close() };
      } catch {
        // Continue to the object-URL fallback for browsers with partial ImageBitmap support.
      }
    }
  }
  if (typeof Image !== 'function' || typeof URL?.createObjectURL !== 'function') {
    throw imageProcessingError('decode_failed', 'This browser could not decode the image.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const candidate = new Image();
      candidate.onload = () => resolve(candidate);
      candidate.onerror = () => reject(imageProcessingError('decode_failed', 'This browser could not decode the image.'));
      candidate.src = objectUrl;
    });
    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
      source: image,
      close: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

async function encodeBrowserImage({ source, width, height, quality }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw imageProcessingError('encode_failed', 'This browser could not prepare the image.');
  context.fillStyle = '#f5f5f7';
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(imageProcessingError('encode_failed', 'This browser could not compress the image.')),
      'image/jpeg',
      quality,
    );
  });
}

async function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(String(reader.result || '')));
    reader.addEventListener('error', () => reject(imageProcessingError('encode_failed', 'This browser could not read the compressed image.')));
    reader.readAsDataURL(blob);
  });
}

export async function processPrivateImage(file, {
  maxDimension = 1024,
  maxOutputBytes = 350_000,
  decode = decodeBrowserImage,
  encode = encodeBrowserImage,
  toDataUrl = blobToDataUrl,
} = {}) {
  const validation = validatePrivateImageFile(file);
  if (!validation.ok) throw imageProcessingError(validation.reason, 'The selected image is not safe to process.');
  const decoded = await decode(file);
  try {
    let dimensions = fitImageWithinBounds(decoded.width, decoded.height, maxDimension);
    const qualities = [0.86, 0.74, 0.62];
    let smallest = null;
    for (let sizeRound = 0; sizeRound < 3; sizeRound += 1) {
      for (const quality of qualities) {
        const candidate = await encode({
          source: decoded.source,
          width: dimensions.width,
          height: dimensions.height,
          quality,
        });
        if (!candidate || !Number.isFinite(Number(candidate.size)) || Number(candidate.size) <= 0) {
          throw imageProcessingError('encode_failed', 'This browser returned an invalid compressed image.');
        }
        if (!smallest || candidate.size < smallest.blob.size) smallest = { blob: candidate, ...dimensions };
        if (candidate.size <= maxOutputBytes) {
          return {
            dataUrl: await toDataUrl(candidate),
            bytes: candidate.size,
            width: dimensions.width,
            height: dimensions.height,
            mimeType: candidate.type || 'image/jpeg',
          };
        }
      }
      dimensions = {
        width: Math.max(1, Math.round(dimensions.width * 0.8)),
        height: Math.max(1, Math.round(dimensions.height * 0.8)),
      };
    }
    throw imageProcessingError('output_too_large', `Compressed image remained ${smallest?.blob.size || 0} bytes.`);
  } finally {
    decoded.close?.();
  }
}
