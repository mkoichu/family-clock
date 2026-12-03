import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resizeAvatar } from './resizeAvatar';

const drawImage = vi.fn();
const qualities: number[] = [];

beforeEach(() => {
  drawImage.mockClear();
  qualities.length = 0;
  vi.stubGlobal('createImageBitmap', async () => ({ width: 4000, height: 3000, close: () => {} }));
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      constructor(
        public width: number,
        public height: number,
      ) {}
      getContext() {
        return { drawImage };
      }
      async convertToBlob({ type, quality }: { type: string; quality: number }) {
        qualities.push(quality);
        // Simulated encoder: size grows with quality (0.9 → 180 KB).
        return new Blob([new Uint8Array(Math.round(quality * 200_000))], { type });
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

it('center-crops to a 256px square WebP data URL of at most 100 KB', async () => {
  const url = await resizeAvatar(new File(['x'], 'p.jpg', { type: 'image/jpeg' }));
  expect(url.startsWith('data:image/webp')).toBe(true);
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 500, 0, 3000, 3000, 0, 0, 256, 256);
  const bytes = Math.floor(((url.length - url.indexOf(',') - 1) * 3) / 4);
  expect(bytes).toBeLessThanOrEqual(100_000);
  expect(qualities[0]).toBeGreaterThan(qualities.at(-1)!);
});

it('uses the area the person framed in the cropper', async () => {
  await resizeAvatar(new File(['x'], 'p.jpg'), 256, { x: 100, y: 200, width: 1200, height: 1200 });
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 100, 200, 1200, 1200, 0, 0, 256, 256);
});
