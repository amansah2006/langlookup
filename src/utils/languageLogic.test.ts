import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeWordDiff,
  filterMoments,
  filterPartners,
  formatRelativeTime,
  getBcp47ForLanguage,
  getInitials,
  hasDiffChanges,
  validateAuthForm,
  validateOnboarding,
} from './languageLogic';
import type { MomentPost, UserProfile } from '../types';

test('computeWordDiff highlights removed mistakes and added corrections accurately', () => {
  const diff = computeWordDiff('Yesterday I go to park', 'Yesterday I went to the park');
  assert.deepEqual(diff, [
    { type: 'equal', value: 'Yesterday I' },
    { type: 'remove', value: 'go' },
    { type: 'add', value: 'went' },
    { type: 'equal', value: 'to' },
    { type: 'add', value: 'the' },
    { type: 'equal', value: 'park' },
  ]);
  assert.equal(hasDiffChanges('Yesterday I go to park', 'Yesterday I went to the park'), true);
});

test('computeWordDiff handles identical sentences without additions or removals', () => {
  const diff = computeWordDiff('Hola amigo', 'Hola amigo');
  assert.deepEqual(diff, [{ type: 'equal', value: 'Hola amigo' }]);
  assert.equal(hasDiffChanges('Hola amigo', '  Hola   amigo '), false);
});

test('filterPartners filters by search, language, proficiency, and online status', () => {
  const users: UserProfile[] = [
    {
      id: 'me',
      email: 'me@test.com',
      displayName: 'Me',
      country: 'United States',
      countryFlag: '🇺🇸',
      nativeLanguage: 'English',
      learningLanguage: 'Spanish',
      proficiency: 'Intermediate',
      bio: 'Learning',
      interests: ['Travel'],
      avatarColor: '#4F46E5',
      isOnline: true,
      streakDays: 1,
      correctionsGiven: 0,
      correctionsReceived: 0,
      onboarded: true,
    },
    {
      id: 'mateo',
      email: 'mateo@test.com',
      displayName: 'Mateo Rivera',
      country: 'Spain',
      countryFlag: '🇪🇸',
      nativeLanguage: 'Spanish',
      learningLanguage: 'English',
      proficiency: 'Intermediate',
      bio: 'Coffee lover in Madrid',
      interests: ['Coffee & Cafes'],
      avatarColor: '#0284C7',
      isOnline: true,
      streakDays: 5,
      correctionsGiven: 2,
      correctionsReceived: 1,
      onboarded: true,
    },
    {
      id: 'yuki',
      email: 'yuki@test.com',
      displayName: 'Yuki Sato',
      country: 'Japan',
      countryFlag: '🇯🇵',
      nativeLanguage: 'Japanese',
      learningLanguage: 'English',
      proficiency: 'Advanced',
      bio: 'Kyoto architecture fan',
      interests: ['Photography'],
      avatarColor: '#E11D48',
      isOnline: false,
      streakDays: 10,
      correctionsGiven: 4,
      correctionsReceived: 2,
      onboarded: true,
    },
  ];

  assert.equal(
    filterPartners(
      users,
      { query: '', nativeLanguage: 'All', learningLanguage: 'All', proficiency: 'All', onlineOnly: false },
      'me',
    ).length,
    2,
  );
  assert.equal(
    filterPartners(
      users,
      { query: 'madrid', nativeLanguage: 'Spanish', learningLanguage: 'All', proficiency: 'All', onlineOnly: true },
      'me',
    )[0].id,
    'mateo',
  );
  assert.equal(
    filterPartners(
      users,
      { query: '', nativeLanguage: 'Japanese', learningLanguage: 'All', proficiency: 'All', onlineOnly: true },
      'me',
    ).length,
    0,
  );
});

test('filterMoments respects for_you, target, and all tabs sorted newest first', () => {
  const me: UserProfile = {
    id: 'me',
    email: 'me@test.com',
    displayName: 'Alex',
    country: 'United States',
    countryFlag: '🇺🇸',
    nativeLanguage: 'English',
    learningLanguage: 'Spanish',
    proficiency: 'Intermediate',
    bio: '',
    interests: [],
    avatarColor: '#4F46E5',
    isOnline: true,
    streakDays: 1,
    correctionsGiven: 0,
    correctionsReceived: 0,
    onboarded: true,
  };
  const posts: MomentPost[] = [
    {
      id: '1',
      authorId: 'a',
      authorName: 'A',
      authorAvatarColor: '#000',
      authorFlag: '🇪🇸',
      authorNativeLanguage: 'Spanish',
      language: 'Spanish',
      category: 'Culture',
      content: 'Hola',
      createdAt: '2026-12-22T01:00:00.000Z',
      likedBy: [],
      comments: [],
    },
    {
      id: '2',
      authorId: 'b',
      authorName: 'B',
      authorAvatarColor: '#000',
      authorFlag: '🇯🇵',
      authorNativeLanguage: 'Japanese',
      language: 'Japanese',
      category: 'Practice',
      content: 'こんにちは',
      createdAt: '2026-12-22T02:00:00.000Z',
      likedBy: [],
      comments: [],
    },
    {
      id: '3',
      authorId: 'c',
      authorName: 'C',
      authorAvatarColor: '#000',
      authorFlag: '🇺🇸',
      authorNativeLanguage: 'English',
      language: 'English',
      category: 'Question',
      content: 'How to say?',
      createdAt: '2026-12-22T03:00:00.000Z',
      likedBy: [],
      comments: [],
    },
  ];

  assert.deepEqual(
    filterMoments(posts, 'target', me).map((p) => p.id),
    ['1'],
  );
  assert.deepEqual(
    filterMoments(posts, 'for_you', me).map((p) => p.id),
    ['3', '1'],
  );
  assert.deepEqual(
    filterMoments(posts, 'all', me).map((p) => p.id),
    ['3', '2', '1'],
  );
});

test('validation helpers reject invalid auth and same native/target languages', () => {
  const authErrs = validateAuthForm('signup', 'not-an-email', '123', 'A');
  assert.ok(authErrs.email);
  assert.ok(authErrs.password);
  assert.ok(authErrs.displayName);

  const onboardErrs = validateOnboarding({
    displayName: 'Maya',
    country: 'Spain',
    nativeLanguage: 'Spanish',
    learningLanguage: 'Spanish',
    bio: 'Hi',
  });
  assert.ok(onboardErrs.learningLanguage);
});

test('formatRelativeTime, getBcp47ForLanguage, and getInitials return expected values', () => {
  const now = new Date('2026-12-22T12:00:00.000Z').getTime();
  assert.equal(formatRelativeTime('2026-12-22T11:59:40.000Z', now), 'Just now');
  assert.equal(formatRelativeTime('2026-12-22T11:45:00.000Z', now), '15m');
  assert.equal(formatRelativeTime('2026-12-22T09:00:00.000Z', now), '3h');
  assert.equal(formatRelativeTime('2026-12-21T12:00:00.000Z', now), 'Yesterday');
  assert.equal(getBcp47ForLanguage('Japanese'), 'ja-JP');
  assert.equal(getInitials('Mateo Rivera'), 'MR');
});
