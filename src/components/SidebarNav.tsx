import {
  BookOpen,
  Compass,
  Globe2,
  MessageCircle,
  Moon,
  Sparkles,
  Sun,
  UserCircle2,
} from 'lucide-react';
import type { NavTab, UserProfile } from '../types';
import { getLanguageMeta } from '../utils/languageLogic';
import { Avatar } from './Avatar';

interface SidebarNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  user: UserProfile;
  unreadTotal: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Compass }> = [
  { id: 'connect', label: 'Connect', icon: Compass },
  { id: 'chats', label: 'Chats', icon: MessageCircle },
  { id: 'moments', label: 'Moments', icon: Sparkles },
  { id: 'learn', label: 'Learn', icon: BookOpen },
  { id: 'profile', label: 'Profile', icon: UserCircle2 },
];

export function SidebarNav({
  activeTab,
  onSelectTab,
  user,
  unreadTotal,
  darkMode,
  onToggleDarkMode,
}: SidebarNavProps) {
  const nativeMeta = getLanguageMeta(user.nativeLanguage);
  const learningMeta = getLanguageMeta(user.learningLanguage);

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside className="hidden h-screen w-60 shrink-0 flex-col justify-between border-r border-slate-200 bg-white px-4 py-5 lg:flex dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-8">
          <div className="flex items-center justify-between px-2">
            <button
              type="button"
              onClick={() => onSelectTab('connect')}
              className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
                <Globe2 className="h-5 w-5" />
              </span>
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                LangLookup
              </span>
            </button>
          </div>

          <nav aria-label="Main navigation" className="space-y-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className={`h-5 w-5 ${active ? 'text-indigo-600 dark:text-indigo-300' : ''}`} />
                    <span>{label}</span>
                  </span>
                  {id === 'chats' && unreadTotal > 0 && (
                    <span className="tabular-nums rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {unreadTotal}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <span className="flex items-center gap-2.5">
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span>{darkMode ? 'Light mode' : 'Dark mode'}</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('profile')}
            className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70"
          >
            <Avatar
              name={user.displayName}
              src={user.avatarUrl}
              color={user.avatarColor}
              size="sm"
              isOnline
              showPresence
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {user.displayName}
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {nativeMeta.flag} {nativeMeta.code.toUpperCase()} → {learningMeta.flag}{' '}
                {learningMeta.code.toUpperCase()}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar (compact height <= 64px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center justify-around border-t border-slate-200 bg-white/95 px-2 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-900/95"
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-w-[56px] flex-col items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-indigo-600 dark:text-indigo-300'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="leading-none">{label}</span>
              {id === 'chats' && unreadTotal > 0 && (
                <span className="absolute right-2.5 top-1 h-2 w-2 rounded-full bg-indigo-600" />
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
}
