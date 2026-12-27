import React from 'react';
import { Trash2, X } from 'lucide-react';
import { formatDuration, Track } from '../types';
import { ArtworkCover } from './ArtworkCover';

interface QueueDrawerProps {
  open: boolean;
  onClose: () => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  queue: Track[];
  onPlayFromQueue: (index: number) => void;
  onRemoveFromQueue: (index: number) => void;
  onClearQueue: () => void;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({
  open,
  onClose,
  currentTrack,
  isPlaying,
  queue,
  onPlayFromQueue,
  onRemoveFromQueue,
  onClearQueue,
}) => {
  if (!open) return null;

  return (
    <aside
      aria-label="Now playing queue"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[340px] flex-col border-l border-[#1F242C] bg-[#0F1216] pb-[72px] sm:pb-[80px] shadow-2xl"
    >
      <div className="flex h-16 items-center justify-between border-b border-[#1F242C] px-5 shrink-0">
        <h2 className="font-display text-base font-semibold text-[#F4F5F7]">Up Next</h2>
        <div className="flex items-center gap-2">
          {queue.length > 0 && (
            <button
              type="button"
              onClick={onClearQueue}
              className="rounded-md px-2 py-1 text-xs font-medium text-[#8A93A2] hover:bg-[#1A1E25] hover:text-[#F4F5F7] transition-colors"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close queue"
            className="rounded-md p-1.5 text-[#8A93A2] hover:bg-[#1A1E25] hover:text-[#F4F5F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
        {currentTrack && (
          <div>
            <p className="text-xs font-medium text-[#8A93A2] mb-2.5 px-1">Now Playing</p>
            <div className="rounded-xl bg-[#13161B] border border-[#1F242C] p-3">
              <div className="relative overflow-hidden rounded-lg aspect-square w-full bg-[#1A1E25]">
                <ArtworkCover
                  src={currentTrack.artworkUrl}
                  alt={currentTrack.title}
                  fallbackLabel={currentTrack.title}
                  iconSize={40}
                  className="h-full w-full"
                />
                {isPlaying && (
                  <div className="absolute bottom-3 right-3 flex h-7 items-end gap-1 rounded-md bg-black/70 px-2 py-1.5">
                    <span className="eq-bar w-1 h-full rounded-full bg-[#F06449]" />
                    <span className="eq-bar w-1 h-full rounded-full bg-[#F06449]" />
                    <span className="eq-bar w-1 h-full rounded-full bg-[#F06449]" />
                    <span className="eq-bar w-1 h-full rounded-full bg-[#F06449]" />
                  </div>
                )}
              </div>
              <p className="mt-3 truncate font-display text-base font-semibold text-[#F4F5F7]">
                {currentTrack.title}
              </p>
              <p className="truncate text-xs text-[#8A93A2] mt-0.5">
                {currentTrack.artist} · {currentTrack.genre}
              </p>
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between px-1 mb-2">
            <p className="text-xs font-medium text-[#8A93A2]">Queue</p>
            <span className="font-mono text-xs tabular-nums text-[#697282]">{queue.length}</span>
          </div>

          {queue.length === 0 ? (
            <p className="px-1 text-xs leading-relaxed text-[#697282]">
              Play any album, station, or add songs with the plus button to fill your queue.
            </p>
          ) : (
            <div className="space-y-1">
              {queue.map((track, idx) => {
                const isCurrent = currentTrack?.id === track.id;
                return (
                  <div
                    key={`${track.id}_${idx}`}
                    className={`group flex items-center gap-2.5 rounded-lg p-2 transition-colors ${
                      isCurrent ? 'bg-[#1A1E25]' : 'hover:bg-[#13161B]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onPlayFromQueue(idx)}
                      className="flex flex-1 items-center gap-2.5 min-w-0 text-left"
                    >
                      <ArtworkCover
                        src={track.artworkUrl}
                        alt={track.title}
                        fallbackLabel={track.title}
                        iconSize={14}
                        className="h-9 w-9 rounded-md shrink-0 bg-[#1A1E25]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-xs font-medium ${isCurrent ? 'text-[#F06449]' : 'text-[#F4F5F7]'}`}>
                          {track.title}
                        </p>
                        <p className="truncate text-[11px] text-[#8A93A2]">
                          {track.artist}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-[#697282] shrink-0">
                        {formatDuration(track.durationSec)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveFromQueue(idx)}
                      aria-label={`Remove ${track.title} from queue`}
                      className="rounded-md p-1.5 text-[#697282] opacity-0 group-hover:opacity-100 hover:text-[#EF6461] transition-opacity"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
