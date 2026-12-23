import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { io, type Socket } from 'socket.io-client';
import {
  AuthScreen,
  ChatView,
  ConnectView,
  LearnView,
  MomentsView,
  OnboardingModal,
  ProfileView,
  SidebarNav,
} from './components';
import { useTheme } from './hooks';
import { auth } from './lib/firebase';
import { api, firestoreService, getSessionUserId, setSessionUserId } from './services';
import type {
  ChatMessage,
  Conversation,
  MomentPost,
  NavTab,
  ProficiencyLevel,
  UserProfile,
  VocabItem,
} from './types';

const MODE_KEY = 'langlookup_auth_mode';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState<'firebase' | 'demo' | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('connect');

  const { darkMode, toggleDarkMode } = useTheme();

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [conversations, setConversations] = useState<
    Array<Conversation & { partner: UserProfile }>
  >([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, ChatMessage[]>>({});
  const [typingPartnerIds, setTypingPartnerIds] = useState<Record<string, boolean>>({});
  const [partnerError, setPartnerError] = useState<string | null>(null);

  const [moments, setMoments] = useState<MomentPost[]>([]);
  const [vocabItems, setVocabItems] = useState<VocabItem[]>([]);

  const socketRef = useRef<Socket | null>(null);
  const activeConvIdRef = useRef<string | null>(null);
  const usersRef = useRef<UserProfile[]>([]);
  const hydratedUidRef = useRef<string | null>(null);

  useEffect(() => {
    activeConvIdRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    usersRef.current = users;
    if (users.length === 0) return;
    // Re-hydrate conversation partners if Firestore conversations loaded before user directory
    setConversations((prev) => {
      let changed = false;
      const next = prev.map((c) => {
        const match = users.find((u) => u.id === c.partnerId);
        if (match && match !== c.partner && c.partner.displayName === 'Language Partner') {
          changed = true;
          return { ...c, partner: match };
        }
        return c;
      });
      return changed ? next : prev;
    });
  }, [users]);

  const isCloudMode = authMode === 'firebase';

  // Load workspace for Demo Preview mode (Express + Socket.io backend)
  const loadDemoWorkspace = useCallback(async (user: UserProfile) => {
    setSessionUserId(user.id);
    window.localStorage.setItem(MODE_KEY, 'demo');
    const [usersRes, chatsRes, momentsRes, vocabRes] = await Promise.all([
      api.listUsers(),
      api.listConversations(),
      api.listMoments(),
      api.listVocab(),
    ]);
    setUsers(usersRes.users);
    setConversations(chatsRes.conversations);
    setMoments(momentsRes.moments);
    setVocabItems(vocabRes.items);

    if (chatsRes.conversations.length > 0) {
      const firstId = chatsRes.conversations[0].id;
      setActiveConversationId((prev) => prev ?? firstId);
    }
  }, []);

  // Load initial workspace for Cloud Firestore mode (Google Sign-In)
  const loadCloudWorkspace = useCallback(async (user: UserProfile) => {
    setSessionUserId(null);
    window.localStorage.setItem(MODE_KEY, 'firebase');

    // Merge public learner profiles from Firestore with the bundled AI partner catalog
    const [cloudProfiles, backendCatalog, cloudMoments] = await Promise.all([
      firestoreService.listPublicProfiles().catch(() => [] as UserProfile[]),
      api.listUsers().catch(() => ({ users: [] as UserProfile[] })),
      firestoreService.listMoments(user.id).catch(() => [] as MomentPost[]),
    ]);

    const mergedMap = new Map<string, UserProfile>();
    for (const p of backendCatalog.users) {
      if (p.isSeededPartner) mergedMap.set(p.id, p);
    }
    for (const p of cloudProfiles) {
      mergedMap.set(p.id, p);
    }
    mergedMap.set(user.id, user);
    setUsers(Array.from(mergedMap.values()));
    setMoments(cloudMoments);
  }, []);

  // Observe Firebase Auth state cleanly (Auth Readiness Gate)
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      try {
        if (fbUser) {
          if (hydratedUidRef.current === fbUser.uid) {
            return;
          }
          hydratedUidRef.current = fbUser.uid;
          const { user, isNew } = await firestoreService.ensureUserProfile(fbUser);
          if (!active) return;
          setAuthMode('firebase');
          setCurrentUser(user);
          setShowOnboarding(isNew || !user.onboarded);
          await loadCloudWorkspace(user);
        } else {
          hydratedUidRef.current = null;
          // Check for demo preview session or ?autostart=1
          const params = new URLSearchParams(window.location.search);
          const autostart = params.get('autostart') === '1';
          const savedMode = window.localStorage.getItem(MODE_KEY);
          const storedDemoId = getSessionUserId();

          if (savedMode === 'demo' && storedDemoId) {
            const { user } = await api.getMe();
            if (!active) return;
            setAuthMode('demo');
            setCurrentUser(user);
            setShowOnboarding(!user.onboarded);
            await loadDemoWorkspace(user);
          } else if (autostart) {
            const { user } = await api.demoLogin();
            if (!active) return;
            setAuthMode('demo');
            setCurrentUser(user);
            await loadDemoWorkspace(user);
          } else {
            setAuthMode(null);
            setCurrentUser(null);
          }
        }
      } catch {
        setSessionUserId(null);
        setAuthMode(null);
        setCurrentUser(null);
      } finally {
        if (active) {
          setAuthReady(true);
          setBooting(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadCloudWorkspace, loadDemoWorkspace]);

  // Live Firestore subscriptions for Cloud mode (conversations & vocab)
  const currentUserId = currentUser?.id;
  useEffect(() => {
    if (!authReady || !isCloudMode || !currentUserId) return;

    const unsubConvs = firestoreService.subscribeConversations(
      currentUserId,
      (partnerId) => usersRef.current.find((u) => u.id === partnerId),
      (convs) => {
        setConversations(convs);
        if (convs.length > 0 && !activeConvIdRef.current) {
          setActiveConversationId(convs[0].id);
        }
      },
    );

    const unsubVocab = firestoreService.subscribeVocab(currentUserId, (items) => {
      setVocabItems(items);
    });

    return () => {
      unsubConvs();
      unsubVocab();
    };
  }, [authReady, isCloudMode, currentUserId]);

  // Real-time Socket.io lifecycle (for Demo Preview mode)
  useEffect(() => {
    if (!currentUserId || isCloudMode) return;

    const socket = io({
      path: '/socket.io',
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('auth:identify', currentUserId);
      if (activeConvIdRef.current) {
        socket.emit('chat:join', activeConvIdRef.current);
      }
    });

    socket.on('presence:update', ({ userId, isOnline }: { userId: string; isOnline: boolean }) => {
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, isOnline } : u)));
      setConversations((prev) =>
        prev.map((c) => (c.partner.id === userId ? { ...c, partner: { ...c.partner, isOnline } } : c)),
      );
    });

    socket.on('user:updated', (updated: UserProfile) => {
      setUsers((prev) => {
        const exists = prev.some((u) => u.id === updated.id);
        return exists ? prev.map((u) => (u.id === updated.id ? updated : u)) : [...prev, updated];
      });
      setCurrentUser((prev) => (prev && prev.id === updated.id ? updated : prev));
    });

    socket.on(
      'chat:typing',
      ({ userId, isTyping }: { conversationId: string; userId: string; isTyping: boolean }) => {
        setTypingPartnerIds((prev) => ({ ...prev, [userId]: isTyping }));
      },
    );

    socket.on('chat:message', (incoming: ChatMessage) => {
      setMessagesByConv((prev) => {
        const list = prev[incoming.conversationId] ?? [];
        if (list.some((m) => m.id === incoming.id)) return prev;
        return { ...prev, [incoming.conversationId]: [...list, incoming] };
      });
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c.id === incoming.conversationId);
        if (idx === -1) return prev;
        const next = [...prev];
        const isBackground =
          incoming.conversationId !== activeConvIdRef.current &&
          incoming.senderId !== currentUserId;
        const updatedConv = {
          ...next[idx],
          lastMessageText: incoming.audioDataUrl
            ? `Voice note (${incoming.audioDurationSec ?? 1}s)`
            : incoming.text,
          lastMessageAt: incoming.createdAt,
          unreadCount: isBackground ? next[idx].unreadCount + 1 : next[idx].unreadCount,
        };
        next.splice(idx, 1);
        return [updatedConv, ...next];
      });
    });

    socket.on('chat:message_updated', (updated: ChatMessage) => {
      setMessagesByConv((prev) => {
        const list = prev[updated.conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [updated.conversationId]: list.map((m) => (m.id === updated.id ? updated : m)),
        };
      });
    });

    socket.on('chat:partner_error', ({ error }: { conversationId?: string; error: string }) => {
      setPartnerError(error);
    });

    socket.on('moment:created', (moment: MomentPost) => {
      setMoments((prev) => (prev.some((m) => m.id === moment.id) ? prev : [moment, ...prev]));
    });

    socket.on('moment:updated', (moment: MomentPost) => {
      setMoments((prev) => prev.map((m) => (m.id === moment.id ? moment : m)));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [currentUserId, isCloudMode]);

  // Fetch messages when active conversation changes
  useEffect(() => {
    if (!activeConversationId || !currentUserId) return;

    if (isCloudMode) {
      firestoreService
        .loadMessages(activeConversationId)
        .then((messages) => {
          setMessagesByConv((prev) => ({ ...prev, [activeConversationId]: messages }));
        })
        .catch(() => {
          // Keep cached messages on transient error
        });
      return;
    }

    socketRef.current?.emit('chat:join', activeConversationId);
    api
      .getMessages(activeConversationId)
      .then(({ messages }) => {
        setMessagesByConv((prev) => ({ ...prev, [activeConversationId]: messages }));
        setConversations((prev) =>
          prev.map((c) => (c.id === activeConversationId ? { ...c, unreadCount: 0 } : c)),
        );
      })
      .catch(() => {
        // Keep cached messages on transient error
      });
  }, [activeConversationId, currentUserId, isCloudMode]);

  const handleAuthenticated = async (
    user: UserProfile,
    options: { needsOnboarding?: boolean; mode: 'firebase' | 'demo' },
  ) => {
    hydratedUidRef.current = options.mode === 'firebase' ? user.id : null;
    setAuthMode(options.mode);
    setCurrentUser(user);
    setShowOnboarding(Boolean(options.needsOnboarding));
    if (options.mode === 'firebase') {
      await loadCloudWorkspace(user);
    } else {
      await loadDemoWorkspace(user);
    }
  };

  const handleSaveProfile = async (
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
  ): Promise<UserProfile> => {
    if (!currentUser) throw new Error('Not signed in.');
    if (isCloudMode) {
      const updated = await firestoreService.updateUserProfile(currentUser.id, patch, currentUser);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      return updated;
    }
    const { user: updated } = await api.updateProfile(patch);
    return updated;
  };

  const handleSayHi = async (partner: UserProfile) => {
    if (!currentUser) return;
    try {
      if (isCloudMode) {
        const conversation = await firestoreService.openConversation(currentUser.id, partner);
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === conversation.id);
          return exists ? prev : [conversation, ...prev];
        });
        setActiveConversationId(conversation.id);
        setActiveTab('chats');
        return;
      }

      const { conversation } = await api.openConversation(partner.id);
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === conversation.id);
        return exists ? prev : [conversation, ...prev];
      });
      socketRef.current?.emit('chat:join', conversation.id);
      setActiveConversationId(conversation.id);
      setActiveTab('chats');
    } catch {
      setPartnerError(`Could not open chat with ${partner.displayName}.`);
    }
  };

  const generateCloudPartnerReply = async (
    conversation: Conversation & { partner: UserProfile },
    latestText: string,
    history: ChatMessage[],
  ) => {
    if (!currentUser || !conversation.partner.isSeededPartner) return;
    const partnerId = conversation.partner.id;
    setTypingPartnerIds((prev) => ({ ...prev, [partnerId]: true }));
    try {
      const { reply } = await api.aiPartnerReply({
        partner: conversation.partner,
        user: currentUser,
        history,
        latestUserMessage: latestText,
      });
      const savedReply = await firestoreService.addMessage({
        conversationId: conversation.id,
        senderId: partnerId,
        text: reply,
        language: conversation.partner.nativeLanguage,
        isAiPartner: true,
      });
      setMessagesByConv((prev) => {
        const list = prev[conversation.id] ?? [];
        if (list.some((m) => m.id === savedReply.id)) return prev;
        return { ...prev, [conversation.id]: [...list, savedReply] };
      });
    } catch (err) {
      setPartnerError(err instanceof Error ? err.message : 'Could not generate partner reply.');
    } finally {
      setTypingPartnerIds((prev) => ({ ...prev, [partnerId]: false }));
    }
  };

  const handleSendMessage = (payload: {
    conversationId: string;
    text: string;
    audioDataUrl?: string;
    audioDurationSec?: number;
    language?: string;
  }) => {
    if (!currentUser) return;
    setPartnerError(null);
    const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimistic: ChatMessage = {
      id,
      conversationId: payload.conversationId,
      senderId: currentUser.id,
      text: payload.text,
      createdAt: new Date().toISOString(),
      audioDataUrl: payload.audioDataUrl,
      audioDurationSec: payload.audioDurationSec,
      language: payload.language,
      corrections: [],
    };
    const priorMessages = messagesByConv[payload.conversationId] ?? [];
    setMessagesByConv((prev) => ({
      ...prev,
      [payload.conversationId]: [...(prev[payload.conversationId] ?? []), optimistic],
    }));
    setConversations((prev) => {
      const idx = prev.findIndex((c) => c.id === payload.conversationId);
      if (idx === -1) return prev;
      const next = [...prev];
      const updatedConv = {
        ...next[idx],
        lastMessageText: payload.audioDataUrl
          ? `Voice note (${payload.audioDurationSec ?? 1}s)`
          : payload.text,
        lastMessageAt: optimistic.createdAt,
      };
      next.splice(idx, 1);
      return [updatedConv, ...next];
    });

    if (isCloudMode) {
      const conv = conversations.find((c) => c.id === payload.conversationId);
      void firestoreService
        .addMessage({
          id,
          conversationId: payload.conversationId,
          senderId: currentUser.id,
          text: payload.text,
          language: payload.language,
          audioDurationSec: payload.audioDurationSec,
          isAiPartner: false,
        })
        .then(async () => {
          if (conv) {
            await generateCloudPartnerReply(
              conv,
              payload.audioDataUrl
                ? `[Sent a ${payload.audioDurationSec ?? 2}-second voice note: "${payload.text}"]`
                : payload.text,
              [...priorMessages, optimistic],
            );
          }
        })
        .catch((err) => {
          setPartnerError(err instanceof Error ? err.message : 'Could not save message.');
        });
      return;
    }

    if (socketRef.current?.connected) {
      socketRef.current.emit('chat:send', {
        ...payload,
        id,
        senderId: currentUser.id,
        triggerPartnerReply: true,
      });
    } else {
      const conv = conversations.find((c) => c.id === payload.conversationId);
      const partnerId = conv?.partner.id;
      if (conv?.partner.isSeededPartner && partnerId) {
        setTypingPartnerIds((prev) => ({ ...prev, [partnerId]: true }));
      }
      api
        .sendMessage(payload.conversationId, { ...payload, id, triggerPartnerReply: false })
        .then(() => {
          if (conv?.partner.isSeededPartner) {
            return api.requestPartnerReply(payload.conversationId);
          }
          return null;
        })
        .then((res) => {
          if (res?.message) {
            setMessagesByConv((prev) => {
              const list = prev[payload.conversationId] ?? [];
              if (list.some((m) => m.id === res.message.id)) return prev;
              return { ...prev, [payload.conversationId]: [...list, res.message] };
            });
          }
        })
        .catch((err) => {
          setPartnerError(err instanceof Error ? err.message : 'Message failed to send.');
        })
        .finally(() => {
          if (partnerId) {
            setTypingPartnerIds((prev) => ({ ...prev, [partnerId]: false }));
          }
        });
    }
  };

  const handleRetryPartnerReply = async (conversationId: string) => {
    const conv = conversations.find((c) => c.id === conversationId);
    if (!conv || !currentUser) return;
    setPartnerError(null);

    if (isCloudMode) {
      const history = messagesByConv[conversationId] ?? [];
      const latestUser = [...history].reverse().find((m) => m.senderId === currentUser.id);
      if (!latestUser) {
        setPartnerError('Send a message first so your partner can reply.');
        return;
      }
      await generateCloudPartnerReply(conv, latestUser.text, history);
      return;
    }

    const partnerId = conv.partner.id;
    setTypingPartnerIds((prev) => ({ ...prev, [partnerId]: true }));
    try {
      const { message } = await api.requestPartnerReply(conversationId);
      setMessagesByConv((prev) => {
        const list = prev[conversationId] ?? [];
        if (list.some((m) => m.id === message.id)) return prev;
        return { ...prev, [conversationId]: [...list, message] };
      });
    } catch (err) {
      setPartnerError(err instanceof Error ? err.message : 'Partner reply failed.');
    } finally {
      setTypingPartnerIds((prev) => ({ ...prev, [partnerId]: false }));
    }
  };

  const handleSubmitChatCorrection = async (
    msg: ChatMessage,
    correctedText: string,
    note: string,
  ): Promise<{ message: ChatMessage; author?: UserProfile }> => {
    if (!currentUser) throw new Error('Not signed in.');
    if (isCloudMode) {
      const correction = await firestoreService.addMessageCorrection(
        msg.conversationId,
        msg.id,
        currentUser,
        msg.text,
        correctedText,
        note,
      );
      const updatedUser: UserProfile = {
        ...currentUser,
        correctionsGiven: currentUser.correctionsGiven + 1,
      };
      return {
        message: { ...msg, corrections: [...msg.corrections, correction] },
        author: updatedUser,
      };
    }
    return api.correctMessage(msg.id, correctedText, note);
  };

  const handleMessageUpdated = (updated: ChatMessage) => {
    setMessagesByConv((prev) => ({
      ...prev,
      [updated.conversationId]: (prev[updated.conversationId] ?? []).map((m) =>
        m.id === updated.id ? updated : m,
      ),
    }));
  };

  const handleCreateVocab = async (payload: {
    phrase: string;
    translation: string;
    transliteration?: string;
    language: string;
    source?: string;
  }): Promise<VocabItem> => {
    if (!currentUser) throw new Error('Not signed in.');
    if (isCloudMode) return firestoreService.addVocab(currentUser.id, payload);
    const { item } = await api.addVocab(payload);
    return item;
  };

  const handleToggleVocabMastered = async (item: VocabItem): Promise<VocabItem> => {
    if (!currentUser) throw new Error('Not signed in.');
    if (isCloudMode) {
      await firestoreService.toggleVocabMastered(currentUser.id, item.id, !item.mastered);
      return { ...item, mastered: !item.mastered };
    }
    const { item: updated } = await api.toggleVocabMastered(item.id);
    return updated;
  };

  const handleDeleteVocab = async (id: string): Promise<void> => {
    if (!currentUser) return;
    if (isCloudMode) {
      await firestoreService.deleteVocab(currentUser.id, id);
      return;
    }
    await api.deleteVocab(id);
  };

  const handleBookmarkToVocab = async (payload: {
    phrase: string;
    translation: string;
    transliteration?: string;
    language: string;
    source: string;
  }) => {
    const item = await handleCreateVocab(payload);
    setVocabItems((prev) => (prev.some((v) => v.id === item.id) ? prev : [item, ...prev]));
  };

  const handleCreateMoment = async (payload: {
    language: string;
    category: MomentPost['category'];
    content: string;
    imageUrl?: string;
  }): Promise<MomentPost> => {
    if (!currentUser) throw new Error('Not signed in.');
    if (isCloudMode) return firestoreService.createMoment(currentUser, payload);
    const { moment } = await api.createMoment(payload);
    return moment;
  };

  const handleToggleMomentLike = async (post: MomentPost): Promise<MomentPost> => {
    if (!currentUser) throw new Error('Not signed in.');
    if (isCloudMode) {
      const liked = post.likedBy.includes(currentUser.id);
      const nextLiked = await firestoreService.toggleLikeMoment(post.id, currentUser.id, liked);
      const nextLikedBy = nextLiked
        ? [...post.likedBy, currentUser.id]
        : post.likedBy.filter((id) => id !== currentUser.id);
      return { ...post, likedBy: nextLikedBy };
    }
    const { moment } = await api.toggleLikeMoment(post.id);
    return moment;
  };

  const handleAddMomentComment = async (
    post: MomentPost,
    payload: {
      text: string;
      isCorrection?: boolean;
      originalText?: string;
      correctedText?: string;
      correctionNote?: string;
    },
  ): Promise<{ moment: MomentPost; author?: UserProfile }> => {
    if (!currentUser) throw new Error('Not signed in.');
    if (isCloudMode) {
      const comment = await firestoreService.addMomentComment(post.id, currentUser, payload);
      const updatedUser = payload.isCorrection
        ? { ...currentUser, correctionsGiven: currentUser.correctionsGiven + 1 }
        : undefined;
      return {
        moment: { ...post, comments: [...post.comments, comment] },
        author: updatedUser,
      };
    }
    return api.addMomentComment(post.id, payload);
  };

  const handleSignOut = async () => {
    hydratedUidRef.current = null;
    socketRef.current?.disconnect();
    window.localStorage.removeItem(MODE_KEY);
    setSessionUserId(null);
    if (auth.currentUser) {
      await signOut(auth).catch(() => {
        // Ignore sign-out errors
      });
    }
    setAuthMode(null);
    setCurrentUser(null);
    setShowOnboarding(false);
    setConversations([]);
    setMessagesByConv({});
    setActiveConversationId(null);
    setActiveTab('connect');
  };

  const unreadTotal = useMemo(
    () =>
      conversations.reduce((sum, c) => sum + (c.id === activeConversationId ? 0 : c.unreadCount), 0),
    [conversations, activeConversationId],
  );

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#0B0F19]">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Loading LangLookup…
        </p>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const activeMessages = activeConversationId ? messagesByConv[activeConversationId] ?? [] : [];

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={currentUser}
        unreadTotal={unreadTotal}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
      />

      <main className="min-w-0 flex-1 pb-16 lg:h-screen lg:overflow-y-auto lg:pb-0">
        {activeTab === 'connect' && (
          <ConnectView partners={users} currentUser={currentUser} onSayHi={handleSayHi} />
        )}

        {activeTab === 'chats' && (
          <ChatView
            currentUser={currentUser}
            conversations={conversations}
            activeConversationId={activeConversationId}
            messages={activeMessages}
            vocabItems={vocabItems}
            typingPartnerIds={typingPartnerIds}
            partnerError={partnerError}
            isCloudMode={isCloudMode}
            onDismissPartnerError={() => setPartnerError(null)}
            onRetryPartnerReply={handleRetryPartnerReply}
            onSelectConversation={setActiveConversationId}
            onSendMessage={handleSendMessage}
            onSubmitCorrection={handleSubmitChatCorrection}
            onMessageUpdated={handleMessageUpdated}
            onUserUpdated={setCurrentUser}
            onBookmarkToVocab={handleBookmarkToVocab}
            onGoToConnect={() => setActiveTab('connect')}
          />
        )}

        {activeTab === 'moments' && (
          <MomentsView
            currentUser={currentUser}
            moments={moments}
            isCloudMode={isCloudMode}
            onCreateMoment={handleCreateMoment}
            onToggleLike={handleToggleMomentLike}
            onAddComment={handleAddMomentComment}
            onMomentCreated={(m) =>
              setMoments((prev) => (prev.some((x) => x.id === m.id) ? prev : [m, ...prev]))
            }
            onMomentUpdated={(m) => setMoments((prev) => prev.map((x) => (x.id === m.id ? m : x)))}
            onUserUpdated={setCurrentUser}
          />
        )}

        {activeTab === 'learn' && (
          <LearnView
            currentUser={currentUser}
            vocabItems={vocabItems}
            onCreateVocab={handleCreateVocab}
            onToggleMastered={handleToggleVocabMastered}
            onDeleteVocab={handleDeleteVocab}
            onVocabAdded={(item) =>
              setVocabItems((prev) => (prev.some((v) => v.id === item.id) ? prev : [item, ...prev]))
            }
            onVocabUpdated={(item) =>
              setVocabItems((prev) => prev.map((v) => (v.id === item.id ? item : v)))
            }
            onVocabDeleted={(id) => setVocabItems((prev) => prev.filter((v) => v.id !== id))}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            user={currentUser}
            vocabCount={vocabItems.length}
            darkMode={darkMode}
            storageLabel={
              isCloudMode ? 'Synced to Cloud Firestore' : 'Demo preview · local backend storage'
            }
            onToggleDarkMode={toggleDarkMode}
            onSaveProfile={handleSaveProfile}
            onUserUpdated={setCurrentUser}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {showOnboarding && (
        <OnboardingModal
          user={currentUser}
          onSaveProfile={handleSaveProfile}
          onComplete={(updated) => {
            setCurrentUser(updated);
            setShowOnboarding(false);
          }}
        />
      )}
    </div>
  );
}
