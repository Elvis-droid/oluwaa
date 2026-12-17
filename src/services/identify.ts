import { Song } from "../types";
import { NetworkError, getJson } from "./http";
import { guessQuery } from "./lyrics";
import { getSongMeta, leadArtist, patchSongMeta } from "./songMeta";

/**
 * Finds the real artist (and clean title) for a song by searching public
 * music catalogues — Deezer first, iTunes as a fallback. Neither needs an
 * account or key. Only the cleaned-up file name text is sent.
 */

export type Candidate = { artist: string; title: string; album?: string; duration?: number };
export type Identified = { artist: string; title?: string; album?: string };

const NOISE = new Set([
  "official", "officiel", "video", "audio", "lyrics", "lyric", "visualizer", "visualiser",
  "clip", "hd", "4k", "music", "feat", "ft", "featuring", "prod", "explicit", "version",
]);

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\u0400-\u04ff]+/g, " ")
    .split(" ")
    .filter((t) => t && !NOISE.has(t));
}

function coverage(wanted: string[], haystack: string[]): number {
  if (wanted.length === 0) return 0;
  const have = new Set(haystack);
  return wanted.filter((t) => have.has(t)).length / wanted.length;
}

/** Pure matching logic: picks the candidate that really is this file, or null. */
export function pickBestCandidate(
  fileName: string,
  durationSec: number,
  candidates: Candidate[]
): Identified | null {
  const guess = guessQuery(fileName);
  const titleTokens = tokens(guess.title);
  const artistTokens = tokens(leadArtist(guess.artist));
  if (titleTokens.length === 0) return null;

  let best: { score: number; titleCov: number; cand: Candidate } | null = null;

  for (const cand of candidates) {
    const candTitle = tokens(cand.title);
    const candArtist = tokens(cand.artist);
    const titleCov = coverage(titleTokens, candTitle);
    // featured artists often live in the title, so search both
    const artistCov = coverage(artistTokens, [...candArtist, ...candTitle]);

    const hasArtist = artistTokens.length > 0;
    const durationOk =
      durationSec > 0 && cand.duration !== undefined && Math.abs(cand.duration - durationSec) <= 8;
    const durationBad =
      durationSec > 0 && cand.duration !== undefined && Math.abs(cand.duration - durationSec) > 40;

    // No artist in the file name: a bare one-word title is too ambiguous
    // ("Love", "Home") unless the length also matches.
    if (!hasArtist && titleTokens.length < 2 && !durationOk) continue;
    if (titleCov < 0.6) continue;
    if (hasArtist && artistCov < 0.5) continue;

    let score = hasArtist ? 0.6 * titleCov + 0.4 * artistCov : titleCov;
    if (durationOk) score += 0.15;
    if (durationBad) score -= 0.2;
    if (score < 0.65) continue;

    if (!best || score > best.score) best = { score, titleCov, cand };
  }

  if (!best) return null;
  return {
    artist: best.cand.artist,
    // Only trust the catalogue's spelling of the title when it clearly matches.
    title: best.titleCov >= 0.85 ? best.cand.title : undefined,
    album: best.cand.album,
  };
}

async function searchDeezer(q: string): Promise<Candidate[]> {
  const json = await getJson(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=8`);
  if (!json || json.error || !Array.isArray(json.data)) return [];
  return json.data
    .filter((d: any) => d?.title && d?.artist?.name)
    .map((d: any) => ({
      artist: d.artist.name,
      title: d.title,
      album: d.album?.title,
      duration: typeof d.duration === "number" ? d.duration : undefined,
    }));
}

async function searchItunes(q: string): Promise<Candidate[]> {
  const json = await getJson(
    `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=8`
  );
  if (!json || !Array.isArray(json.results)) return [];
  return json.results
    .filter((r: any) => r?.trackName && r?.artistName)
    .map((r: any) => ({
      artist: r.artistName,
      title: r.trackName,
      album: r.collectionName,
      duration: typeof r.trackTimeMillis === "number" ? r.trackTimeMillis / 1000 : undefined,
    }));
}

export type LookupResult = { status: "found"; data: Identified } | { status: "none" } | { status: "network" };

export async function lookupOnline(fileName: string, durationSec: number): Promise<LookupResult> {
  const guess = guessQuery(fileName);
  const query = (guess.artist ? `${leadArtist(guess.artist)} ${guess.title}` : guess.title).trim();
  if (!query) return { status: "none" };

  let sawNetworkError = false;
  let gotResponse = false;
  for (const search of [searchDeezer, searchItunes]) {
    try {
      const picked = pickBestCandidate(fileName, durationSec, await search(query));
      gotResponse = true;
      if (picked) return { status: "found", data: picked };
    } catch (e) {
      if (e instanceof NetworkError) sawNetworkError = true;
    }
  }
  return !gotResponse && sawNetworkError ? { status: "network" } : { status: "none" };
}

// ---------------------------------------------------------------------------
// Identify one song / the whole library
// ---------------------------------------------------------------------------

const RETRY_AFTER_MS = 14 * 24 * 60 * 60 * 1000;

export function needsIdentification(songId: string): boolean {
  const meta = getSongMeta(songId);
  if (meta?.online) return false;
  return !meta?.triedAt || Date.now() - meta.triedAt > RETRY_AFTER_MS;
}

/** Looks one song up and stores the result. Returns the status. */
export async function identifySong(song: Song): Promise<LookupResult["status"]> {
  const result = await lookupOnline(song.fileName, song.duration);
  if (result.status === "found") {
    patchSongMeta(song.id, { ...result.data, online: true, triedAt: Date.now() });
  } else if (result.status === "none") {
    patchSongMeta(song.id, { triedAt: Date.now() });
  }
  return result.status;
}

export type IdentifyProgress = { running: boolean; done: number; total: number; found: number };

let progress: IdentifyProgress = { running: false, done: 0, total: 0, found: 0 };
const progressListeners = new Set<(p: IdentifyProgress) => void>();
let cancelled = false;

function setProgress(next: Partial<IdentifyProgress>) {
  progress = { ...progress, ...next };
  progressListeners.forEach((l) => l(progress));
}

export function getIdentifyProgress() {
  return progress;
}

export function subscribeIdentifyProgress(l: (p: IdentifyProgress) => void): () => void {
  progressListeners.add(l);
  return () => progressListeners.delete(l);
}

export function stopIdentification() {
  cancelled = true;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Background pass over songs that haven't been looked up yet. Safe to call repeatedly. */
export async function startIdentification(songs: Song[]): Promise<void> {
  if (progress.running) return;
  const queue = songs.filter((s) => needsIdentification(s.id));
  if (queue.length === 0) return;

  cancelled = false;
  setProgress({ running: true, done: 0, total: queue.length, found: 0 });

  let next = 0;
  let networkFailures = 0;

  const worker = async () => {
    while (!cancelled && networkFailures < 5) {
      const song = queue[next++];
      if (!song) return;
      const status = await identifySong(song);
      if (status === "network") {
        networkFailures++;
      } else {
        networkFailures = 0;
        setProgress({
          done: progress.done + 1,
          found: progress.found + (status === "found" ? 1 : 0),
        });
      }
      await sleep(250); // stay well under the catalogues' rate limits
    }
  };

  await Promise.all([worker(), worker()]);
  setProgress({ running: false });
}
