import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Check,
  CheckCheck,
  Languages,
  Loader2,
  Mic,
  PenLine,
  Send,
  Square,
  Trash2,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { useSpeech } from '../hooks/useSpeech';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { api } from '../services/api';
import type {
  ChatMessage,
  Conversation,
  GrammarCheckResult,
  UserProfile,
  VocabItem,
} from '../types';
import {
  formatMessageTime,
  formatRelativeTime,
  getLanguageMeta,
  hasDiffChanges,
} from '../utils/languageLogic';
import { Avatar } from './Avatar';
import { DiffView } from './DiffView';

interface ChatViewProps {
  currentUser: UserProfile;
  conversations: Array<Conversation & { partner: UserProfile }>;
  activeConversationId: string | null;
  messages: ChatMessage[];
  vocabItems: VocabItem[];
  typingPartnerIds: Record<string, boolean>;
  partnerError: string | null;
  isCloudMode?: boolean;
  onDismissPartnerError: () => void;
  onRetryPartnerReply: (conversationId: string) => void;
  onSelectConversation: (conversationId: string) => void;
  onSendMessage: (payload: {
    conversationId: string;
    text: string;
    audioDataUrl?: string;
    audioDurationSec?: number;
    language?: string;
  }) => void;
  onSubmitCorrection?: (
    msg: ChatMessage,
    correctedText: string,
    note: string,
  ) => Promise<{ message: ChatMessage; author?: UserProfile }>;
  onMessageUpdated: (msg: ChatMessage) => void;
  onUserUpdated: (user: UserProfile) => void;
  onBookmarkToVocab: (payload: {
    phrase: string;
    translation: string;
    transliteration?: string;
    language: string;
    source: string;
  }) => Promise<void>;
  onGoToConnect: () => void;
}

export function ChatView({
  currentUser,
  conversations,
  activeConversationId,
  messages,
  vocabItems,
  typingPartnerIds,
  partnerError,
  isCloudMode,
  onDismissPartnerError,
  onRetryPartnerReply,
  onSelectConversation,
  onSendMessage,
  onSubmitCorrection,
  onMessageUpdated,
  onUserUpdated,
  onBookmarkToVocab,
  onGoToConnect,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(activeConversationId));
  const [translatingIds, setTranslatingIds] = useState<Record<string, boolean>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [savedMsgIds, setSavedMsgIds] = useState<Record<string, boolean>>({});
  const savedPhrases = useMemo(
    () => new Set(vocabItems.map((v) => v.phrase.trim().toLowerCase())),
    [vocabItems],
  );

  // Grammar check state
  const [checkingGrammar, setCheckingGrammar] = useState(false);
  const [grammarResult, setGrammarResult] = useState<GrammarCheckResult | null>(null);

  // Inline correction composer state
  const [correctingMsg, setCorrectingMsg] = useState<ChatMessage | null>(null);
  const [correctedDraft, setCorrectedDraft] = useState('');
  const [correctionNote, setCorrectionNote] = useState('');
  const [submittingCorrection, setSubmittingCorrection] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const { speakingId, speak } = useSpeech();
  const recorder = useVoiceRecorder();

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? conversations[0] ?? null,
    [conversations, activeConversationId],
  );
  const activePartner = activeConversation?.partner ?? null;
  const isPartnerTyping = activePartner ? Boolean(typingPartnerIds[activePartner.id]) : false;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isPartnerTyping, activeConversation?.id]);

  useEffect(() => {
    if (activeConversationId) {
      setMobileShowThread(true);
    }
  }, [activeConversationId]);

  const handleSelectConv = (id: string) => {
    onSelectConversation(id);
    setMobileShowThread(true);
    setGrammarResult(null);
    setActionError(null);
  };

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !activeConversation) return;
    setActionError(null);
    onSendMessage({
      conversationId: activeConversation.id,
      text: trimmed,
      language: activePartner?.nativeLanguage || currentUser.learningLanguage,
    });
    setDraft('');
    setGrammarResult(null);
  };

  const handleTranslate = async (msg: ChatMessage) => {
    if (translatingIds[msg.id]) return;
    setActionError(null);
    setTranslatingIds((prev) => ({ ...prev, [msg.id]: true }));
    try {
      const targetLang = currentUser.nativeLanguage;
      const result = await api.translate({
        text: msg.text,
        targetLanguage: targetLang,
        sourceLanguage: msg.language,
        messageId: isCloudMode ? undefined : msg.id,
      });
      onMessageUpdated({ ...msg, translation: result });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setTranslatingIds((prev) => ({ ...prev, [msg.id]: false }));
    }
  };

  const handleGrammarCheck = async () => {
    const trimmed = draft.trim();
    if (!trimmed || checkingGrammar) return;
    setActionError(null);
    setCheckingGrammar(true);
    try {
      const result = await api.checkGrammar({
        text: trimmed,
        targetLanguage: activePartner?.nativeLanguage || currentUser.learningLanguage,
        nativeLanguage: currentUser.nativeLanguage,
      });
      setGrammarResult(result);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Grammar check unavailable.');
    } finally {
      setCheckingGrammar(false);
    }
  };

  const openCorrection = (msg: ChatMessage) => {
    setCorrectingMsg(msg);
    setCorrectedDraft(msg.text);
    setCorrectionNote('');
    setActionError(null);
  };

  const submitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctingMsg || !correctedDraft.trim()) return;
    if (!hasDiffChanges(correctingMsg.text, correctedDraft)) {
      setActionError('Edit at least one word to suggest a correction.');
      return;
    }
    setSubmittingCorrection(true);
    try {
      const { message, author } = onSubmitCorrection
        ? await onSubmitCorrection(correctingMsg, correctedDraft.trim(), correctionNote.trim())
        : await api.correctMessage(
            correctingMsg.id,
            correctedDraft.trim(),
            correctionNote.trim(),
          );
      onMessageUpdated(message);
      if (author) onUserUpdated(author);
      setCorrectingMsg(null);
      setCorrectedDraft('');
      setCorrectionNote('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not submit correction.');
    } finally {
      setSubmittingCorrection(false);
    }
  };

  const handleBookmark = async (msg: ChatMessage) => {
    setActionError(null);
    try {
      let translationText = msg.translation?.translation;
      let transliteration = msg.translation?.transliteration;
      if (!translationText) {
        const res = await api.translate({
          text: msg.text,
          targetLanguage: currentUser.nativeLanguage,
          sourceLanguage: msg.language,
          messageId: isCloudMode ? undefined : msg.id,
        });
        translationText = res.translation;
        transliteration = res.transliteration;
        onMessageUpdated({ ...msg, translation: res });
      }
      await onBookmarkToVocab({
        phrase: msg.text,
        translation: translationText,
        transliteration,
        language: msg.language || activePartner?.nativeLanguage || currentUser.learningLanguage,
        source: activePartner ? `Chat with ${activePartner.displayName}` : 'Chat message',
      });
      setSavedMsgIds((prev) => ({ ...prev, [msg.id]: true }));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save phrase.');
    }
  };

  const handleToggleRecord = async () => {
    if (recorder.isRecording) {
      const note = await recorder.stopRecording();
      if (note && activeConversation) {
        onSendMessage({
          conversationId: activeConversation.id,
          text: `Voice note (${note.durationSec}s)`,
          audioDataUrl: note.audioDataUrl,
          audioDurationSec: note.durationSec,
          language: activePartner?.nativeLanguage || currentUser.learningLanguage,
        });
      }
    } else {
      await recorder.startRecording();
    }
  };

  if (conversations.length === 0) {
    return (
      <div className="flex h-[calc(100vh-4rem)] flex-col items-center justify-center px-6 text-center lg:h-screen">
        <div className="max-w-sm space-y-4">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Start your first conversation
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Browse native speakers in Connect and say hi to practice real-time chat with instant
            translations and corrections.
          </p>
          <button
            type="button"
            onClick={onGoToConnect}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
          >
            Browse language partners
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-4rem)] w-full overflow-hidden bg-white lg:h-screen dark:bg-slate-900">
      {/* Left Conversation List */}
      <aside
        aria-label="Conversations"
        className={`w-full shrink-0 flex-col border-r border-slate-200 bg-white md:flex md:w-80 lg:w-84 dark:border-slate-800 dark:bg-slate-900 ${
          mobileShowThread ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Messages
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">{conversations.length}</span> active language exchanges
          </p>
        </div>

        <div className="scrollbar-thin flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {conversations.map((conv) => {
            const active = conv.id === activeConversation?.id;
            const meta = getLanguageMeta(conv.partner.nativeLanguage);
            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => handleSelectConv(conv.id)}
                className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                  active
                    ? 'bg-indigo-50/80 dark:bg-indigo-950/40'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <Avatar
                  name={conv.partner.displayName}
                  src={conv.partner.avatarUrl}
                  color={conv.partner.avatarColor}
                  size="md"
                  isOnline={conv.partner.isOnline}
                  showPresence
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {conv.partner.displayName}
                    </span>
                    <span className="tabular-nums shrink-0 text-[11px] text-slate-400">
                      {formatRelativeTime(conv.lastMessageAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {conv.lastMessageText}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                    {meta.flag} {conv.partner.nativeLanguage} · {conv.partner.country}
                  </p>
                </div>
                {conv.unreadCount > 0 && !active && (
                  <span className="tabular-nums flex h-5 min-w-[20px] items-center justify-center rounded-full bg-indigo-600 px-1.5 text-[11px] font-semibold text-white">
                    {conv.unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Active Chat Window */}
      <section
        aria-label="Active conversation"
        className={`flex min-w-0 flex-1 flex-col bg-slate-50 dark:bg-[#0B0F19] ${
          mobileShowThread ? 'flex' : 'hidden md:flex'
        }`}
      >
        {activePartner && (
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                aria-label="Back to conversations"
                onClick={() => setMobileShowThread(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 md:hidden dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <Avatar
                name={activePartner.displayName}
                src={activePartner.avatarUrl}
                color={activePartner.avatarColor}
                size="sm"
                isOnline={activePartner.isOnline}
                showPresence
              />
              <div className="min-w-0">
                <h2 className="truncate font-display text-base font-bold text-slate-900 dark:text-white">
                  {activePartner.displayName}
                </h2>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {isPartnerTyping
                    ? 'Typing...'
                    : `${activePartner.countryFlag} Native ${activePartner.nativeLanguage} · Learning ${activePartner.learningLanguage}`}
                </p>
              </div>
            </div>
            <span className="hidden text-xs text-slate-500 sm:inline dark:text-slate-400">
              {activePartner.isOnline ? 'Online now' : 'Offline'}
            </span>
          </header>
        )}

        {/* Messages Thread */}
        <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
          {(actionError || partnerError || recorder.error) && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <span>{actionError || partnerError || recorder.error}</span>
              <div className="flex items-center gap-2">
                {partnerError && activeConversation && (
                  <button
                    type="button"
                    onClick={() => onRetryPartnerReply(activeConversation.id)}
                    className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Retry reply
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Dismiss error"
                  onClick={() => {
                    setActionError(null);
                    onDismissPartnerError();
                    recorder.setError(null);
                  }}
                  className="rounded p-1 hover:bg-rose-100 dark:hover:bg-rose-900/40"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {messages.map((msg) => {
            const isMine = msg.senderId === currentUser.id;
            const isTranslating = Boolean(translatingIds[msg.id]);
            const isSpeaking = speakingId === msg.id;
            const isSaved =
              Boolean(savedMsgIds[msg.id]) || savedPhrases.has(msg.text.trim().toLowerCase());
            const speakLang = msg.language || activePartner?.nativeLanguage || 'English';

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`flex max-w-[88%] flex-col space-y-2 sm:max-w-[74%] ${
                    isMine ? 'items-end' : 'items-start'
                  }`}
                >
                  {/* Bubble */}
                  <div
                    className={`w-fit max-w-full rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      isMine
                        ? 'rounded-br-sm bg-indigo-600 text-white'
                        : 'rounded-bl-sm border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {msg.audioDataUrl ? (
                      <div className="space-y-2">
                        <p className="text-xs font-medium opacity-90">
                          Voice note · {msg.audioDurationSec ?? 1}s
                        </p>
                        <audio controls src={msg.audioDataUrl} className="h-8 w-56 max-w-full" />
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    )}

                    {/* Translation directly inside/below bubble */}
                    {msg.translation && (
                      <div
                        className={`mt-2.5 border-t pt-2.5 text-xs ${
                          isMine
                            ? 'border-white/20 text-indigo-50'
                            : 'border-slate-100 text-slate-600 dark:border-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <p className="font-medium">{msg.translation.translation}</p>
                        {msg.translation.transliteration && (
                          <p className="mt-1 font-mono text-[11px] opacity-80">
                            {msg.translation.transliteration}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Inline Grammar Corrections attached to message */}
                  {msg.corrections.length > 0 && (
                    <div className="space-y-2">
                      {msg.corrections.map((corr) => (
                        <div
                          key={corr.id}
                          className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30"
                        >
                          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                            <CheckCheck className="h-3.5 w-3.5" />
                            <span>Correction by {corr.authorName}</span>
                          </div>
                          <DiffView original={corr.originalText} corrected={corr.correctedText} />
                          {corr.note && (
                            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                              {corr.note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Message Controls Row */}
                  <div
                    className={`flex flex-wrap items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 ${
                      isMine ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <span className="tabular-nums mr-1.5">{formatMessageTime(msg.createdAt)}</span>

                    {!msg.audioDataUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleTranslate(msg)}
                          disabled={isTranslating}
                          aria-label="Translate message"
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 transition-colors hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          {isTranslating ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Languages className="h-3 w-3" />
                          )}
                          <span>{msg.translation ? 'Re-translate' : 'Translate'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const ok = speak(msg.id, msg.text, speakLang);
                            if (!ok) {
                              setActionError('Audio pronunciation is not supported in this browser.');
                            }
                          }}
                          aria-label={isSpeaking ? 'Stop pronunciation' : 'Listen to pronunciation'}
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white ${
                            isSpeaking ? 'text-indigo-600 dark:text-indigo-300' : ''
                          }`}
                        >
                          <Volume2 className="h-3 w-3" />
                          <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openCorrection(msg)}
                          aria-label="Correct sentence"
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 transition-colors hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300"
                        >
                          <PenLine className="h-3 w-3" />
                          <span>Correct</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleBookmark(msg)}
                          aria-label={isSaved ? 'Saved to Vocabulary Vault' : 'Save phrase to Vocabulary Vault'}
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white ${
                            isSaved ? 'text-indigo-600 dark:text-indigo-300' : ''
                          }`}
                        >
                          {isSaved ? (
                            <BookmarkCheck className="h-3 w-3" />
                          ) : (
                            <Bookmark className="h-3 w-3" />
                          )}
                          <span>{isSaved ? 'Saved' : 'Save'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {isPartnerTyping && activePartner && (
            <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
              <Avatar
                name={activePartner.displayName}
                src={activePartner.avatarUrl}
                color={activePartner.avatarColor}
                size="xs"
              />
              <div className="rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2 dark:border-slate-800 dark:bg-slate-900">
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.2s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.1s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                </span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* AI Grammar Check Preview Bar */}
        {grammarResult && (
          <div className="border-t border-indigo-200 bg-indigo-50/70 px-4 py-3 sm:px-6 dark:border-indigo-900/60 dark:bg-indigo-950/35">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>
                    {grammarResult.hasChanges ? 'Suggested polish' : 'Sounds completely natural!'}
                  </span>
                </div>
                {grammarResult.hasChanges ? (
                  <DiffView original={grammarResult.original} corrected={grammarResult.corrected} />
                ) : null}
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {grammarResult.explanation}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {grammarResult.hasChanges && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(grammarResult.corrected);
                      setGrammarResult(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Apply
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Close grammar suggestion"
                  onClick={() => setGrammarResult(null)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="shrink-0 border-t border-slate-200 bg-white px-3 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-900"
        >
          {recorder.isRecording ? (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 px-4 py-2.5 dark:bg-rose-950/40">
              <div className="flex items-center gap-2.5 text-sm font-medium text-rose-700 dark:text-rose-300">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
                <span className="tabular-nums">Recording voice note… {recorder.elapsedSec}s</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={recorder.cancelRecording}
                  aria-label="Cancel voice recording"
                  className="rounded-lg p-2 text-slate-600 hover:bg-rose-100 dark:text-slate-300 dark:hover:bg-rose-900/50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleRecord}
                  aria-label="Stop and send voice note"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Send Voice
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleRecord}
                aria-label="Record voice note"
                title="Record voice note"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Mic className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleGrammarCheck}
                disabled={!draft.trim() || checkingGrammar}
                aria-label="Check grammar before sending"
                title="Check grammar before sending"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-indigo-600 transition-colors hover:bg-indigo-50 disabled:opacity-40 dark:border-slate-700 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
              >
                {checkingGrammar ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )}
              </button>

              <input
                type="text"
                aria-label="Write a message"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  activePartner
                    ? `Write in ${activePartner.nativeLanguage} or ${currentUser.nativeLanguage}…`
                    : 'Write a message…'
                }
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-900"
              />

              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="Send message"
                className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          )}
        </form>
      </section>

      {/* Inline Sentence Correction Modal */}
      {correctingMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="correct-modal-title"
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3
                  id="correct-modal-title"
                  className="font-display text-lg font-bold text-slate-900 dark:text-white"
                >
                  Suggest a correction
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Edit the sentence naturally and add an optional tip.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close correction dialog"
                onClick={() => setCorrectingMsg(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={submitCorrection} className="mt-4 space-y-4">
              <div className="space-y-1">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Original message
                </span>
                <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                  {correctingMsg.text}
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="corr-text"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Corrected version
                </label>
                <textarea
                  id="corr-text"
                  rows={2}
                  value={correctedDraft}
                  onChange={(e) => setCorrectedDraft(e.target.value)}
                  className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/25">
                <span className="mb-1 block text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Live diff preview
                </span>
                <DiffView
                  original={correctingMsg.text}
                  corrected={correctedDraft}
                  showLegend
                />
                {!hasDiffChanges(correctingMsg.text, correctedDraft) && (
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Edit at least one word above to highlight your correction.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="corr-note"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Explanation note (optional)
                </label>
                <input
                  id="corr-note"
                  type="text"
                  value={correctionNote}
                  onChange={(e) => setCorrectionNote(e.target.value)}
                  placeholder="Why does this sound more natural?"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCorrectingMsg(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    !correctedDraft.trim() ||
                    !hasDiffChanges(correctingMsg.text, correctedDraft) ||
                    submittingCorrection
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                >
                  {submittingCorrection ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Send correction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
