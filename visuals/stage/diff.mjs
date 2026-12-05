// Gate 2 of the screenshot recapture: is a freshly captured screenshot visually different from
// the committed one? WebP re-encodes and font antialiasing change bytes on every run, so the
// committed file is kept unless enough pixels really changed, and git history never fills up
// with byte-noisy copies of the same screen.
import sharp from "sharp";

/** Per-channel differences below this (out of 255) are antialiasing jitter, not change. */
export const CHANNEL_TOLERANCE = 8;
/** A screenshot counts as changed once more than this share of its pixels differ (0.15%). */
export const PIXEL_THRESHOLD = 0.0015;

/**
 * Compares two encoded images (paths or buffers, any format sharp reads) pixel by pixel.
 * Returns `{ changed, ratio, changedPixels, totalPixels }`; different dimensions always count
 * as changed.
 */
export async function compareImages(before, after, { tolerance = CHANNEL_TOLERANCE, threshold = PIXEL_THRESHOLD } = {}) {
  const [a, b] = await Promise.all([before, after].map((image) => sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true })));
  if (a.info.width !== b.info.width || a.info.height !== b.info.height) {
    return { changed: true, ratio: 1, changedPixels: b.info.width * b.info.height, totalPixels: b.info.width * b.info.height };
  }
  const totalPixels = a.info.width * a.info.height;
  let changedPixels = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (
      Math.abs(a.data[i] - b.data[i]) >= tolerance ||
      Math.abs(a.data[i + 1] - b.data[i + 1]) >= tolerance ||
      Math.abs(a.data[i + 2] - b.data[i + 2]) >= tolerance ||
      Math.abs(a.data[i + 3] - b.data[i + 3]) >= tolerance
    ) {
      changedPixels += 1;
    }
  }
  const ratio = changedPixels / totalPixels;
  return { changed: ratio > threshold, ratio, changedPixels, totalPixels };
}
