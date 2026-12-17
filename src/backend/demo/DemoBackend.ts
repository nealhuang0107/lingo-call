import type {
  AuthService,
  Backend,
  FriendService,
  MessageService,
  ProfileService,
  SignalingService,
  Unsubscribe,
} from '../interfaces';
import type {
  AuthSession,
  Block,
  FriendRequest,
  Friendship,
  Language,
  Message,
  MessageLang,
  MessageTranslation,
  Profile,
  RetentionDays,
  SignalingEvent,
} from '../../types/models';
import { generateFriendCode, normalizeFriendCode } from '../../utils/friendCode';
import { parseRoomParticipants, sortUserPair } from '../../utils/roomId';
import { filterExpiredMessages } from '../../utils/retention';
import { DemoStore, type DemoStoreOptions } from './storage';

const PRESENCE_TTL_MS = 18_000;

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export class DemoBackend implements Backend {
  readonly mode = 'demo' as const;
  readonly store: DemoStore;
  readonly auth: AuthService;
  readonly profiles: ProfileService;
  readonly friends: FriendService;
  readonly messages: MessageService;
  readonly signaling: SignalingService;

  private readonly authListeners = new Set<(session: AuthSession | null) => void>();

  constructor(options: DemoStoreOptions = {}) {
    this.store = new DemoStore(options);

    this.profiles = {
      getProfile: async (userId: string) => {
        return this.store.getProfiles().find((p) => p.id === userId) ?? null;
      },

      getProfileByFriendCode: async (friendCode: string) => {
        const normalized = normalizeFriendCode(friendCode);
        return (
          this.store
            .getProfiles()
            .find((p) => normalizeFriendCode(p.friendCode) === normalized) ?? null
        );
      },

      ensureProfile: async (userId: string, defaultName: string, defaultLang: Language) => {
        const existing = this.store.getProfiles().find((p) => p.id === userId);
        if (existing) return existing;
        const profiles = this.store.getProfiles();
        const usedCodes = new Set(profiles.map((p) => p.friendCode));
        let friendCode = generateFriendCode();
        while (usedCodes.has(friendCode)) {
          friendCode = generateFriendCode();
        }
        const created: Profile = {
          id: userId,
          displayName: defaultName.trim() || 'Demo User',
          lang: defaultLang,
          friendCode,
          createdAt: new Date().toISOString(),
        };
        this.store.saveProfiles([...profiles, created]);
        return created;
      },

      updateProfile: async (userId, updates) => {
        const profiles = this.store.getProfiles();
        const idx = profiles.findIndex((p) => p.id === userId);
        if (idx === -1) {
          throw new Error('Profile not found');
        }
        const updated: Profile = {
          ...profiles[idx],
          ...(updates.displayName !== undefined
            ? { displayName: updates.displayName.trim() || profiles[idx].displayName }
            : {}),
          ...(updates.lang !== undefined ? { lang: updates.lang } : {}),
        };
        const next = [...profiles];
        next[idx] = updated;
        this.store.saveProfiles(next);
        return updated;
      },
    };

    this.auth = {
      getSession: async () => {
        const session = this.store.getSession();
        if (!session) return null;
        const profile = await this.profiles.getProfile(session.userId);
        if (!profile) {
          this.store.setSession(null);
          return null;
        }
        return session;
      },

      signInDemo: async (nickname: string, lang: Language) => {
        const trimmed = nickname.trim();
        if (!trimmed) {
          throw new Error('Nickname is required');
        }
        const userId = createId();
        const profile = await this.profiles.ensureProfile(userId, trimmed, lang);
        const session: AuthSession = { userId: profile.id };
        this.store.setSession(session);
        this.notifyAuth(session);
        return profile;
      },

      signOut: async () => {
        const session = this.store.getSession();
        if (session) {
          this.store.setUserPresence(session.userId, false);
        }
        this.store.setSession(null);
        this.notifyAuth(null);
      },

      deleteAccount: async (userId: string) => {
        this.store.setUserPresence(userId, false);
        this.store.saveProfiles(this.store.getProfiles().filter((p) => p.id !== userId));
        this.store.saveFriendRequests(
          this.store.getFriendRequests().filter((r) => r.fromId !== userId && r.toId !== userId),
        );
        this.store.saveFriendships(
          this.store.getFriendships().filter((f) => f.userA !== userId && f.userB !== userId),
        );
        this.store.saveBlocks(
          this.store
            .getBlocks()
            .filter((b) => b.blockerId !== userId && b.blockedId !== userId),
        );
        const remainingMessages = this.store.getMessages().filter((m) => {
          const participants = parseRoomParticipants(m.roomId);
          return m.senderId !== userId && !(participants && participants.includes(userId));
        });
        this.store.saveMessages(remainingMessages);
        this.store.setSession(null);
        this.notifyAuth(null);
      },

      onAuthStateChange: (listener): Unsubscribe => {
        this.authListeners.add(listener);
        return () => {
          this.authListeners.delete(listener);
        };
      },
    };

    this.friends = {
      listFriends: async (userId: string) => {
        const profilesMap = new Map(this.store.getProfiles().map((p) => [p.id, p]));
        return this.store
          .getFriendships()
          .filter((f) => f.userA === userId || f.userB === userId)
          .map((f) => {
            const friendId = f.userA === userId ? f.userB : f.userA;
            return {
              ...f,
              friendProfile: profilesMap.get(friendId),
            };
          })
          .filter((f) => Boolean(f.friendProfile));
      },

      listFriendRequests: async (userId: string) => {
        const profilesMap = new Map(this.store.getProfiles().map((p) => [p.id, p]));
        return this.store
          .getFriendRequests()
          .filter((r) => (r.fromId === userId || r.toId === userId) && r.status === 'pending')
          .map((r) => ({
            ...r,
            fromProfile: profilesMap.get(r.fromId),
            toProfile: profilesMap.get(r.toId),
          }));
      },

      listBlocks: async (userId: string) => {
        const profilesMap = new Map(this.store.getProfiles().map((p) => [p.id, p]));
        return this.store
          .getBlocks()
          .filter((b) => b.blockerId === userId)
          .map((b) => ({
            ...b,
            blockedProfile: profilesMap.get(b.blockedId),
          }));
      },

      isBlockedBetween: async (userA: string, userB: string) => {
        return this.isBlockedBetweenSync(userA, userB);
      },

      areFriends: async (userA: string, userB: string) => {
        return this.areFriendsSync(userA, userB);
      },

      sendFriendRequest: async (fromId: string, toId: string) => {
        if (fromId === toId) {
          throw new Error('CANNOT_ADD_SELF');
        }
        if (this.isBlockedBetweenSync(fromId, toId)) {
          throw new Error('USER_BLOCKED');
        }
        if (this.areFriendsSync(fromId, toId)) {
          throw new Error('ALREADY_FRIENDS');
        }

        const requests = this.store.getFriendRequests();
        const existingSame = requests.find(
          (r) => r.fromId === fromId && r.toId === toId && r.status === 'pending',
        );
        if (existingSame) return existingSame;

        const inverse = requests.find(
          (r) => r.fromId === toId && r.toId === fromId && r.status === 'pending',
        );
        if (inverse) {
          await this.friends.respondFriendRequest(inverse.id, fromId, 'accepted');
          return { ...inverse, status: 'accepted' };
        }

        const created: FriendRequest = {
          id: createId(),
          fromId,
          toId,
          status: 'pending',
          createdAt: new Date().toISOString(),
        };
        this.store.saveFriendRequests([...requests, created]);
        return created;
      },

      respondFriendRequest: async (requestId, userId, action) => {
        const requests = this.store.getFriendRequests();
        const idx = requests.findIndex((r) => r.id === requestId);
        if (idx === -1) throw new Error('REQUEST_NOT_FOUND');
        const req = requests[idx];
        if (req.toId !== userId) throw new Error('UNAUTHORIZED');
        if (req.status !== 'pending') return;

        if (action === 'accepted' && this.isBlockedBetweenSync(req.fromId, req.toId)) {
          throw new Error('USER_BLOCKED');
        }

        const updatedRequests = [...requests];
        updatedRequests[idx] = { ...req, status: action };
        this.store.saveFriendRequests(updatedRequests);

        if (action === 'accepted' && !this.areFriendsSync(req.fromId, req.toId)) {
          const [userA, userB] = sortUserPair(req.fromId, req.toId);
          const friendship: Friendship = {
            userA,
            userB,
            createdAt: new Date().toISOString(),
          };
          this.store.saveFriendships([...this.store.getFriendships(), friendship]);
        }
      },

      removeFriend: async (userId: string, friendId: string) => {
        const [userA, userB] = sortUserPair(userId, friendId);
        this.store.saveFriendships(
          this.store.getFriendships().filter((f) => !(f.userA === userA && f.userB === userB)),
        );
      },

      blockUser: async (blockerId: string, blockedId: string) => {
        if (blockerId === blockedId) return;
        const blocks = this.store.getBlocks();
        const exists = blocks.some(
          (b) => b.blockerId === blockerId && b.blockedId === blockedId,
        );
        if (!exists) {
          const block: Block = {
            blockerId,
            blockedId,
            createdAt: new Date().toISOString(),
          };
          this.store.saveBlocks([...blocks, block]);
        }

        // Remove friendship & pending requests between them
        const [userA, userB] = sortUserPair(blockerId, blockedId);
        this.store.saveFriendships(
          this.store.getFriendships().filter((f) => !(f.userA === userA && f.userB === userB)),
        );
        this.store.saveFriendRequests(
          this.store
            .getFriendRequests()
            .filter(
              (r) =>
                !(
                  (r.fromId === blockerId && r.toId === blockedId) ||
                  (r.fromId === blockedId && r.toId === blockerId)
                ),
            ),
        );
      },

      unblockUser: async (blockerId: string, blockedId: string) => {
        this.store.saveBlocks(
          this.store
            .getBlocks()
            .filter((b) => !(b.blockerId === blockerId && b.blockedId === blockedId)),
        );
      },

      subscribeChanges: (_userId, onChange): Unsubscribe => {
        return this.store.subscribe((payload) => {
          if (
            payload.kind === 'db-changed' &&
            (payload.table === 'profiles' ||
              payload.table === 'friend_requests' ||
              payload.table === 'friendships' ||
              payload.table === 'blocks')
          ) {
            onChange();
          }
        });
      },
    };

    this.messages = {
      listMessages: async (roomId: string, retentionDays: RetentionDays) => {
        const roomMessages = this.store
          .getMessages()
          .filter((m) => m.roomId === roomId)
          .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
        return filterExpiredMessages(roomMessages, retentionDays);
      },

      sendMessage: async (
        roomId: string,
        senderId: string,
        body: string,
        lang: MessageLang,
      ) => {
        const participants = parseRoomParticipants(roomId);
        if (!participants || !participants.includes(senderId)) {
          throw new Error('INVALID_ROOM');
        }
        const otherId = participants[0] === senderId ? participants[1] : participants[0];
        if (this.isBlockedBetweenSync(senderId, otherId) || !this.areFriendsSync(senderId, otherId)) {
          throw new Error('NOT_FRIENDS_OR_BLOCKED');
        }

        const msg: Message = {
          id: createId(),
          roomId,
          senderId,
          body,
          lang,
          createdAt: new Date().toISOString(),
        };
        this.store.saveMessages([...this.store.getMessages(), msg]);
        this.store.broadcast({ kind: 'message', message: msg }, false);
        return msg;
      },

      deleteAllMyMessages: async (userId: string) => {
        const all = this.store.getMessages();
        const deletedIds = new Set(all.filter((m) => m.senderId === userId).map((m) => m.id));
        this.store.saveMessages(all.filter((m) => m.senderId !== userId));
        this.store.saveTranslations(
          this.store.getTranslations().filter((t) => !deletedIds.has(t.messageId)),
        );
      },

      getTranslation: async (messageId: string, lang: Language) => {
        return (
          this.store
            .getTranslations()
            .find((t) => t.messageId === messageId && t.lang === lang) ?? null
        );
      },

      saveTranslation: async (translation: MessageTranslation) => {
        const list = this.store.getTranslations();
        const exists = list.some(
          (t) => t.messageId === translation.messageId && t.lang === translation.lang,
        );
        if (exists) return;
        this.store.saveTranslations([...list, translation]);
      },

      subscribeRoom: (roomId: string, onMessage: (msg: Message) => void): Unsubscribe => {
        const seen = new Set(
          this.store
            .getMessages()
            .filter((m) => m.roomId === roomId)
            .map((m) => m.id),
        );
        return this.store.subscribe((payload) => {
          if (payload.kind === 'message' && payload.message.roomId === roomId) {
            if (!seen.has(payload.message.id)) {
              seen.add(payload.message.id);
              onMessage(payload.message);
            }
          } else if (payload.kind === 'db-changed' && payload.table === 'messages') {
            const roomMsgs = this.store.getMessages().filter((m) => m.roomId === roomId);
            for (const m of roomMsgs) {
              if (!seen.has(m.id)) {
                seen.add(m.id);
                onMessage(m);
              }
            }
          }
        });
      },
    };

    this.signaling = {
      sendSignal: async (event: SignalingEvent) => {
        const alwaysAllow = event.type === 'call-end' || event.type === 'call-decline';
        if (!alwaysAllow) {
          if (
            this.isBlockedBetweenSync(event.fromId, event.toId) ||
            !this.areFriendsSync(event.fromId, event.toId)
          ) {
            throw new Error('NOT_FRIENDS_OR_BLOCKED');
          }
        }
        this.store.broadcast({ kind: 'signal', event }, false);
      },

      subscribeSignals: (userId: string, onEvent: (event: SignalingEvent) => void): Unsubscribe => {
        return this.store.subscribe((payload) => {
          if (payload.kind !== 'signal') return;
          const ev = payload.event;
          if (ev.toId !== userId) return;
          const alwaysAllow = ev.type === 'call-end' || ev.type === 'call-decline';
          if (!alwaysAllow && this.isBlockedBetweenSync(userId, ev.fromId)) {
            return;
          }
          onEvent(ev);
        });
      },

      announcePresence: async (userId: string, online: boolean) => {
        this.store.setUserPresence(userId, online);
      },

      subscribePresence: (
        userId: string,
        onPresenceChange: (onlineUserIds: Set<string>) => void,
      ): Unsubscribe => {
        const computeOnline = (): Set<string> => {
          const now = Date.now();
          const map = this.store.getPresenceMap();
          const result = new Set<string>();
          for (const [uid, ts] of Object.entries(map)) {
            if (now - ts <= PRESENCE_TTL_MS && !this.isBlockedBetweenSync(userId, uid)) {
              result.add(uid);
            }
          }
          return result;
        };

        onPresenceChange(computeOnline());
        const unsub = this.store.subscribe((payload) => {
          if (
            payload.kind === 'presence' ||
            (payload.kind === 'db-changed' &&
              (payload.table === 'presence' || payload.table === 'blocks'))
          ) {
            onPresenceChange(computeOnline());
          }
        });
        const interval = setInterval(() => onPresenceChange(computeOnline()), 5000);
        return () => {
          unsub();
          clearInterval(interval);
        };
      },
    };
  }

  private notifyAuth(session: AuthSession | null): void {
    for (const listener of this.authListeners) {
      listener(session);
    }
  }

  private isBlockedBetweenSync(userA: string, userB: string): boolean {
    return this.store
      .getBlocks()
      .some(
        (b) =>
          (b.blockerId === userA && b.blockedId === userB) ||
          (b.blockerId === userB && b.blockedId === userA),
      );
  }

  private areFriendsSync(userA: string, userB: string): boolean {
    if (userA === userB) return false;
    const [a, b] = sortUserPair(userA, userB);
    return this.store.getFriendships().some((f) => f.userA === a && f.userB === b);
  }
}
