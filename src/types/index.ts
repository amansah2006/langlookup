export type ProficiencyLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Native';

export type NavTab = 'connect' | 'chats' | 'moments' | 'learn' | 'profile';

export interface LanguageOption {
  name: string;
  code: string;
  bcp47: string;
  flag: string;
  greeting: string;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  country: string;
  countryFlag: string;
  nativeLanguage: string;
  learningLanguage: string;
  proficiency: ProficiencyLevel;
  bio: string;
  interests: string[];
  avatarUrl?: string;
  avatarColor: string;
  isOnline: boolean;
  isSeededPartner?: boolean;
  lastSeen?: string;
  streakDays: number;
  correctionsGiven: number;
  correctionsReceived: number;
  onboarded: boolean;
  rolePersona?: string;
  city?: string;
}

export interface SentenceCorrection {
  id: string;
  authorId: string;
  authorName: string;
  originalText: string;
  correctedText: string;
  note: string;
  createdAt: string;
}

export interface TranslationResult {
  translation: string;
  transliteration?: string;
  targetLanguage: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  createdAt: string;
  audioDataUrl?: string;
  audioDurationSec?: number;
  language?: string;
  translation?: TranslationResult;
  corrections: SentenceCorrection[];
  bookmarked?: boolean;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  partnerId: string;
  lastMessageText: string;
  lastMessageAt: string;
  unreadCount: number;
}

export interface MomentComment {
  id: string;
  authorId: string;
  authorName: string;
  authorFlag: string;
  text: string;
  createdAt: string;
  isCorrection?: boolean;
  originalText?: string;
  correctedText?: string;
  correctionNote?: string;
}

export interface MomentPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  authorAvatarColor: string;
  authorFlag: string;
  authorNativeLanguage: string;
  language: string;
  category: 'Practice' | 'Question' | 'Culture' | 'Daily Life';
  content: string;
  imageUrl?: string;
  createdAt: string;
  likedBy: string[];
  comments: MomentComment[];
  translation?: TranslationResult;
}

export interface VocabItem {
  id: string;
  userId: string;
  phrase: string;
  translation: string;
  transliteration?: string;
  language: string;
  source?: string;
  mastered: boolean;
  createdAt: string;
}

export interface RoleplayScenario {
  id: string;
  title: string;
  description: string;
  difficulty: ProficiencyLevel;
  setting: string;
  openingPrompt: string;
  suggestedStarters: string[];
  iconKey: 'coffee' | 'briefcase' | 'compass' | 'heart' | 'shopping' | 'utensils';
}

export interface RoleplayTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  translation?: string;
  transliteration?: string;
  feedback?: string;
  createdAt: string;
}

export interface PartnerFilters {
  query: string;
  nativeLanguage: string;
  learningLanguage: string;
  proficiency: string;
  onlineOnly: boolean;
}

export interface DiffToken {
  type: 'equal' | 'remove' | 'add';
  value: string;
}

export interface GrammarCheckResult {
  original: string;
  corrected: string;
  hasChanges: boolean;
  explanation: string;
  tips: string[];
}
