import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  HistoryEntryRecord,
  LikedTrackRecord,
  Playlist,
  PlaylistTrackRecord,
  sanitizeDocId,
  Track,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';

const GUEST_LIKES_KEY = 'openspin_guest_likes_v1';
const GUEST_PLAYLISTS_KEY = 'openspin_guest_playlists_v1';
const GUEST_PLAYLIST_TRACKS_KEY = 'openspin_guest_playlist_tracks_v1';
const GUEST_HISTORY_KEY = 'openspin_guest_history_v1';

function clip(val: string | undefined | null, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function normalizeDuration(sec: number): number {
  const n = Number(sec);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(86400, Math.round(n));
}

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function safeTrackFields(track: Track) {
  const trackId = sanitizeDocId(track.id);
  const rawId = clip(track.rawId || track.id, 128);
  const source: 'audius' | 'itunes' = track.source === 'itunes' ? 'itunes' : 'audius';
  return {
    trackId,
    rawId,
    title: clip(track.title, 200) || 'Untitled Track',
    artist: clip(track.artist, 160) || 'Independent Artist',
    album: clip(track.album || 'Single', 160),
    genre: clip(track.genre || 'Music', 64),
    artworkUrl: clip(track.artworkUrl, 1000),
    streamUrl: clip(track.streamUrl, 1000),
    durationSec: normalizeDuration(track.durationSec),
    source,
  };
}

// --- Guest Local Storage Helpers ---
export function loadGuestLibrary(): {
  likes: LikedTrackRecord[];
  playlists: Playlist[];
  playlistTracks: Record<string, PlaylistTrackRecord[]>;
  history: HistoryEntryRecord[];
} {
  return {
    likes: readJson<LikedTrackRecord[]>(GUEST_LIKES_KEY, []),
    playlists: readJson<Playlist[]>(GUEST_PLAYLISTS_KEY, []),
    playlistTracks: readJson<Record<string, PlaylistTrackRecord[]>>(GUEST_PLAYLIST_TRACKS_KEY, {}),
    history: readJson<HistoryEntryRecord[]>(GUEST_HISTORY_KEY, []),
  };
}

export function saveGuestLikes(likes: LikedTrackRecord[]) {
  writeJson(GUEST_LIKES_KEY, likes);
}

export function saveGuestPlaylists(playlists: Playlist[]) {
  writeJson(GUEST_PLAYLISTS_KEY, playlists);
}

export function saveGuestPlaylistTracks(map: Record<string, PlaylistTrackRecord[]>) {
  writeJson(GUEST_PLAYLIST_TRACKS_KEY, map);
}

export function saveGuestHistory(history: HistoryEntryRecord[]) {
  writeJson(GUEST_HISTORY_KEY, history.slice(0, 100));
}

// --- Firestore Operations (Verified Owner Only) ---
export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = clip(user.displayName || user.email?.split('@')[0] || 'Listener', 120);
    const photoURL = clip(user.photoURL, 1000);
    const email = clip(user.email, 200);
    if (!email) return;

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchCloudLibrary(userId: string): Promise<{
  likes: LikedTrackRecord[];
  playlists: Playlist[];
  history: HistoryEntryRecord[];
}> {
  const likesPath = `users/${userId}/likes`;
  const playlistsPath = `users/${userId}/playlists`;
  const historyPath = `users/${userId}/history`;

  try {
    const likesQ = query(
      collection(db, 'users', userId, 'likes'),
      where('ownerId', '==', userId),
      limit(150),
    );
    const playlistsQ = query(
      collection(db, 'users', userId, 'playlists'),
      where('ownerId', '==', userId),
      limit(60),
    );
    const historyQ = query(
      collection(db, 'users', userId, 'history'),
      where('ownerId', '==', userId),
      limit(60),
    );

    const [likesSnap, playlistsSnap, historySnap] = await Promise.all([
      getDocs(likesQ),
      getDocs(playlistsQ),
      getDocs(historyQ),
    ]);

    const likes: LikedTrackRecord[] = likesSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.trackId,
        trackId: data.trackId,
        rawId: data.rawId,
        ownerId: data.ownerId,
        title: data.title,
        artist: data.artist,
        album: data.album,
        genre: data.genre,
        artworkUrl: data.artworkUrl,
        streamUrl: data.streamUrl,
        durationSec: data.durationSec,
        source: data.source,
        likedAtMs: tsToMs(data.likedAt),
      };
    });

    const playlists: Playlist[] = playlistsSnap.docs.map((d) => {
      const data = d.data();
      return {
        playlistId: data.playlistId,
        ownerId: data.ownerId,
        name: data.name,
        description: data.description,
        coverUrl: data.coverUrl,
        trackCount: data.trackCount,
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
      };
    });

    const history: HistoryEntryRecord[] = historySnap.docs.map((d) => {
      const data = d.data();
      return {
        entryId: data.entryId,
        id: data.trackId,
        trackId: data.trackId,
        rawId: data.rawId,
        ownerId: data.ownerId,
        title: data.title,
        artist: data.artist,
        album: data.album,
        genre: data.genre,
        artworkUrl: data.artworkUrl,
        streamUrl: data.streamUrl,
        durationSec: data.durationSec,
        source: data.source,
        playedAtMs: tsToMs(data.playedAt),
      };
    });

    likes.sort((a, b) => b.likedAtMs - a.likedAtMs);
    playlists.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    history.sort((a, b) => b.playedAtMs - a.playedAtMs);

    return { likes, playlists, history };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `${likesPath} | ${playlistsPath} | ${historyPath}`);
  }
}

export async function addCloudLike(userId: string, track: Track): Promise<LikedTrackRecord> {
  const fields = safeTrackFields(track);
  const path = `users/${userId}/likes/${fields.trackId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'likes', fields.trackId), {
      ...fields,
      ownerId: userId,
      likedAt: serverTimestamp(),
    });
    return {
      ...fields,
      id: fields.trackId,
      ownerId: userId,
      likedAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeCloudLike(userId: string, trackId: string): Promise<void> {
  const safeId = sanitizeDocId(trackId);
  const path = `users/${userId}/likes/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'likes', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createCloudPlaylist(
  userId: string,
  name: string,
  description: string,
  coverUrl = '',
): Promise<Playlist> {
  const playlistId = sanitizeDocId(`pl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const safeName = clip(name, 80) || 'New Playlist';
  const safeDesc = clip(description, 280);
  const safeCover = clip(coverUrl, 1000);
  const path = `users/${userId}/playlists/${playlistId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'playlists', playlistId), {
      playlistId,
      ownerId: userId,
      name: safeName,
      description: safeDesc,
      coverUrl: safeCover,
      trackCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      playlistId,
      ownerId: userId,
      name: safeName,
      description: safeDesc,
      coverUrl: safeCover,
      trackCount: 0,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCloudPlaylist(
  userId: string,
  playlistId: string,
  name: string,
  description: string,
  coverUrl: string,
): Promise<void> {
  const safeId = sanitizeDocId(playlistId);
  const path = `users/${userId}/playlists/${safeId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'playlists', safeId), {
      name: clip(name, 80) || 'Untitled Playlist',
      description: clip(description, 280),
      coverUrl: clip(coverUrl, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCloudPlaylist(userId: string, playlistId: string): Promise<void> {
  const safeId = sanitizeDocId(playlistId);
  const path = `users/${userId}/playlists/${safeId}`;
  try {
    // Delete tracks subcollection first (bounded batch)
    const tracksQ = query(
      collection(db, 'users', userId, 'playlists', safeId, 'tracks'),
      where('ownerId', '==', userId),
      limit(200),
    );
    const snap = await getDocs(tracksQ);
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', userId, 'playlists', safeId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchCloudPlaylistTracks(
  userId: string,
  playlistId: string,
): Promise<PlaylistTrackRecord[]> {
  const safeId = sanitizeDocId(playlistId);
  const path = `users/${userId}/playlists/${safeId}/tracks`;
  try {
    const q = query(
      collection(db, 'users', userId, 'playlists', safeId, 'tracks'),
      where('ownerId', '==', userId),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: data.trackId,
          trackId: data.trackId,
          playlistId: data.playlistId,
          rawId: data.rawId,
          ownerId: data.ownerId,
          title: data.title,
          artist: data.artist,
          album: data.album,
          genre: data.genre,
          artworkUrl: data.artworkUrl,
          streamUrl: data.streamUrl,
          durationSec: data.durationSec,
          source: data.source,
          addedAtMs: tsToMs(data.addedAt),
        };
      })
      .sort((a, b) => b.addedAtMs - a.addedAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addTrackToCloudPlaylist(
  userId: string,
  playlist: Playlist,
  track: Track,
): Promise<PlaylistTrackRecord> {
  const safePlaylistId = sanitizeDocId(playlist.playlistId);
  const fields = safeTrackFields(track);
  const path = `users/${userId}/playlists/${safePlaylistId}/tracks/${fields.trackId}`;
  try {
    const trackRef = doc(db, 'users', userId, 'playlists', safePlaylistId, 'tracks', fields.trackId);
    const existingSnap = await getDoc(trackRef);
    const batch = writeBatch(db);
    if (!existingSnap.exists()) {
      batch.set(trackRef, {
        ...fields,
        playlistId: safePlaylistId,
        ownerId: userId,
        addedAt: serverTimestamp(),
      });
      const playlistUpdates: Record<string, unknown> = {
        trackCount: increment(1),
        updatedAt: serverTimestamp(),
      };
      if (!playlist.coverUrl && fields.artworkUrl) {
        playlistUpdates.coverUrl = fields.artworkUrl;
      }
      batch.update(doc(db, 'users', userId, 'playlists', safePlaylistId), playlistUpdates);
      await batch.commit();
    }
    return {
      ...fields,
      id: fields.trackId,
      playlistId: safePlaylistId,
      ownerId: userId,
      addedAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeTrackFromCloudPlaylist(
  userId: string,
  playlistId: string,
  trackId: string,
  currentCount: number,
): Promise<void> {
  const safePlaylistId = sanitizeDocId(playlistId);
  const safeTrackId = sanitizeDocId(trackId);
  const path = `users/${userId}/playlists/${safePlaylistId}/tracks/${safeTrackId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', userId, 'playlists', safePlaylistId, 'tracks', safeTrackId));
    batch.update(doc(db, 'users', userId, 'playlists', safePlaylistId), {
      trackCount: Math.max(0, currentCount - 1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function recordCloudHistory(userId: string, track: Track): Promise<HistoryEntryRecord> {
  const fields = safeTrackFields(track);
  // Use trackId as entryId so replaying updates playedAt cleanly without bloating Firestore quota
  const entryId = fields.trackId;
  const path = `users/${userId}/history/${entryId}`;
  try {
    const ref = doc(db, 'users', userId, 'history', entryId);
    await setDoc(ref, {
      ...fields,
      entryId,
      ownerId: userId,
      playedAt: serverTimestamp(),
    });
    return {
      ...fields,
      entryId,
      id: fields.trackId,
      ownerId: userId,
      playedAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function clearCloudHistory(userId: string): Promise<void> {
  const path = `users/${userId}/history`;
  try {
    const q = query(
      collection(db, 'users', userId, 'history'),
      where('ownerId', '==', userId),
      limit(100),
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
