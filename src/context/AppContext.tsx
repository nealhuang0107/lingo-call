import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createBackendBundle, type BackendBundle } from '../backend';
import type {
  AuthSession,
  Block,
  FriendRequest,
  Friendship,
  Language,
  Message,
  Profile,
  RetentionDays,
  SignalingEvent,
} from '../types/models';
import { DEFAULT_RETENTION_DAYS } from '../utils/retention';
import { RingtonePlayer } from '../utils/ringtone';
import { buildRoomId } from '../utils/roomId';
import { CallManager, type CallSnapshot } from '../webrtc/CallManager';
import { useI18n } from './I18nContext';
import { DemoBackend } from '../backend/demo/DemoBackend';

export type ThemeMode = 'light' | 'dark';

export interface RoomSummary {
  roomId: string;
  lastMessage: Message | null;
  lastMessagePreview: string | null;
  unreadCount: number;
}

interface UserPrefs {
  retentionDays: RetentionDays;
  ringtoneEnabled: boolean;
}

const DEFAULT_PREFS: UserPrefs = {
  retentionDays: DEFAULT_RETENTION_DAYS,
  ringtoneEnabled: true,
};

const THEME_STORAGE_KEY = 'lingo-call:theme';

function readTheme(): ThemeMode {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function saveTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage error
  }
}

function readPrefs(userId: string): UserPrefs {
  try {
    const raw = window.localStorage.getItem(`lingo-call:prefs:${userId}`);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPrefs>;
    const retentionDays: RetentionDays =
      parsed.retentionDays === 1 || parsed.retentionDays === 7 || parsed.retentionDays === 30
        ? parsed.retentionDays
        : DEFAULT_RETENTION_DAYS;
    return {
      retentionDays,
      ringtoneEnabled: parsed.ringtoneEnabled ?? true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePrefs(userId: string, prefs: UserPrefs): void {
  try {
    window.localStorage.setItem(`lingo-call:prefs:${userId}`, JSON.stringify(prefs));
  } catch {
    // ignore storage error
  }
}

function readLastReadMap(userId: string): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(`lingo-call:last-read:${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveLastReadMap(userId: string, map: Record<string, number>): void {
  try {
    window.localStorage.setItem(`lingo-call:last-read:${userId}`, JSON.stringify(map));
  } catch {
    // ignore storage error
  }
}

const INITIAL_CALL: CallSnapshot = {
  state: 'idle',
  callId: null,
  peerId: null,
  roomId: null,
  isInitiator: false,
  localStream: null,
  remoteStream: null,
  muted: false,
  cameraOff: false,
  facingMode: 'user',
  errorCode: null,
};

interface AppContextValue {
  bundle: BackendBundle;
  demoSlot: string | null;
  loading: boolean;
  session: AuthSession | null;
  profile: Profile | null;
  friends: Friendship[];
  friendRequests: FriendRequest[];
  blocks: Block[];
  onlineUserIds: Set<string>;
  typingByRoom: Record<string, boolean>;
  roomSummaries: Record<string, RoomSummary>;
  retentionDays: RetentionDays;
  ringtoneEnabled: boolean;
  theme: ThemeMode;
  call: CallSnapshot;
  refreshSocial: () => Promise<void>;
  signInDemo: (nickname: string, lang: Language) => Promise<Profile>;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<Pick<Profile, 'displayName' | 'lang'>>) => Promise<Profile>;
  setRetentionDays: (days: RetentionDays) => void;
  setRingtoneEnabled: (enabled: boolean) => void;
  setTheme: (theme: ThemeMode) => void;
  markRoomRead: (roomId: string) => void;
  deleteAllMyMessages: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  removeFriend: (friendId: string) => Promise<void>;
  blockUser: (blockedId: string) => Promise<void>;
  unblockUser: (blockedId: string) => Promise<void>;
  startCall: (peerId: string, roomId: string) => Promise<void>;
  acceptIncomingCall: () => Promise<void>;
  declineIncomingCall: () => Promise<void>;
  hangUp: () => Promise<void>;
  toggleMute: () => void;
  toggleCamera: () => void;
  switchCamera: () => Promise<void>;
  clearCallError: () => void;
  sendTyping: (roomId: string, toId: string, isTyping: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const bundle = useMemo(() => createBackendBundle(), []);
  const { backend } = bundle;
  const { lang: uiLang, setLang: setUiLang } = useI18n();

  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [friends, setFriends] = useState<Friendship[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [typingByRoom, setTypingByRoom] = useState<Record<string, boolean>>({});
  const [roomSummaries, setRoomSummaries] = useState<Record<string, RoomSummary>>({});
  const [lastReadByRoom, setLastReadByRoom] = useState<Record<string, number>>({});
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);
  const [theme, setThemeState] = useState<ThemeMode>(() => readTheme());
  const [call, setCall] = useState<CallSnapshot>(INITIAL_CALL);

  const callManagerRef = useRef<CallManager | null>(null);
  const friendsRef = useRef<Friendship[]>([]);
  const lastReadRef = useRef<Record<string, number>>({});
  const ringtoneRef = useRef<RingtonePlayer | null>(null);
  const typingTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const uiLangRef = useRef<Language>(uiLang);
  uiLangRef.current = uiLang;

  useEffect(() => {
    friendsRef.current = friends;
  }, [friends]);

  useEffect(() => {
    lastReadRef.current = lastReadByRoom;
  }, [lastReadByRoom]);

  // Apply theme attribute and meta theme-color
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) {
      meta.content = theme === 'dark' ? '#090F0E' : '#1D6A63';
    }
    saveTheme(theme);
  }, [theme]);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    setThemeState(nextTheme);
  }, []);

  const demoSlot = useMemo(() => {
    if (backend instanceof DemoBackend) {
      return backend.store.slot;
    }
    return null;
  }, [backend]);

  const refreshSocial = useCallback(async () => {
    if (!session) return;
    const [nextFriends, nextRequests, nextBlocks] = await Promise.all([
      backend.friends.listFriends(session.userId),
      backend.friends.listFriendRequests(session.userId),
      backend.friends.listBlocks(session.userId),
    ]);
    setFriends(nextFriends);
    setFriendRequests(nextRequests);
    setBlocks(nextBlocks);
  }, [backend, session]);

  const hydrateSession = useCallback(
    async (nextSession: AuthSession | null) => {
      setSession(nextSession);
      if (!nextSession) {
        setProfile(null);
        setFriends([]);
        setFriendRequests([]);
        setBlocks([]);
        setOnlineUserIds(new Set());
        setRoomSummaries({});
        setLastReadByRoom({});
        setLoading(false);
        return;
      }

      const defaultName = nextSession.email?.split('@')[0] || 'User';
      const loadedProfile = await backend.profiles.ensureProfile(
        nextSession.userId,
        defaultName,
        uiLangRef.current,
      );
      setProfile(loadedProfile);
      setUiLang(loadedProfile.lang);
      setPrefs(readPrefs(loadedProfile.id));
      const loadedLastRead = readLastReadMap(loadedProfile.id);
      setLastReadByRoom(loadedLastRead);
      lastReadRef.current = loadedLastRead;

      const [nextFriends, nextRequests, nextBlocks] = await Promise.all([
        backend.friends.listFriends(loadedProfile.id),
        backend.friends.listFriendRequests(loadedProfile.id),
        backend.friends.listBlocks(loadedProfile.id),
      ]);
      setFriends(nextFriends);
      setFriendRequests(nextRequests);
      setBlocks(nextBlocks);
      setLoading(false);
    },
    [backend, setUiLang],
  );

  // Initial auth load + listener
  useEffect(() => {
    let active = true;
    backend.auth
      .getSession()
      .then((s) => {
        if (active) return hydrateSession(s);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    const unsub = backend.auth.onAuthStateChange((nextSession) => {
      if (active) {
        hydrateSession(nextSession).catch(() => {});
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [backend, hydrateSession]);

  // Subscribe to friend changes, presence, and signaling when logged in
  useEffect(() => {
    if (!session) {
      callManagerRef.current?.dispose();
      callManagerRef.current = null;
      setCall(INITIAL_CALL);
      return;
    }

    const userId = session.userId;

    const cm = new CallManager({
      backend,
      myUserId: userId,
      onChange: (snap) => setCall(snap),
      canAcceptCallFrom: (peerId) =>
        friendsRef.current.some((f) => f.userA === peerId || f.userB === peerId),
      onMissedCall: (roomId) => {
        backend.messages.sendMessage(roomId, userId, 'missed_call', 'system').catch(() => {});
      },
      onCallDeclined: (roomId) => {
        backend.messages.sendMessage(roomId, userId, 'call_declined', 'system').catch(() => {});
      },
    });
    callManagerRef.current = cm;

    const unsubFriends = backend.friends.subscribeChanges(userId, () => {
      refreshSocial().catch(() => {});
    });

    const unsubPresence = backend.signaling.subscribePresence(userId, (onlineSet) => {
      setOnlineUserIds(new Set(onlineSet));
    });

    backend.signaling.announcePresence(userId, true).catch(() => {});
    const heartbeat = setInterval(() => {
      backend.signaling.announcePresence(userId, true).catch(() => {});
    }, 4500);

    const handleBeforeUnload = () => {
      backend.signaling.announcePresence(userId, false).catch(() => {});
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    const unsubSignals = backend.signaling.subscribeSignals(userId, (ev: SignalingEvent) => {
      if (ev.type === 'typing') {
        const roomId = ev.roomId;
        setTypingByRoom((prev) => ({ ...prev, [roomId]: ev.isTyping }));
        if (typingTimersRef.current[roomId]) {
          clearTimeout(typingTimersRef.current[roomId]);
        }
        if (ev.isTyping) {
          typingTimersRef.current[roomId] = setTimeout(() => {
            setTypingByRoom((prev) => ({ ...prev, [roomId]: false }));
          }, 3500);
        }
        return;
      }
      cm.handleSignal(ev).catch(() => {});
    });

    return () => {
      unsubFriends();
      unsubPresence();
      unsubSignals();
      clearInterval(heartbeat);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      backend.signaling.announcePresence(userId, false).catch(() => {});
      cm.dispose();
      callManagerRef.current = null;
      for (const timer of Object.values(typingTimersRef.current)) {
        clearTimeout(timer);
      }
      typingTimersRef.current = {};
    };
  }, [backend, session, refreshSocial]);

  // Room summaries (last message preview + time + unread count) for every friend room
  useEffect(() => {
    if (!session || !profile) {
      setRoomSummaries({});
      return;
    }

    let active = true;
    const myId = profile.id;
    const targetLang = profile.lang;
    const unsubs: Array<() => void> = [];

    const resolvePreview = async (msg: Message): Promise<string> => {
      if (msg.lang === 'system') {
        return msg.body;
      }
      if (msg.senderId === myId || msg.lang === targetLang) {
        return msg.body;
      }
      const cached = bundle.translationCache.getCached(msg.id, targetLang);
      if (cached) return cached.translatedText;
      try {
        const translated = await bundle.translationCache.translateMessage(msg, targetLang);
        return translated.translatedText;
      } catch {
        return msg.body;
      }
    };

    const computeRoom = async (roomId: string) => {
      try {
        const list = await backend.messages.listMessages(roomId, prefs.retentionDays);
        if (!active) return;
        const lastMsg = list.length > 0 ? list[list.length - 1] : null;
        const lastReadTs = lastReadRef.current[roomId] ?? 0;
        const unreadCount = list.filter(
          (m) =>
            m.senderId !== myId &&
            m.lang !== 'system' &&
            Date.parse(m.createdAt) > lastReadTs,
        ).length;
        const preview = lastMsg ? await resolvePreview(lastMsg) : null;
        if (!active) return;
        setRoomSummaries((prev) => ({
          ...prev,
          [roomId]: {
            roomId,
            lastMessage: lastMsg,
            lastMessagePreview: preview,
            unreadCount,
          },
        }));
      } catch {
        // ignore fetch error
      }
    };

    const roomIds = friends
      .map((f) => f.friendProfile?.id)
      .filter((id): id is string => Boolean(id))
      .map((friendId) => buildRoomId(myId, friendId));

    for (const roomId of roomIds) {
      computeRoom(roomId).catch(() => {});
      const unsub = backend.messages.subscribeRoom(roomId, () => {
        computeRoom(roomId).catch(() => {});
      });
      unsubs.push(unsub);
    }

    return () => {
      active = false;
      for (const unsub of unsubs) unsub();
    };
  }, [backend.messages, bundle.translationCache, friends, prefs.retentionDays, profile, session]);

  const markRoomRead = useCallback(
    (roomId: string) => {
      if (!session || !roomId) return;
      const now = Date.now();
      setLastReadByRoom((prev) => {
        const next = { ...prev, [roomId]: now };
        lastReadRef.current = next;
        saveLastReadMap(session.userId, next);
        return next;
      });
      setRoomSummaries((prev) => {
        const existing = prev[roomId];
        if (!existing || existing.unreadCount === 0) return prev;
        return {
          ...prev,
          [roomId]: { ...existing, unreadCount: 0 },
        };
      });
    },
    [session],
  );

  // Ringtone management
  useEffect(() => {
    if (!ringtoneRef.current) {
      ringtoneRef.current = new RingtonePlayer();
    }
    if (call.state === 'ringing' && prefs.ringtoneEnabled) {
      ringtoneRef.current.start();
    } else {
      ringtoneRef.current.stop();
    }
    return () => {
      ringtoneRef.current?.stop();
    };
  }, [call.state, prefs.ringtoneEnabled]);

  // Hang up immediately if peer is removed or blocked
  useEffect(() => {
    if (call.state !== 'idle' && call.peerId) {
      const stillFriend = friends.some(
        (f) => f.userA === call.peerId || f.userB === call.peerId,
      );
      if (!stillFriend) {
        callManagerRef.current?.hangUp().catch(() => {});
      }
    }
  }, [friends, call.state, call.peerId]);

  const signInDemo = useCallback(
    async (nickname: string, lang: Language) => {
      if (!backend.auth.signInDemo) {
        throw new Error('Demo login not available in production mode');
      }
      const created = await backend.auth.signInDemo(nickname, lang);
      setUiLang(created.lang);
      return created;
    },
    [backend, setUiLang],
  );

  const signOut = useCallback(async () => {
    await callManagerRef.current?.hangUp();
    await backend.auth.signOut();
  }, [backend]);

  const updateProfile = useCallback(
    async (updates: Partial<Pick<Profile, 'displayName' | 'lang'>>) => {
      if (!session) throw new Error('Not signed in');
      const updated = await backend.profiles.updateProfile(session.userId, updates);
      setProfile(updated);
      setUiLang(updated.lang);
      return updated;
    },
    [backend, session, setUiLang],
  );

  const setRetentionDays = useCallback(
    (days: RetentionDays) => {
      if (!session) return;
      setPrefs((prev) => {
        const next = { ...prev, retentionDays: days };
        savePrefs(session.userId, next);
        return next;
      });
    },
    [session],
  );

  const setRingtoneEnabled = useCallback(
    (enabled: boolean) => {
      if (!session) return;
      setPrefs((prev) => {
        const next = { ...prev, ringtoneEnabled: enabled };
        savePrefs(session.userId, next);
        return next;
      });
    },
    [session],
  );

  const deleteAllMyMessages = useCallback(async () => {
    if (!session) return;
    await backend.messages.deleteAllMyMessages(session.userId);
    bundle.translationCache.clear();
    setRoomSummaries({});
  }, [backend, bundle.translationCache, session]);

  const deleteAccount = useCallback(async () => {
    if (!session) return;
    await callManagerRef.current?.hangUp();
    await backend.auth.deleteAccount(session.userId);
    bundle.translationCache.clear();
  }, [backend, bundle.translationCache, session]);

  const removeFriend = useCallback(
    async (friendId: string) => {
      if (!session) return;
      if (call.peerId === friendId && call.state !== 'idle') {
        await callManagerRef.current?.hangUp();
      }
      await backend.friends.removeFriend(session.userId, friendId);
      await refreshSocial();
    },
    [backend, session, call.peerId, call.state, refreshSocial],
  );

  const blockUser = useCallback(
    async (blockedId: string) => {
      if (!session) return;
      if (call.peerId === blockedId && call.state !== 'idle') {
        await callManagerRef.current?.hangUp();
      }
      await backend.friends.blockUser(session.userId, blockedId);
      await refreshSocial();
    },
    [backend, session, call.peerId, call.state, refreshSocial],
  );

  const unblockUser = useCallback(
    async (blockedId: string) => {
      if (!session) return;
      await backend.friends.unblockUser(session.userId, blockedId);
      await refreshSocial();
    },
    [backend, session, refreshSocial],
  );

  const startCall = useCallback(async (peerId: string, roomId: string) => {
    await callManagerRef.current?.startCall(peerId, roomId);
  }, []);

  const acceptIncomingCall = useCallback(async () => {
    await callManagerRef.current?.acceptIncomingCall();
  }, []);

  const declineIncomingCall = useCallback(async () => {
    await callManagerRef.current?.declineIncomingCall();
  }, []);

  const hangUp = useCallback(async () => {
    await callManagerRef.current?.hangUp();
  }, []);

  const toggleMute = useCallback(() => {
    callManagerRef.current?.toggleMute();
  }, []);

  const toggleCamera = useCallback(() => {
    callManagerRef.current?.toggleCamera();
  }, []);

  const switchCamera = useCallback(async () => {
    await callManagerRef.current?.switchCamera();
  }, []);

  const clearCallError = useCallback(() => {
    callManagerRef.current?.clearError();
  }, []);

  const sendTyping = useCallback(
    (roomId: string, toId: string, isTyping: boolean) => {
      if (!session) return;
      backend.signaling
        .sendSignal({
          type: 'typing',
          roomId,
          fromId: session.userId,
          toId,
          isTyping,
        })
        .catch(() => {});
    },
    [backend, session],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      bundle,
      demoSlot,
      loading,
      session,
      profile,
      friends,
      friendRequests,
      blocks,
      onlineUserIds,
      typingByRoom,
      roomSummaries,
      retentionDays: prefs.retentionDays,
      ringtoneEnabled: prefs.ringtoneEnabled,
      theme,
      call,
      refreshSocial,
      signInDemo,
      signOut,
      updateProfile,
      setRetentionDays,
      setRingtoneEnabled,
      setTheme,
      markRoomRead,
      deleteAllMyMessages,
      deleteAccount,
      removeFriend,
      blockUser,
      unblockUser,
      startCall,
      acceptIncomingCall,
      declineIncomingCall,
      hangUp,
      toggleMute,
      toggleCamera,
      switchCamera,
      clearCallError,
      sendTyping,
    }),
    [
      bundle,
      demoSlot,
      loading,
      session,
      profile,
      friends,
      friendRequests,
      blocks,
      onlineUserIds,
      typingByRoom,
      roomSummaries,
      prefs.retentionDays,
      prefs.ringtoneEnabled,
      theme,
      call,
      refreshSocial,
      signInDemo,
      signOut,
      updateProfile,
      setRetentionDays,
      setRingtoneEnabled,
      setTheme,
      markRoomRead,
      deleteAllMyMessages,
      deleteAccount,
      removeFriend,
      blockUser,
      unblockUser,
      startCall,
      acceptIncomingCall,
      declineIncomingCall,
      hangUp,
      toggleMute,
      toggleCamera,
      switchCamera,
      clearCallError,
      sendTyping,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
