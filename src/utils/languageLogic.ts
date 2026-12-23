import type {
  DiffToken,
  LanguageOption,
  MomentPost,
  PartnerFilters,
  ProficiencyLevel,
  RoleplayScenario,
  UserProfile,
} from '../types';

export const LANGUAGES: LanguageOption[] = [
  { name: 'English', code: 'en', bcp47: 'en-US', flag: '🇺🇸', greeting: 'Hello!' },
  { name: 'Spanish', code: 'es', bcp47: 'es-ES', flag: '🇪🇸', greeting: '¡Hola!' },
  { name: 'Japanese', code: 'ja', bcp47: 'ja-JP', flag: '🇯🇵', greeting: 'こんにちは！' },
  { name: 'Hindi', code: 'hi', bcp47: 'hi-IN', flag: '🇮🇳', greeting: 'नमस्ते!' },
  { name: 'French', code: 'fr', bcp47: 'fr-FR', flag: '🇫🇷', greeting: 'Bonjour !' },
  { name: 'Korean', code: 'ko', bcp47: 'ko-KR', flag: '🇰🇷', greeting: '안녕하세요!' },
  { name: 'German', code: 'de', bcp47: 'de-DE', flag: '🇩🇪', greeting: 'Hallo!' },
  { name: 'Mandarin', code: 'zh', bcp47: 'zh-CN', flag: '🇨🇳', greeting: '你好！' },
  { name: 'Portuguese', code: 'pt', bcp47: 'pt-BR', flag: '🇧🇷', greeting: 'Olá!' },
  { name: 'Italian', code: 'it', bcp47: 'it-IT', flag: '🇮🇹', greeting: 'Ciao!' },
];

export const COUNTRIES: Array<{ name: string; flag: string }> = [
  { name: 'United States', flag: '🇺🇸' },
  { name: 'Spain', flag: '🇪🇸' },
  { name: 'Japan', flag: '🇯🇵' },
  { name: 'India', flag: '🇮🇳' },
  { name: 'France', flag: '🇫🇷' },
  { name: 'South Korea', flag: '🇰🇷' },
  { name: 'Germany', flag: '🇩🇪' },
  { name: 'China', flag: '🇨🇳' },
  { name: 'Mexico', flag: '🇲🇽' },
  { name: 'Brazil', flag: '🇧🇷' },
  { name: 'Italy', flag: '🇮🇹' },
  { name: 'United Kingdom', flag: '🇬🇧' },
  { name: 'Canada', flag: '🇨🇦' },
  { name: 'Australia', flag: '🇦🇺' },
];

export const INTEREST_OPTIONS = [
  'Coffee & Cafes',
  'Travel',
  'Film & Cinema',
  'Cooking',
  'Music',
  'Literature',
  'Technology',
  'Photography',
  'Hiking',
  'Anime & Manga',
  'Design',
  'Football',
];

export const PROFICIENCY_LEVELS: ProficiencyLevel[] = [
  'Beginner',
  'Intermediate',
  'Advanced',
  'Native',
];

export const ROLEPLAY_SCENARIOS: RoleplayScenario[] = [
  {
    id: 'cafe',
    title: 'Ordering at a Cafe',
    description: 'Practice greeting the barista, customizing your drink, and paying politely.',
    difficulty: 'Beginner',
    setting: 'A sunlit neighborhood espresso bar during the morning rush.',
    openingPrompt: 'Welcome the learner warmly as a friendly barista and ask what they would like to drink today.',
    suggestedStarters: [
      'Can I have an iced latte with oat milk?',
      'What pastry do you recommend today?',
      'Could I have the bill, please?',
    ],
    iconKey: 'coffee',
  },
  {
    id: 'directions',
    title: 'Travel Directions',
    description: 'Ask a local for subway transfers, walking time, and nearby landmarks.',
    difficulty: 'Beginner',
    setting: 'Outside a bustling train station in the city center.',
    openingPrompt: 'Play a polite local stranger who just noticed the learner looking at a transit map. Offer to help.',
    suggestedStarters: [
      'Excuse me, how do I get to the central museum?',
      'Is it faster to walk or take the train?',
      'Which exit should I take from the station?',
    ],
    iconKey: 'compass',
  },
  {
    id: 'interview',
    title: 'Job Interview',
    description: 'Introduce your background, discuss teamwork, and ask thoughtful role questions.',
    difficulty: 'Intermediate',
    setting: 'A bright product studio meeting room for a friendly first-round interview.',
    openingPrompt: 'Play a warm hiring manager starting an interview. Greet the candidate and ask them to briefly introduce themselves.',
    suggestedStarters: [
      'Thank you for having me. I have three years of design experience.',
      'I enjoy collaborating across engineering and research teams.',
      'What does success look like in the first three months?',
    ],
    iconKey: 'briefcase',
  },
  {
    id: 'restaurant',
    title: 'Dinner Reservation',
    description: 'Book a table, mention dietary preferences, and ask about the chef special.',
    difficulty: 'Intermediate',
    setting: 'An evening bistro known for seasonal dishes and warm service.',
    openingPrompt: 'Play the restaurant host greeting a guest arriving without a reservation on a busy Friday evening.',
    suggestedStarters: [
      'Do you have a table for two near the window?',
      'Are there any vegetarian options on the menu?',
      'Could we wait at the counter with some water?',
    ],
    iconKey: 'utensils',
  },
  {
    id: 'market',
    title: 'Weekend Market',
    description: 'Ask about local produce, compare prices, and make friendly small talk.',
    difficulty: 'Beginner',
    setting: 'An open-air Saturday farmers market full of fresh fruit and handmade goods.',
    openingPrompt: 'Play a cheerful market vendor selling seasonal fruit, fresh bread, and olive oil. Invite the learner to browse.',
    suggestedStarters: [
      'How much are these fresh strawberries?',
      'Are these peaches from a local farm?',
      'I would like two loaves of sourdough, please.',
    ],
    iconKey: 'shopping',
  },
  {
    id: 'doctor',
    title: 'At the Pharmacy',
    description: 'Describe mild symptoms, ask about dosage, and check instructions clearly.',
    difficulty: 'Advanced',
    setting: 'A calm neighborhood pharmacy counter.',
    openingPrompt: 'Play a helpful pharmacist asking how you can assist the learner today.',
    suggestedStarters: [
      'I have had a mild sore throat since yesterday morning.',
      'Should I take this medicine after meals?',
      'Does this cause drowsiness during the day?',
    ],
    iconKey: 'heart',
  },
];

export function getLanguageMeta(languageName: string): LanguageOption {
  const normalized = languageName.trim().toLowerCase();
  const match = LANGUAGES.find((l) => l.name.toLowerCase() === normalized || l.code === normalized);
  return (
    match ?? {
      name: languageName,
      code: 'en',
      bcp47: 'en-US',
      flag: '🌐',
      greeting: 'Hello!',
    }
  );
}

export function getCountryFlag(countryName: string): string {
  const normalized = countryName.trim().toLowerCase();
  return COUNTRIES.find((c) => c.name.toLowerCase() === normalized)?.flag ?? '🌍';
}

export function getBcp47ForLanguage(languageName: string): string {
  return getLanguageMeta(languageName).bcp47;
}

/**
 * Word-level Longest Common Subsequence diff for inline grammar corrections.
 * Preserves whitespace boundaries cleanly when joining tokens.
 */
export function computeWordDiff(original: string, corrected: string): DiffToken[] {
  const a = original.trim().split(/\s+/).filter(Boolean);
  const b = corrected.trim().split(/\s+/).filter(Boolean);

  if (a.length === 0 && b.length === 0) return [];
  if (a.length === 0) return [{ type: 'add', value: b.join(' ') }];
  if (b.length === 0) return [{ type: 'remove', value: a.join(' ') }];

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const raw: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ type: 'equal', value: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: 'remove', value: a[i] });
      i += 1;
    } else {
      raw.push({ type: 'add', value: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    raw.push({ type: 'remove', value: a[i] });
    i += 1;
  }
  while (j < n) {
    raw.push({ type: 'add', value: b[j] });
    j += 1;
  }

  // Merge adjacent tokens of the same type for clean visual rendering
  const merged: DiffToken[] = [];
  for (const token of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === token.type) {
      prev.value = `${prev.value} ${token.value}`;
    } else {
      merged.push({ ...token });
    }
  }
  return merged;
}

export function hasDiffChanges(original: string, corrected: string): boolean {
  const tokens = computeWordDiff(original, corrected);
  return tokens.some((t) => t.type !== 'equal');
}

export function filterPartners(
  partners: UserProfile[],
  filters: PartnerFilters,
  currentUserId?: string,
): UserProfile[] {
  const q = filters.query.trim().toLowerCase();

  return partners.filter((p) => {
    if (currentUserId && p.id === currentUserId) return false;
    if (filters.onlineOnly && !p.isOnline) return false;
    if (
      filters.nativeLanguage &&
      filters.nativeLanguage !== 'All' &&
      p.nativeLanguage.toLowerCase() !== filters.nativeLanguage.toLowerCase()
    ) {
      return false;
    }
    if (
      filters.learningLanguage &&
      filters.learningLanguage !== 'All' &&
      p.learningLanguage.toLowerCase() !== filters.learningLanguage.toLowerCase()
    ) {
      return false;
    }
    if (
      filters.proficiency &&
      filters.proficiency !== 'All' &&
      p.proficiency.toLowerCase() !== filters.proficiency.toLowerCase()
    ) {
      return false;
    }
    if (q) {
      const hay = [
        p.displayName,
        p.country,
        p.city ?? '',
        p.nativeLanguage,
        p.learningLanguage,
        p.bio,
        ...p.interests,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function filterMoments(
  moments: MomentPost[],
  tab: 'for_you' | 'target' | 'all',
  currentUser?: UserProfile | null,
): MomentPost[] {
  if (tab === 'all' || !currentUser) {
    return [...moments].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }
  if (tab === 'target') {
    return moments
      .filter(
        (m) => m.language.toLowerCase() === currentUser.learningLanguage.toLowerCase(),
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }
  // "for_you": prioritize posts in learningLanguage or nativeLanguage (so user can learn AND help)
  const relevant = moments.filter((m) => {
    const lang = m.language.toLowerCase();
    return (
      lang === currentUser.learningLanguage.toLowerCase() ||
      lang === currentUser.nativeLanguage.toLowerCase() ||
      m.authorId === currentUser.id
    );
  });
  const base = relevant.length > 0 ? relevant : moments;
  return [...base].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export function formatRelativeTime(isoString: string, nowMs: number = Date.now()): string {
  const ts = new Date(isoString).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatMessageTime(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function validateOnboarding(input: {
  displayName: string;
  country: string;
  nativeLanguage: string;
  learningLanguage: string;
  bio: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.displayName.trim() || input.displayName.trim().length < 2) {
    errors.displayName = 'Please enter a display name (at least 2 characters).';
  }
  if (!input.country.trim()) {
    errors.country = 'Please select your country.';
  }
  if (!input.nativeLanguage.trim()) {
    errors.nativeLanguage = 'Please choose your native language.';
  }
  if (!input.learningLanguage.trim()) {
    errors.learningLanguage = 'Please choose a language to learn.';
  } else if (
    input.nativeLanguage.trim().toLowerCase() === input.learningLanguage.trim().toLowerCase()
  ) {
    errors.learningLanguage = 'Pick a target language different from your native language.';
  }
  if (input.bio.trim().length > 280) {
    errors.bio = 'Keep your bio under 280 characters.';
  }
  return errors;
}

export function validateAuthForm(
  mode: 'login' | 'signup',
  email: string,
  password: string,
  displayName?: string,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const trimmedEmail = email.trim();
  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address.';
  }
  if (!password || password.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }
  if (mode === 'signup' && (!displayName || displayName.trim().length < 2)) {
    errors.displayName = 'Please enter your name (at least 2 characters).';
  }
  return errors;
}
