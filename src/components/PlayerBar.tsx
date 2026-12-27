import React from 'react';
import {
  Heart,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDuration, RepeatMode, Track } from '../types';
import { ArtworkCover } from './ArtworkCover';

interface PlayerBarProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  isLiked: boolean;
  queueOpen: boolean;
  queueLength: number;
  errorMessage: string | null;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: () => void;
  onToggleQueue: () => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  currentTrack,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  repeatMode,
  isLiked,
  queueOpen,
  queueLength,
  errorMessage,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onToggleQueue,
}) => {
  const effectiveDuration = duration > 0 ? duration : currentTrack?.durationSec || 0;
  const progressPct = effectiveDuration > 0 ? Math.min(100, (currentTime / effectiveDuration) * 100) : 0;
  const volumePct = muted ? 0 : Math.round(volume * 100);

  return (
    <footer
      aria-label="Audio player"
      className="relative z-30 border-t border-[#1F242C] bg-[#0E1115]/95 backdrop-blur-md px-3 sm:px-5 h-[72px] sm:h-[80px] flex items-center gap-3 shrink-0"
    >
      {/* Mobile ultra-thin seek bar pinned to top edge */}
      <div
        className="sm:hidden absolute inset-x-0 top-0 h-[2px] bg-[#232830]"
        aria-hidden="true"
      >
        <div
          className="h-full bg-[#F06449]"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Left: Track info */}
      <div className="flex items-center gap-3 min-w-0 flex-1 md:flex-none md:w-[280px] lg:w-[300px]">
        {currentTrack ? (
          <>
            <ArtworkCover
              src={currentTrack.artworkUrl}
              alt={currentTrack.title}
              fallbackLabel={currentTrack.title}
              iconSize={18}
              className="h-11 w-11 sm:h-12 sm:w-12 rounded-lg shrink-0 bg-[#1A1E25]"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[#F4F5F7]">
                {currentTrack.title}
              </p>
              <p className="truncate text-xs text-[#8A93A2]">
                {errorMessage ? errorMessage : currentTrack.artist}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleLike}
              aria-label={isLiked ? 'Unlike track' : 'Like track'}
              className={`hidden sm:inline-flex rounded-md p-2 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449] shrink-0 ${
                isLiked ? 'text-[#F06449]' : 'text-[#8A93A2] hover:text-[#F4F5F7]'
              }`}
            >
              <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
            </button>
          </>
        ) : (
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-lg bg-[#161A20] border border-[#1F242C] shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#B8C0CC]">Select a track</p>
              <p className="truncate text-xs text-[#697282]">Free full-length audio</p>
            </div>
          </div>
        )}
      </div>

      {/* Center: Transport & seekbar */}
      <div className="flex flex-col items-center justify-center flex-none md:flex-1 max-w-[600px] mx-auto gap-1.5">
        <div className="flex items-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
            aria-pressed={shuffle}
            className={`hidden sm:inline-flex rounded-md p-1.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449] ${
              shuffle ? 'text-[#F06449]' : 'text-[#8A93A2] hover:text-[#F4F5F7]'
            }`}
          >
            <Shuffle className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onPrev}
            disabled={!currentTrack}
            aria-label="Previous track"
            className="hidden sm:inline-flex rounded-md p-1.5 text-[#D1D6DF] hover:text-[#F4F5F7] transition-colors disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449]"
          >
            <SkipBack className="h-4 w-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!currentTrack}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F4F5F7] text-[#0B0D10] hover:bg-white transition-transform duration-150 active:scale-95 disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F06449]"
          >
            {isBuffering ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={!currentTrack}
            aria-label="Next track"
            className="inline-flex rounded-md p-1.5 text-[#D1D6DF] hover:text-[#F4F5F7] transition-colors disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449]"
          >
            <SkipForward className="h-4 w-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={onCycleRepeat}
            aria-label={`Repeat mode: ${repeatMode}`}
            className={`hidden sm:inline-flex rounded-md p-1.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449] ${
              repeatMode !== 'off' ? 'text-[#F06449]' : 'text-[#8A93A2] hover:text-[#F4F5F7]'
            }`}
          >
            {repeatMode === 'one' ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
          </button>
        </div>

        {/* Desktop seekbar */}
        <div className="hidden sm:flex w-full items-center gap-2.5">
          <span className="w-10 text-right font-mono text-[11px] tabular-nums text-[#8A93A2]">
            {formatDuration(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={effectiveDuration || 1}
            step={0.1}
            value={Math.min(currentTime, effectiveDuration || 1)}
            disabled={!currentTrack || effectiveDuration <= 0}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Seek track position"
            className="studio-slider flex-1 h-4 disabled:opacity-40"
            style={{
              background: `linear-gradient(to right, #F06449 ${progressPct}%, #232830 ${progressPct}%)`,
              backgroundSize: '100% 4px',
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'center',
            }}
          />
          <span className="w-10 font-mono text-[11px] tabular-nums text-[#8A93A2]">
            {formatDuration(effectiveDuration)}
          </span>
        </div>
      </div>

      {/* Right: Queue & Volume */}
      <div className="hidden md:flex items-center justify-end gap-3 w-[240px] lg:w-[260px] shrink-0">
        <button
          type="button"
          onClick={onToggleQueue}
          aria-label="Toggle playback queue"
          aria-pressed={queueOpen}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449] ${
            queueOpen ? 'bg-[#1A1E25] text-[#F06449]' : 'text-[#8A93A2] hover:bg-[#161A20] hover:text-[#F4F5F7]'
          }`}
        >
          <ListMusic className="h-4 w-4" />
          <span className="font-mono tabular-nums">{queueLength}</span>
        </button>

        <div className="flex items-center gap-2 w-28">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'}
            className="rounded-md p-1.5 text-[#8A93A2] hover:text-[#F4F5F7] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449]"
          >
            {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            aria-label="Volume"
            className="studio-slider flex-1 h-4"
            style={{
              background: `linear-gradient(to right, #D1D6DF ${volumePct}%, #232830 ${volumePct}%)`,
              backgroundSize: '100% 4px',
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'center',
            }}
          />
        </div>
      </div>
    </footer>
  );
};
