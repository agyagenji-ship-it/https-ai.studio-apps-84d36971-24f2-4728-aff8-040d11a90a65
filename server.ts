import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Readable } from 'stream';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const AUDIUS_HOSTS = [
  'https://discoveryprovider.audius.co',
  'https://api.audius.co',
];
const APP_NAME = 'OpenSpin';
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

interface NormalizedTrack {
  id: string;
  rawId: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  artworkUrl: string;
  streamUrl: string;
  durationSec: number;
  source: 'audius' | 'itunes';
  playCount?: number;
  favoriteCount?: number;
  bpm?: number | null;
}

interface AudiusTrackRaw {
  id?: string | number;
  title?: string;
  genre?: string;
  duration?: number;
  play_count?: number;
  favorite_count?: number;
  bpm?: number | null;
  is_streamable?: boolean;
  is_delete?: boolean;
  is_stream_gated?: boolean;
  user?: {
    name?: string;
    handle?: string;
  };
  artwork?: {
    '150x150'?: string;
    '480x480'?: string;
    '1000x1000'?: string;
  } | null;
}

interface ItunesTrackRaw {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  primaryGenreName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || 'track_unknown';
}

function pickAudiusArtwork(artwork?: AudiusTrackRaw['artwork']): string {
  if (!artwork) return '';
  return artwork['480x480'] || artwork['1000x1000'] || artwork['150x150'] || '';
}

function normalizeAudiusTrack(item: AudiusTrackRaw): NormalizedTrack | null {
  if (!item || !item.id || !item.title) return null;
  if (item.is_delete || item.is_streamable === false || item.is_stream_gated) return null;
  const rawId = String(item.id);
  if (!SAFE_ID_REGEX.test(rawId)) return null;
  const durationSec = Math.max(0, Math.min(86400, Math.round(Number(item.duration) || 0)));
  if (durationSec < 15) return null;

  return {
    id: sanitizeId(`aud_${rawId}`),
    rawId,
    title: String(item.title).trim().slice(0, 200),
    artist: String(item.user?.name || item.user?.handle || 'Independent Artist').trim().slice(0, 160),
    album: 'Single',
    genre: String(item.genre || 'Electronic').trim().slice(0, 64),
    artworkUrl: pickAudiusArtwork(item.artwork).slice(0, 1000),
    streamUrl: `/api/music/stream/audius/${encodeURIComponent(rawId)}`,
    durationSec,
    source: 'audius',
    playCount: typeof item.play_count === 'number' ? item.play_count : undefined,
    favoriteCount: typeof item.favorite_count === 'number' ? item.favorite_count : undefined,
    bpm: typeof item.bpm === 'number' && item.bpm > 0 ? Math.round(item.bpm) : null,
  };
}

function normalizeItunesTrack(item: ItunesTrackRaw): NormalizedTrack | null {
  if (!item || !item.trackId || !item.trackName || !item.previewUrl) return null;
  const rawId = String(item.trackId);
  if (!SAFE_ID_REGEX.test(rawId)) return null;
  const artworkUrl = item.artworkUrl100
    ? item.artworkUrl100.replace('100x100bb', '600x600bb')
    : '';
  return {
    id: sanitizeId(`it_${rawId}`),
    rawId,
    title: String(item.trackName).trim().slice(0, 200),
    artist: String(item.artistName || 'Artist').trim().slice(0, 160),
    album: String(item.collectionName || 'Single').trim().slice(0, 160),
    genre: String(item.primaryGenreName || 'Music').trim().slice(0, 64),
    artworkUrl: artworkUrl.slice(0, 1000),
    streamUrl: String(item.previewUrl).slice(0, 1000),
    durationSec: 30,
    source: 'itunes',
  };
}

async function fetchAudiusJson(endpointPath: string): Promise<AudiusTrackRaw[]> {
  let lastErr: Error | null = null;
  for (const host of AUDIUS_HOSTS) {
    try {
      const sep = endpointPath.includes('?') ? '&' : '?';
      const url = `${host}${endpointPath}${sep}app_name=${APP_NAME}`;
      const resp = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) {
        lastErr = new Error(`Audius HTTP ${resp.status}`);
        continue;
      }
      const payload = (await resp.json()) as { data?: AudiusTrackRaw[] };
      if (Array.isArray(payload?.data)) {
        return payload.data;
      }
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastErr ?? new Error('Audius catalog unavailable');
}

async function fetchItunesSearch(term: string, limit: number): Promise<NormalizedTrack[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=${limit}`;
  const resp = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(7000),
  });
  if (!resp.ok) return [];
  const payload = (await resp.json()) as { results?: ItunesTrackRaw[] };
  if (!Array.isArray(payload?.results)) return [];
  return payload.results
    .map(normalizeItunesTrack)
    .filter((t): t is NormalizedTrack => t !== null);
}

const STATION_QUERIES: Record<string, { title: string; subtitle: string; genre?: string; query?: string; limit: number }> = {
  'midnight-lofi': {
    title: 'Midnight Lo-Fi',
    subtitle: 'Warm tape loops and late-night beats',
    genre: 'Lo-Fi',
    query: 'lofi chill beats',
    limit: 24,
  },
  'analog-synth': {
    title: 'Analog Pulse',
    subtitle: 'Modular synths, house, and deep electronics',
    genre: 'Electronic',
    limit: 24,
  },
  'indie-sunset': {
    title: 'Golden Hour Indie',
    subtitle: 'Guitars, warm drums, and independent vocals',
    genre: 'Alternative',
    query: 'indie guitar alternative',
    limit: 24,
  },
  'jazz-club': {
    title: 'Late Room Jazz',
    subtitle: 'Brass, upright bass, and soulful grooves',
    genre: 'Jazz',
    query: 'jazz soul instrumental',
    limit: 24,
  },
};

function mapGenreToAudius(genre: string): string | null {
  const cleaned = genre.trim();
  if (!cleaned || cleaned.toLowerCase() === 'all') return null;
  const map: Record<string, string> = {
    electronic: 'Electronic',
    'hip-hop': 'Hip-Hop/Rap',
    indie: 'Alternative',
    rock: 'Rock',
    'lo-fi': 'Lo-Fi',
    jazz: 'Jazz',
    ambient: 'Ambient',
    pop: 'Pop',
    'r&b': 'R&B/Soul',
    folk: 'Folk',
    classical: 'Classical',
    soundtrack: 'Soundtrack',
  };
  return map[cleaned.toLowerCase()] ?? cleaned;
}

const cache = new Map<string, { expires: number; data: NormalizedTrack[] }>();
function getCached(key: string): NormalizedTrack[] | null {
  const hit = cache.get(key);
  if (!hit || hit.expires < Date.now()) {
    cache.delete(key);
    return null;
  }
  return hit.data;
}
function setCached(key: string, data: NormalizedTrack[], ttlMs = 120_000) {
  cache.set(key, { expires: Date.now() + ttlMs, data });
}

async function createServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Trending tracks with optional genre filter
  app.get('/api/music/trending', async (req, res) => {
    try {
      const rawGenre = typeof req.query.genre === 'string' ? req.query.genre.slice(0, 48) : 'All';
      const limit = Math.min(40, Math.max(4, Number(req.query.limit) || 24));
      const audiusGenre = mapGenreToAudius(rawGenre);
      const cacheKey = `trending:${audiusGenre ?? 'all'}:${limit}`;
      const cached = getCached(cacheKey);
      if (cached) {
        res.json({ tracks: cached, source: 'audius' });
        return;
      }

      const params = new URLSearchParams({ limit: String(Math.min(60, limit * 2)) });
      if (audiusGenre) params.set('genre', audiusGenre);

      let tracks: NormalizedTrack[] = [];
      let source: 'audius' | 'itunes' = 'audius';

      try {
        const raw = await fetchAudiusJson(`/v1/tracks/trending?${params.toString()}`);
        tracks = raw
          .map(normalizeAudiusTrack)
          .filter((t): t is NormalizedTrack => t !== null)
          .filter((t) => t.durationSec <= 900); // Skip multi-hour DJ mixes in main discovery
        if (tracks.length < 6) {
          // Top up with full streamable tracks from same batch if needed
          const allNormalized = raw
            .map(normalizeAudiusTrack)
            .filter((t): t is NormalizedTrack => t !== null);
          const seen = new Set(tracks.map((t) => t.id));
          for (const t of allNormalized) {
            if (!seen.has(t.id)) {
              tracks.push(t);
              seen.add(t.id);
            }
          }
        }
        tracks = tracks.slice(0, limit);
      } catch {
        source = 'itunes';
        tracks = await fetchItunesSearch(rawGenre === 'All' ? 'indie electronic chill' : `${rawGenre} music`, limit);
      }

      if (tracks.length === 0) {
        source = 'itunes';
        tracks = await fetchItunesSearch(rawGenre === 'All' ? 'electronic' : rawGenre, limit);
      }

      setCached(cacheKey, tracks);
      res.json({ tracks, source });
    } catch (err) {
      console.error('Trending error:', err);
      res.status(502).json({ error: 'Unable to load music catalog right now.' });
    }
  });

  // Search tracks
  app.get('/api/music/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
      const rawGenre = typeof req.query.genre === 'string' ? req.query.genre.slice(0, 48) : 'All';
      const limit = Math.min(40, Math.max(4, Number(req.query.limit) || 24));

      if (!q) {
        res.json({ tracks: [], source: 'audius' });
        return;
      }

      const cacheKey = `search:${q.toLowerCase()}:${rawGenre.toLowerCase()}:${limit}`;
      const cached = getCached(cacheKey);
      if (cached) {
        res.json({ tracks: cached, source: 'audius' });
        return;
      }

      let tracks: NormalizedTrack[] = [];
      let source: 'audius' | 'itunes' = 'audius';

      try {
        const raw = await fetchAudiusJson(`/v1/tracks/search?query=${encodeURIComponent(q)}&limit=${limit}`);
        tracks = raw
          .map(normalizeAudiusTrack)
          .filter((t): t is NormalizedTrack => t !== null);
        if (rawGenre && rawGenre.toLowerCase() !== 'all') {
          const target = rawGenre.toLowerCase();
          const filtered = tracks.filter((t) => t.genre.toLowerCase().includes(target));
          if (filtered.length >= 3) tracks = filtered;
        }
      } catch {
        source = 'itunes';
        tracks = await fetchItunesSearch(q, limit);
      }

      if (tracks.length === 0) {
        source = 'itunes';
        tracks = await fetchItunesSearch(q, limit);
      }

      setCached(cacheKey, tracks, 60_000);
      res.json({ tracks: tracks.slice(0, limit), source });
    } catch (err) {
      console.error('Search error:', err);
      res.status(502).json({ error: 'Search is temporarily unavailable.' });
    }
  });

  // Curated station tracks
  app.get('/api/music/station/:stationId', async (req, res) => {
    try {
      const stationId = String(req.params.stationId || '');
      const station = STATION_QUERIES[stationId];
      if (!station) {
        res.status(404).json({ error: 'Station not found' });
        return;
      }

      const cacheKey = `station:${stationId}`;
      const cached = getCached(cacheKey);
      if (cached) {
        res.json({ station, tracks: cached });
        return;
      }

      let tracks: NormalizedTrack[] = [];
      try {
        if (station.genre) {
          const raw = await fetchAudiusJson(
            `/v1/tracks/trending?genre=${encodeURIComponent(station.genre)}&limit=${station.limit}`,
          );
          tracks = raw
            .map(normalizeAudiusTrack)
            .filter((t): t is NormalizedTrack => t !== null && t.durationSec <= 900);
        }
        if (tracks.length < 8 && station.query) {
          const extra = await fetchAudiusJson(
            `/v1/tracks/search?query=${encodeURIComponent(station.query)}&limit=${station.limit}`,
          );
          const seen = new Set(tracks.map((t) => t.id));
          for (const item of extra) {
            const norm = normalizeAudiusTrack(item);
            if (norm && !seen.has(norm.id)) {
              tracks.push(norm);
              seen.add(norm.id);
            }
          }
        }
      } catch {
        tracks = await fetchItunesSearch(station.query || station.genre || station.title, station.limit);
      }

      const finalTracks = tracks.slice(0, station.limit);
      setCached(cacheKey, finalTracks, 180_000);
      res.json({ station, tracks: finalTracks });
    } catch (err) {
      console.error('Station error:', err);
      res.status(502).json({ error: 'Unable to load station right now.' });
    }
  });

  // Stream proxy for Audius with Range request support and CORS headers
  app.get('/api/music/stream/audius/:id', async (req, res) => {
    const rawId = String(req.params.id || '');
    if (!SAFE_ID_REGEX.test(rawId)) {
      res.status(400).json({ error: 'Invalid track ID' });
      return;
    }

    const forwardHeaders: Record<string, string> = {};
    if (typeof req.headers.range === 'string') {
      forwardHeaders.Range = req.headers.range;
    }

    try {
      const upstreamUrl = `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(rawId)}/stream?app_name=${APP_NAME}`;
      const upstream = await fetch(upstreamUrl, {
        headers: forwardHeaders,
        redirect: 'follow',
        signal: AbortSignal.timeout(15000),
      });

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).json({ error: 'Audio stream unavailable' });
        return;
      }

      res.status(upstream.status);
      const copyHeaders = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag'];
      for (const h of copyHeaders) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }
      if (!upstream.headers.get('accept-ranges')) {
        res.setHeader('Accept-Ranges', 'bytes');
      }
      if (!upstream.headers.get('content-type')) {
        res.setHeader('Content-Type', 'audio/mpeg');
      }
      res.setHeader('Cache-Control', 'public, max-age=300');

      if (!upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body as unknown as import('stream/web').ReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      req.on('close', () => {
        nodeStream.destroy();
      });
      nodeStream.pipe(res);
    } catch (err) {
      console.error('Stream proxy error:', err);
      if (!res.headersSent) {
        res.status(502).json({ error: 'Stream connection failed' });
      }
    }
  });

  // Mount Vite in dev, static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`OpenSpin server running on http://localhost:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
