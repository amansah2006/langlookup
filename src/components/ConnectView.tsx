import { useMemo, useState } from 'react';
import { MessageCircle, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import type { PartnerFilters, UserProfile } from '../types';
import {
  filterPartners,
  getLanguageMeta,
  LANGUAGES,
  PROFICIENCY_LEVELS,
} from '../utils/languageLogic';
import { Avatar } from './Avatar';

interface ConnectViewProps {
  partners: UserProfile[];
  currentUser: UserProfile;
  onSayHi: (partner: UserProfile) => void;
}

export function ConnectView({ partners, currentUser, onSayHi }: ConnectViewProps) {
  const [filters, setFilters] = useState<PartnerFilters>({
    query: '',
    nativeLanguage: 'All',
    learningLanguage: 'All',
    proficiency: 'All',
    onlineOnly: false,
  });

  const filtered = useMemo(
    () => filterPartners(partners, filters, currentUser.id),
    [partners, filters, currentUser.id],
  );

  const onlineCount = useMemo(
    () => partners.filter((p) => p.id !== currentUser.id && p.isOnline).length,
    [partners, currentUser.id],
  );

  const hasActiveFilters =
    filters.query.trim() !== '' ||
    filters.nativeLanguage !== 'All' ||
    filters.learningLanguage !== 'All' ||
    filters.proficiency !== 'All' ||
    filters.onlineOnly;

  const resetFilters = () => {
    setFilters({
      query: '',
      nativeLanguage: 'All',
      learningLanguage: 'All',
      proficiency: 'All',
      onlineOnly: false,
    });
  };

  const matchMyTarget = () => {
    setFilters((prev) => ({
      ...prev,
      nativeLanguage: currentUser.learningLanguage,
      learningLanguage: 'All',
    }));
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Find language partners
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            <span className="tabular-nums font-medium text-slate-900 dark:text-slate-200">
              {onlineCount} partners
            </span>{' '}
            online right now · You are learning{' '}
            <span className="font-medium text-indigo-600 dark:text-indigo-400">
              {currentUser.learningLanguage}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={matchMyTarget}
          className="inline-flex shrink-0 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-100 whitespace-nowrap dark:border-indigo-900/70 dark:bg-indigo-950/50 dark:text-indigo-200 dark:hover:bg-indigo-950"
        >
          Show {currentUser.learningLanguage} natives
        </button>
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-12">
          <div className="relative col-span-2 md:col-span-4">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              aria-label="Search partners by name, city, language, or interest"
              value={filters.query}
              onChange={(e) => setFilters((prev) => ({ ...prev, query: e.target.value }))}
              placeholder="Search name, city, or interest..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-900"
            />
          </div>

          <div className="col-span-1 md:col-span-2">
            <select
              aria-label="Filter by native language"
              value={filters.nativeLanguage}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, nativeLanguage: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="All">Speaks: Any</option>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.name}>
                  {l.flag} {l.name}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-1 md:col-span-2">
            <select
              aria-label="Filter by learning language"
              value={filters.learningLanguage}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, learningLanguage: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="All">Learning: Any</option>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.name}>
                  {l.flag} {l.name}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-1 md:col-span-2">
            <select
              aria-label="Filter by proficiency"
              value={filters.proficiency}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, proficiency: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="All">Level: Any</option>
              {PROFICIENCY_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-1 flex items-center md:col-span-2">
            <button
              type="button"
              aria-pressed={filters.onlineOnly}
              onClick={() => setFilters((prev) => ({ ...prev, onlineOnly: !prev.onlineOnly }))}
              className={`flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                filters.onlineOnly
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  filters.onlineOnly ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-500'
                }`}
              />
              Online
            </button>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="tabular-nums">{filtered.length}</span> matching partners
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset filters
            </button>
          </div>
        )}
      </div>

      {/* Partner Grid */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            No partners match those filters
          </p>
          <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
            Try clearing one of your language or proficiency filters to discover more speakers.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((partner) => {
            const nativeMeta = getLanguageMeta(partner.nativeLanguage);
            const learningMeta = getLanguageMeta(partner.learningLanguage);
            const isExactSwap =
              partner.nativeLanguage.toLowerCase() ===
                currentUser.learningLanguage.toLowerCase() &&
              partner.learningLanguage.toLowerCase() === currentUser.nativeLanguage.toLowerCase();

            return (
              <article
                key={partner.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div className="space-y-4">
                  {/* Top row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <Avatar
                        name={partner.displayName}
                        src={partner.avatarUrl}
                        color={partner.avatarColor}
                        size="lg"
                        isOnline={partner.isOnline}
                        showPresence
                      />
                      <div className="min-w-0">
                        <h2 className="truncate font-display text-base font-bold text-slate-900 dark:text-white">
                          {partner.displayName}
                        </h2>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {partner.countryFlag} {partner.city ? `${partner.city}, ` : ''}
                          {partner.country}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {partner.isOnline ? 'Online now' : `Seen ${partner.lastSeen || 'recently'}`}
                          {isExactSwap ? ' · Ideal match' : ''}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Language Exchange Line */}
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-800/70">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {nativeMeta.flag} {partner.nativeLanguage}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Native</p>
                    </div>
                    <span aria-hidden="true" className="text-center text-slate-400">
                      →
                    </span>
                    <div className="min-w-0 text-right">
                      <p className="font-semibold text-indigo-700 dark:text-indigo-300">
                        {learningMeta.flag} {partner.learningLanguage}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {partner.proficiency}
                      </p>
                    </div>
                  </div>

                  {/* Bio */}
                  <p className="line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {partner.bio}
                  </p>

                  {/* Quiet unboxed metadata interests */}
                  {partner.interests.length > 0 && (
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {partner.interests.slice(0, 3).join(' · ')}
                    </p>
                  )}
                </div>

                {/* Footer Action */}
                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                  <span className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    {partner.correctionsGiven} corrections given
                  </span>
                  <button
                    type="button"
                    onClick={() => onSayHi(partner)}
                    aria-label={`Say Hi to ${partner.displayName}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Say Hi</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
