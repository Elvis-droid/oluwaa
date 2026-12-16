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

export function getThumbnail(id: string, uri: string): Promise<string | null> {
  if (cache.has(id)) return Promise.resolve(cache.get(id) ?? null);
  const existing = inFlight.get(id);
  if (existing) return existing;

  const job = (async () => {
    await acquire();
    try {
      const { uri: thumb } = await VideoThumbnails.getThumbnailAsync(uri, { time: 1000, quality: 0.5 });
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
