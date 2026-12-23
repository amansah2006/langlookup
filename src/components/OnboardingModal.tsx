import { useState } from 'react';
import { ArrowRight, Check, Loader2 } from 'lucide-react';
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

interface OnboardingModalProps {
  user: UserProfile;
  onSaveProfile?: (patch: {
    displayName: string;
    country: string;
    countryFlag: string;
    nativeLanguage: string;
    learningLanguage: string;
    proficiency: ProficiencyLevel;
    bio: string;
    interests: string[];
    onboarded: boolean;
  }) => Promise<UserProfile>;
  onComplete: (updated: UserProfile) => void;
}

export function OnboardingModal({ user, onSaveProfile, onComplete }: OnboardingModalProps) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [country, setCountry] = useState(user.country);
  const [nativeLanguage, setNativeLanguage] = useState(user.nativeLanguage);
  const [learningLanguage, setLearningLanguage] = useState(user.learningLanguage);
  const [proficiency, setProficiency] = useState<ProficiencyLevel>(user.proficiency);
  const [bio, setBio] = useState(user.bio);
  const [interests, setInterests] = useState<string[]>(user.interests);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : prev.length < 6 ? [...prev, item] : prev,
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateOnboarding({
      displayName,
      country,
      nativeLanguage,
      learningLanguage,
      bio,
    });
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    setSubmitting(true);
    try {
      const payload = {
        displayName,
        country,
        countryFlag: getCountryFlag(country),
        nativeLanguage,
        learningLanguage,
        proficiency,
        bio,
        interests,
        onboarded: true,
      };
      const updated = onSaveProfile
        ? await onSaveProfile(payload)
        : (await api.updateProfile(payload)).user;
      onComplete(updated);
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Could not save your profile.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="space-y-1.5">
          <h2
            id="onboarding-title"
            className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
          >
            Set up your language profile
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Tell partners what you speak, what you are practicing, and what you love talking about.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="onboard-name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Display Name
              </label>
              <input
                id="onboard-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              {errors.displayName && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{errors.displayName}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="onboard-country"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Country
              </label>
              <select
                id="onboard-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
                htmlFor="onboard-native"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Native Language
              </label>
              <select
                id="onboard-native"
                value={nativeLanguage}
                onChange={(e) => setNativeLanguage(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
                htmlFor="onboard-target"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Target Learning Language
              </label>
              <select
                id="onboard-target"
                value={learningLanguage}
                onChange={(e) => setLearningLanguage(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.name}>
                    {l.flag} {l.name}
                  </option>
                ))}
              </select>
              {errors.learningLanguage && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {errors.learningLanguage}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Current Proficiency in {learningLanguage}
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PROFICIENCY_LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setProficiency(level)}
                  className={`rounded-xl border px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    proficiency === level
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="onboard-bio"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Short Bio
            </label>
            <textarea
              id="onboard-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share why you're learning and what you'd like to chat about."
              className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Interests (pick up to 6)
            </span>
            <div className="flex flex-wrap gap-2">
              {INTEREST_OPTIONS.map((interest) => {
                const selected = interests.includes(interest);
                return (
                  <button
                    key={interest}
                    type="button"
                    onClick={() => toggleInterest(interest)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      selected
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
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

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Save & Start Learning</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
