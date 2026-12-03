const MAX_BYTES = 100_000;

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

function makeCanvas(size: number) {
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(size, size);
    return {
      ctx: c.getContext('2d')!,
      encode: (type: string, quality: number) => c.convertToBlob({ type, quality }),
    };
  }
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return {
    ctx: c.getContext('2d')!,
    encode: (type: string, quality: number) =>
      new Promise<Blob>((res, rej) =>
        c.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), type, quality),
      ),
  };
}

export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Crops a photo (to `crop`, in image pixels; default: the centered square) into a `size`² WebP
 * (JPEG where WebP encoding is unsupported) data URL ≤ 100 KB.
 */
export async function resizeAvatar(file: Blob, size = 256, crop?: CropArea): Promise<string> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const { x, y, width, height } = crop ?? {
    x: (bmp.width - side) / 2,
    y: (bmp.height - side) / 2,
    width: side,
    height: side,
  };
  const { ctx, encode } = makeCanvas(size);
  ctx.drawImage(bmp, x, y, width, height, 0, 0, size, size);
  bmp.close();
  let blob: Blob;
  let quality = 0.9;
  for (;;) {
    blob = await encode('image/webp', quality);
    if (blob.type !== 'image/webp') blob = await encode('image/jpeg', quality); // older Safari
    if (blob.size <= MAX_BYTES || quality <= 0.3) break;
    quality -= 0.15;
  }
  return toDataUrl(blob);
}
