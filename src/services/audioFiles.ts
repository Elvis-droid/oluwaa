/**
 * Helpers for getting files into the player reliably and for deciding
 * which audio files belong in a *music* list.
 */

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text; // contains a literal "%" — it was never encoded
  }
}

/**
 * expo-media-library hands back paths like
 *   file:///storage/emulated/0/Music/100% Hits #1 [Official].mp3
 * but the player parses that string as a URI, where "#" starts a fragment,
 * "?" starts a query and "%" begins an escape — so the file is cut off or
 * mis-read and "can't be played". Re-encoding each path segment fixes it
 * and is harmless for names that were already fine.
 */
export function normalizeFileUri(uri: string): string {
  if (!uri.startsWith("file://")) return uri;
  const path = safeDecode(uri.slice("file://".length));
  return "file://" + path.split("/").map(encodeURIComponent).join("/");
}

/** The MediaStore address of an audio asset — works regardless of the file's path. */
export function contentUriForAsset(assetId: string): string {
  return `content://media/external/audio/media/${assetId}`;
}

const VOICE_NOTE_PATH = /whatsapp voice notes|\/voice notes\//;
const VOICE_NOTE_NAME = /^ptt-\d{8}-wa\d+/i; // WhatsApp's voice-message naming: PTT-20260101-WA0007

/** WhatsApp voice messages (not music, not WhatsApp "audio" attachments). */
export function isVoiceNote(uri: string, fileName: string): boolean {
  return VOICE_NOTE_NAME.test(fileName) || VOICE_NOTE_PATH.test(safeDecode(uri).toLowerCase());
}

export function isVoiceNoteFolder(title: string): boolean {
  return /voice notes/i.test(title);
}
