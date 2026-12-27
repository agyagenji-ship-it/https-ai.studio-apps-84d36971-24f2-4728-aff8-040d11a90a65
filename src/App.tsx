import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Heart,
  ListMusic,
  Menu,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  AppView,
  CURATED_STATIONS,
  formatCompactCount,
  formatDuration,
  formatRelativeTime,
  GENRES,
  HERO_BACKDROP_IMAGE,
  HistoryEntryRecord,
  LikedTrackRecord,
  Playlist,
  PlaylistTrackRecord,
  RepeatMode,
  sanitizeDocId,
  Track,
} from './types';
import { auth, googleProvider } from './lib/firebase';
import { fetchStationTracks, fetchTrendingTracks, searchTracks } from './lib/musicApi';
import {
  addCloudLike,
  addTrackToCloudPlaylist,
  clearCloudHistory,
  createCloudPlaylist,
  deleteCloudPlaylist,
  ensureUserProfile,
  fetchCloudLibrary,
  fetchCloudPlaylistTracks,
  loadGuestLibrary,
  recordCloudHistory,
  removeCloudLike,
  removeTrackFromCloudPlaylist,
  saveGuestHistory,
  saveGuestLikes,
  saveGuestPlaylists,
  saveGuestPlaylistTracks,
  updateCloudPlaylist,
} from './lib/libraryStore';
import { Sidebar } from './components/Sidebar';
import { TrackRow } from './components/TrackRow';
import { PlayerBar } from './components/PlayerBar';
import { QueueDrawer } from './components/QueueDrawer';
import { PlaylistModal } from './components/PlaylistModal';
import { ArtworkCover } from './components/ArtworkCover';

function TrackSkeletonList({ count = 6 }: { count?: number }) {
  return (
    <div className="space-y-1.5" aria-busy="true" aria-label="Loading tracks">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="grid grid-cols-[36px_minmax(0,1fr)_auto] md:grid-cols-[40px_minmax(0,1.4fr)_minmax(0,0.8fr)_72px_108px] items-center gap-3 rounded-lg px-2 py-2"
        >
          <div className="h-4 w-5 mx-auto rounded bg-[#1A1E25] animate-pulse" />
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-md bg-[#1A1E25] animate-pulse shrink-0" />
            <div className="space-y-1.5 flex-1 max-w-[240px]">
              <div className="h-3.5 w-3/4 rounded bg-[#1A1E25] animate-pulse" />
              <div className="h-3 w-1/2 rounded bg-[#161A20] animate-pulse" />
            </div>
          </div>
          <div className="hidden md:block h-3 w-28 rounded bg-[#161A20] animate-pulse" />
          <div className="hidden md:block h-3 w-10 ml-auto rounded bg-[#161A20] animate-pulse" />
          <div className="h-7 w-16 ml-auto rounded bg-[#161A20] animate-pulse" />
        </div>
      ))}
    </div>
  );
}

export default function App() {
  // --- Auth & persistence state ---
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  const [likes, setLikes] = useState<LikedTrackRecord[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [playlistTracksMap, setPlaylistTracksMap] = useState<Record<string, PlaylistTrackRecord[]>>({});
  const [history, setHistory] = useState<HistoryEntryRecord[]>([]);
  const [playlistLoading, setPlaylistLoading] = useState(false);

  // --- Navigation & UI state ---
  const [activeView, setActiveView] = useState<AppView>({ type: 'discover' });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  // --- Playlist modal ---
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<Playlist | null>(null);
  const [pendingTrackForNewPlaylist, setPendingTrackForNewPlaylist] = useState<Track | null>(null);

  // --- Catalog state ---
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [trendingTracks, setTrendingTracks] = useState<Track[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(true);
  const [trendingError, setTrendingError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [stationTracks, setStationTracks] = useState<Track[]>([]);
  const [stationLoading, setStationLoading] = useState(false);
  const [stationError, setStationError] = useState<string | null>(null);

  // --- Audio player state ---
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [audioError, setAudioError] = useState<string | null>(null);
  const lastRecordedTrackRef = useRef<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const likedIdSet = useMemo(() => new Set(likes.map((l) => l.trackId)), [likes]);

  // --- Auth state subscription ---
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          await ensureUserProfile(nextUser);
          const cloud = await fetchCloudLibrary(nextUser.uid);
          setLikes(cloud.likes);
          setPlaylists(cloud.playlists);
          setHistory(cloud.history);
          setPlaylistTracksMap({});
        } catch {
          showToast('Signed in, but could not load cloud library.');
        }
      } else {
        const guest = loadGuestLibrary();
        setLikes(guest.likes);
        setPlaylists(guest.playlists);
        setPlaylistTracksMap(guest.playlistTracks);
        setHistory(guest.history);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [showToast]);

  // --- Load trending music when genre changes ---
  const loadTrending = useCallback(async (genre: string) => {
    setTrendingLoading(true);
    setTrendingError(null);
    try {
      const res = await fetchTrendingTracks(genre, 24);
      setTrendingTracks(res.tracks);
    } catch {
      setTrendingError('Unable to reach the free music catalog right now.');
    } finally {
      setTrendingLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTrending(selectedGenre);
  }, [selectedGenre, loadTrending]);

  // --- Debounced search ---
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      setSearchError(null);
      try {
        const res = await searchTracks(trimmed, 'All', 28);
        setSearchResults(res.tracks);
      } catch {
        setSearchError('Search failed. Please try another term.');
      } finally {
        setSearchLoading(false);
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // --- Load station tracks when opening a station ---
  useEffect(() => {
    if (activeView.type !== 'station') return;
    let cancelled = false;
    setStationLoading(true);
    setStationError(null);
    fetchStationTracks(activeView.stationId)
      .then((res) => {
        if (!cancelled) setStationTracks(res.tracks);
      })
      .catch(() => {
        if (!cancelled) setStationError('Could not load this station.');
      })
      .finally(() => {
        if (!cancelled) setStationLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeView]);

  // --- Load playlist tracks when opening a playlist ---
  useEffect(() => {
    if (activeView.type !== 'playlist') return;
    const pid = activeView.playlistId;
    if (!user) return; // Guest tracks already live in state
    let cancelled = false;
    setPlaylistLoading(true);
    fetchCloudPlaylistTracks(user.uid, pid)
      .then((tracks) => {
        if (!cancelled) {
          setPlaylistTracksMap((prev) => ({ ...prev, [pid]: tracks }));
        }
      })
      .catch(() => {
        if (!cancelled) showToast('Could not load playlist tracks.');
      })
      .finally(() => {
        if (!cancelled) setPlaylistLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeView, user, showToast]);

  // --- Sync volume to audio element ---
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = muted ? 0 : volume;
  }, [volume, muted]);

  // --- Record listening history ---
  const recordHistory = useCallback(
    async (track: Track) => {
      const trackKey = `${track.id}_${user?.uid ?? 'guest'}`;
      if (lastRecordedTrackRef.current === trackKey) return;
      lastRecordedTrackRef.current = trackKey;

      const entryId = sanitizeDocId(track.id);
      if (user) {
        try {
          const rec = await recordCloudHistory(user.uid, track);
          setHistory((prev) => [rec, ...prev.filter((h) => h.entryId !== rec.entryId)].slice(0, 60));
        } catch {
          // Silently skip history sync errors so playback never stops
        }
      } else {
        const rec: HistoryEntryRecord = {
          ...track,
          entryId,
          trackId: entryId,
          ownerId: 'guest',
          playedAtMs: Date.now(),
        };
        setHistory((prev) => {
          const next = [rec, ...prev.filter((h) => h.entryId !== rec.entryId)].slice(0, 60);
          saveGuestHistory(next);
          return next;
        });
      }
    },
    [user],
  );

  // --- Playback core ---
  const playTrack = useCallback(
    (track: Track, contextList?: Track[]) => {
      const el = audioRef.current;
      if (!el) return;

      if (currentTrack?.id === track.id) {
        if (el.paused) {
          setAudioError(null);
          el.play().catch(() => {
            setAudioError('Press play again to start audio.');
            setIsPlaying(false);
          });
        } else {
          el.pause();
        }
        return;
      }

      if (contextList && contextList.length > 0) {
        setQueue(contextList);
      } else {
        setQueue((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
      }

      setAudioError(null);
      setCurrentTime(0);
      setDuration(track.durationSec || 0);
      setCurrentTrack(track);
      setIsBuffering(true);
      el.src = track.streamUrl;
      el.load();
      el.play()
        .then(() => {
          setIsPlaying(true);
          recordHistory(track);
        })
        .catch(() => {
          setIsBuffering(false);
          setIsPlaying(false);
          setAudioError('Unable to stream this track. Try skipping.');
        });
    },
    [currentTrack, recordHistory],
  );

  const handleNext = useCallback(() => {
    if (queue.length === 0) return;
    if (repeatMode === 'one' && currentTrack && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
      return;
    }
    const idx = currentTrack ? queue.findIndex((t) => t.id === currentTrack.id) : -1;
    let nextIdx = idx + 1;
    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length);
      } while (nextIdx === idx);
    } else if (nextIdx >= queue.length) {
      if (repeatMode === 'all') {
        nextIdx = 0;
      } else {
        setIsPlaying(false);
        return;
      }
    }
    const nextTrack = queue[nextIdx];
    if (nextTrack) {
      lastRecordedTrackRef.current = null;
      const el = audioRef.current;
      if (!el) return;
      setAudioError(null);
      setCurrentTime(0);
      setDuration(nextTrack.durationSec || 0);
      setCurrentTrack(nextTrack);
      setIsBuffering(true);
      el.src = nextTrack.streamUrl;
      el.load();
      el.play()
        .then(() => {
          setIsPlaying(true);
          recordHistory(nextTrack);
        })
        .catch(() => {
          setIsBuffering(false);
          setIsPlaying(false);
          setAudioError('Track stream failed. Skipping...');
        });
    }
  }, [queue, repeatMode, currentTrack, shuffle, recordHistory]);

  const handlePrev = useCallback(() => {
    const el = audioRef.current;
    if (!currentTrack || !el) return;
    if (el.currentTime > 4) {
      el.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (queue.length === 0) return;
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = idx > 0 ? idx - 1 : queue.length - 1;
    const prevTrack = queue[prevIdx];
    if (prevTrack) {
      lastRecordedTrackRef.current = null;
      setAudioError(null);
      setCurrentTime(0);
      setDuration(prevTrack.durationSec || 0);
      setCurrentTrack(prevTrack);
      setIsBuffering(true);
      el.src = prevTrack.streamUrl;
      el.load();
      el.play()
        .then(() => {
          setIsPlaying(true);
          recordHistory(prevTrack);
        })
        .catch(() => {
          setIsBuffering(false);
          setIsPlaying(false);
        });
    }
  }, [currentTrack, queue, recordHistory]);

  const handleTogglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !currentTrack) return;
    if (el.paused) {
      el.play().catch(() => setAudioError('Unable to resume playback.'));
    } else {
      el.pause();
    }
  }, [currentTrack]);

  // Keyboard shortcut: Space toggles playback when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (!currentTrack) return;
      e.preventDefault();
      handleTogglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTrack, handleTogglePlay]);

  const handleSeek = (val: number) => {
    const el = audioRef.current;
    if (!el || !Number.isFinite(val)) return;
    el.currentTime = val;
    setCurrentTime(val);
  };

  const handleAddToQueue = useCallback(
    (track: Track) => {
      setQueue((prev) => [...prev, track]);
      showToast(`Added "${track.title}" to queue`);
    },
    [showToast],
  );

  // --- Auth actions ---
  const handleSignIn = async () => {
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in — library synced');
    } catch {
      showToast('Sign-in was cancelled or blocked.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      showToast('Signed out — using local library');
    } catch {
      showToast('Could not sign out.');
    }
  };

  // --- Library actions (Likes, Playlists, History) ---
  const handleToggleLike = useCallback(
    async (track: Track) => {
      const tid = sanitizeDocId(track.id);
      const alreadyLiked = likedIdSet.has(tid);

      if (user) {
        if (alreadyLiked) {
          setLikes((prev) => prev.filter((l) => l.trackId !== tid));
          try {
            await removeCloudLike(user.uid, tid);
            showToast('Removed from Liked Songs');
          } catch {
            showToast('Could not update Liked Songs.');
          }
        } else {
          const optimistic: LikedTrackRecord = {
            ...track,
            id: tid,
            trackId: tid,
            ownerId: user.uid,
            likedAtMs: Date.now(),
          };
          setLikes((prev) => [optimistic, ...prev.filter((l) => l.trackId !== tid)]);
          try {
            await addCloudLike(user.uid, track);
            showToast('Saved to Liked Songs');
          } catch {
            setLikes((prev) => prev.filter((l) => l.trackId !== tid));
            showToast('Could not save like.');
          }
        }
      } else {
        setLikes((prev) => {
          const next = alreadyLiked
            ? prev.filter((l) => l.trackId !== tid)
            : [
                {
                  ...track,
                  id: tid,
                  trackId: tid,
                  ownerId: 'guest',
                  likedAtMs: Date.now(),
                },
                ...prev.filter((l) => l.trackId !== tid),
              ];
          saveGuestLikes(next);
          return next;
        });
        showToast(alreadyLiked ? 'Removed from Liked Songs' : 'Saved to Liked Songs');
      }
    },
    [user, likedIdSet, showToast],
  );

  const handleOpenCreatePlaylist = (track?: Track) => {
    setEditingPlaylist(null);
    setPendingTrackForNewPlaylist(track ?? null);
    setPlaylistModalOpen(true);
  };

  const handleOpenEditPlaylist = (playlist: Playlist) => {
    setEditingPlaylist(playlist);
    setPendingTrackForNewPlaylist(null);
    setPlaylistModalOpen(true);
  };

  const handleAddTrackToPlaylist = useCallback(
    async (playlist: Playlist, track: Track) => {
      const tid = sanitizeDocId(track.id);
      if (user) {
        try {
          const added = await addTrackToCloudPlaylist(user.uid, playlist, track);
          setPlaylistTracksMap((prev) => {
            const existing = prev[playlist.playlistId] || [];
            if (existing.some((t) => t.trackId === tid)) return prev;
            return { ...prev, [playlist.playlistId]: [added, ...existing] };
          });
          setPlaylists((prev) =>
            prev.map((p) =>
              p.playlistId === playlist.playlistId
                ? {
                    ...p,
                    trackCount:
                      playlistTracksMap[p.playlistId]?.some((t) => t.trackId === tid)
                        ? p.trackCount
                        : p.trackCount + 1,
                    coverUrl: p.coverUrl || track.artworkUrl,
                    updatedAtMs: Date.now(),
                  }
                : p,
            ),
          );
          showToast(`Added to ${playlist.name}`);
        } catch {
          showToast('Could not add track to playlist.');
        }
      } else {
        const existing = playlistTracksMap[playlist.playlistId] || [];
        if (existing.some((t) => t.trackId === tid)) {
          showToast(`Already in ${playlist.name}`);
          return;
        }
        const entry: PlaylistTrackRecord = {
          ...track,
          id: tid,
          trackId: tid,
          playlistId: playlist.playlistId,
          ownerId: 'guest',
          addedAtMs: Date.now(),
        };
        const nextMap = {
          ...playlistTracksMap,
          [playlist.playlistId]: [entry, ...existing],
        };
        setPlaylistTracksMap(nextMap);
        saveGuestPlaylistTracks(nextMap);

        setPlaylists((prev) => {
          const next = prev.map((p) =>
            p.playlistId === playlist.playlistId
              ? {
                  ...p,
                  trackCount: nextMap[p.playlistId].length,
                  coverUrl: p.coverUrl || track.artworkUrl,
                  updatedAtMs: Date.now(),
                }
              : p,
          );
          saveGuestPlaylists(next);
          return next;
        });
        showToast(`Added to ${playlist.name}`);
      }
    },
    [user, playlistTracksMap, showToast],
  );

  const handleSavePlaylist = async (name: string, description: string) => {
    if (editingPlaylist) {
      if (user) {
        await updateCloudPlaylist(
          user.uid,
          editingPlaylist.playlistId,
          name,
          description,
          editingPlaylist.coverUrl,
        );
      }
      setPlaylists((prev) => {
        const next = prev.map((p) =>
          p.playlistId === editingPlaylist.playlistId
            ? { ...p, name, description, updatedAtMs: Date.now() }
            : p,
        );
        if (!user) saveGuestPlaylists(next);
        return next;
      });
      showToast('Playlist updated');
      return;
    }

    let created: Playlist;
    if (user) {
      created = await createCloudPlaylist(user.uid, name, description, '');
    } else {
      const now = Date.now();
      created = {
        playlistId: sanitizeDocId(`pl_${now}_${Math.random().toString(36).slice(2, 7)}`),
        ownerId: 'guest',
        name,
        description,
        coverUrl: '',
        trackCount: 0,
        createdAtMs: now,
        updatedAtMs: now,
      };
    }

    setPlaylists((prev) => {
      const next = [created, ...prev];
      if (!user) saveGuestPlaylists(next);
      return next;
    });

    if (pendingTrackForNewPlaylist) {
      await handleAddTrackToPlaylist(created, pendingTrackForNewPlaylist);
      setPendingTrackForNewPlaylist(null);
    } else {
      showToast(`Created "${created.name}"`);
    }
    setActiveView({ type: 'playlist', playlistId: created.playlistId });
  };

  const handleDeletePlaylist = async (playlist: Playlist) => {
    if (user) {
      await deleteCloudPlaylist(user.uid, playlist.playlistId);
    }
    setPlaylists((prev) => {
      const next = prev.filter((p) => p.playlistId !== playlist.playlistId);
      if (!user) saveGuestPlaylists(next);
      return next;
    });
    setPlaylistTracksMap((prev) => {
      const copy = { ...prev };
      delete copy[playlist.playlistId];
      if (!user) saveGuestPlaylistTracks(copy);
      return copy;
    });
    if (activeView.type === 'playlist' && activeView.playlistId === playlist.playlistId) {
      setActiveView({ type: 'library' });
    }
    showToast(`Deleted "${playlist.name}"`);
  };

  const handleRemoveTrackFromPlaylist = async (playlist: Playlist, trackId: string) => {
    const safeTid = sanitizeDocId(trackId);
    if (user) {
      try {
        await removeTrackFromCloudPlaylist(
          user.uid,
          playlist.playlistId,
          safeTid,
          playlist.trackCount,
        );
      } catch {
        showToast('Could not remove track.');
        return;
      }
    }
    const nextMap = {
      ...playlistTracksMap,
      [playlist.playlistId]: (playlistTracksMap[playlist.playlistId] || []).filter(
        (t) => t.trackId !== safeTid,
      ),
    };
    setPlaylistTracksMap(nextMap);
    if (!user) saveGuestPlaylistTracks(nextMap);

    setPlaylists((prev) => {
      const next = prev.map((p) =>
        p.playlistId === playlist.playlistId
          ? { ...p, trackCount: Math.max(0, p.trackCount - 1), updatedAtMs: Date.now() }
          : p,
      );
      if (!user) saveGuestPlaylists(next);
      return next;
    });
    showToast('Removed from playlist');
  };

  const handleClearHistory = async () => {
    if (user) {
      try {
        await clearCloudHistory(user.uid);
      } catch {
        showToast('Could not clear history.');
        return;
      }
    } else {
      saveGuestHistory([]);
    }
    setHistory([]);
    setConfirmClearHistory(false);
    showToast('Listening history cleared');
  };

  const playCollection = (tracks: Track[], shuffleStart = false) => {
    if (tracks.length === 0) return;
    if (shuffleStart) {
      setShuffle(true);
      const pick = tracks[Math.floor(Math.random() * tracks.length)];
      playTrack(pick, tracks);
    } else {
      playTrack(tracks[0], tracks);
    }
  };

  // --- Computed active view data ---
  const heroTrack = trendingTracks[0] ?? null;
  const activePlaylist =
    activeView.type === 'playlist'
      ? playlists.find((p) => p.playlistId === activeView.playlistId) ?? null
      : null;
  const activeStation =
    activeView.type === 'station'
      ? CURATED_STATIONS.find((s) => s.id === activeView.stationId) ?? null
      : null;

  const viewTitle = (() => {
    switch (activeView.type) {
      case 'discover':
        return 'Discover';
      case 'search':
        return 'Search';
      case 'library':
        return 'Library';
      case 'liked':
        return 'Liked Songs';
      case 'history':
        return 'Recently Played';
      case 'playlist':
        return activePlaylist?.name || 'Playlist';
      case 'station':
        return activeStation?.title || 'Station';
    }
  })();

  const renderTrackTableHeader = () => (
    <div className="hidden md:grid grid-cols-[40px_minmax(0,1.4fr)_minmax(0,0.8fr)_72px_108px] items-center gap-3 border-b border-[#1F242C] px-2 pb-2 mb-2 text-xs font-medium text-[#697282]">
      <span className="text-center">#</span>
      <span>Track</span>
      <span>Genre & plays</span>
      <span className="text-right">Time</span>
      <span className="text-right">Actions</span>
    </div>
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#0B0D10] text-[#F4F5F7]">
      {/* Hidden native audio engine */}
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => {
          setIsBuffering(false);
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onCanPlay={() => setIsBuffering(false)}
        onEnded={handleNext}
        onError={() => {
          setIsBuffering(false);
          setIsPlaying(false);
          setAudioError('Audio stream unavailable. Try next track.');
        }}
      />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar
          activeView={activeView}
          onNavigate={setActiveView}
          playlists={playlists}
          likedCount={likes.length}
          user={user}
          authLoading={authLoading || !authReady}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onCreatePlaylist={() => handleOpenCreatePlaylist()}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        {/* Main workspace column */}
        <div className="flex flex-1 min-w-0 flex-col h-full overflow-hidden">
          {/* Top Bar (strict 3-zone contract) */}
          <header className="flex h-16 shrink-0 items-center justify-between gap-6 border-b border-[#1F242C] bg-[#0B0D10]/90 px-4 sm:px-8 backdrop-blur-md">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation"
                className="lg:hidden rounded-lg p-2 text-[#8A93A2] hover:bg-[#1A1E25] hover:text-[#F4F5F7] shrink-0"
              >
                <Menu className="h-5 w-5" />
              </button>
              <span className="font-display text-lg font-semibold tracking-tight text-[#F4F5F7] truncate whitespace-nowrap">
                {viewTitle}
              </span>
            </div>

            <nav className="hidden xl:flex items-center gap-6 text-sm font-medium text-[#8A93A2]">
              {(
                [
                  { label: 'Discover', view: { type: 'discover' } },
                  { label: 'Search', view: { type: 'search' } },
                  { label: 'Library', view: { type: 'library' } },
                  { label: 'Liked', view: { type: 'liked' } },
                  { label: 'History', view: { type: 'history' } },
                ] as { label: string; view: AppView }[]
              ).map((item) => {
                const active = activeView.type === item.view.type;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setActiveView(item.view)}
                    className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#F4F5F7] ${
                      active ? 'text-[#F4F5F7]' : ''
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenCreatePlaylist()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F06449] px-3.5 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#F27860] transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F06449]"
              >
                <Plus className="h-3.5 w-3.5" />
                New playlist
              </button>
            </div>
          </header>

          {/* Main scrollable content viewport */}
          <main className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 pb-12">
            <div className="mx-auto max-w-[1200px] space-y-10">
              {/* --- DISCOVER VIEW --- */}
              {activeView.type === 'discover' && (
                <>
                  {/* Editorial Featured Hero */}
                  <section
                    aria-label="Featured track"
                    className="relative overflow-hidden rounded-2xl border border-[#1F242C] min-h-[260px] sm:min-h-[300px] flex items-end"
                  >
                    <img
                      src={HERO_BACKDROP_IMAGE}
                      alt="Analog studio turntable and glowing tube amplifier"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-r from-[#0B0D10]/95 via-[#0B0D10]/75 to-[#0B0D10]/25"
                      aria-hidden="true"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/90 via-transparent to-transparent"
                      aria-hidden="true"
                    />

                    <div className="relative z-10 flex w-full flex-col sm:flex-row sm:items-end justify-between gap-6 p-6 sm:p-10">
                      <div className="max-w-2xl">
                        <p className="text-xs font-medium text-[#F06449] mb-2">
                          {heroTrack ? 'Trending now · Free full-length stream' : 'Open catalog · Stream free'}
                        </p>
                        <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#F4F5F7] leading-[1.08] [text-wrap:balance]">
                          {heroTrack ? heroTrack.title : 'Music without subscriptions or ads.'}
                        </h1>
                        <p className="mt-3 text-sm text-[#C4CBD6] flex flex-wrap items-center gap-2">
                          {heroTrack ? (
                            <>
                              <span className="font-medium text-[#F4F5F7]">{heroTrack.artist}</span>
                              <span aria-hidden="true">·</span>
                              <span>{heroTrack.genre}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatDuration(heroTrack.durationSec)}
                              </span>
                              {formatCompactCount(heroTrack.playCount) && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {formatCompactCount(heroTrack.playCount)}
                                  </span>
                                </>
                              )}
                            </>
                          ) : (
                            <span>Discover independent artists, curate playlists, and press play instantly.</span>
                          )}
                        </p>

                        <div className="mt-6 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            disabled={!heroTrack}
                            onClick={() => heroTrack && playTrack(heroTrack, trendingTracks)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#F4F5F7] px-5 py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-white transition-colors disabled:opacity-50 whitespace-nowrap"
                          >
                            {heroTrack && currentTrack?.id === heroTrack.id && isPlaying ? (
                              <>
                                <Pause className="h-4 w-4 fill-current" />
                                Pause track
                              </>
                            ) : (
                              <>
                                <Play className="h-4 w-4 fill-current" />
                                Play now
                              </>
                            )}
                          </button>

                          {heroTrack && (
                            <button
                              type="button"
                              onClick={() => handleToggleLike(heroTrack)}
                              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                                likedIdSet.has(sanitizeDocId(heroTrack.id))
                                  ? 'border-[#F06449]/60 bg-[#F06449]/15 text-[#F06449]'
                                  : 'border-[#333A46] bg-[#13161B]/80 text-[#F4F5F7] hover:bg-[#1F242C]'
                              }`}
                            >
                              <Heart
                                className={`h-4 w-4 ${
                                  likedIdSet.has(sanitizeDocId(heroTrack.id)) ? 'fill-current' : ''
                                }`}
                              />
                              {likedIdSet.has(sanitizeDocId(heroTrack.id)) ? 'Saved' : 'Save'}
                            </button>
                          )}
                        </div>
                      </div>

                      {heroTrack && heroTrack.artworkUrl && (
                        <ArtworkCover
                          src={heroTrack.artworkUrl}
                          alt={heroTrack.title}
                          fallbackLabel={heroTrack.title}
                          iconSize={36}
                          className="hidden md:block h-36 w-36 rounded-xl shadow-2xl ring-1 ring-white/10 shrink-0"
                        />
                      )}
                    </div>
                  </section>

                  {/* Curated Free Stations */}
                  <section aria-labelledby="stations-heading">
                    <div className="flex items-end justify-between mb-4">
                      <div>
                        <h2 id="stations-heading" className="font-display text-xl font-semibold text-[#F4F5F7]">
                          Curated stations
                        </h2>
                        <p className="text-xs text-[#8A93A2] mt-0.5">
                          Live full-length mixes tuned by mood and genre
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {CURATED_STATIONS.map((station) => (
                        <button
                          key={station.id}
                          type="button"
                          onClick={() => setActiveView({ type: 'station', stationId: station.id })}
                          className="group text-left rounded-xl overflow-hidden border border-[#1F242C] bg-[#13161B] hover:border-[#303744] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449]"
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#1A1E25]">
                            <img
                              src={station.coverImage}
                              alt={station.title}
                              className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                            />
                            <div
                              className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent"
                              aria-hidden="true"
                            />
                            <span className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#F4F5F7] text-[#0B0D10] opacity-0 translate-y-1 transition-all duration-200 group-hover:opacity-100 group-hover:translate-y-0">
                              <Play className="h-4 w-4 fill-current ml-0.5" />
                            </span>
                          </div>
                          <div className="p-3.5">
                            <p className="font-display text-base font-semibold text-[#F4F5F7] truncate">
                              {station.title}
                            </p>
                            <p className="text-xs text-[#8A93A2] truncate mt-0.5">
                              {station.genreLabel} · {station.subtitle}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Genre filter tabs + Trending chart table */}
                  <section aria-labelledby="trending-heading">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
                      <div>
                        <h2 id="trending-heading" className="font-display text-xl font-semibold text-[#F4F5F7]">
                          Trending tracks
                        </h2>
                        <p className="text-xs text-[#8A93A2] mt-0.5">
                          Full independent releases streaming free
                        </p>
                      </div>
                      {trendingTracks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => playCollection(trendingTracks, true)}
                          className="inline-flex items-center gap-2 self-start sm:self-auto rounded-lg border border-[#232830] bg-[#13161B] px-3.5 py-2 text-xs font-medium text-[#E5E8ED] hover:bg-[#1A1E25] transition-colors whitespace-nowrap"
                        >
                          <Shuffle className="h-3.5 w-3.5" />
                          Shuffle all
                        </button>
                      )}
                    </div>

                    {/* Interactive genre filter control */}
                    <div
                      role="tablist"
                      aria-label="Filter trending tracks by genre"
                      className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-4"
                    >
                      {GENRES.map((genre) => {
                        const active = selectedGenre === genre;
                        return (
                          <button
                            key={genre}
                            role="tab"
                            type="button"
                            aria-selected={active}
                            onClick={() => setSelectedGenre(genre)}
                            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449] ${
                              active
                                ? 'bg-[#F4F5F7] text-[#0B0D10]'
                                : 'bg-[#13161B] text-[#8A93A2] hover:bg-[#1A1E25] hover:text-[#F4F5F7]'
                            }`}
                          >
                            {genre}
                          </button>
                        );
                      })}
                    </div>

                    {trendingLoading ? (
                      <TrackSkeletonList count={8} />
                    ) : trendingError ? (
                      <div className="rounded-xl border border-[#232830] bg-[#13161B] p-8 text-center">
                        <p className="text-sm text-[#D1D6DF]">{trendingError}</p>
                        <button
                          type="button"
                          onClick={() => loadTrending(selectedGenre)}
                          className="mt-4 rounded-lg bg-[#F06449] px-4 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#F27860]"
                        >
                          Retry
                        </button>
                      </div>
                    ) : trendingTracks.length === 0 ? (
                      <div className="rounded-xl border border-[#232830] bg-[#13161B] p-8 text-center text-sm text-[#8A93A2]">
                        No tracks available for {selectedGenre} right now.
                      </div>
                    ) : (
                      <div>
                        {renderTrackTableHeader()}
                        <div className="space-y-0.5">
                          {trendingTracks.map((track, idx) => (
                            <TrackRow
                              key={track.id}
                              index={idx}
                              track={track}
                              isCurrent={currentTrack?.id === track.id}
                              isPlaying={isPlaying}
                              isLiked={likedIdSet.has(sanitizeDocId(track.id))}
                              playlists={playlists}
                              onPlay={(t) => playTrack(t, trendingTracks)}
                              onToggleLike={handleToggleLike}
                              onAddToQueue={handleAddToQueue}
                              onAddToPlaylist={handleAddTrackToPlaylist}
                              onCreatePlaylistWithTrack={handleOpenCreatePlaylist}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* --- SEARCH VIEW --- */}
              {activeView.type === 'search' && (
                <section aria-label="Search music" className="space-y-6">
                  <div>
                    <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F5F7]">
                      Search free music
                    </h1>
                    <p className="mt-1.5 text-sm text-[#8A93A2]">
                      Find songs, independent artists, moods, and genres.
                    </p>
                  </div>

                  <div className="relative max-w-2xl">
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#697282]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search tracks, artists, or vibes..."
                      autoFocus
                      className="w-full rounded-xl border border-[#232830] bg-[#13161B] pl-11 pr-4 py-3 text-sm text-[#F4F5F7] placeholder:text-[#697282] focus:border-[#F06449] focus:outline-none"
                    />
                  </div>

                  {!searchQuery.trim() && (
                    <div className="space-y-3">
                      <p className="text-xs font-medium text-[#8A93A2]">Popular searches</p>
                      <div className="flex flex-wrap gap-2">
                        {['lofi beats', 'deep house', 'synthwave', 'indie rock', 'jazz piano', 'ambient sleep', 'hip hop instrumental', 'acoustic folk'].map(
                          (term) => (
                            <button
                              key={term}
                              type="button"
                              onClick={() => setSearchQuery(term)}
                              className="rounded-lg bg-[#13161B] border border-[#1F242C] px-3.5 py-2 text-xs font-medium text-[#C4CBD6] hover:bg-[#1A1E25] hover:text-[#F4F5F7] transition-colors"
                            >
                              {term}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  )}

                  {searchLoading && <TrackSkeletonList count={6} />}

                  {searchError && (
                    <div className="rounded-xl border border-[#232830] bg-[#13161B] p-6 text-sm text-[#EF6461]">
                      {searchError}
                    </div>
                  )}

                  {!searchLoading && !searchError && searchQuery.trim() && searchResults.length === 0 && (
                    <div className="rounded-xl border border-[#232830] bg-[#13161B] p-10 text-center">
                      <p className="text-sm text-[#D1D6DF]">
                        No matches for &ldquo;{searchQuery.trim()}&rdquo;
                      </p>
                      <p className="text-xs text-[#8A93A2] mt-1">
                        Try a broader artist name or genre.
                      </p>
                    </div>
                  )}

                  {!searchLoading && searchResults.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <p className="text-xs text-[#8A93A2]">
                          {searchResults.length} results for &ldquo;{searchQuery.trim()}&rdquo;
                        </p>
                        <button
                          type="button"
                          onClick={() => playCollection(searchResults)}
                          className="text-xs font-medium text-[#F06449] hover:text-[#F27860]"
                        >
                          Play all
                        </button>
                      </div>
                      {renderTrackTableHeader()}
                      <div className="space-y-0.5">
                        {searchResults.map((track, idx) => (
                          <TrackRow
                            key={track.id}
                            index={idx}
                            track={track}
                            isCurrent={currentTrack?.id === track.id}
                            isPlaying={isPlaying}
                            isLiked={likedIdSet.has(sanitizeDocId(track.id))}
                            playlists={playlists}
                            onPlay={(t) => playTrack(t, searchResults)}
                            onToggleLike={handleToggleLike}
                            onAddToQueue={handleAddToQueue}
                            onAddToPlaylist={handleAddTrackToPlaylist}
                            onCreatePlaylistWithTrack={handleOpenCreatePlaylist}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* --- LIBRARY VIEW --- */}
              {activeView.type === 'library' && (
                <section aria-label="Your library" className="space-y-8">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div>
                      <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F5F7]">
                        Your library
                      </h1>
                      <p className="mt-1.5 text-sm text-[#8A93A2]">
                        {user
                          ? 'Synced automatically to your Google account.'
                          : 'Saved locally on this device. Sign in to sync across devices.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenCreatePlaylist()}
                      className="inline-flex items-center gap-2 self-start sm:self-auto rounded-lg bg-[#1A1E25] border border-[#232830] px-4 py-2 text-xs font-medium text-[#F4F5F7] hover:bg-[#232830] transition-colors whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create playlist
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Liked Songs highlight tile */}
                    <button
                      type="button"
                      onClick={() => setActiveView({ type: 'liked' })}
                      className="group flex flex-col justify-between rounded-2xl border border-[#232830] bg-gradient-to-br from-[#2B1917] via-[#17181E] to-[#111318] p-6 text-left min-h-[172px] hover:border-[#F06449]/50 transition-colors"
                    >
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F06449]/15 text-[#F06449]">
                        <Heart className="h-5 w-5 fill-current" />
                      </div>
                      <div className="mt-6">
                        <p className="font-display text-xl font-semibold text-[#F4F5F7]">Liked Songs</p>
                        <p className="text-xs text-[#A3ABB8] mt-0.5 font-mono tabular-nums">
                          {likes.length} {likes.length === 1 ? 'track' : 'tracks'}
                        </p>
                      </div>
                    </button>

                    {/* Recently Played tile */}
                    <button
                      type="button"
                      onClick={() => setActiveView({ type: 'history' })}
                      className="group flex flex-col justify-between rounded-2xl border border-[#1F242C] bg-[#13161B] p-6 text-left min-h-[172px] hover:border-[#303744] transition-colors"
                    >
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1F242C] text-[#D1D6DF]">
                        <Clock className="h-5 w-5" />
                      </div>
                      <div className="mt-6">
                        <p className="font-display text-xl font-semibold text-[#F4F5F7]">Recently Played</p>
                        <p className="text-xs text-[#8A93A2] mt-0.5 font-mono tabular-nums">
                          {history.length} {history.length === 1 ? 'entry' : 'entries'}
                        </p>
                      </div>
                    </button>

                    {/* Playlists */}
                    {playlists.map((pl) => (
                      <button
                        key={pl.playlistId}
                        type="button"
                        onClick={() => setActiveView({ type: 'playlist', playlistId: pl.playlistId })}
                        className="group flex items-center gap-4 rounded-2xl border border-[#1F242C] bg-[#13161B] p-4 text-left hover:border-[#303744] transition-colors"
                      >
                        <ArtworkCover
                          src={pl.coverUrl}
                          alt={pl.name}
                          fallbackLabel={pl.name}
                          iconSize={26}
                          className="h-24 w-24 rounded-xl shrink-0 bg-[#1A1E25]"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-display text-lg font-semibold text-[#F4F5F7] truncate">
                            {pl.name}
                          </p>
                          {pl.description && (
                            <p className="text-xs text-[#8A93A2] line-clamp-2 mt-1">
                              {pl.description}
                            </p>
                          )}
                          <p className="text-xs text-[#697282] mt-2 font-mono tabular-nums">
                            {pl.trackCount} {pl.trackCount === 1 ? 'track' : 'tracks'}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>

                  {playlists.length === 0 && (
                    <div className="rounded-xl border border-dashed border-[#232830] p-10 text-center">
                      <ListMusic className="h-7 w-7 mx-auto text-[#697282]" />
                      <p className="mt-3 text-sm text-[#D1D6DF]">No playlists yet</p>
                      <p className="mt-1 text-xs text-[#8A93A2]">
                        Group your favorite free tracks for focus, workouts, or late nights.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleOpenCreatePlaylist()}
                        className="mt-4 rounded-lg bg-[#F06449] px-4 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#F27860]"
                      >
                        Create first playlist
                      </button>
                    </div>
                  )}
                </section>
              )}

              {/* --- LIKED SONGS VIEW --- */}
              {activeView.type === 'liked' && (
                <section aria-label="Liked songs" className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-[#1F242C] pb-6">
                    <div>
                      <p className="text-xs font-medium text-[#F06449] mb-2">Collection</p>
                      <h1 className="font-display text-4xl font-bold tracking-tight text-[#F4F5F7]">
                        Liked Songs
                      </h1>
                      <p className="mt-2 text-xs text-[#8A93A2] font-mono tabular-nums">
                        {likes.length} {likes.length === 1 ? 'track' : 'tracks'} ·{' '}
                        {formatDuration(likes.reduce((sum, t) => sum + (t.durationSec || 0), 0))}
                      </p>
                    </div>

                    {likes.length > 0 && (
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => playCollection(likes)}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#F4F5F7] px-4 py-2.5 text-xs font-semibold text-[#0B0D10] hover:bg-white"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Play all
                        </button>
                        <button
                          type="button"
                          onClick={() => playCollection(likes, true)}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#232830] bg-[#13161B] px-4 py-2.5 text-xs font-medium text-[#E5E8ED] hover:bg-[#1A1E25]"
                        >
                          <Shuffle className="h-3.5 w-3.5" />
                          Shuffle
                        </button>
                      </div>
                    )}
                  </div>

                  {likes.length === 0 ? (
                    <div className="rounded-xl border border-[#232830] bg-[#13161B] p-12 text-center">
                      <Heart className="h-7 w-7 mx-auto text-[#697282]" />
                      <p className="mt-3 text-sm text-[#D1D6DF]">No liked songs yet</p>
                      <p className="mt-1 text-xs text-[#8A93A2]">
                        Tap the heart icon on any track to keep it here.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveView({ type: 'discover' })}
                        className="mt-4 rounded-lg bg-[#1F242C] px-4 py-2 text-xs font-medium text-[#F4F5F7] hover:bg-[#2A313C]"
                      >
                        Browse music
                      </button>
                    </div>
                  ) : (
                    <div>
                      {renderTrackTableHeader()}
                      <div className="space-y-0.5">
                        {likes.map((track, idx) => (
                          <TrackRow
                            key={track.trackId}
                            index={idx}
                            track={track}
                            isCurrent={currentTrack?.id === track.id}
                            isPlaying={isPlaying}
                            isLiked={true}
                            playlists={playlists}
                            onPlay={(t) => playTrack(t, likes)}
                            onToggleLike={handleToggleLike}
                            onAddToQueue={handleAddToQueue}
                            onAddToPlaylist={handleAddTrackToPlaylist}
                            onCreatePlaylistWithTrack={handleOpenCreatePlaylist}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* --- HISTORY VIEW --- */}
              {activeView.type === 'history' && (
                <section aria-label="Recently played" className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#1F242C] pb-6">
                    <div>
                      <p className="text-xs font-medium text-[#8A93A2] mb-2">History</p>
                      <h1 className="font-display text-4xl font-bold tracking-tight text-[#F4F5F7]">
                        Recently Played
                      </h1>
                      <p className="mt-2 text-xs text-[#8A93A2] font-mono tabular-nums">
                        {history.length} {history.length === 1 ? 'track' : 'tracks'}
                      </p>
                    </div>

                    {history.length > 0 && (
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => playCollection(history)}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#F4F5F7] px-4 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-white"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Play all
                        </button>
                        {confirmClearHistory ? (
                          <button
                            type="button"
                            onClick={handleClearHistory}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#EF6461]/15 px-3.5 py-2 text-xs font-medium text-[#EF6461] hover:bg-[#EF6461]/25"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Confirm clear
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmClearHistory(true)}
                            className="rounded-lg border border-[#232830] px-3.5 py-2 text-xs font-medium text-[#8A93A2] hover:bg-[#13161B] hover:text-[#F4F5F7]"
                          >
                            Clear history
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {history.length === 0 ? (
                    <div className="rounded-xl border border-[#232830] bg-[#13161B] p-12 text-center">
                      <Clock className="h-7 w-7 mx-auto text-[#697282]" />
                      <p className="mt-3 text-sm text-[#D1D6DF]">Nothing played yet</p>
                      <p className="mt-1 text-xs text-[#8A93A2]">
                        Tracks you listen to will show up here automatically.
                      </p>
                    </div>
                  ) : (
                    <div>
                      {renderTrackTableHeader()}
                      <div className="space-y-0.5">
                        {history.map((track, idx) => (
                          <TrackRow
                            key={`${track.entryId}_${idx}`}
                            index={idx}
                            track={track}
                            isCurrent={currentTrack?.id === track.id}
                            isPlaying={isPlaying}
                            isLiked={likedIdSet.has(sanitizeDocId(track.id))}
                            playlists={playlists}
                            metaExtra={formatRelativeTime(track.playedAtMs)}
                            onPlay={(t) => playTrack(t, history)}
                            onToggleLike={handleToggleLike}
                            onAddToQueue={handleAddToQueue}
                            onAddToPlaylist={handleAddTrackToPlaylist}
                            onCreatePlaylistWithTrack={handleOpenCreatePlaylist}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* --- PLAYLIST DETAIL VIEW --- */}
              {activeView.type === 'playlist' && (
                <section aria-label="Playlist details" className="space-y-6">
                  {!activePlaylist ? (
                    <div className="rounded-xl border border-[#232830] bg-[#13161B] p-10 text-center">
                      <p className="text-sm text-[#D1D6DF]">Playlist not found.</p>
                      <button
                        type="button"
                        onClick={() => setActiveView({ type: 'library' })}
                        className="mt-4 rounded-lg bg-[#1F242C] px-4 py-2 text-xs font-medium text-[#F4F5F7]"
                      >
                        Back to Library
                      </button>
                    </div>
                  ) : (
                    <>
                      {(() => {
                        const tracks = playlistTracksMap[activePlaylist.playlistId] || [];
                        return (
                          <>
                            <div className="flex flex-col sm:flex-row sm:items-end gap-6 border-b border-[#1F242C] pb-6">
                              <ArtworkCover
                                src={activePlaylist.coverUrl}
                                alt={activePlaylist.name}
                                fallbackLabel={activePlaylist.name}
                                iconSize={40}
                                className="h-36 w-36 rounded-2xl border border-[#232830] shrink-0 bg-[#13161B]"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium text-[#8A93A2] mb-1.5">Playlist</p>
                                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F4F5F7] truncate">
                                  {activePlaylist.name}
                                </h1>
                                {activePlaylist.description && (
                                  <p className="mt-2 text-sm text-[#9BA4B2] max-w-2xl">
                                    {activePlaylist.description}
                                  </p>
                                )}
                                <p className="mt-2 text-xs text-[#697282] font-mono tabular-nums">
                                  {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} ·{' '}
                                  {formatDuration(tracks.reduce((sum, t) => sum + (t.durationSec || 0), 0))}
                                </p>

                                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                                  <button
                                    type="button"
                                    disabled={tracks.length === 0}
                                    onClick={() => playCollection(tracks)}
                                    className="inline-flex items-center gap-2 rounded-lg bg-[#F4F5F7] px-4 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-white disabled:opacity-40"
                                  >
                                    <Play className="h-3.5 w-3.5 fill-current" />
                                    Play all
                                  </button>
                                  <button
                                    type="button"
                                    disabled={tracks.length === 0}
                                    onClick={() => playCollection(tracks, true)}
                                    className="inline-flex items-center gap-2 rounded-lg border border-[#232830] bg-[#13161B] px-4 py-2 text-xs font-medium text-[#E5E8ED] hover:bg-[#1A1E25] disabled:opacity-40"
                                  >
                                    <Shuffle className="h-3.5 w-3.5" />
                                    Shuffle
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditPlaylist(activePlaylist)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#232830] px-3.5 py-2 text-xs font-medium text-[#B8C0CC] hover:bg-[#13161B] hover:text-[#F4F5F7]"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    Edit
                                  </button>
                                </div>
                              </div>
                            </div>

                            {playlistLoading ? (
                              <TrackSkeletonList count={5} />
                            ) : tracks.length === 0 ? (
                              <div className="rounded-xl border border-dashed border-[#232830] p-12 text-center">
                                <p className="text-sm text-[#D1D6DF]">This playlist is empty</p>
                                <p className="mt-1 text-xs text-[#8A93A2]">
                                  Click the plus icon on any song in Discover or Search to add it here.
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setActiveView({ type: 'discover' })}
                                  className="mt-4 rounded-lg bg-[#1F242C] px-4 py-2 text-xs font-medium text-[#F4F5F7]"
                                >
                                  Find tracks
                                </button>
                              </div>
                            ) : (
                              <div>
                                {renderTrackTableHeader()}
                                <div className="space-y-0.5">
                                  {tracks.map((track, idx) => (
                                    <TrackRow
                                      key={track.trackId}
                                      index={idx}
                                      track={track}
                                      isCurrent={currentTrack?.id === track.id}
                                      isPlaying={isPlaying}
                                      isLiked={likedIdSet.has(sanitizeDocId(track.id))}
                                      playlists={playlists}
                                      onPlay={(t) => playTrack(t, tracks)}
                                      onToggleLike={handleToggleLike}
                                      onAddToQueue={handleAddToQueue}
                                      onAddToPlaylist={handleAddTrackToPlaylist}
                                      onCreatePlaylistWithTrack={handleOpenCreatePlaylist}
                                      removeLabel="Remove from playlist"
                                      onRemove={() =>
                                        handleRemoveTrackFromPlaylist(activePlaylist, track.trackId)
                                      }
                                    />
                                  ))}
                                </div>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </>
                  )}
                </section>
              )}

              {/* --- STATION DETAIL VIEW --- */}
              {activeView.type === 'station' && activeStation && (
                <section aria-label={activeStation.title} className="space-y-6">
                  <div className="relative overflow-hidden rounded-2xl border border-[#1F242C] min-h-[220px] flex items-end">
                    <img
                      src={activeStation.coverImage}
                      alt={activeStation.title}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-r from-[#0B0D10]/95 via-[#0B0D10]/70 to-[#0B0D10]/20"
                      aria-hidden="true"
                    />
                    <div className="relative z-10 p-6 sm:p-8 max-w-2xl">
                      <p className="text-xs font-medium text-[#F06449] mb-1.5">
                        Curated station · {activeStation.genreLabel}
                      </p>
                      <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F4F5F7]">
                        {activeStation.title}
                      </h1>
                      <p className="mt-2 text-sm text-[#C4CBD6]">{activeStation.subtitle}</p>
                      <div className="mt-5 flex items-center gap-3">
                        <button
                          type="button"
                          disabled={stationTracks.length === 0}
                          onClick={() => playCollection(stationTracks)}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#F4F5F7] px-4 py-2.5 text-xs font-semibold text-[#0B0D10] hover:bg-white disabled:opacity-40"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Play station
                        </button>
                        <button
                          type="button"
                          disabled={stationTracks.length === 0}
                          onClick={() => playCollection(stationTracks, true)}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#333A46] bg-[#13161B]/80 px-4 py-2.5 text-xs font-medium text-[#F4F5F7] hover:bg-[#1F242C] disabled:opacity-40"
                        >
                          <Shuffle className="h-3.5 w-3.5" />
                          Shuffle
                        </button>
                      </div>
                    </div>
                  </div>

                  {stationLoading ? (
                    <TrackSkeletonList count={8} />
                  ) : stationError ? (
                    <div className="rounded-xl border border-[#232830] bg-[#13161B] p-8 text-sm text-[#EF6461]">
                      {stationError}
                    </div>
                  ) : (
                    <div>
                      {renderTrackTableHeader()}
                      <div className="space-y-0.5">
                        {stationTracks.map((track, idx) => (
                          <TrackRow
                            key={track.id}
                            index={idx}
                            track={track}
                            isCurrent={currentTrack?.id === track.id}
                            isPlaying={isPlaying}
                            isLiked={likedIdSet.has(sanitizeDocId(track.id))}
                            playlists={playlists}
                            onPlay={(t) => playTrack(t, stationTracks)}
                            onToggleLike={handleToggleLike}
                            onAddToQueue={handleAddToQueue}
                            onAddToPlaylist={handleAddTrackToPlaylist}
                            onCreatePlaylistWithTrack={handleOpenCreatePlaylist}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>
          </main>
        </div>
      </div>

      {/* Persistent bottom audio player */}
      <PlayerBar
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        muted={muted}
        shuffle={shuffle}
        repeatMode={repeatMode}
        isLiked={currentTrack ? likedIdSet.has(sanitizeDocId(currentTrack.id)) : false}
        queueOpen={queueOpen}
        queueLength={queue.length}
        errorMessage={audioError}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={handleSeek}
        onVolumeChange={(v) => {
          setVolume(v);
          if (v > 0 && muted) setMuted(false);
        }}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'))
        }
        onToggleLike={() => currentTrack && handleToggleLike(currentTrack)}
        onToggleQueue={() => setQueueOpen((o) => !o)}
      />

      {/* Queue slide-over drawer */}
      <QueueDrawer
        open={queueOpen}
        onClose={() => setQueueOpen(false)}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        queue={queue}
        onPlayFromQueue={(idx) => {
          const track = queue[idx];
          if (track) playTrack(track, queue);
        }}
        onRemoveFromQueue={(idx) => {
          setQueue((prev) => prev.filter((_, i) => i !== idx));
        }}
        onClearQueue={() => setQueue([])}
      />

      {/* Create / Edit playlist modal */}
      <PlaylistModal
        open={playlistModalOpen}
        editing={editingPlaylist}
        pendingTrackTitle={pendingTrackForNewPlaylist?.title}
        onClose={() => {
          setPlaylistModalOpen(false);
          setEditingPlaylist(null);
          setPendingTrackForNewPlaylist(null);
        }}
        onSave={handleSavePlaylist}
        onDelete={handleDeletePlaylist}
      />

      {/* Transient toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[90px] sm:bottom-[96px] right-4 sm:right-6 z-50 rounded-lg border border-[#2C333F] bg-[#161A20] px-4 py-2.5 text-xs font-medium text-[#F4F5F7] shadow-2xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
