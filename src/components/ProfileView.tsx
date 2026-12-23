import { useEffect, useState } from 'react';
import { Check, Loader2, LogOut, Moon, Sun } from 'lucide-react';
import { api } from '../services/api';
import type { ProficiencyLevel, UserProfile } from '../types';
import {
  COUNTRIES,
  getCountryFlag,
  INTEREST_OPTIONS,
  LANGUAGES,
  PROFICIENCY_LEVELS,
  validateOnboarding,
} from '../utils/languageLogic';
import { Avatar } from './Avatar';

interface ProfileViewProps {
  user: UserProfile;
  vocabCount: number;
  darkMode: boolean;
  storageLabel?: string;
  onToggleDarkMode: () => void;
  onSaveProfile?: (patch: {
    displayName: string;
    country: string;
    countryFlag: string;
    city: string;
    nativeLanguage: string;
    learningLanguage: string;
    proficiency: ProficiencyLevel;
    bio: string;
    interests: string[];
  }) => Promise<UserProfile>;
  onUserUpdated: (user: UserProfile) => void;
  onSignOut: () => void;
}

export function ProfileView({
  user,
  vocabCount,
  darkMode,
  storageLabel,
  onToggleDarkMode,
  onSaveProfile,
  onUserUpdated,
  onSignOut,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [country, setCountry] = useState(user.country);
  const [city, setCity] = useState(user.city ?? '');
  const [nativeLanguage, setNativeLanguage] = useState(user.nativeLanguage);
  const [learningLanguage, setLearningLanguage] = useState(user.learningLanguage);
  const [proficiency, setProficiency] = useState<ProficiencyLevel>(user.proficiency);
  const [bio, setBio] = useState(user.bio);
  const [interests, setInterests] = useState<string[]>(user.interests);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDisplayName(user.displayName);
    setCountry(user.country);
    setCity(user.city ?? '');
    setNativeLanguage(user.nativeLanguage);
    setLearningLanguage(user.learningLanguage);
    setProficiency(user.proficiency);
    setBio(user.bio);
    setInterests(user.interests);
    setErrors({});
    setSavedNotice(false);
  }, [user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : prev.length < 6 ? [...prev, item] : prev,
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(false);
    const validation = validateOnboarding({
      displayName,
      country,
      nativeLanguage,
      learningLanguage,
      bio,
    });
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    setSaving(true);
    try {
      const payload = {
        displayName,
        country,
        countryFlag: getCountryFlag(country),
        city,
        nativeLanguage,
        learningLanguage,
        proficiency,
        bio,
        interests,
      };
      const updated = onSaveProfile
        ? await onSaveProfile(payload)
        : (await api.updateProfile(payload)).user;
      onUserUpdated(updated);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Could not update profile.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header Summary */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-4">
          <Avatar
            name={user.displayName}
            src={user.avatarUrl}
            color={user.avatarColor}
            size="xl"
            isOnline
            showPresence
          />
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {user.displayName}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {user.countryFlag} {user.city ? `${user.city}, ` : ''}
              {user.country} · {user.email}
            </p>
            <p className="mt-1 text-xs font-medium text-indigo-600 dark:text-indigo-400">
              Native {user.nativeLanguage} → Learning {user.learningLanguage} ({user.proficiency})
            </p>
            {storageLabel && (
              <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">{storageLabel}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span>{darkMode ? 'Light' : 'Dark'}</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {/* Progress Metrics */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: 'Daily streak', value: `${user.streakDays} days` },
          { label: 'Corrections given', value: String(user.correctionsGiven) },
          { label: 'Corrections received', value: String(user.correctionsReceived) },
          { label: 'Saved phrases', value: String(vocabCount) },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
            <p className="tabular-nums mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Editable Language Profile */}
      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Edit language profile
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Changes sync immediately to partner discovery and Moments.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="prof-name"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Display Name
            </label>
            <input
              id="prof-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            {errors.displayName && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{errors.displayName}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="prof-city"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              City
            </label>
            <input
              id="prof-city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Seattle"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="prof-country"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Country
            </label>
            <select
              id="prof-country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {COUNTRIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="prof-level"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Proficiency Level
            </label>
            <select
              id="prof-level"
              value={proficiency}
              onChange={(e) => setProficiency(e.target.value as ProficiencyLevel)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {PROFICIENCY_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="prof-native"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Native Language
            </label>
            <select
              id="prof-native"
              value={nativeLanguage}
              onChange={(e) => setNativeLanguage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.name}>
                  {l.flag} {l.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="prof-target"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Learning Language
            </label>
            <select
              id="prof-target"
              value={learningLanguage}
              onChange={(e) => setLearningLanguage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.name}>
                  {l.flag} {l.name}
                </option>
              ))}
            </select>
            {errors.learningLanguage && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{errors.learningLanguage}</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="prof-bio"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Bio
          </label>
          <textarea
            id="prof-bio"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          {errors.bio && <p className="text-xs text-rose-600 dark:text-rose-400">{errors.bio}</p>}
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Interests
          </span>
          <div className="flex flex-wrap gap-2">
            {INTEREST_OPTIONS.map((interest) => {
              const selected = interests.includes(interest);
              return (
                <button
                  key={interest}
                  type="button"
                  onClick={() => toggleInterest(interest)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    selected
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {selected && <Check className="h-3 w-3" />}
                  {interest}
                </button>
              );
            })}
          </div>
        </div>

        {errors.form && (
          <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
            {errors.form}
          </p>
        )}

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {savedNotice ? 'Profile saved!' : ''}
          </span>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save changes
          </button>
        </div>
      </form>
    </div>
  );
}
