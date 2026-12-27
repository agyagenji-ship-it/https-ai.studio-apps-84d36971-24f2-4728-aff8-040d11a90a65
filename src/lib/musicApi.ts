import { Track } from '../types';

export interface MusicListResponse {
  tracks: Track[];
  source: 'audius' | 'itunes';
}

export async function fetchTrendingTracks(genre = 'All', limit = 24): Promise<MusicListResponse> {
  const params = new URLSearchParams({ genre, limit: String(limit) });
  const res = await fetch(`/api/music/trending?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Unable to load trending music.');
  }
  return (await res.json()) as MusicListResponse;
}

export async function searchTracks(query: string, genre = 'All', limit = 24): Promise<MusicListResponse> {
  const params = new URLSearchParams({ q: query, genre, limit: String(limit) });
  const res = await fetch(`/api/music/search?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Unable to search tracks right now.');
  }
  return (await res.json()) as MusicListResponse;
}

export async function fetchStationTracks(stationId: string): Promise<{ tracks: Track[] }> {
  const res = await fetch(`/api/music/station/${encodeURIComponent(stationId)}`);
  if (!res.ok) {
    throw new Error('Unable to load station tracks.');
  }
  return (await res.json()) as { tracks: Track[] };
}
