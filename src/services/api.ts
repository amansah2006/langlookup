import { auth } from '../lib/firebase';
import type {
  ChatMessage,
  Conversation,
  GrammarCheckResult,
  MomentPost,
  ProficiencyLevel,
  RoleplayScenario,
  RoleplayTurn,
  TranslationResult,
  UserProfile,
  VocabItem,
} from '../types';

const STORAGE_USER_KEY = 'langlookup_user_id';

let activeUserId: string | null =
  typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_USER_KEY) : null;

export function setSessionUserId(id: string | null) {
  activeUserId = id;
  if (typeof window !== 'undefined') {
    if (id) window.localStorage.setItem(STORAGE_USER_KEY, id);
    else window.localStorage.removeItem(STORAGE_USER_KEY);
  }
}

export function getSessionUserId(): string | null {
  return activeUserId;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (activeUserId) {
    headers['x-user-id'] = activeUserId;
  }
  const fbUser = auth.currentUser;
  if (fbUser) {
    const idToken = await fbUser.getIdToken().catch(() => null);
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
  }
  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data as T;
}

export const api = {
  // Auth
  demoLogin: () => request<{ user: UserProfile }>('/api/auth/demo', { method: 'POST' }),
  login: (email: string, password: string) =>
    request<{ user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (email: string, password: string, displayName: string) =>
    request<{ user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    }),
  getMe: () => request<{ user: UserProfile }>('/api/auth/me'),

  // Users
  listUsers: () => request<{ users: UserProfile[] }>('/api/users'),
  updateProfile: (patch: {
    displayName?: string;
    country?: string;
    countryFlag?: string;
    city?: string;
    nativeLanguage?: string;
    learningLanguage?: string;
    proficiency?: ProficiencyLevel;
    bio?: string;
    interests?: string[];
    onboarded?: boolean;
  }) =>
    request<{ user: UserProfile }>('/api/users/me', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  // Chats
  listConversations: () =>
    request<{ conversations: Array<Conversation & { partner: UserProfile }> }>('/api/chats'),
  openConversation: (partnerId: string) =>
    request<{ conversation: Conversation & { partner: UserProfile } }>(
      '/api/chats/conversations',
      { method: 'POST', body: JSON.stringify({ partnerId }) },
    ),
  getMessages: (conversationId: string) =>
    request<{ messages: ChatMessage[] }>(`/api/chats/conversations/${conversationId}/messages`),
  sendMessage: (
    conversationId: string,
    payload: {
      id?: string;
      text: string;
      audioDataUrl?: string;
      audioDurationSec?: number;
      language?: string;
      triggerPartnerReply?: boolean;
    },
  ) =>
    request<{ message: ChatMessage }>(`/api/chats/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  requestPartnerReply: (conversationId: string) =>
    request<{ message: ChatMessage }>(`/api/chats/conversations/${conversationId}/partner-reply`, {
      method: 'POST',
    }),
  correctMessage: (messageId: string, correctedText: string, note: string) =>
    request<{ message: ChatMessage; author?: UserProfile }>(`/api/chats/messages/${messageId}/correct`, {
      method: 'POST',
      body: JSON.stringify({ correctedText, note }),
    }),

  // Moments
  listMoments: () => request<{ moments: MomentPost[] }>('/api/moments'),
  createMoment: (payload: {
    language: string;
    category: MomentPost['category'];
    content: string;
    imageUrl?: string;
  }) =>
    request<{ moment: MomentPost }>('/api/moments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleLikeMoment: (momentId: string) =>
    request<{ moment: MomentPost }>(`/api/moments/${momentId}/like`, { method: 'POST' }),
  addMomentComment: (
    momentId: string,
    payload: {
      text: string;
      isCorrection?: boolean;
      originalText?: string;
      correctedText?: string;
      correctionNote?: string;
    },
  ) =>
    request<{ moment: MomentPost; author?: UserProfile }>(`/api/moments/${momentId}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Vocabulary Vault
  listVocab: () => request<{ items: VocabItem[] }>('/api/vocab'),
  addVocab: (payload: {
    phrase: string;
    translation: string;
    transliteration?: string;
    language: string;
    source?: string;
  }) =>
    request<{ item: VocabItem }>('/api/vocab', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleVocabMastered: (vocabId: string) =>
    request<{ item: VocabItem }>(`/api/vocab/${vocabId}`, { method: 'PATCH' }),
  deleteVocab: (vocabId: string) =>
    request<{ ok: boolean }>(`/api/vocab/${vocabId}`, { method: 'DELETE' }),

  // Gemini AI Endpoints
  translate: (payload: {
    text: string;
    targetLanguage: string;
    sourceLanguage?: string;
    messageId?: string;
    momentId?: string;
  }) =>
    request<TranslationResult>('/api/ai/translate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  checkGrammar: (payload: { text: string; targetLanguage: string; nativeLanguage: string }) =>
    request<GrammarCheckResult>('/api/ai/grammar', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  roleplayTurn: (payload: {
    scenario: RoleplayScenario;
    targetLanguage: string;
    nativeLanguage: string;
    history: RoleplayTurn[];
    userMessage?: string;
  }) =>
    request<{
      reply: string;
      translation: string;
      transliteration?: string;
      feedback?: string;
    }>('/api/ai/roleplay', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  aiPartnerReply: (payload: {
    partner: UserProfile;
    user: UserProfile;
    history: ChatMessage[];
    latestUserMessage: string;
  }) =>
    request<{ reply: string }>('/api/ai/partner-reply', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getHealth: () =>
    request<{
      status: string;
      database: string;
      firebaseProjectId: string | null;
      aiConfigured: boolean;
    }>('/api/health'),
};
