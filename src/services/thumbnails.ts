import * as VideoThumbnails from "expo-video-thumbnails";

/**
 * Lazy video thumbnails. Each is generated once (a frame ~1s in), kept in
 * memory, and produced through a small queue so scrolling a long list
 * never starts dozens of decoders at once.
 */
const cache = new Map<string, string | null>();
const inFlight = new Map<string, Promise<string | null>>();
const waiting: (() => void)[] = [];
let running = 0;
const MAX_PARALLEL = 2;

function acquire(): Promise<void> {
  if (running < MAX_PARALLEL) {
    running++;
    return Promise.resolve();
  }
  return new Promise((resolve) => waiting.push(() => { running++; resolve(); }));
}

function release() {
  running--;
  waiting.shift()?.();
}

export function getCachedThumbnail(id: string): string | null | undefined {
  return cache.get(id);
}

export function getThumbnail(id: string, uri: string, durationSec = 0): Promise<string | null> {
  if (cache.has(id)) return Promise.resolve(cache.get(id) ?? null);
  const existing = inFlight.get(id);
  if (existing) return existing;

  const job = (async () => {
    await acquire();
    try {
      // Grab a frame a little way in (not the often-black first second), and
      // keep JPEG quality high so thumbnails look crisp on large screens.
      const time = Math.round(Math.min(8000, Math.max(1000, durationSec * 1000 * 0.1)));
      const { uri: thumb } = await VideoThumbnails.getThumbnailAsync(uri, { time, quality: 0.85 });
      cache.set(id, thumb);
      return thumb;
    } catch {
      cache.set(id, null); // unreadable/corrupt video: don't retry every scroll
      return null;
    } finally {
      release();
      inFlight.delete(id);
    }
  })();
  inFlight.set(id, job);
  return job;
}
