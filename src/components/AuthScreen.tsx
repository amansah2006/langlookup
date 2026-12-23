import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, CheckCircle2, Database, Globe2, Loader2, MessageSquareText } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { api } from '../services/api';
import { firestoreService } from '../services/firestoreService';
import type { UserProfile } from '../types';

interface AuthScreenProps {
  onAuthenticated: (
    user: UserProfile,
    options: { needsOnboarding?: boolean; mode: 'firebase' | 'demo' },
  ) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState<'google' | 'demo' | null>(null);

  const handleGoogleSignIn = async () => {
    setServerError(null);
    setLoading('google');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const { user, isNew } = await firestoreService.ensureUserProfile(cred.user);
      onAuthenticated(user, {
        needsOnboarding: isNew || !user.onboarded,
        mode: 'firebase',
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Google sign-in could not be completed.';
      if (message.includes('popup-closed-by-user')) {
        setServerError('Sign-in popup was closed before completing.');
      } else if (message.includes('popup-blocked')) {
        setServerError('Please allow pop-ups in your browser to sign in with Google.');
      } else {
        setServerError(message);
      }
    } finally {
      setLoading(null);
    }
  };

  const handleDemo = async () => {
    setServerError(null);
    setLoading('demo');
    try {
      const { user } = await api.demoLogin();
      onAuthenticated(user, { needsOnboarding: false, mode: 'demo' });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not load demo preview.');
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      <div className="grid min-h-screen w-full grid-cols-1 items-stretch lg:grid-cols-12">
        {/* Left: Editorial showcase */}
        <div className="relative hidden flex-col justify-between overflow-hidden bg-slate-950 p-10 text-white lg:col-span-6 lg:flex xl:p-14">
          <img
            src="/src/assets/images/moment_madrid_plaza_1797937101907.jpg"
            alt="Sunlit plaza in Madrid where language partners meet for afternoon coffee"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-slate-950/40" />

          <div className="relative z-10 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Globe2 className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight whitespace-nowrap">
              LangLookup
            </span>
          </div>

          <div className="relative z-10 max-w-lg space-y-6">
            <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-balance xl:text-5xl">
              Learn languages the way people actually speak them.
            </h1>
            <p className="text-base leading-relaxed text-slate-200/95">
              Trade messages, voice notes, and gentle sentence corrections with native speakers
              across Spanish, Japanese, Hindi, French, Korean, and more.
            </p>

            {/* Concrete example preview */}
            <div className="space-y-3 rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md">
              <div className="flex items-center justify-between text-xs text-slate-200">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Inline correction from Mateo · Spain
                </span>
                <span className="text-slate-300">Spanish</span>
              </div>
              <p className="text-sm leading-relaxed text-white">
                Ayer{' '}
                <span className="rounded bg-rose-500/25 px-1 text-rose-200 line-through">
                  yo fui y traté ordenar
                </span>{' '}
                <span className="rounded bg-emerald-500/25 px-1 font-semibold text-emerald-200">
                  fui e intenté pedir
                </span>{' '}
                en español.
              </p>
              <p className="flex items-center gap-1.5 text-xs text-slate-200/90">
                <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                Drop “yo” naturally, switch “y” to “e” before “i”, and use “pedir” for orders.
              </p>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-6 text-xs text-slate-300">
            <span>10 active languages</span>
            <span aria-hidden="true">·</span>
            <span>Real-time chat & voice notes</span>
            <span aria-hidden="true">·</span>
            <span>Cloud-synced vocabulary vault</span>
          </div>
        </div>

        {/* Right: Auth options */}
        <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:col-span-6 lg:px-16 xl:px-20">
          <div className="mx-auto w-full max-w-md space-y-8">
            <div className="flex items-center gap-2.5 lg:hidden">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
                <Globe2 className="h-5 w-5" />
              </div>
              <span className="font-display text-xl font-bold tracking-tight">LangLookup</span>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Welcome to LangLookup
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Sign in with Google to save your chats, corrections, Moments, and flashcards in
                Cloud Firestore across sessions and devices.
              </p>
            </div>

            <div className="space-y-3">
              {/* Primary: Google Sign-In via Firebase Auth */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading !== null}
                className="flex w-full items-center justify-center gap-3 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
              >
                {loading === 'google' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                    />
                  </svg>
                )}
                <span>Continue with Google</span>
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                <span className="mx-4 shrink-0 text-xs text-slate-500 dark:text-slate-400">
                  or explore instantly
                </span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
              </div>

              {/* Secondary: Demo preview backed by local Express API */}
              <button
                type="button"
                onClick={handleDemo}
                disabled={loading !== null}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
              >
                {loading === 'demo' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>Try Demo Preview</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {serverError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
              >
                {serverError}
              </div>
            )}

            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              <Database className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <p>
                Google sign-in stores your private account, conversations, corrections, Moments,
                and Vocabulary Vault securely in Cloud Firestore. Demo Preview uses sample data on
                the backend server.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
