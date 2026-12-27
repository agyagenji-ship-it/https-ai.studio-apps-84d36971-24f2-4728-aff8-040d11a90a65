export type MusicSource = 'audius' | 'itunes';

export interface Track {
  id: string;
  rawId: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  artworkUrl: string;
  streamUrl: string;
  durationSec: number;
  source: MusicSource;
  playCount?: number;
  favoriteCount?: number;
  bpm?: number | null;
}

export interface LikedTrackRecord extends Track {
  trackId: string;
  ownerId: string;
  likedAtMs: number;
}

export interface Playlist {
  playlistId: string;
  ownerId: string;
  name: string;
  description: string;
  coverUrl: string;
  trackCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PlaylistTrackRecord extends Track {
  trackId: string;
  playlistId: string;
  ownerId: string;
  addedAtMs: number;
}

export interface HistoryEntryRecord extends Track {
  entryId: string;
  trackId: string;
  ownerId: string;
  playedAtMs: number;
}

export interface CuratedStation {
  id: string;
  title: string;
  subtitle: string;
  genreLabel: string;
  coverImage: string;
}

export type AppView =
  | { type: 'discover' }
  | { type: 'search' }
  | { type: 'library' }
  | { type: 'history' }
  | { type: 'liked' }
  | { type: 'playlist'; playlistId: string }
  | { type: 'station'; stationId: string };

export type RepeatMode = 'off' | 'all' | 'one';

export const GENRES = [
  'All',
  'Electronic',
  'Hip-Hop',
  'Indie',
  'Rock',
  'Lo-Fi',
  'Jazz',
  'Ambient',
  'Pop',
  'R&B',
] as const;

export const CURATED_STATIONS: CuratedStation[] = [
  {
    id: 'midnight-lofi',
    title: 'Midnight Lo-Fi',
    subtitle: 'Warm tape loops and quiet city beats',
    genreLabel: 'Lo-Fi',
    coverImage: '/src/assets/images/station_midnight_lofi_1798338591255.jpg',
  },
  {
    id: 'analog-synth',
    title: 'Analog Pulse',
    subtitle: 'Modular synths, house, and deep grooves',
    genreLabel: 'Electronic',
    coverImage: '/src/assets/images/station_analog_synth_1798338593478.jpg',
  },
  {
    id: 'indie-sunset',
    title: 'Golden Hour Indie',
    subtitle: 'Electric guitars and independent voices',
    genreLabel: 'Indie',
    coverImage: '/src/assets/images/station_indie_sunset_1798338593517.jpg',
  },
  {
    id: 'jazz-club',
    title: 'Late Room Jazz',
    subtitle: 'Brass, upright bass, and soulful sessions',
    genreLabel: 'Jazz',
    coverImage: '/src/assets/images/station_jazz_club_1798338593294.jpg',
  },
];

export const HERO_BACKDROP_IMAGE = '/src/assets/images/hero_studio_vinyl_1798338592622.jpg';

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatCompactCount(count?: number): string {
  if (!count || count < 1) return '';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M plays`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K plays`;
  return `${count} plays`;
}

export function formatRelativeTime(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function sanitizeDocId(input: string): string {
  const cleaned = input.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}
