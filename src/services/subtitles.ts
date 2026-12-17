export type SubtitleCue = { start: number; end: number; text: string };

function toSeconds(stamp: string): number {
  // 00:01:02,345  or  01:02.345 (VTT may omit hours)
  const parts = stamp.trim().replace(",", ".").split(":").map(parseFloat);
  if (parts.some((n) => Number.isNaN(n))) return NaN;
  while (parts.length < 3) parts.unshift(0);
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

/** Parses SRT and WebVTT into time-sorted cues. */
export function parseSubtitles(raw: string): SubtitleCue[] {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const cues: SubtitleCue[] = [];

  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split("\n").filter((l) => l.trim() !== "");
    const timeIdx = lines.findIndex((l) => l.includes("-->"));
    if (timeIdx < 0) continue;

    const [a, b] = lines[timeIdx].split("-->");
    const start = toSeconds(a);
    const end = toSeconds((b ?? "").trim().split(/\s+/)[0]);
    if (Number.isNaN(start) || Number.isNaN(end)) continue;

    const body = lines
      .slice(timeIdx + 1)
      .join("\n")
      .replace(/<[^>]+>/g, "") // <i>, <b>, <font ...>
      .replace(/\{\\[^}]*\}/g, "") // {\an8} style tags
      .trim();
    if (body) cues.push({ start, end, text: body });
  }
  return cues.sort((x, y) => x.start - y.start);
}

/** The cue showing at `position` seconds, or null. Binary search over start times. */
export function cueAt(cues: SubtitleCue[], position: number): SubtitleCue | null {
  let lo = 0;
  let hi = cues.length - 1;
  let candidate = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= position) {
      candidate = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  // Cues can overlap: look back a few entries for one still active.
  for (let i = candidate; i >= 0 && i > candidate - 4; i--) {
    if (position >= cues[i].start && position <= cues[i].end) return cues[i];
  }
  return null;
}
