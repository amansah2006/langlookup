import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ChatMessage,
  Conversation,
  MomentComment,
  MomentPost,
  ProficiencyLevel,
  SentenceCorrection,
  TranslationResult,
  UserProfile,
  VocabItem,
} from '../src/types/index.js';
import {
  DEMO_USER_ID,
  SEED_CONVERSATIONS,
  SEED_MESSAGES,
  SEED_MOMENTS,
  SEED_USERS,
  SEED_VOCAB,
} from './seedData.js';

interface StoredAccount {
  id: string;
  email: string;
  passwordHash: string;
}

interface DatabaseState {
  accounts: StoredAccount[];
  users: UserProfile[];
  conversations: Conversation[];
  messages: ChatMessage[];
  moments: MomentPost[];
  vocab: VocabItem[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');

const AVATAR_PALETTE = [
  '#4F46E5',
  '#0284C7',
  '#0D9488',
  '#7C3AED',
  '#D97706',
  '#E11D48',
  '#059669',
];

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function createInitialState(): DatabaseState {
  return {
    accounts: [
      {
        id: DEMO_USER_ID,
        email: 'demo@langlookup.app',
        passwordHash: hashPassword('demo1234'),
      },
    ],
    users: structuredClone(SEED_USERS),
    conversations: structuredClone(SEED_CONVERSATIONS),
    messages: structuredClone(SEED_MESSAGES),
    moments: structuredClone(SEED_MOMENTS),
    vocab: structuredClone(SEED_VOCAB),
  };
}

class AppStore {
  private state: DatabaseState;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.state = this.load();
  }

  private load(): DatabaseState {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fall back cleanly to seed state if file is unreadable
    }
    const fresh = createInitialState();
    this.persistSync(fresh);
    return fresh;
  }

  private persistSync(snapshot: DatabaseState) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(DATA_FILE, JSON.stringify(snapshot, null, 2), 'utf-8');
    } catch {
      // Ignore write failures in read-only environments
    }
  }

  private scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.persistSync(this.state);
      this.saveTimer = null;
    }, 150);
  }

  public getDemoUser(): UserProfile {
    return this.state.users.find((u) => u.id === DEMO_USER_ID) ?? this.state.users[0];
  }

  public getUserById(id: string): UserProfile | undefined {
    return this.state.users.find((u) => u.id === id);
  }

  public listUsers(): UserProfile[] {
    return this.state.users;
  }

  public register(email: string, password: string, displayName: string): UserProfile {
    const normalized = email.trim().toLowerCase();
    const existing = this.state.accounts.find((a) => a.email === normalized);
    if (existing) {
      throw new Error('An account with that email already exists.');
    }
    const id = `user-${crypto.randomUUID().slice(0, 8)}`;
    this.state.accounts.push({
      id,
      email: normalized,
      passwordHash: hashPassword(password),
    });
    const newUser: UserProfile = {
      id,
      email: normalized,
      displayName: displayName.trim(),
      country: 'United States',
      countryFlag: '🇺🇸',
      nativeLanguage: 'English',
      learningLanguage: 'Spanish',
      proficiency: 'Beginner',
      bio: '',
      interests: ['Travel', 'Coffee & Cafes'],
      avatarColor: AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)],
      isOnline: true,
      isSeededPartner: false,
      streakDays: 1,
      correctionsGiven: 0,
      correctionsReceived: 0,
      onboarded: false,
    };
    this.state.users.push(newUser);
    this.scheduleSave();
    return newUser;
  }

  public login(email: string, password: string): UserProfile {
    const normalized = email.trim().toLowerCase();
    const account = this.state.accounts.find((a) => a.email === normalized);
    if (!account || !verifyPassword(password, account.passwordHash)) {
      throw new Error('Invalid email or password.');
    }
    const user = this.getUserById(account.id);
    if (!user) {
      throw new Error('User profile not found.');
    }
    user.isOnline = true;
    this.scheduleSave();
    return user;
  }

  public updateUser(
    id: string,
    patch: Partial<{
      displayName: string;
      country: string;
      countryFlag: string;
      city: string;
      nativeLanguage: string;
      learningLanguage: string;
      proficiency: ProficiencyLevel;
      bio: string;
      interests: string[];
      onboarded: boolean;
    }>,
  ): UserProfile {
    const user = this.getUserById(id);
    if (!user) throw new Error('User not found.');
    if (patch.displayName !== undefined) user.displayName = patch.displayName.trim().slice(0, 80);
    if (patch.country !== undefined) user.country = patch.country.trim();
    if (patch.countryFlag !== undefined) user.countryFlag = patch.countryFlag;
    if (patch.city !== undefined) user.city = patch.city.trim().slice(0, 80);
    if (patch.nativeLanguage !== undefined) user.nativeLanguage = patch.nativeLanguage;
    if (patch.learningLanguage !== undefined) user.learningLanguage = patch.learningLanguage;
    if (patch.proficiency !== undefined) user.proficiency = patch.proficiency;
    if (patch.bio !== undefined) user.bio = patch.bio.trim().slice(0, 280);
    if (patch.interests !== undefined) user.interests = patch.interests.slice(0, 8);
    if (patch.onboarded !== undefined) user.onboarded = patch.onboarded;
    this.scheduleSave();
    return user;
  }

  public setUserOnline(id: string, isOnline: boolean) {
    const user = this.getUserById(id);
    if (!user || user.isSeededPartner) return;
    user.isOnline = isOnline;
    user.lastSeen = isOnline ? undefined : 'Just now';
    this.scheduleSave();
  }

  public listConversations(userId: string): Array<Conversation & { partner: UserProfile }> {
    return this.state.conversations
      .filter((c) => c.participantIds.includes(userId))
      .map((c) => {
        const otherId = c.participantIds.find((pid) => pid !== userId) ?? c.partnerId;
        const partner = this.getUserById(otherId) ?? this.state.users[1];
        return { ...c, partnerId: otherId, partner };
      })
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
  }

  public getOrCreateConversation(userId: string, partnerId: string): Conversation & { partner: UserProfile } {
    if (userId === partnerId) throw new Error('Cannot start a conversation with yourself.');
    const partner = this.getUserById(partnerId);
    if (!partner) throw new Error('Partner not found.');
    let conv = this.state.conversations.find(
      (c) => c.participantIds.includes(userId) && c.participantIds.includes(partnerId),
    );
    if (!conv) {
      const id = `conv-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      conv = {
        id,
        participantIds: [userId, partnerId],
        partnerId,
        lastMessageText: `Started a language exchange with ${partner.displayName}`,
        lastMessageAt: now,
        unreadCount: 0,
      };
      this.state.conversations.push(conv);
      this.scheduleSave();
    }
    return { ...conv, partnerId, partner };
  }

  public getMessages(conversationId: string): ChatMessage[] {
    return this.state.messages
      .filter((m) => m.conversationId === conversationId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  public addMessage(input: {
    id?: string;
    conversationId: string;
    senderId: string;
    text: string;
    audioDataUrl?: string;
    audioDurationSec?: number;
    language?: string;
  }): ChatMessage {
    if (input.id) {
      const existing = this.state.messages.find((m) => m.id === input.id);
      if (existing) return existing; // Idempotent guard
    }
    const conv = this.state.conversations.find((c) => c.id === input.conversationId);
    if (!conv) throw new Error('Conversation not found.');

    const message: ChatMessage = {
      id: input.id || `msg-${crypto.randomUUID().slice(0, 8)}`,
      conversationId: input.conversationId,
      senderId: input.senderId,
      text: input.text.trim(),
      createdAt: new Date().toISOString(),
      audioDataUrl: input.audioDataUrl,
      audioDurationSec: input.audioDurationSec,
      language: input.language,
      corrections: [],
    };
    this.state.messages.push(message);
    conv.lastMessageText = message.audioDataUrl ? `Voice note (${message.audioDurationSec ?? 1}s)` : message.text;
    conv.lastMessageAt = message.createdAt;
    this.scheduleSave();
    return message;
  }

  public markConversationRead(conversationId: string) {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (conv && conv.unreadCount !== 0) {
      conv.unreadCount = 0;
      this.scheduleSave();
    }
  }

  public addCorrection(
    messageId: string,
    authorId: string,
    correctedText: string,
    note: string,
  ): ChatMessage {
    const msg = this.state.messages.find((m) => m.id === messageId);
    if (!msg) throw new Error('Message not found.');
    const author = this.getUserById(authorId);
    if (!author) throw new Error('Author not found.');

    const correction: SentenceCorrection = {
      id: `corr-${crypto.randomUUID().slice(0, 8)}`,
      authorId,
      authorName: author.displayName,
      originalText: msg.text,
      correctedText: correctedText.trim(),
      note: note.trim(),
      createdAt: new Date().toISOString(),
    };
    msg.corrections.push(correction);
    author.correctionsGiven += 1;
    const recipient = this.getUserById(msg.senderId);
    if (recipient && recipient.id !== authorId) {
      recipient.correctionsReceived += 1;
    }
    this.scheduleSave();
    return msg;
  }

  public setMessageTranslation(messageId: string, translation: TranslationResult): ChatMessage {
    const msg = this.state.messages.find((m) => m.id === messageId);
    if (!msg) throw new Error('Message not found.');
    msg.translation = translation;
    this.scheduleSave();
    return msg;
  }

  public listMoments(): MomentPost[] {
    return [...this.state.moments].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  public createMoment(input: {
    authorId: string;
    language: string;
    category: MomentPost['category'];
    content: string;
    imageUrl?: string;
  }): MomentPost {
    const author = this.getUserById(input.authorId);
    if (!author) throw new Error('Author not found.');
    const post: MomentPost = {
      id: `moment-${crypto.randomUUID().slice(0, 8)}`,
      authorId: author.id,
      authorName: author.displayName,
      authorAvatarUrl: author.avatarUrl,
      authorAvatarColor: author.avatarColor,
      authorFlag: author.countryFlag,
      authorNativeLanguage: author.nativeLanguage,
      language: input.language,
      category: input.category,
      content: input.content.trim().slice(0, 1200),
      imageUrl: input.imageUrl?.trim() || undefined,
      createdAt: new Date().toISOString(),
      likedBy: [],
      comments: [],
    };
    this.state.moments.unshift(post);
    this.scheduleSave();
    return post;
  }

  public toggleLikeMoment(momentId: string, userId: string): MomentPost {
    const post = this.state.moments.find((m) => m.id === momentId);
    if (!post) throw new Error('Post not found.');
    const idx = post.likedBy.indexOf(userId);
    if (idx >= 0) post.likedBy.splice(idx, 1);
    else post.likedBy.push(userId);
    this.scheduleSave();
    return post;
  }

  public addMomentComment(
    momentId: string,
    authorId: string,
    payload: {
      text: string;
      isCorrection?: boolean;
      originalText?: string;
      correctedText?: string;
      correctionNote?: string;
    },
  ): MomentPost {
    const post = this.state.moments.find((m) => m.id === momentId);
    if (!post) throw new Error('Post not found.');
    const author = this.getUserById(authorId);
    if (!author) throw new Error('Author not found.');

    const comment: MomentComment = {
      id: `mc-${crypto.randomUUID().slice(0, 8)}`,
      authorId,
      authorName: author.displayName,
      authorFlag: author.countryFlag,
      text: payload.text.trim(),
      createdAt: new Date().toISOString(),
      isCorrection: payload.isCorrection,
      originalText: payload.originalText,
      correctedText: payload.correctedText,
      correctionNote: payload.correctionNote,
    };
    post.comments.push(comment);
    if (payload.isCorrection) {
      author.correctionsGiven += 1;
      const postAuthor = this.getUserById(post.authorId);
      if (postAuthor && postAuthor.id !== authorId) {
        postAuthor.correctionsReceived += 1;
      }
    }
    this.scheduleSave();
    return post;
  }

  public setMomentTranslation(momentId: string, translation: TranslationResult): MomentPost {
    const post = this.state.moments.find((m) => m.id === momentId);
    if (!post) throw new Error('Post not found.');
    post.translation = translation;
    this.scheduleSave();
    return post;
  }

  public listVocab(userId: string): VocabItem[] {
    return this.state.vocab
      .filter((v) => v.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public addVocab(input: {
    userId: string;
    phrase: string;
    translation: string;
    transliteration?: string;
    language: string;
    source?: string;
  }): VocabItem {
    const existing = this.state.vocab.find(
      (v) =>
        v.userId === input.userId &&
        v.phrase.trim().toLowerCase() === input.phrase.trim().toLowerCase(),
    );
    if (existing) return existing;
    const item: VocabItem = {
      id: `vocab-${crypto.randomUUID().slice(0, 8)}`,
      userId: input.userId,
      phrase: input.phrase.trim().slice(0, 300),
      translation: input.translation.trim().slice(0, 300),
      transliteration: input.transliteration?.trim() || undefined,
      language: input.language,
      source: input.source,
      mastered: false,
      createdAt: new Date().toISOString(),
    };
    this.state.vocab.unshift(item);
    this.scheduleSave();
    return item;
  }

  public toggleVocabMastered(vocabId: string, userId: string): VocabItem {
    const item = this.state.vocab.find((v) => v.id === vocabId && v.userId === userId);
    if (!item) throw new Error('Vocabulary item not found.');
    item.mastered = !item.mastered;
    this.scheduleSave();
    return item;
  }

  public deleteVocab(vocabId: string, userId: string): boolean {
    const idx = this.state.vocab.findIndex((v) => v.id === vocabId && v.userId === userId);
    if (idx === -1) return false;
    this.state.vocab.splice(idx, 1);
    this.scheduleSave();
    return true;
  }
}

export const store = new AppStore();
