/**
 * Shared validation bounds synchronized verbatim with firebase-blueprint.json
 * and firestore.rules so client validation never drifts from security rules.
 */
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const MAX_LENGTHS = {
  id: 128,
  email: 200,
  displayName: 80,
  country: 80,
  countryFlag: 16,
  city: 80,
  language: 40,
  bio: 280,
  maxInterests: 8,
  interestItem: 40,
  avatarUrl: 500,
  avatarColor: 16,
  lastMessageText: 400,
  messageText: 2000,
  correctionNote: 500,
  momentContent: 1200,
  commentText: 800,
  vocabPhrase: 300,
  vocabTranslation: 300,
  vocabTransliteration: 300,
  vocabSource: 160,
} as const;

export function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, MAX_LENGTHS.id);
}

export function clampString(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function isValidHttpOrAssetUrl(url: string | undefined): url is string {
  if (!url) return false;
  if (url.length > MAX_LENGTHS.avatarUrl) return false;
  return url.startsWith('/') || url.startsWith('https://') || url.startsWith('http://');
}
