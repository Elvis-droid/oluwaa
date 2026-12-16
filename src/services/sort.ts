import { Song, SortPref, VideoItem } from "../types";

export function sortSongs(songs: Song[], pref: SortPref): Song[] {
  const sorted = [...songs].sort((a, b) => {
    switch (pref.field) {
      case "name":
        return a.title.localeCompare(b.title);
      case "length":
        return a.duration - b.duration;
      case "size":
        // expo-media-library doesn't expose file size directly; duration
        // is used as a reasonable proxy until a native tag/size reader is
        // wired in.
        return a.duration - b.duration;
      case "date":
      default:
        return a.modificationTime - b.modificationTime;
    }
  });
  return pref.direction === "newOld" ? sorted.reverse() : sorted;
}


export function sortVideos(videos: VideoItem[], pref: SortPref): VideoItem[] {
  const sorted = [...videos].sort((a, b) => {
    switch (pref.field) {
      case "name":
        return a.title.localeCompare(b.title);
      case "length":
      case "size": // file size isn't exposed by expo-media-library; length is the proxy
        return a.duration - b.duration;
      case "date":
      default:
        return a.modificationTime - b.modificationTime;
    }
  });
  return pref.direction === "newOld" ? sorted.reverse() : sorted;
}
