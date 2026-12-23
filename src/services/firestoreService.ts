import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  ChatMessage,
  Conversation,
  MomentComment,
  MomentPost,
  ProficiencyLevel,
  SentenceCorrection,
  UserProfile,
  VocabItem,
} from '../types';
import { clampString, isValidHttpOrAssetUrl, MAX_LENGTHS, sanitizeId } from '../utils/validation';

const AVATAR_PALETTE = [
  '#4F46E5',
  '#0284C7',
  '#0D9488',
  '#7C3AED',
  '#D97706',
  '#E11D48',
  '#059669',
];

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function deterministicColor(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

function mapPrivateDocToUser(id: string, data: Record<string, unknown>): UserProfile {
  return {
    id,
    email: String(data.email ?? ''),
    displayName: String(data.displayName ?? 'Learner'),
    country: String(data.country ?? 'United States'),
    countryFlag: String(data.countryFlag ?? '🇺🇸'),
    city: typeof data.city === 'string' ? data.city : undefined,
    nativeLanguage: String(data.nativeLanguage ?? 'English'),
    learningLanguage: String(data.learningLanguage ?? 'Spanish'),
    proficiency: (data.proficiency as ProficiencyLevel) ?? 'Beginner',
    bio: String(data.bio ?? ''),
    interests: Array.isArray(data.interests) ? data.interests.map(String) : [],
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
    avatarColor: String(data.avatarColor ?? '#4F46E5'),
    isOnline: true,
    isSeededPartner: false,
    streakDays: Number(data.streakDays ?? 1),
    correctionsGiven: Number(data.correctionsGiven ?? 0),
    correctionsReceived: Number(data.correctionsReceived ?? 0),
    onboarded: Boolean(data.onboarded),
  };
}

function mapPublicDocToUser(id: string, data: Record<string, unknown>): UserProfile {
  return {
    id,
    email: '',
    displayName: String(data.displayName ?? 'Learner'),
    country: String(data.country ?? 'United States'),
    countryFlag: String(data.countryFlag ?? '🇺🇸'),
    city: typeof data.city === 'string' ? data.city : undefined,
    nativeLanguage: String(data.nativeLanguage ?? 'English'),
    learningLanguage: String(data.learningLanguage ?? 'Spanish'),
    proficiency: (data.proficiency as ProficiencyLevel) ?? 'Beginner',
    bio: String(data.bio ?? ''),
    interests: Array.isArray(data.interests) ? data.interests.map(String) : [],
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
    avatarColor: String(data.avatarColor ?? '#4F46E5'),
    isOnline: Boolean(data.isOnline),
    isSeededPartner: false,
    streakDays: Number(data.streakDays ?? 1),
    correctionsGiven: Number(data.correctionsGiven ?? 0),
    correctionsReceived: Number(data.correctionsReceived ?? 0),
    onboarded: true,
  };
}

function newDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return sanitizeId(`${prefix}-${rand}`);
}

export const firestoreService = {
  /**
   * Loads or creates the signed-in user's private profile (/users/{uid})
   * and synced PII-free public profile (/publicProfiles/{uid}).
   */
  async ensureUserProfile(fbUser: FirebaseUser): Promise<{ user: UserProfile; isNew: boolean }> {
    const uid = fbUser.uid;
    const privatePath = `users/${uid}`;
    const publicPath = `publicProfiles/${uid}`;
    const privateRef = doc(db, 'users', uid);
    const publicRef = doc(db, 'publicProfiles', uid);

    try {
      const snap = await getDoc(privateRef);
      if (snap.exists()) {
        const user = mapPrivateDocToUser(uid, snap.data() as Record<string, unknown>);
        // Keep online presence fresh without writing extra fields
        await updateDoc(publicRef, {
          isOnline: true,
          updatedAt: serverTimestamp(),
        }).catch(() => {
          // Non-fatal if public profile doc needs re-creation
        });
        return { user, isNew: false };
      }

      const displayName = clampString(
        fbUser.displayName || fbUser.email?.split('@')[0] || 'Language Learner',
        MAX_LENGTHS.displayName,
      );
      const email = clampString(fbUser.email || '', MAX_LENGTHS.email);
      const avatarColor = deterministicColor(uid);
      const safeAvatar = isValidHttpOrAssetUrl(fbUser.photoURL ?? undefined)
        ? fbUser.photoURL ?? undefined
        : undefined;

      const privatePayload: Record<string, unknown> = {
        uid,
        email,
        displayName,
        country: 'United States',
        countryFlag: '🇺🇸',
        nativeLanguage: 'English',
        learningLanguage: 'Spanish',
        proficiency: 'Beginner',
        bio: '',
        interests: ['Travel', 'Coffee & Cafes'],
        avatarColor,
        streakDays: 1,
        correctionsGiven: 0,
        correctionsReceived: 0,
        onboarded: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safeAvatar) privatePayload.avatarUrl = safeAvatar;

      const publicPayload: Record<string, unknown> = {
        uid,
        displayName,
        country: 'United States',
        countryFlag: '🇺🇸',
        nativeLanguage: 'English',
        learningLanguage: 'Spanish',
        proficiency: 'Beginner',
        bio: '',
        interests: ['Travel', 'Coffee & Cafes'],
        avatarColor,
        isOnline: true,
        isPublic: true,
        streakDays: 1,
        correctionsGiven: 0,
        correctionsReceived: 0,
        updatedAt: serverTimestamp(),
      };
      if (safeAvatar) publicPayload.avatarUrl = safeAvatar;

      const batch = writeBatch(db);
      batch.set(privateRef, privatePayload);
      batch.set(publicRef, publicPayload);
      await batch.commit();

      return {
        user: {
          id: uid,
          email,
          displayName,
          country: 'United States',
          countryFlag: '🇺🇸',
          nativeLanguage: 'English',
          learningLanguage: 'Spanish',
          proficiency: 'Beginner',
          bio: '',
          interests: ['Travel', 'Coffee & Cafes'],
          avatarUrl: safeAvatar,
          avatarColor,
          isOnline: true,
          isSeededPartner: false,
          streakDays: 1,
          correctionsGiven: 0,
          correctionsReceived: 0,
          onboarded: false,
        },
        isNew: true,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${privatePath} & ${publicPath}`);
    }
  },

  async updateUserProfile(
    uid: string,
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
    current: UserProfile,
  ): Promise<UserProfile> {
    const privateRef = doc(db, 'users', uid);
    const publicRef = doc(db, 'publicProfiles', uid);

    const cleanPatch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    const publicPatch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };

    if (patch.displayName !== undefined) {
      const val = clampString(patch.displayName, MAX_LENGTHS.displayName) || current.displayName;
      cleanPatch.displayName = val;
      publicPatch.displayName = val;
    }
    if (patch.country !== undefined) {
      const val = clampString(patch.country, MAX_LENGTHS.country) || current.country;
      cleanPatch.country = val;
      publicPatch.country = val;
    }
    if (patch.countryFlag !== undefined) {
      const val = clampString(patch.countryFlag, MAX_LENGTHS.countryFlag) || current.countryFlag;
      cleanPatch.countryFlag = val;
      publicPatch.countryFlag = val;
    }
    if (patch.city !== undefined) {
      const val = clampString(patch.city, MAX_LENGTHS.city);
      cleanPatch.city = val;
      publicPatch.city = val;
    }
    if (patch.nativeLanguage !== undefined) {
      const val = clampString(patch.nativeLanguage, MAX_LENGTHS.language);
      cleanPatch.nativeLanguage = val;
      publicPatch.nativeLanguage = val;
    }
    if (patch.learningLanguage !== undefined) {
      const val = clampString(patch.learningLanguage, MAX_LENGTHS.language);
      cleanPatch.learningLanguage = val;
      publicPatch.learningLanguage = val;
    }
    if (patch.proficiency !== undefined) {
      cleanPatch.proficiency = patch.proficiency;
      publicPatch.proficiency = patch.proficiency;
    }
    if (patch.bio !== undefined) {
      const val = clampString(patch.bio, MAX_LENGTHS.bio);
      cleanPatch.bio = val;
      publicPatch.bio = val;
    }
    if (patch.interests !== undefined) {
      const val = patch.interests
        .map((i) => clampString(i, MAX_LENGTHS.interestItem))
        .filter(Boolean)
        .slice(0, MAX_LENGTHS.maxInterests);
      cleanPatch.interests = val;
      publicPatch.interests = val;
    }
    if (patch.onboarded !== undefined) {
      cleanPatch.onboarded = patch.onboarded;
    }

    try {
      const batch = writeBatch(db);
      batch.update(privateRef, cleanPatch);
      batch.update(publicRef, publicPatch);
      await batch.commit();

      return {
        ...current,
        displayName: (cleanPatch.displayName as string) ?? current.displayName,
        country: (cleanPatch.country as string) ?? current.country,
        countryFlag: (cleanPatch.countryFlag as string) ?? current.countryFlag,
        city: cleanPatch.city !== undefined ? (cleanPatch.city as string) : current.city,
        nativeLanguage: (cleanPatch.nativeLanguage as string) ?? current.nativeLanguage,
        learningLanguage: (cleanPatch.learningLanguage as string) ?? current.learningLanguage,
        proficiency: (cleanPatch.proficiency as ProficiencyLevel) ?? current.proficiency,
        bio: cleanPatch.bio !== undefined ? (cleanPatch.bio as string) : current.bio,
        interests: (cleanPatch.interests as string[]) ?? current.interests,
        onboarded:
          cleanPatch.onboarded !== undefined ? Boolean(cleanPatch.onboarded) : current.onboarded,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  },

  async listPublicProfiles(): Promise<UserProfile[]> {
    const path = 'publicProfiles';
    try {
      const q = query(
        collection(db, path),
        where('isPublic', '==', true),
        limit(50),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapPublicDocToUser(d.id, d.data() as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async incrementCorrectionsGiven(uid: string): Promise<void> {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        correctionsGiven: increment(1),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'publicProfiles', uid), {
        correctionsGiven: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  },

  // -------------------------------------------------------------------------
  // Conversations & Messages
  // -------------------------------------------------------------------------
  subscribeConversations(
    uid: string,
    partnerLookup: (partnerId: string) => UserProfile | undefined,
    onData: (conversations: Array<Conversation & { partner: UserProfile }>) => void,
  ): Unsubscribe {
    const path = 'conversations';
    const q = query(
      collection(db, path),
      where('participantIds', 'array-contains', uid),
      limit(50),
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            const participants = Array.isArray(data.participantIds)
              ? data.participantIds.map(String)
              : [];
            const partnerId = participants.find((p) => p !== uid) ?? String(data.partnerId ?? '');
            const partner = partnerLookup(partnerId) ?? {
              id: partnerId,
              email: '',
              displayName: 'Language Partner',
              country: 'Global',
              countryFlag: '🌍',
              nativeLanguage: 'English',
              learningLanguage: 'Spanish',
              proficiency: 'Intermediate' as ProficiencyLevel,
              bio: '',
              interests: [],
              avatarColor: '#4F46E5',
              isOnline: false,
              isSeededPartner: Boolean(data.partnerIsAi),
              streakDays: 1,
              correctionsGiven: 0,
              correctionsReceived: 0,
              onboarded: true,
            };
            return {
              id: d.id,
              participantIds: participants,
              partnerId,
              lastMessageText: String(data.lastMessageText ?? ''),
              lastMessageAt: tsToIso(data.lastMessageAt),
              unreadCount: Number(data.unreadCount ?? 0),
              partner,
            };
          })
          .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
        onData(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
  },

  async openConversation(
    ownerUid: string,
    partner: UserProfile,
  ): Promise<Conversation & { partner: UserProfile }> {
    const sorted = [ownerUid, partner.id].sort();
    const convId = sanitizeId(`conv-${sorted[0].slice(0, 16)}-${sorted[1].slice(0, 16)}`);
    const path = `conversations/${convId}`;
    const ref = doc(db, 'conversations', convId);

    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data() as Record<string, unknown>;
        return {
          id: convId,
          participantIds: [ownerUid, partner.id],
          partnerId: partner.id,
          lastMessageText: String(data.lastMessageText ?? ''),
          lastMessageAt: tsToIso(data.lastMessageAt),
          unreadCount: Number(data.unreadCount ?? 0),
          partner,
        };
      }

      const initialText = clampString(
        `Started a language exchange with ${partner.displayName}`,
        MAX_LENGTHS.lastMessageText,
      );
      await setDoc(ref, {
        ownerId: ownerUid,
        partnerId: partner.id,
        participantIds: [ownerUid, partner.id],
        partnerIsAi: Boolean(partner.isSeededPartner),
        lastMessageText: initialText,
        lastMessageAt: serverTimestamp(),
        unreadCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        id: convId,
        participantIds: [ownerUid, partner.id],
        partnerId: partner.id,
        lastMessageText: initialText,
        lastMessageAt: new Date().toISOString(),
        unreadCount: 0,
        partner,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async loadMessages(conversationId: string): Promise<ChatMessage[]> {
    const path = `conversations/${conversationId}/messages`;
    try {
      const q = query(
        collection(db, path),
        where('conversationId', '==', conversationId),
        limit(100),
      );
      const snap = await getDocs(q);
      const messages = await Promise.all(
        snap.docs.map(async (msgDoc) => {
          const d = msgDoc.data() as Record<string, unknown>;
          const corrSnap = await getDocs(
            query(collection(db, `${path}/${msgDoc.id}/corrections`), limit(20)),
          );
          const corrections: SentenceCorrection[] = corrSnap.docs
            .map((c) => {
              const cd = c.data() as Record<string, unknown>;
              return {
                id: c.id,
                authorId: String(cd.authorId ?? ''),
                authorName: String(cd.authorName ?? 'Partner'),
                originalText: String(cd.originalText ?? ''),
                correctedText: String(cd.correctedText ?? ''),
                note: String(cd.note ?? ''),
                createdAt: tsToIso(cd.createdAt),
              };
            })
            .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

          return {
            id: msgDoc.id,
            conversationId,
            senderId: String(d.senderId ?? ''),
            text: String(d.text ?? ''),
            createdAt: tsToIso(d.createdAt),
            audioDurationSec: typeof d.audioDurationSec === 'number' ? d.audioDurationSec : undefined,
            language: typeof d.language === 'string' ? d.language : undefined,
            corrections,
          };
        }),
      );
      return messages.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async addMessage(input: {
    id?: string;
    conversationId: string;
    senderId: string;
    text: string;
    language?: string;
    audioDurationSec?: number;
    isAiPartner: boolean;
  }): Promise<ChatMessage> {
    const msgId = sanitizeId(input.id || newDocId('msg'));
    const safeText = clampString(input.text || 'Voice note', MAX_LENGTHS.messageText);
    const preview = input.audioDurationSec
      ? clampString(`Voice note (${input.audioDurationSec}s)`, MAX_LENGTHS.lastMessageText)
      : clampString(safeText, MAX_LENGTHS.lastMessageText);
    const msgPath = `conversations/${input.conversationId}/messages/${msgId}`;

    const payload: Record<string, unknown> = {
      conversationId: input.conversationId,
      senderId: input.senderId,
      text: safeText,
      isAiPartner: input.isAiPartner,
      createdAt: serverTimestamp(),
    };
    if (input.language) payload.language = clampString(input.language, MAX_LENGTHS.language);
    if (typeof input.audioDurationSec === 'number' && input.audioDurationSec >= 0) {
      payload.audioDurationSec = Math.min(600, Math.round(input.audioDurationSec));
    }

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'conversations', input.conversationId, 'messages', msgId), payload);
      batch.update(doc(db, 'conversations', input.conversationId), {
        lastMessageText: preview,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      return {
        id: msgId,
        conversationId: input.conversationId,
        senderId: input.senderId,
        text: safeText,
        createdAt: new Date().toISOString(),
        audioDurationSec: input.audioDurationSec,
        language: input.language,
        corrections: [],
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, msgPath);
    }
  },

  async addMessageCorrection(
    conversationId: string,
    messageId: string,
    author: UserProfile,
    originalText: string,
    correctedText: string,
    note: string,
  ): Promise<SentenceCorrection> {
    const corrId = newDocId('corr');
    const path = `conversations/${conversationId}/messages/${messageId}/corrections/${corrId}`;
    const safeOrig = clampString(originalText, MAX_LENGTHS.messageText);
    const safeCorr = clampString(correctedText, MAX_LENGTHS.messageText);
    const safeNote = clampString(note, MAX_LENGTHS.correctionNote);
    const safeName = clampString(author.displayName, MAX_LENGTHS.displayName);

    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'conversations', conversationId, 'messages', messageId, 'corrections', corrId),
        {
          authorId: author.id,
          authorName: safeName,
          originalText: safeOrig,
          correctedText: safeCorr,
          note: safeNote,
          createdAt: serverTimestamp(),
        },
      );
      batch.update(doc(db, 'users', author.id), {
        correctionsGiven: increment(1),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'publicProfiles', author.id), {
        correctionsGiven: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      return {
        id: corrId,
        authorId: author.id,
        authorName: safeName,
        originalText: safeOrig,
        correctedText: safeCorr,
        note: safeNote,
        createdAt: new Date().toISOString(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  // -------------------------------------------------------------------------
  // Moments Feed
  // -------------------------------------------------------------------------
  async listMoments(currentUid: string): Promise<MomentPost[]> {
    const path = 'moments';
    try {
      const q = query(collection(db, path), where('isPublic', '==', true), limit(40));
      const snap = await getDocs(q);
      const posts = await Promise.all(
        snap.docs.map(async (mDoc) => {
          const d = mDoc.data() as Record<string, unknown>;
          const [commentsSnap, myLikeSnap] = await Promise.all([
            getDocs(query(collection(db, `moments/${mDoc.id}/comments`), limit(40))),
            getDoc(doc(db, `moments/${mDoc.id}/likes`, currentUid)),
          ]);

          const comments: MomentComment[] = commentsSnap.docs
            .map((c) => {
              const cd = c.data() as Record<string, unknown>;
              return {
                id: c.id,
                authorId: String(cd.authorId ?? ''),
                authorName: String(cd.authorName ?? 'Learner'),
                authorFlag: String(cd.authorFlag ?? '🌍'),
                text: String(cd.text ?? ''),
                createdAt: tsToIso(cd.createdAt),
                isCorrection: Boolean(cd.isCorrection),
                originalText: typeof cd.originalText === 'string' ? cd.originalText : undefined,
                correctedText: typeof cd.correctedText === 'string' ? cd.correctedText : undefined,
                correctionNote: typeof cd.correctionNote === 'string' ? cd.correctionNote : undefined,
              };
            })
            .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

          const likesCount = Number(d.likesCount ?? 0);
          const likedBy = myLikeSnap.exists() ? [currentUid] : [];
          // Pad placeholder entries strictly for display count without exposing other users' IDs
          const extra = Math.max(0, likesCount - likedBy.length);
          for (let i = 0; i < extra; i++) likedBy.push(`like-${i}`);

          return {
            id: mDoc.id,
            authorId: String(d.authorId ?? ''),
            authorName: String(d.authorName ?? 'Learner'),
            authorAvatarUrl: typeof d.authorAvatarUrl === 'string' ? d.authorAvatarUrl : undefined,
            authorAvatarColor: String(d.authorAvatarColor ?? '#4F46E5'),
            authorFlag: String(d.authorFlag ?? '🌍'),
            authorNativeLanguage: String(d.authorNativeLanguage ?? 'English'),
            language: String(d.language ?? 'English'),
            category: (d.category as MomentPost['category']) ?? 'Practice',
            content: String(d.content ?? ''),
            imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : undefined,
            createdAt: tsToIso(d.createdAt),
            likedBy,
            comments,
          };
        }),
      );
      return posts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async createMoment(
    author: UserProfile,
    input: {
      language: string;
      category: MomentPost['category'];
      content: string;
      imageUrl?: string;
    },
  ): Promise<MomentPost> {
    const momentId = newDocId('moment');
    const path = `moments/${momentId}`;
    const safeContent = clampString(input.content, MAX_LENGTHS.momentContent);
    const safeImage = isValidHttpOrAssetUrl(input.imageUrl) ? input.imageUrl : undefined;
    const safeAvatar = isValidHttpOrAssetUrl(author.avatarUrl) ? author.avatarUrl : undefined;

    const payload: Record<string, unknown> = {
      authorId: author.id,
      authorName: clampString(author.displayName, MAX_LENGTHS.displayName),
      authorAvatarColor: clampString(author.avatarColor, MAX_LENGTHS.avatarColor),
      authorFlag: clampString(author.countryFlag, MAX_LENGTHS.countryFlag),
      authorNativeLanguage: clampString(author.nativeLanguage, MAX_LENGTHS.language),
      language: clampString(input.language, MAX_LENGTHS.language),
      category: input.category,
      content: safeContent,
      likesCount: 0,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safeAvatar) payload.authorAvatarUrl = safeAvatar;
    if (safeImage) payload.imageUrl = safeImage;

    try {
      await setDoc(doc(db, 'moments', momentId), payload);
      return {
        id: momentId,
        authorId: author.id,
        authorName: author.displayName,
        authorAvatarUrl: safeAvatar,
        authorAvatarColor: author.avatarColor,
        authorFlag: author.countryFlag,
        authorNativeLanguage: author.nativeLanguage,
        language: input.language,
        category: input.category,
        content: safeContent,
        imageUrl: safeImage,
        createdAt: new Date().toISOString(),
        likedBy: [],
        comments: [],
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async toggleLikeMoment(momentId: string, uid: string, currentlyLiked: boolean): Promise<boolean> {
    const likeRef = doc(db, 'moments', momentId, 'likes', uid);
    const momentRef = doc(db, 'moments', momentId);
    try {
      const batch = writeBatch(db);
      if (currentlyLiked) {
        batch.delete(likeRef);
        batch.update(momentRef, {
          likesCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(likeRef, {
          userId: uid,
          createdAt: serverTimestamp(),
        });
        batch.update(momentRef, {
          likesCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return !currentlyLiked;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `moments/${momentId}`);
    }
  },

  async addMomentComment(
    momentId: string,
    author: UserProfile,
    payload: {
      text: string;
      isCorrection?: boolean;
      originalText?: string;
      correctedText?: string;
      correctionNote?: string;
    },
  ): Promise<MomentComment> {
    const commentId = newDocId('mc');
    const path = `moments/${momentId}/comments/${commentId}`;
    const isCorr = Boolean(payload.isCorrection);
    const data: Record<string, unknown> = {
      authorId: author.id,
      authorName: clampString(author.displayName, MAX_LENGTHS.displayName),
      authorFlag: clampString(author.countryFlag, MAX_LENGTHS.countryFlag),
      text: clampString(payload.text, MAX_LENGTHS.commentText),
      isCorrection: isCorr,
      createdAt: serverTimestamp(),
    };
    if (isCorr && payload.originalText) {
      data.originalText = clampString(payload.originalText, MAX_LENGTHS.momentContent);
    }
    if (isCorr && payload.correctedText) {
      data.correctedText = clampString(payload.correctedText, MAX_LENGTHS.momentContent);
    }
    if (isCorr && payload.correctionNote) {
      data.correctionNote = clampString(payload.correctionNote, MAX_LENGTHS.correctionNote);
    }

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'moments', momentId, 'comments', commentId), data);
      if (isCorr) {
        batch.update(doc(db, 'users', author.id), {
          correctionsGiven: increment(1),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'publicProfiles', author.id), {
          correctionsGiven: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      return {
        id: commentId,
        authorId: author.id,
        authorName: author.displayName,
        authorFlag: author.countryFlag,
        text: String(data.text),
        createdAt: new Date().toISOString(),
        isCorrection: isCorr,
        originalText: typeof data.originalText === 'string' ? data.originalText : undefined,
        correctedText: typeof data.correctedText === 'string' ? data.correctedText : undefined,
        correctionNote: typeof data.correctionNote === 'string' ? data.correctionNote : undefined,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  // -------------------------------------------------------------------------
  // Personal Vocabulary Vault (/users/{uid}/vocab)
  // -------------------------------------------------------------------------
  subscribeVocab(uid: string, onData: (items: VocabItem[]) => void): Unsubscribe {
    const path = `users/${uid}/vocab`;
    const q = query(collection(db, path), where('userId', '==', uid), limit(100));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => {
            const v = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              userId: String(v.userId ?? uid),
              phrase: String(v.phrase ?? ''),
              translation: String(v.translation ?? ''),
              transliteration: typeof v.transliteration === 'string' ? v.transliteration : undefined,
              language: String(v.language ?? 'Spanish'),
              source: typeof v.source === 'string' ? v.source : undefined,
              mastered: Boolean(v.mastered),
              createdAt: tsToIso(v.createdAt),
            };
          })
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        onData(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
  },

  async addVocab(
    uid: string,
    input: {
      phrase: string;
      translation: string;
      transliteration?: string;
      language: string;
      source?: string;
    },
  ): Promise<VocabItem> {
    const vocabId = newDocId('vocab');
    const path = `users/${uid}/vocab/${vocabId}`;
    const safePhrase = clampString(input.phrase, MAX_LENGTHS.vocabPhrase);
    const safeTrans = clampString(input.translation, MAX_LENGTHS.vocabTranslation);
    const payload: Record<string, unknown> = {
      userId: uid,
      phrase: safePhrase,
      translation: safeTrans,
      language: clampString(input.language, MAX_LENGTHS.language),
      mastered: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.transliteration?.trim()) {
      payload.transliteration = clampString(input.transliteration, MAX_LENGTHS.vocabTransliteration);
    }
    if (input.source?.trim()) {
      payload.source = clampString(input.source, MAX_LENGTHS.vocabSource);
    }

    try {
      await setDoc(doc(db, 'users', uid, 'vocab', vocabId), payload);
      return {
        id: vocabId,
        userId: uid,
        phrase: safePhrase,
        translation: safeTrans,
        transliteration:
          typeof payload.transliteration === 'string' ? payload.transliteration : undefined,
        language: String(payload.language),
        source: typeof payload.source === 'string' ? payload.source : undefined,
        mastered: false,
        createdAt: new Date().toISOString(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async toggleVocabMastered(uid: string, vocabId: string, nextMastered: boolean): Promise<void> {
    const path = `users/${uid}/vocab/${vocabId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'vocab', vocabId), {
        mastered: nextMastered,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteVocab(uid: string, vocabId: string): Promise<void> {
    const path = `users/${uid}/vocab/${vocabId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'vocab', vocabId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },
};
