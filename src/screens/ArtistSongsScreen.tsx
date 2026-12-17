import React, { useEffect, useMemo, useState } from "react";
import { RouteProp, useRoute } from "@react-navigation/native";
import { SongListDetailScreen } from "./SongListDetailScreen";
import { SongActionSheet } from "../components/SongActionSheet";
import { scanDeviceAudio, confirmAndDeleteSong } from "../services/deviceLibrary";
import { artistKey, leadArtist } from "../services/songMeta";
import { useSongMeta } from "../hooks/useSongMeta";
import { getFavoriteIds, getPlaylists, toggleFavorite, addSongToPlaylist } from "../services/appState";
import { playNext } from "../services/TrackPlayerService";
import { MusicStackParamList, Playlist, Song } from "../types";

export function ArtistSongsScreen() {
  const route = useRoute<RouteProp<MusicStackParamList, "ArtistSongs">>();
  const [rawSongs, setSongs] = useState<Song[]>([]);
  const allSongs = useSongMeta(rawSongs);
  const songs = useMemo(() => allSongs.filter((x) => artistKey(x.artist) === route.params.artist), [allSongs, route.params.artist]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [actionSheetSong, setActionSheetSong] = useState<Song | null>(null);

  useEffect(() => {
    (async () => {
      const [albumSongs, favs, pls] = await Promise.all([
        scanDeviceAudio(),
        getFavoriteIds(),
        getPlaylists(),
      ]);
      setSongs(albumSongs);
      setFavoriteIds(favs);
      setPlaylists(pls);
    })();
  }, [route.params.artist]);

  return (
    <>
      <SongListDetailScreen
        title={songs[0] ? leadArtist(songs[0].artist) : route.params.artist}
        subtitle={`${songs.length} songs`}
        songs={songs}
        onOverflow={setActionSheetSong}
      />
      <SongActionSheet
        visible={!!actionSheetSong}
        song={actionSheetSong}
        isFavorite={!!actionSheetSong && favoriteIds.includes(actionSheetSong.id)}
        playlists={playlists}
        onClose={() => setActionSheetSong(null)}
        onToggleFavorite={async () => {
          if (!actionSheetSong) return;
          setFavoriteIds(await toggleFavorite(actionSheetSong.id));
        }}
        onAddToPlaylist={async (playlistId) => {
          if (!actionSheetSong) return;
          setPlaylists(await addSongToPlaylist(playlistId, actionSheetSong.id));
          setActionSheetSong(null);
        }}
        onCreatePlaylist={() => {}}
        onPlayNext={async () => {
          if (!actionSheetSong) return;
          await playNext(actionSheetSong);
          setActionSheetSong(null);
        }}
        onDelete={async () => {
          if (!actionSheetSong) return;
          const song = actionSheetSong;
          setActionSheetSong(null);
          const deleted = await confirmAndDeleteSong(song);
          if (deleted) {
            setSongs((prev) => prev.filter((s) => s.id !== song.id));
          }
        }}
      />
    </>
  );
}
