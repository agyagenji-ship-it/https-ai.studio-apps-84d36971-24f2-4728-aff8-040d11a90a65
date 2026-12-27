import React from 'react';
import {
  Clock,
  Compass,
  Heart,
  Library,
  ListMusic,
  LogIn,
  LogOut,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { AppView, Playlist } from '../types';

interface SidebarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  playlists: Playlist[];
  likedCount: number;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onCreatePlaylist: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onNavigate,
  playlists,
  likedCount,
  user,
  authLoading,
  onSignIn,
  onSignOut,
  onCreatePlaylist,
  mobileOpen,
  onCloseMobile,
}) => {
  const navItems: { id: AppView['type']; label: string; icon: React.ReactNode; view: AppView }[] = [
    { id: 'discover', label: 'Discover', icon: <Compass className="h-4 w-4" />, view: { type: 'discover' } },
    { id: 'search', label: 'Search', icon: <Search className="h-4 w-4" />, view: { type: 'search' } },
    { id: 'library', label: 'Library', icon: <Library className="h-4 w-4" />, view: { type: 'library' } },
    { id: 'liked', label: 'Liked Songs', icon: <Heart className="h-4 w-4" />, view: { type: 'liked' } },
    { id: 'history', label: 'Recently Played', icon: <Clock className="h-4 w-4" />, view: { type: 'history' } },
  ];

  const handleNav = (view: AppView) => {
    onNavigate(view);
    onCloseMobile();
  };

  const content = (
    <div className="flex h-full flex-col bg-[#0F1216] border-r border-[#1F242C]">
      {/* Brand mark */}
      <div className="flex h-16 items-center justify-between px-5 shrink-0">
        <button
          type="button"
          onClick={() => handleNav({ type: 'discover' })}
          className="font-display text-xl font-bold tracking-tight text-[#F4F5F7] whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F06449]"
        >
          OpenSpin
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden rounded-lg p-2 text-[#8A93A2] hover:bg-[#1A1E25] hover:text-[#F4F5F7]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary navigation */}
      <nav aria-label="Primary navigation" className="px-3 space-y-0.5">
        {navItems.map((item) => {
          const isActive = activeView.type === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.view)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F06449] ${
                isActive
                  ? 'bg-[#1A1E25] text-[#F4F5F7]'
                  : 'text-[#8A93A2] hover:bg-[#161A20] hover:text-[#F4F5F7]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className={isActive ? 'text-[#F06449]' : ''}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'liked' && likedCount > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#8A93A2]">{likedCount}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Playlists section */}
      <div className="mt-6 flex-1 min-h-0 flex flex-col border-t border-[#1F242C] pt-5">
        <div className="flex items-center justify-between px-5 mb-2">
          <span className="text-xs font-medium text-[#8A93A2]">Playlists</span>
          <button
            type="button"
            onClick={() => {
              onCreatePlaylist();
              onCloseMobile();
            }}
            aria-label="Create playlist"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#B8C0CC] hover:bg-[#1A1E25] hover:text-[#F4F5F7] transition-colors whitespace-nowrap shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449]"
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-0.5">
          {playlists.length === 0 ? (
            <button
              type="button"
              onClick={() => {
                onCreatePlaylist();
                onCloseMobile();
              }}
              className="w-full rounded-lg border border-dashed border-[#232830] px-3 py-3 text-left text-xs text-[#8A93A2] hover:border-[#343B48] hover:text-[#D1D6DF] transition-colors"
            >
              Create your first playlist
            </button>
          ) : (
            playlists.map((pl) => {
              const isActive = activeView.type === 'playlist' && activeView.playlistId === pl.playlistId;
              return (
                <button
                  key={pl.playlistId}
                  type="button"
                  onClick={() => handleNav({ type: 'playlist', playlistId: pl.playlistId })}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F06449] ${
                    isActive
                      ? 'bg-[#1A1E25] text-[#F4F5F7]'
                      : 'text-[#8A93A2] hover:bg-[#161A20] hover:text-[#F4F5F7]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <ListMusic className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#F06449]' : 'opacity-70'}`} />
                    <span className="truncate">{pl.name}</span>
                  </span>
                  <span className="font-mono text-xs tabular-nums text-[#697282] ml-2 shrink-0">
                    {pl.trackCount}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Account footer */}
      <div className="border-t border-[#1F242C] p-3 shrink-0">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-[#13161B] px-3 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account'}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#232830] text-xs font-medium text-[#F4F5F7] shrink-0">
                  {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-[#F4F5F7]">
                  {user.displayName || 'Listener'}
                </p>
                <p className="truncate text-[11px] text-[#8A93A2]">Synced to cloud</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="rounded-md p-1.5 text-[#8A93A2] hover:bg-[#1F242C] hover:text-[#F4F5F7] transition-colors shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="rounded-lg bg-[#13161B] p-3">
            <p className="text-xs leading-relaxed text-[#9BA4B2]">
              Sign in to sync your likes, playlists, and history across devices.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg bg-[#1F242C] px-3 py-2 text-xs font-medium text-[#F4F5F7] hover:bg-[#2A313C] transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <LogIn className="h-3.5 w-3.5" />
              {authLoading ? 'Connecting...' : 'Sign in with Google'}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 h-full">
        {content}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/70"
          />
          <aside className="relative z-10 h-full w-[264px] max-w-[82vw]">
            {content}
          </aside>
        </div>
      )}
    </>
  );
};
