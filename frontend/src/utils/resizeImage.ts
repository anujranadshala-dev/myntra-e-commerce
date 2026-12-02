const MAX_INPUT_BYTES = 10 * 1024 * 1024;

/**
 * Centre-crops an image to a square and resizes it in the browser, returning a JPEG data URL.
 * A 5 MB phone photo becomes ~15-30 kB, so the upload is fast and fits the API's small body limit.
 * Re-encoding through a canvas also strips EXIF metadata (e.g. GPS location) from the photo.
 */
export async function resizeToSquareJpeg(file: File, size = 256, quality = 0.85): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file');
  if (file.size > MAX_INPUT_BYTES) throw new Error('Image is larger than 10 MB');

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This image could not be read');
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing is not supported in this browser');
  ctx.fillStyle = '#ffffff'; // transparent PNGs get a white background in JPEG
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', quality);
}
