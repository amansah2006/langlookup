import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Coffee,
  Compass,
  HeartPulse,
  Loader2,
  Plus,
  RotateCw,
  Send,
  ShoppingBag,
  Trash2,
  Utensils,
  Volume2,
  X,
} from 'lucide-react';
import { useSpeech } from '../hooks/useSpeech';
import { api } from '../services/api';
import type { RoleplayScenario, RoleplayTurn, UserProfile, VocabItem } from '../types';
import { getLanguageMeta, LANGUAGES, ROLEPLAY_SCENARIOS } from '../utils/languageLogic';

interface LearnViewProps {
  currentUser: UserProfile;
  vocabItems: VocabItem[];
  onCreateVocab?: (payload: {
    phrase: string;
    translation: string;
    transliteration?: string;
    language: string;
    source?: string;
  }) => Promise<VocabItem>;
  onToggleMastered?: (item: VocabItem) => Promise<VocabItem>;
  onDeleteVocab?: (id: string) => Promise<void>;
  onVocabAdded: (item: VocabItem) => void;
  onVocabUpdated: (item: VocabItem) => void;
  onVocabDeleted: (id: string) => void;
}

const SCENARIO_ICONS = {
  coffee: Coffee,
  briefcase: Briefcase,
  compass: Compass,
  heart: HeartPulse,
  shopping: ShoppingBag,
  utensils: Utensils,
};

export function LearnView({
  currentUser,
  vocabItems,
  onCreateVocab,
  onToggleMastered,
  onDeleteVocab,
  onVocabAdded,
  onVocabUpdated,
  onVocabDeleted,
}: LearnViewProps) {
  const [section, setSection] = useState<'vault' | 'roleplay'>('vault');
  const [vocabFilter, setVocabFilter] = useState<'all' | 'learning' | 'mastered'>('all');
  const [reviewMode, setReviewMode] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Add phrase form
  const [showAddForm, setShowAddForm] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [translation, setTranslation] = useState('');
  const [transliteration, setTransliteration] = useState('');
  const [phraseLang, setPhraseLang] = useState(currentUser.learningLanguage);
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Roleplay state
  const [activeScenario, setActiveScenario] = useState<RoleplayScenario | null>(null);
  const [roleplayLang, setRoleplayLang] = useState(currentUser.learningLanguage);
  const [turns, setTurns] = useState<RoleplayTurn[]>([]);
  const [roleplayInput, setRoleplayInput] = useState('');
  const [roleplayLoading, setRoleplayLoading] = useState(false);

  const { speakingId, speak } = useSpeech();

  const handleSpeak = (id: string, text: string, lang: string) => {
    const ok = speak(id, text, lang);
    if (!ok) {
      setError('Audio pronunciation is not supported in this browser.');
    }
  };

  const filteredVocab = useMemo(() => {
    if (vocabFilter === 'learning') return vocabItems.filter((v) => !v.mastered);
    if (vocabFilter === 'mastered') return vocabItems.filter((v) => v.mastered);
    return vocabItems;
  }, [vocabItems, vocabFilter]);

  const activeCard =
    filteredVocab.length > 0 ? filteredVocab[cardIndex % filteredVocab.length] : null;
  const masteredCount = vocabItems.filter((v) => v.mastered).length;

  const handleAddPhrase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phrase.trim() || !translation.trim()) {
      setFormError('Please enter both the phrase and its translation.');
      return;
    }
    setAdding(true);
    setFormError(null);
    setError(null);
    try {
      const payload = {
        phrase: phrase.trim(),
        translation: translation.trim(),
        transliteration: transliteration.trim() || undefined,
        language: phraseLang,
        source: 'Added manually',
      };
      const item = onCreateVocab
        ? await onCreateVocab(payload)
        : (await api.addVocab(payload)).item;
      onVocabAdded(item);
      setPhrase('');
      setTranslation('');
      setTransliteration('');
      setShowAddForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save phrase.');
    } finally {
      setAdding(false);
    }
  };

  const handleToggleMastered = async (id: string) => {
    setError(null);
    try {
      const target = vocabItems.find((v) => v.id === id);
      const item =
        onToggleMastered && target
          ? await onToggleMastered(target)
          : (await api.toggleVocabMastered(id)).item;
      onVocabUpdated(item);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update phrase.');
    }
  };

  const handleDeleteVocab = async (id: string) => {
    setError(null);
    try {
      if (onDeleteVocab) await onDeleteVocab(id);
      else await api.deleteVocab(id);
      onVocabDeleted(id);
      setFlipped(false);
      setCardIndex((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete phrase.');
    }
  };

  const startScenario = async (scenario: RoleplayScenario) => {
    setActiveScenario(scenario);
    setTurns([]);
    setRoleplayInput('');
    setError(null);
    setRoleplayLoading(true);
    try {
      const res = await api.roleplayTurn({
        scenario,
        targetLanguage: roleplayLang,
        nativeLanguage: currentUser.nativeLanguage,
        history: [],
      });
      setTurns([
        {
          id: `rp-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          translation: res.translation,
          transliteration: res.transliteration,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start roleplay scenario.');
    } finally {
      setRoleplayLoading(false);
    }
  };

  const sendRoleplayMessage = async (textToSend?: string) => {
    const content = (textToSend ?? roleplayInput).trim();
    if (!content || !activeScenario || roleplayLoading) return;

    const userTurn: RoleplayTurn = {
      id: `rp-u-${Date.now()}`,
      role: 'user',
      text: content,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...turns, userTurn];
    setTurns(nextHistory);
    setRoleplayInput('');
    setRoleplayLoading(true);
    setError(null);

    try {
      const res = await api.roleplayTurn({
        scenario: activeScenario,
        targetLanguage: roleplayLang,
        nativeLanguage: currentUser.nativeLanguage,
        history: turns,
        userMessage: content,
      });
      setTurns([
        ...nextHistory,
        {
          id: `rp-a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          translation: res.translation,
          transliteration: res.transliteration,
          feedback: res.feedback,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Roleplay reply failed.');
    } finally {
      setRoleplayLoading(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header & Main Section Tabs */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Learn Hub
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            <span className="tabular-nums font-medium text-slate-900 dark:text-slate-200">
              {masteredCount}/{vocabItems.length}
            </span>{' '}
            phrases mastered · Practice real conversations with guided roleplay
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Learn hub sections"
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={section === 'vault'}
            onClick={() => setSection('vault')}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap ${
              section === 'vault'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Vocabulary Vault
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'roleplay'}
            onClick={() => setSection('roleplay')}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap ${
              section === 'roleplay'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            AI Roleplay
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="rounded p-1 hover:bg-rose-100 dark:hover:bg-rose-900/40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ---------------- VOCABULARY VAULT ---------------- */}
      {section === 'vault' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {(['all', 'learning', 'mastered'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    setVocabFilter(f);
                    setCardIndex(0);
                    setFlipped(false);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    vocabFilter === f
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={filteredVocab.length === 0}
                onClick={() => {
                  setReviewMode((prev) => !prev);
                  setCardIndex(0);
                  setFlipped(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 disabled:opacity-40 dark:border-indigo-900/70 dark:bg-indigo-950/60 dark:text-indigo-200"
              >
                <RotateCw className="h-3.5 w-3.5" />
                {reviewMode ? 'Back to List' : 'Flashcard Review'}
              </button>

              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Phrase
              </button>
            </div>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddPhrase}
              className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-12 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="sm:col-span-4">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Phrase
                </label>
                <input
                  type="text"
                  value={phrase}
                  onChange={(e) => setPhrase(e.target.value)}
                  placeholder="e.g. ¿Qué me recomiendas?"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Translation
                </label>
                <input
                  type="text"
                  value={translation}
                  onChange={(e) => setTranslation(e.target.value)}
                  placeholder="What do you recommend?"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Language
                </label>
                <select
                  value={phraseLang}
                  onChange={(e) => setPhraseLang(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.name}>
                      {l.flag} {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end sm:col-span-2">
                <button
                  type="submit"
                  disabled={adding}
                  className="w-full rounded-xl bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {adding ? 'Saving…' : 'Save'}
                </button>
              </div>
              <div className="sm:col-span-12 space-y-1.5">
                <input
                  type="text"
                  value={transliteration}
                  onChange={(e) => setTransliteration(e.target.value)}
                  placeholder="Optional pronunciation guide (e.g. romaji, pinyin)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                {formError && (
                  <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                    {formError}
                  </p>
                )}
              </div>
            </form>
          )}

          {filteredVocab.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
              <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                No saved phrases yet
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Bookmark messages from any chat or add a phrase above to build your deck.
              </p>
            </div>
          ) : reviewMode && activeCard ? (
            /* 3D Flashcard Flip Review Mode */
            <div className="mx-auto max-w-xl space-y-5 pt-2">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="tabular-nums">
                  Card {(cardIndex % filteredVocab.length) + 1} of {filteredVocab.length}
                </span>
                <span>{activeCard.mastered ? 'Mastered' : 'Still learning'}</span>
              </div>

              <div className="perspective-1000 h-64 w-full">
                <button
                  type="button"
                  onClick={() => setFlipped((prev) => !prev)}
                  aria-label="Flip flashcard"
                  className={`transform-style-3d relative h-full w-full rounded-2xl border border-slate-200 bg-white text-center shadow-sm transition-transform duration-500 dark:border-slate-800 dark:bg-slate-900 ${
                    flipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* Front */}
                  <div className="backface-hidden absolute inset-0 flex flex-col items-center justify-center p-8">
                    <span className="mb-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                      {getLanguageMeta(activeCard.language).flag} {activeCard.language} · Tap to
                      reveal meaning
                    </span>
                    <p className="font-display text-2xl font-bold text-slate-900 sm:text-3xl dark:text-white">
                      {activeCard.phrase}
                    </p>
                    {activeCard.transliteration && (
                      <p className="mt-2 font-mono text-sm text-slate-500 dark:text-slate-400">
                        {activeCard.transliteration}
                      </p>
                    )}
                  </div>

                  {/* Back */}
                  <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-indigo-50 p-8 dark:bg-indigo-950/60">
                    <span className="mb-3 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                      Meaning
                    </span>
                    <p className="font-display text-xl font-bold text-slate-900 sm:text-2xl dark:text-white">
                      {activeCard.translation}
                    </p>
                    {activeCard.source && (
                      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                        {activeCard.source}
                      </p>
                    )}
                  </div>
                </button>
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    setCardIndex((i) => (i - 1 + filteredVocab.length) % filteredVocab.length);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Prev
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSpeak(activeCard.id, activeCard.phrase, activeCard.language)}
                    aria-label="Listen to phrase"
                    className={`rounded-xl border border-slate-200 bg-white p-2.5 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 ${
                      speakingId === activeCard.id
                        ? 'text-indigo-600 dark:text-indigo-300'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleMastered(activeCard.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                      activeCard.mastered
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {activeCard.mastered ? 'Mastered' : 'Mark mastered'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    setCardIndex((i) => (i + 1) % filteredVocab.length);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Next
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            /* List Grid */
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredVocab.map((item) => {
                const meta = getLanguageMeta(item.language);
                const isSpeaking = speakingId === item.id;
                return (
                  <article
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {meta.flag} {item.language}
                          {item.source ? ` · ${item.source}` : ''}
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            item.mastered
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {item.mastered ? 'Mastered' : 'Learning'}
                        </span>
                      </div>
                      <p className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                        {item.phrase}
                      </p>
                      {item.transliteration && (
                        <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          {item.transliteration}
                        </p>
                      )}
                      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                        {item.translation}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => handleSpeak(item.id, item.phrase, item.language)}
                        className={`inline-flex items-center gap-1 text-xs font-medium ${
                          isSpeaking
                            ? 'text-indigo-600 dark:text-indigo-300'
                            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        {isSpeaking ? 'Stop' : 'Listen'}
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleMastered(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {item.mastered ? 'Unmark' : 'Master'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete phrase "${item.phrase}"`}
                          onClick={() => handleDeleteVocab(item.id)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ---------------- AI ROLEPLAY ---------------- */}
      {section === 'roleplay' && (
        <div className="space-y-5">
          {!activeScenario ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Choose a scenario to practice
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Each turn includes a live translation and quick coaching tip.
                  </p>
                </div>
                <select
                  aria-label="Roleplay practice language"
                  value={roleplayLang}
                  onChange={(e) => setRoleplayLang(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.name}>
                      {l.flag} Practice {l.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {ROLEPLAY_SCENARIOS.map((scenario) => {
                  const Icon = SCENARIO_ICONS[scenario.iconKey];
                  return (
                    <button
                      key={scenario.id}
                      type="button"
                      onClick={() => startScenario(scenario)}
                      className="flex flex-col items-start justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-50/30 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/20"
                    >
                      <div className="space-y-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                            {scenario.title}
                          </h3>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {scenario.difficulty} · {roleplayLang}
                          </p>
                          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                            {scenario.description}
                          </p>
                        </div>
                      </div>
                      <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        Start practice
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            /* Active Roleplay Conversation */
            <div className="flex h-[600px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveScenario(null)}
                    aria-label="Back to scenarios"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {activeScenario.title}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {getLanguageMeta(roleplayLang).flag} {roleplayLang} ·{' '}
                      {activeScenario.difficulty}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startScenario(activeScenario)}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                >
                  Restart
                </button>
              </div>

              <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto bg-slate-50 p-5 dark:bg-[#0B0F19]">
                {turns.map((turn) => (
                  <div
                    key={turn.id}
                    className={`flex flex-col ${
                      turn.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[85%] space-y-2 rounded-2xl px-4 py-3 text-sm ${
                        turn.role === 'user'
                          ? 'rounded-br-sm bg-indigo-600 text-white'
                          : 'rounded-bl-sm border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
                      }`}
                    >
                      <p>{turn.text}</p>
                      {turn.translation && (
                        <div className="border-t border-slate-100 pt-2 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                          <p>{turn.translation}</p>
                          {turn.transliteration && (
                            <p className="mt-0.5 font-mono text-[11px] opacity-80">
                              {turn.transliteration}
                            </p>
                          )}
                        </div>
                      )}
                      {turn.role === 'assistant' && (
                        <button
                          type="button"
                          onClick={() => handleSpeak(turn.id, turn.text, roleplayLang)}
                          className={`inline-flex items-center gap-1 text-[11px] font-medium hover:text-indigo-600 ${
                            speakingId === turn.id
                              ? 'text-indigo-600 dark:text-indigo-300'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <Volume2 className="h-3 w-3" />
                          {speakingId === turn.id ? 'Stop' : 'Listen'}
                        </button>
                      )}
                    </div>
                    {turn.feedback && (
                      <p className="mt-1.5 max-w-[85%] rounded-lg bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                        Coach tip: {turn.feedback}
                      </p>
                    )}
                  </div>
                ))}

                {roleplayLoading && (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Thinking…
                  </div>
                )}
              </div>

              {/* Starter chips + input */}
              <div className="space-y-2.5 border-t border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                {turns.length <= 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {activeScenario.suggestedStarters.map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => sendRoleplayMessage(starter)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 transition-colors hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendRoleplayMessage();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={roleplayInput}
                    onChange={(e) => setRoleplayInput(e.target.value)}
                    placeholder={`Reply in ${roleplayLang} (or ask for help in ${currentUser.nativeLanguage})…`}
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={!roleplayInput.trim() || roleplayLoading}
                    aria-label="Send roleplay reply"
                    className="flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
