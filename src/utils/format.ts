/** 75 -> "1:15", 3725 -> "1:02:05" */
export function formatClock(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return "0:00";
  const s = Math.floor(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = (s % 60).toString().padStart(2, "0");
  return h > 0 ? `${h}:${m.toString().padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Picks the "p" label from the shorter side so portrait clips read right. */
export function resolutionLabel(width: number, height: number): string {
  const side = Math.min(width, height) || 0;
  if (side === 0) return "";
  const long = Math.max(width, height);
  if (long >= 3800) return "4K";
  if (long >= 2500) return "2K";
  if (side >= 1000) return "1080p";
  if (side >= 700) return "720p";
  if (side >= 450) return "480p";
  return `${side}p`;
}

export function formatDate(ms: number): string {
  if (!ms) return "";
  return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
