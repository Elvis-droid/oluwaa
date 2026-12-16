import { VideoItem } from "../types";

/**
 * Tiny in-memory hand-off between the video lists and the full-screen
 * player. Passing thousands of items through navigation params would be
 * slow, so the list sets the queue here and the player reads it.
 */
let queue: VideoItem[] = [];
let index = 0;

export function setVideoQueue(items: VideoItem[], startIndex: number) {
  queue = items;
  index = Math.max(0, Math.min(startIndex, items.length - 1));
}

export function getVideoQueue() {
  return { queue, index };
}

export function setVideoQueueIndex(next: number) {
  index = Math.max(0, Math.min(next, queue.length - 1));
}
