import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { Playlist } from '../types';

interface PlaylistModalProps {
  open: boolean;
  editing: Playlist | null;
  pendingTrackTitle?: string;
  onClose: () => void;
  onSave: (name: string, description: string) => Promise<void>;
  onDelete?: (playlist: Playlist) => Promise<void>;
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({
  open,
  editing,
  pendingTrackTitle,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (open) {
      setName(editing?.name || '');
      setDescription(editing?.description || '');
      setError(null);
      setConfirmDelete(false);
    }
  }, [open, editing]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a playlist name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(trimmed.slice(0, 80), description.trim().slice(0, 280));
      onClose();
    } catch {
      setError('Could not save playlist. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(editing);
      onClose();
    } catch {
      setError('Could not delete playlist.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close modal"
        onClick={onClose}
        className="fixed inset-0 bg-black/75"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="playlist-modal-title"
        className="relative z-10 w-full max-w-md rounded-2xl border border-[#232830] bg-[#13161B] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-5">
          <h2 id="playlist-modal-title" className="font-display text-xl font-semibold text-[#F4F5F7]">
            {editing ? 'Edit playlist' : 'New playlist'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1.5 text-[#8A93A2] hover:bg-[#1A1E25] hover:text-[#F4F5F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {pendingTrackTitle && !editing && (
          <p className="mb-4 text-xs text-[#8A93A2]">
            Will include <span className="text-[#F4F5F7] font-medium">{pendingTrackTitle}</span>
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="playlist-name" className="block text-xs font-medium text-[#B8C0CC] mb-1.5">
              Name
            </label>
            <input
              id="playlist-name"
              type="text"
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
              placeholder="Late night drive"
              autoFocus
              className="w-full rounded-lg border border-[#232830] bg-[#0B0D10] px-3.5 py-2.5 text-sm text-[#F4F5F7] placeholder:text-[#5C6472] focus:border-[#F06449] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="playlist-desc" className="block text-xs font-medium text-[#B8C0CC] mb-1.5">
              Description (optional)
            </label>
            <textarea
              id="playlist-desc"
              value={description}
              maxLength={280}
              rows={3}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mood, tempo, or occasion..."
              className="w-full resize-none rounded-lg border border-[#232830] bg-[#0B0D10] px-3.5 py-2.5 text-sm text-[#F4F5F7] placeholder:text-[#5C6472] focus:border-[#F06449] focus:outline-none"
            />
          </div>

          {error && <p className="text-xs text-[#EF6461]">{error}</p>}

          <div className="flex items-center justify-between gap-3 pt-2">
            <div>
              {editing && onDelete && (
                confirmDelete ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDelete}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#EF6461]/15 px-3 py-2 text-xs font-medium text-[#EF6461] hover:bg-[#EF6461]/25"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Confirm delete
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="text-xs font-medium text-[#8A93A2] hover:text-[#EF6461] transition-colors"
                  >
                    Delete playlist
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-4 py-2 text-xs font-medium text-[#B8C0CC] hover:bg-[#1A1E25] hover:text-[#F4F5F7]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#F06449] px-4 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#F27860] transition-colors disabled:opacity-60"
              >
                {saving ? 'Saving...' : editing ? 'Save changes' : 'Create'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
