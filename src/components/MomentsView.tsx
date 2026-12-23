import { useMemo, useRef, useState } from 'react';
import {
  CheckCheck,
  Heart,
  ImagePlus,
  Languages,
  Loader2,
  MessageSquare,
  PenLine,
  Send,
  Volume2,
  X,
} from 'lucide-react';
import { useSpeech } from '../hooks/useSpeech';
import { api } from '../services/api';
import type { MomentPost, UserProfile } from '../types';
import {
  filterMoments,
  formatRelativeTime,
  getLanguageMeta,
  hasDiffChanges,
  LANGUAGES,
} from '../utils/languageLogic';
import { Avatar } from './Avatar';
import { DiffView } from './DiffView';

interface MomentsViewProps {
  currentUser: UserProfile;
  moments: MomentPost[];
  isCloudMode?: boolean;
  onCreateMoment?: (payload: {
    language: string;
    category: MomentPost['category'];
    content: string;
    imageUrl?: string;
  }) => Promise<MomentPost>;
  onToggleLike?: (post: MomentPost) => Promise<MomentPost>;
  onAddComment?: (
    post: MomentPost,
    payload: {
      text: string;
      isCorrection?: boolean;
      originalText?: string;
      correctedText?: string;
      correctionNote?: string;
    },
  ) => Promise<{ moment: MomentPost; author?: UserProfile }>;
  onMomentCreated: (moment: MomentPost) => void;
  onMomentUpdated: (moment: MomentPost) => void;
  onUserUpdated: (user: UserProfile) => void;
}

const CATEGORIES: MomentPost['category'][] = ['Practice', 'Question', 'Culture', 'Daily Life'];

export function MomentsView({
  currentUser,
  moments,
  isCloudMode,
  onCreateMoment,
  onToggleLike,
  onAddComment,
  onMomentCreated,
  onMomentUpdated,
  onUserUpdated,
}: MomentsViewProps) {
  const [tab, setTab] = useState<'for_you' | 'target' | 'all'>('for_you');
  const [content, setContent] = useState('');
  const [language, setLanguage] = useState(currentUser.learningLanguage);
  const [category, setCategory] = useState<MomentPost['category']>('Practice');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  const [translatingIds, setTranslatingIds] = useState<Record<string, boolean>>({});
  const [commentVisibility, setCommentVisibility] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [correctingPostId, setCorrectingPostId] = useState<string | null>(null);
  const [correctedText, setCorrectedText] = useState('');
  const [correctionNote, setCorrectionNote] = useState('');
  const [submittingCommentId, setSubmittingCommentId] = useState<string | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { speakingId, speak } = useSpeech();

  const visibleMoments = useMemo(
    () => filterMoments(moments, tab, currentUser),
    [moments, tab, currentUser],
  );

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setPostError('Please pick an image smaller than 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
        setPostError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      setPostError('Write a sentence, question, or update before posting.');
      return;
    }
    setPostError(null);
    setPosting(true);
    try {
      const payload = {
        language,
        category,
        content: content.trim(),
        imageUrl: isCloudMode ? undefined : (imageUrl ?? undefined),
      };
      const moment = onCreateMoment
        ? await onCreateMoment(payload)
        : (await api.createMoment(payload)).moment;
      onMomentCreated(moment);
      setContent('');
      setImageUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'Could not publish post.');
    } finally {
      setPosting(false);
    }
  };

  const handleLike = async (momentId: string) => {
    setFeedError(null);
    try {
      const target = moments.find((m) => m.id === momentId);
      const moment =
        onToggleLike && target
          ? await onToggleLike(target)
          : (await api.toggleLikeMoment(momentId)).moment;
      onMomentUpdated(moment);
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Could not update like.');
    }
  };

  const handleTranslate = async (post: MomentPost) => {
    if (translatingIds[post.id]) return;
    setFeedError(null);
    setTranslatingIds((prev) => ({ ...prev, [post.id]: true }));
    try {
      const result = await api.translate({
        text: post.content,
        targetLanguage: currentUser.nativeLanguage,
        sourceLanguage: post.language,
        momentId: isCloudMode ? undefined : post.id,
      });
      onMomentUpdated({ ...post, translation: result });
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setTranslatingIds((prev) => ({ ...prev, [post.id]: false }));
    }
  };

  const handleAddComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    const text = (commentDrafts[postId] ?? '').trim();
    if (!text) return;
    setSubmittingCommentId(postId);
    setFeedError(null);
    try {
      const target = moments.find((m) => m.id === postId);
      const { moment } =
        onAddComment && target
          ? await onAddComment(target, { text })
          : await api.addMomentComment(postId, { text });
      onMomentUpdated(moment);
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Could not post comment.');
    } finally {
      setSubmittingCommentId(null);
    }
  };

  const openCorrection = (post: MomentPost) => {
    setCorrectingPostId(post.id);
    setCorrectedText(post.content);
    setCorrectionNote('');
    setCommentVisibility((prev) => ({ ...prev, [post.id]: true }));
  };

  const handleSubmitCorrection = async (post: MomentPost, e: React.FormEvent) => {
    e.preventDefault();
    if (!correctedText.trim()) return;
    if (!hasDiffChanges(post.content, correctedText)) {
      setFeedError('Edit at least one word in the post before submitting a correction.');
      return;
    }
    setSubmittingCommentId(post.id);
    setFeedError(null);
    try {
      const payload = {
        text: '',
        isCorrection: true,
        originalText: post.content,
        correctedText: correctedText.trim(),
        correctionNote: correctionNote.trim(),
      };
      const { moment, author } = onAddComment
        ? await onAddComment(post, payload)
        : await api.addMomentComment(post.id, payload);
      onMomentUpdated(moment);
      if (author) onUserUpdated(author);
      setCorrectingPostId(null);
      setCorrectedText('');
      setCorrectionNote('');
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Could not submit correction.');
    } finally {
      setSubmittingCommentId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
      {/* Header + Tabs */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Moments
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Practice writing, ask cultural questions, and leave helpful corrections.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Moments feed filter"
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
        >
          {[
            { id: 'for_you' as const, label: 'For You' },
            { id: 'target' as const, label: currentUser.learningLanguage },
            { id: 'all' as const, label: 'All' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Composer */}
      <form
        onSubmit={handlePublish}
        className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start gap-3">
          <Avatar
            name={currentUser.displayName}
            src={currentUser.avatarUrl}
            color={currentUser.avatarColor}
            size="md"
          />
          <div className="min-w-0 flex-1 space-y-3">
            <textarea
              aria-label="Share a language learning moment"
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={`Write a quick update in ${language} and let native speakers help polish it…`}
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-900"
            />

            {imageUrl && (
              <div className="relative inline-block overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                <img
                  src={imageUrl}
                  alt="Attached moment preview"
                  className="max-h-48 w-auto object-cover"
                />
                <button
                  type="button"
                  aria-label="Remove attached photo"
                  onClick={() => setImageUrl(null)}
                  className="absolute right-2 top-2 rounded-full bg-slate-900/75 p-1 text-white hover:bg-slate-900"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {postError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {postError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Post language tag"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.name}>
                      {l.flag} {l.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Post category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MomentPost['category'])}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                {!isCloudMode && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Photo
                    </button>
                  </>
                )}
              </div>

              <button
                type="submit"
                disabled={posting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
              >
                {posting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Post Moment
              </button>
            </div>
          </div>
        </div>
      </form>

      {feedError && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <span>{feedError}</span>
          <button
            type="button"
            onClick={() => setFeedError(null)}
            aria-label="Dismiss error"
            className="rounded p-1 hover:bg-rose-100 dark:hover:bg-rose-900/40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Feed */}
      {visibleMoments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
            No moments in this filter yet
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Be the first to share a note or switch to “All” to see every language.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleMoments.map((post) => {
            const langMeta = getLanguageMeta(post.language);
            const liked = post.likedBy.includes(currentUser.id);
            const showComments =
              commentVisibility[post.id] !== undefined
                ? commentVisibility[post.id]
                : post.comments.length > 0;
            const isTranslating = Boolean(translatingIds[post.id]);
            const isSpeaking = speakingId === post.id;

            return (
              <article
                key={post.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                {/* Author Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar
                      name={post.authorName}
                      src={post.authorAvatarUrl}
                      color={post.authorAvatarColor}
                      size="md"
                      flag={post.authorFlag}
                    />
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
                        {post.authorName}
                      </h2>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {langMeta.flag} {post.language} · {post.category} ·{' '}
                        <span className="tabular-nums">{formatRelativeTime(post.createdAt)}</span>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Body */}
                <p className="mt-3.5 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800 dark:text-slate-100">
                  {post.content}
                </p>

                {/* Translation box */}
                {post.translation && (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm dark:border-slate-800 dark:bg-slate-800/60">
                    <p className="text-slate-700 dark:text-slate-200">
                      {post.translation.translation}
                    </p>
                    {post.translation.transliteration && (
                      <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {post.translation.transliteration}
                      </p>
                    )}
                  </div>
                )}

                {/* Image */}
                {post.imageUrl && (
                  <div className="mt-3.5 overflow-hidden rounded-xl border border-slate-200/70 dark:border-slate-800">
                    <img
                      src={post.imageUrl}
                      alt={`Photo shared by ${post.authorName}`}
                      referrerPolicy="no-referrer"
                      className="aspect-[4/3] w-full object-cover"
                    />
                  </div>
                )}

                {/* Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-1 border-t border-slate-100 pt-3 text-xs font-medium text-slate-600 dark:border-slate-800 dark:text-slate-400">
                  <button
                    type="button"
                    onClick={() => handleLike(post.id)}
                    aria-pressed={liked}
                    aria-label={liked ? 'Unlike post' : 'Like post'}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 ${
                      liked ? 'text-rose-600 dark:text-rose-400' : ''
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} />
                    <span className="tabular-nums">{post.likedBy.length}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setCommentVisibility((prev) => ({
                        ...prev,
                        [post.id]: !showComments,
                      }))
                    }
                    aria-expanded={showComments}
                    aria-label="Toggle comments"
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span className="tabular-nums">{post.comments.length}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTranslate(post)}
                    disabled={isTranslating}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
                  >
                    {isTranslating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Languages className="h-4 w-4" />
                    )}
                    <span>Translate</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const ok = speak(post.id, post.content, post.language);
                      if (!ok) {
                        setFeedError('Audio pronunciation is not supported in this browser.');
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 ${
                      isSpeaking ? 'text-indigo-600 dark:text-indigo-300' : ''
                    }`}
                  >
                    <Volume2 className="h-4 w-4" />
                    <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openCorrection(post)}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-emerald-700 transition-colors hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
                  >
                    <PenLine className="h-4 w-4" />
                    <span>Correct Post</span>
                  </button>
                </div>

                {/* Inline Correct Post Form */}
                {correctingPostId === post.id && (
                  <form
                    onSubmit={(e) => handleSubmitCorrection(post, e)}
                    className="mt-3 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                        Suggest a grammar correction
                      </span>
                      <button
                        type="button"
                        onClick={() => setCorrectingPostId(null)}
                        aria-label="Cancel correction"
                        className="rounded p-1 text-slate-500 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={correctedText}
                      onChange={(e) => setCorrectedText(e.target.value)}
                      className="w-full resize-none rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-emerald-800 dark:bg-slate-900 dark:text-white"
                    />
                    <div className="rounded-lg bg-white/80 p-2.5 dark:bg-slate-900/60">
                      <DiffView original={post.content} corrected={correctedText} showLegend />
                      {!hasDiffChanges(post.content, correctedText) && (
                        <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Edit at least one word above to highlight changes.
                        </p>
                      )}
                    </div>
                    <input
                      type="text"
                      value={correctionNote}
                      onChange={(e) => setCorrectionNote(e.target.value)}
                      placeholder="Optional note explaining the improvement..."
                      className="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-emerald-800 dark:bg-slate-900 dark:text-white"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={
                          submittingCommentId === post.id ||
                          !correctedText.trim() ||
                          !hasDiffChanges(post.content, correctedText)
                        }
                        className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Post correction
                      </button>
                    </div>
                  </form>
                )}

                {/* Comments & Corrections */}
                {showComments && (
                  <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                    {post.comments.map((comment) => (
                      <div key={comment.id} className="text-sm">
                        {comment.isCorrection && comment.originalText && comment.correctedText ? (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                            <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                              <CheckCheck className="h-3.5 w-3.5" />
                              <span>
                                {comment.authorFlag} {comment.authorName} · Correction
                              </span>
                            </p>
                            <DiffView
                              original={comment.originalText}
                              corrected={comment.correctedText}
                            />
                            {comment.correctionNote && (
                              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                                {comment.correctionNote}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/60">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white">
                              {comment.authorFlag} {comment.authorName}
                            </span>
                            <span className="ml-2 text-xs text-slate-400">
                              {formatRelativeTime(comment.createdAt)}
                            </span>
                            <p className="mt-0.5 text-sm text-slate-700 dark:text-slate-200">
                              {comment.text}
                            </p>
                          </div>
                        )}
                      </div>
                    ))}

                    <form
                      onSubmit={(e) => handleAddComment(post.id, e)}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        aria-label={`Add a comment on ${post.authorName}'s post`}
                        value={commentDrafts[post.id] ?? ''}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        placeholder="Write a reply…"
                        className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={
                          submittingCommentId === post.id || !(commentDrafts[post.id] ?? '').trim()
                        }
                        aria-label="Send comment"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition-colors hover:bg-indigo-700 disabled:opacity-40"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
