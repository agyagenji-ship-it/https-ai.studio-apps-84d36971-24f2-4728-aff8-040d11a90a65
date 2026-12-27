import React, { useEffect, useRef, useState } from 'react';
import { Heart, ListPlus, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { formatCompactCount, formatDuration, Playlist, Track } from '../types';
import { ArtworkCover } from './ArtworkCover';

interface TrackRowProps {
  index: number;
  track: Track;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  playlists: Playlist[];
  metaExtra?: string;
  onPlay: (track: Track) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlist: Playlist, track: Track) => void;
  onCreatePlaylistWithTrack: (track: Track) => void;
  onRemove?: () => void;
  removeLabel?: string;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  index,
  track,
  isCurrent,
  isPlaying,
  isLiked,
  playlists,
  metaExtra,
  onPlay,
  onToggleLike,
  onAddToQueue,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onRemove,
  removeLabel = 'Remove',
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const playsLabel = formatCompactCount(track.playCount);

  return (
    <div
      className={`group grid grid-cols-[36px_minmax(0,1fr)_auto] md:grid-cols-[40px_minmax(0,1.4fr)_minmax(0,0.8fr)_72px_108px] items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-150 ${
        isCurrent ? 'bg-[#1A1E25]' : 'hover:bg-[#13161B]'
      }`}
    >
      {/* Index / play trigger */}
      <button
        type="button"
        onClick={() => onPlay(track)}
        aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
        className="flex h-8 w-8 items-center justify-center rounded-md text-[#8A93A2] hover:text-[#F4F5F7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449]"
      >
        {isCurrent && isPlaying ? (
          <span className="flex h-3.5 items-end gap-[2px] group-hover:hidden" aria-hidden="true">
            <span className="eq-bar w-[2px] h-full rounded-full bg-[#F06449]" />
            <span className="eq-bar w-[2px] h-full rounded-full bg-[#F06449]" />
            <span className="eq-bar w-[2px] h-full rounded-full bg-[#F06449]" />
          </span>
        ) : (
          <span className={`font-mono text-xs tabular-nums group-hover:hidden ${isCurrent ? 'text-[#F06449]' : ''}`}>
            {String(index + 1).padStart(2, '0')}
          </span>
        )}
        <span className="hidden group-hover:inline-flex text-[#F4F5F7]">
          {isCurrent && isPlaying ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
        </span>
      </button>

      {/* Artwork + Title + Artist */}
      <button
        type="button"
        onClick={() => onPlay(track)}
        className="flex items-center gap-3 min-w-0 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449] rounded-md"
      >
        <ArtworkCover
          src={track.artworkUrl}
          alt={track.title}
          fallbackLabel={track.title}
          iconSize={16}
          className="h-10 w-10 rounded-md shrink-0 bg-[#1A1E25]"
        />
        <div className="min-w-0">
          <p className={`truncate text-sm font-medium ${isCurrent ? 'text-[#F06449]' : 'text-[#F4F5F7]'}`}>
            {track.title}
          </p>
          <p className="truncate text-xs text-[#8A93A2]">
            {track.artist}
            {metaExtra ? ` · ${metaExtra}` : ''}
          </p>
        </div>
      </button>

      {/* Genre & plays unboxed metadata (desktop) */}
      <div className="hidden md:flex items-center gap-1.5 min-w-0 text-xs text-[#8A93A2]">
        <span className="truncate">{track.genre || 'Music'}</span>
        {playsLabel && (
          <>
            <span aria-hidden="true">·</span>
            <span className="truncate font-mono tabular-nums">{playsLabel}</span>
          </>
        )}
      </div>

      {/* Duration (desktop) */}
      <div className="hidden md:block text-right font-mono text-xs tabular-nums text-[#8A93A2]">
        {formatDuration(track.durationSec)}
      </div>

      {/* Row actions */}
      <div className="flex items-center justify-end gap-1">
        <button
          type="button"
          onClick={() => onToggleLike(track)}
          aria-label={isLiked ? `Remove ${track.title} from liked songs` : `Like ${track.title}`}
          className={`rounded-md p-2 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449] ${
            isLiked ? 'text-[#F06449]' : 'text-[#697282] hover:text-[#F4F5F7]'
          }`}
        >
          <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={`Add ${track.title} to playlist or queue`}
            className="rounded-md p-2 text-[#697282] hover:text-[#F4F5F7] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449]"
          >
            <Plus className="h-4 w-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full z-40 mt-1 w-52 rounded-xl border border-[#232830] bg-[#161A20] p-1.5 shadow-2xl">
              <button
                type="button"
                onClick={() => {
                  onAddToQueue(track);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#E5E8ED] hover:bg-[#232830]"
              >
                <ListPlus className="h-3.5 w-3.5 text-[#8A93A2]" />
                Add to queue
              </button>

              <div className="my-1 border-t border-[#232830]" />
              <p className="px-2.5 py-1 text-[11px] font-medium text-[#7A8494]">Add to playlist</p>

              {playlists.map((pl) => (
                <button
                  key={pl.playlistId}
                  type="button"
                  onClick={() => {
                    onAddToPlaylist(pl, track);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#D1D6DF] hover:bg-[#232830]"
                >
                  <span className="truncate">{pl.name}</span>
                  <span className="font-mono text-[11px] tabular-nums text-[#697282] shrink-0">
                    {pl.trackCount}
                  </span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  onCreatePlaylistWithTrack(track);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#F06449] hover:bg-[#232830]"
              >
                <Plus className="h-3.5 w-3.5" />
                New playlist
              </button>

              {onRemove && (
                <>
                  <div className="my-1 border-t border-[#232830]" />
                  <button
                    type="button"
                    onClick={() => {
                      onRemove();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#EF6461] hover:bg-[#232830]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {removeLabel}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
