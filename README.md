# Oluwaa — offline music & video player

## Latest update

**Music that wouldn't play (0:00 songs)**
- File paths are now percent-encoded before they reach the player. Names with
  `#`, `%`, `?`, `&`, `[ ]` (very common in downloaded songs) were being cut
  off, so the player "couldn't open" them.
- If a song still fails, the app retries it through Android's MediaStore
  address (`content://…`); only if that also fails is it marked
  "Format not supported on this phone" and skipped so the queue keeps going.
  Songs with an unknown length show `–:––` and learn their real length the
  first time they play.
- Honest limit: Android's built-in decoder can't open some formats (e.g. WMA,
  APE, ALAC on some phones). Playing literally *every* format needs a bundled
  decoder such as FFmpeg/VLC — a much bigger change.

**WhatsApp voice notes** are hidden from Music (Me → Music). You can also hide
audio shorter than 10/30/60 s. WhatsApp *audio attachments* (which can be
music) are kept.

**Artists detected automatically**
- Instantly from `Artist - Title` file names, then confirmed online (Deezer,
  iTunes as fallback) in the background — clean titles, real artist names, and
  they show on the lock screen too.
- New working **Artist** tab. Controls in Me → Music (detect now, re-detect all).

**Lyrics running ahead of the music** — each song now has a *Timing* control in
the lyrics sheet: `−` / `+` in 0.5 s steps, or **Tap to sync** (tap the line
being sung right now). Saved per song. Lyrics are also searched with the
detected artist, so matches are better.

**Sound** — the equalizer button opens your phone's own sound settings
(Dolby Atmos / Adapt Sound / EQ); plus playback speed and player volume.
Larger audio buffers reduce stutter.

**Video**
- Rebuilt on `expo-video` with **picture-in-picture** ("Pop out" button, and it
  also pops out automatically when you press Home): the video floats over other
  apps.
- Nicer player: gradient scrims, fading controls, resolution badge, larger
  rounded buttons. Sharper thumbnails (higher quality, better frame choice,
  fade-in) with 4K/1080p/720p badges.
- Honest limit: no app can make a low-resolution file look sharper than the
  file itself; playback uses the phone's hardware decoder at full resolution.

Needs a **new EAS build** (new native packages: `expo-video`,
`expo-intent-launcher`, `expo-system-ui`; `expo-av` removed). Verified:
TypeScript passes, Android bundle builds, and the generated Android manifest
contains picture-in-picture support. Not yet run on a phone.

## Video (new)

A third tab, **Video**, plays videos straight from the device (same live-scan
approach as music — nothing is copied or uploaded).

- **Library:** All Videos · Folders · Favorites · History, with search, sort
  (reuses the Sort dialog), thumbnails, resolution/date, watched-progress bars
  and a "Continue watching" strip. ⋮ menu: Play, Favorite, Remove from history,
  Details, Delete from device.
- **Player (full screen, rotates):** swipe the left half up/down for
  brightness, the right half for volume, swipe sideways to scrub, double-tap
  left/right to seek (5/10/15/30 s — set in Me), double-tap the centre to
  pause. Speed 0.5×–2×, Fit/Fill/Stretch, screen lock, rotate, mute,
  previous/next, autoplay next, resume where you left off, screen stays awake,
  music pauses automatically.
- **Subtitles:** load a `.srt` or `.vtt` file; choose size and colour.
- Not built (needs native code Expo can't provide, or isn't a fit):
  picture-in-picture, background video playback, choosing a hardware/software
  decoder, switching audio tracks, online subtitle search, casting,
  sharing the video file. Ads, games and the in-app browser were left out on purpose.

## Me (upgraded)

Profile photo + name as before, plus: library stats, video playback settings
(resume, autoplay next, seek step), Clear watch history / Clear saved lyrics,
and an About footer with the app version.

## Other fixes in this pass

- `WavePulse` (the Now Playing wave) rebuilt: it used an SVG transform that
  doesn't type-check or reliably animate; it now slides whole layers and loops
  seamlessly.
- Whole project now passes `tsc --noEmit`, and an Android Metro bundle builds.
- `app.json` orientation is now `default` (the app locks itself to portrait at
  startup; only the video player rotates).
- This update adds native packages (`expo-av`, `expo-video-thumbnails`,
  `expo-screen-orientation`, `expo-brightness`, `expo-navigation-bar`,
  `expo-document-picker`, `expo-file-system`) — it needs a **new EAS build**.

## Share lyrics as a card (new)

- In the lyrics sheet, **press and hold a line** to select it, then tap other
  lines to add or remove them (works for time-synced and plain lyrics).
  A bar at the bottom shows how many lines are selected, with Cancel and Share.
- **Share** opens a preview card (thumbnail, song title, "Song · Artist", and
  the lyrics in big bold text) with 7 colour choices. Tap Share again to turn
  it into a PNG and open the phone's share menu — WhatsApp, Instagram Stories,
  Telegram, Messages, save to gallery, and so on.
- The thumbnail on the card is your profile photo (same as everywhere else).
- Built with `react-native-view-shot` + `expo-sharing`. Both include native
  code, so this needs a **new EAS build** (not just a JS update).

## Lyrics (new)

- Lyrics are looked up online from **LRCLIB** (free, no API key). Only the
  guessed artist/title text and song length are sent — never audio or files.
- `src/services/lyrics.ts` cleans file names like
  `WSTRN_ft._BackRoad_Gee_-_Unload_[Official_Video](256k)` into
  artist + title, searches, prefers time-synced results whose length
  matches the song, and **caches every hit on the phone** so that song's
  lyrics work offline afterwards.
- Collapsed drawer on Now Playing shows the **current line live**. Tap it
  for a full-height sheet: the current line highlights and auto-scrolls,
  and tapping any line seeks to it. Songs with only plain lyrics show
  static text.
- If nothing is found (or you're offline) the sheet offers a search box
  pre-filled with the guessed artist + title so you can correct it, and a
  "Wrong lyrics? Edit the search" link on found results.
- Lyrics are only as good as the file name: songs named in the usual
  `Artist - Title` style match best.

## Latest changes (this pass)

- **Fixed: Up Next stuck at 10 songs.** The cause was a real bug — `FlatList`
  needs its own `flex: 1` to know how tall it's allowed to scroll; without
  it, it renders only its initial window and appears frozen. Fixed in
  `QueueScreen`, `HomeScreen`, `SongListDetailScreen`, `SearchScreen`, and
  `SkinsScreen`. Up Next now also shows an **X** per row to remove that
  track from the live queue, and the header shows the real count.
- **Search**: new search icon top-right of Home (matches your screenshot),
  opens a modal that live-filters your songs by title.
- **Row menu (⋮)**: now has all four — Add/Remove Favorite, **Play next**
  (inserts right after the current track), Add to playlist, and **Delete
  from device** (permanently deletes the file via `expo-media-library`,
  with an in-app confirmation on top of Android's own system dialog).
- **Mandatory onboarding**: first launch now requires a profile photo
  (name is optional) before the app is usable at all — `OnboardingScreen`.
  That photo becomes the music thumbnail everywhere there's no per-song
  art: Now Playing's big art square, the mini player, and lock-screen art.
- **Me tab**: shows your photo (tap to change), your name (tap the pencil
  to edit), and a `created by chinula @ FUSEBOX♤` footer.
- **Now Playing repeat/shuffle control**: one button now cycles
  Off → Random → Single loop → Repeat, with a label underneath stating
  the current mode. Random reshuffles the upcoming queue once; Single
  loop repeats the current track; Repeat loops the whole queue.


Native Android/iOS music player that reads audio **directly and live**
from the device's media library — no copy step, no local database of
songs. Playback runs through a real foreground service with lock-screen
/ notification / Bluetooth controls (`react-native-track-player`).

> **Important:** `react-native-track-player` and `expo-media-library`
> both ship native code, so this app will **not** run inside Expo Go.
> You need a custom **dev client**, built once via EAS.

## Project

- Slug: `oluwaa` · Owner: `murdas-team`
- EAS project ID: `001ac863-9b9f-4ff1-9a20-5807a951a18d`

`app.json` and `eas.json` are already wired to this project.

## No-terminal build path (EAS website)

1. Push this folder to `github.com/murdas-team/oluwaa` (GitHub's web
   uploader/editor works fine, no git CLI required).
2. On expo.dev, open the `oluwaa` project → **Settings → GitHub** →
   connect the repo.
3. **Builds → Create a build → Android → development** (or
   `preview` for a plain installable APK) → Run. Expo's servers install
   dependencies and compile for you.
4. Install the resulting APK on your device via the QR code / download
   link on the build page.

(If you do have a terminal available: `npm install`, `eas build
--profile development --platform android`, then `npm start`.)

## How this app is structured now

### Live device scan, not a database
`src/services/deviceLibrary.ts` calls `expo-media-library` to read the
device's audio media store **every time** the Home screen needs songs —
on open, on pull-to-refresh, after a permission grant. Nothing is
copied into app storage and nothing about song content is persisted.
Tracks play directly from their original on-device `uri`.

The one caveat: `expo-media-library` doesn't expose ID3 artist tags, so
`song.artist` is always `"Unknown artist"` and the Artist tab explains
this rather than showing a fake grouping. A native tag-reading library
would be the follow-up if per-song artist/album-art matters.

### Lightweight preferences, not a song library
`src/services/appState.ts` uses `AsyncStorage` for the *small* bits of
state that genuinely need to persist across app opens — favorite song
ids, user-created playlists (which store song ids only, resolved
against a fresh scan at render time), the chosen sort order, and the
chosen player skin. None of this duplicates song metadata.

### Screens
```
Home                 Top tabs: All Songs · Playlist · Album · Artist
  All Songs           Shuffle bar (shuffle-play + sort icon), song list
  Playlist            "All" + "Favorite" system cards, user playlists,
                      + button to create a new one
  Album               Cards grouped via MediaLibrary albums
  Artist              Explains the tag-reading limitation above
NowPlaying            Wave visualizer behind the art, quick-action row
                      (favorite / equalizer stub / sleep timer / skin /
                      overflow), progress bar, transport controls,
                      collapsible lyrics drawer
Queue                 Modal sheet listing the live TrackPlayer queue
Skins                 2-column gallery, each card a mini live preview;
                      tap to apply — restyles NowPlaying's accent +
                      visualizer gradient only, not global app chrome
PlaylistDetail /
AlbumSongs            Song list for a single playlist/album
Me                    Minimal profile stub + "re-check media access"
```

Bottom nav is exactly two tabs — **Music** and **Me** — per your call.

### Lock screen buttons
`src/services/TrackPlayerService.ts` sets previous / play-pause / next
in the compact notification (Android's compact view caps out at 3
icons) and adds a close (Stop) button in the full notification /
lock-screen view. `src/services/PlaybackService.ts` handles the
corresponding remote events, including the close button calling
`TrackPlayer.stop()`.

### Mini player
Now shows queue and close (X) icons alongside play/pause, per spec.
Close stops playback and clears the queue.

## Known simplifications (flagged, not hidden)

- **Equalizer / effects**: the icon is wired up but opens a placeholder
  alert — no actual DSP/EQ chain is implemented.
- **Lyrics drawer**: expands/collapses correctly but shows a
  placeholder; no lyrics provider is connected.
- **Skins**: restyle NowPlaying's accent color and gradient overlay.
  All five reuse `wave-background.jpg` as the base photo since that's
  the only art asset provided — swap in dedicated skin art in
  `src/theme/skins.ts` if you want visually distinct photos per skin.
- **Sort "size"** falls back to sorting by duration, since
  `expo-media-library` doesn't expose file size directly.
- **Album art**: still no embedded-art extraction — every track's art is
  your profile photo now instead of the wave asset. A tag-reading
  library is the natural next step if you want true per-song covers.
- **"Random" in the repeat/shuffle cycle** reshuffles the upcoming queue
  once when you switch into that mode, rather than continuously
  re-randomizing — matches how most players actually behave.
- **Search** matches on title only (there's no other searchable metadata
  from the live scan — no artist tags, as noted above).

## Project structure

```
App.tsx                        Boot: fonts, TrackPlayer init, onboarding gate, nav
index.js                       Registers the background playback service
src/
  services/
    deviceLibrary.ts            Live MediaLibrary scan + permanent delete
    appState.ts                 AsyncStorage: favorites/playlists/sort/skin/profile
    sort.ts                     Sort-dialog logic
    TrackPlayerService.ts       Player setup, lock-screen capabilities,
                                 playNext/removeFromQueue/shuffleUpcoming,
                                 global artwork (profile photo)
    PlaybackService.ts          Background remote-control event handling
  screens/                      Home, Search, NowPlaying, Queue, Skins,
                                 Me, Onboarding, PlaylistDetail, AlbumSongs
  components/                   CategoryTabs, ShuffleBar, SortDialogModal,
                                 SongRow, SongActionSheet, MiniPlayer,
                                 WavePulse, EqualizerBars, LyricsDrawer, …
  theme/
    colors.ts                   Global design tokens
    skins.ts                    Now Playing skin variants
assets/
  icon.png / adaptive-icon.png  Your app icon (brand green)
  wave-background.jpg           Fallback art before onboarding sets a photo
```
