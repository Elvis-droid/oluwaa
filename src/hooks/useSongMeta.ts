import { useEffect, useMemo, useState } from "react";
import { applyMeta, loadSongMeta, subscribeSongMeta } from "../services/songMeta";
import { Song } from "../types";

/**
 * Takes freshly scanned songs and returns them with the best known title /
 * artist / duration. Re-runs automatically as artists get detected in the
 * background, so lists update by themselves.
 */
export function useSongMeta(raw: Song[]): Song[] {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    loadSongMeta().then(() => alive && setVersion((v) => v + 1));
    const unsubscribe = subscribeSongMeta(() => setVersion((v) => v + 1));
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  return useMemo(() => applyMeta(raw), [raw, version]);
}
