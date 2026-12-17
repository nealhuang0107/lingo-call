import type {
  AuthSession,
  Block,
  FriendRequest,
  Friendship,
  Message,
  MessageTranslation,
  Profile,
  SignalingEvent,
} from '../../types/models';

export const DEMO_CHANNEL_NAME = 'lingo-call-demo';
export const DEMO_DB_PREFIX = 'lingo-call:demo:db:';
export const DEMO_SESSION_PREFIX = 'lingo-call:demo:session:';
const TAB_SLOT_KEY = 'lingo-call:demo:tab-slot';

export const DB_KEYS = {
  profiles: `${DEMO_DB_PREFIX}profiles`,
  friendRequests: `${DEMO_DB_PREFIX}friend_requests`,
  friendships: `${DEMO_DB_PREFIX}friendships`,
  blocks: `${DEMO_DB_PREFIX}blocks`,
  messages: `${DEMO_DB_PREFIX}messages`,
  translations: `${DEMO_DB_PREFIX}translations`,
  presence: `${DEMO_DB_PREFIX}presence`,
} as const;

export type DemoBroadcastPayload =
  | { kind: 'db-changed'; table: string }
  | { kind: 'message'; message: Message }
  | { kind: 'signal'; event: SignalingEvent }
  | { kind: 'presence'; userId: string; online: boolean };

export function sanitizeSlot(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return cleaned || 'default';
}

export function resolveDemoSlot(): string {
  if (typeof window === 'undefined') return 'default';
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('as');
  if (fromQuery && fromQuery.trim()) {
    const slot = sanitizeSlot(fromQuery);
    try {
      window.sessionStorage.setItem(TAB_SLOT_KEY, slot);
    } catch {
      // ignore storage errors
    }
    return slot;
  }

  try {
    const fromTab = window.sessionStorage.getItem(TAB_SLOT_KEY);
    if (fromTab) return sanitizeSlot(fromTab);
  } catch {
    // ignore storage errors
  }

  return 'default';
}

export interface DemoStoreOptions {
  storage?: Storage;
  slot?: string;
  channelName?: string;
}

export class DemoStore {
  readonly slot: string;
  private readonly storage: Storage;
  private readonly channel: BroadcastChannel | null;
  private readonly listeners = new Set<(payload: DemoBroadcastPayload) => void>();
  private readonly storageHandler: ((event: StorageEvent) => void) | null = null;

  constructor(options: DemoStoreOptions = {}) {
    this.slot = sanitizeSlot(options.slot ?? resolveDemoSlot());
    this.storage = options.storage ?? window.localStorage;

    const channelName = options.channelName ?? DEMO_CHANNEL_NAME;
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(channelName);
      this.channel.onmessage = (event: MessageEvent<DemoBroadcastPayload>) => {
        if (!event.data) return;
        this.emitLocal(event.data);
      };
    } else {
      this.channel = null;
    }

    if (typeof window !== 'undefined') {
      this.storageHandler = (event: StorageEvent) => {
        if (!event.key || !event.key.startsWith(DEMO_DB_PREFIX)) return;
        this.emitLocal({ kind: 'db-changed', table: event.key.slice(DEMO_DB_PREFIX.length) });
      };
      window.addEventListener('storage', this.storageHandler);
    }
  }

  private emitLocal(payload: DemoBroadcastPayload): void {
    for (const listener of this.listeners) {
      listener(payload);
    }
  }

  broadcast(payload: DemoBroadcastPayload, includeSelf = false): void {
    if (this.channel) {
      this.channel.postMessage(payload);
    }
    if (includeSelf) {
      this.emitLocal(payload);
    }
  }

  subscribe(listener: (payload: DemoBroadcastPayload) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispose(): void {
    if (this.channel) {
      this.channel.close();
    }
    if (this.storageHandler && typeof window !== 'undefined') {
      window.removeEventListener('storage', this.storageHandler);
    }
    this.listeners.clear();
  }

  private readJson<T>(key: string, fallback: T): T {
    try {
      const raw = this.storage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  private writeJson<T>(key: string, value: T): void {
    this.storage.setItem(key, JSON.stringify(value));
  }

  getSession(): AuthSession | null {
    return this.readJson<AuthSession | null>(`${DEMO_SESSION_PREFIX}${this.slot}`, null);
  }

  setSession(session: AuthSession | null): void {
    const key = `${DEMO_SESSION_PREFIX}${this.slot}`;
    if (!session) {
      this.storage.removeItem(key);
    } else {
      this.writeJson(key, session);
    }
  }

  getProfiles(): Profile[] {
    return this.readJson<Profile[]>(DB_KEYS.profiles, []);
  }

  saveProfiles(profiles: Profile[]): void {
    this.writeJson(DB_KEYS.profiles, profiles);
    this.broadcast({ kind: 'db-changed', table: 'profiles' }, true);
  }

  getFriendRequests(): FriendRequest[] {
    return this.readJson<FriendRequest[]>(DB_KEYS.friendRequests, []);
  }

  saveFriendRequests(requests: FriendRequest[]): void {
    this.writeJson(DB_KEYS.friendRequests, requests);
    this.broadcast({ kind: 'db-changed', table: 'friend_requests' }, true);
  }

  getFriendships(): Friendship[] {
    return this.readJson<Friendship[]>(DB_KEYS.friendships, []);
  }

  saveFriendships(friendships: Friendship[]): void {
    this.writeJson(DB_KEYS.friendships, friendships);
    this.broadcast({ kind: 'db-changed', table: 'friendships' }, true);
  }

  getBlocks(): Block[] {
    return this.readJson<Block[]>(DB_KEYS.blocks, []);
  }

  saveBlocks(blocks: Block[]): void {
    this.writeJson(DB_KEYS.blocks, blocks);
    this.broadcast({ kind: 'db-changed', table: 'blocks' }, true);
  }

  getMessages(): Message[] {
    return this.readJson<Message[]>(DB_KEYS.messages, []);
  }

  saveMessages(messages: Message[]): void {
    this.writeJson(DB_KEYS.messages, messages);
    this.broadcast({ kind: 'db-changed', table: 'messages' }, true);
  }

  getTranslations(): MessageTranslation[] {
    return this.readJson<MessageTranslation[]>(DB_KEYS.translations, []);
  }

  saveTranslations(translations: MessageTranslation[]): void {
    this.writeJson(DB_KEYS.translations, translations);
  }

  getPresenceMap(): Record<string, number> {
    return this.readJson<Record<string, number>>(DB_KEYS.presence, {});
  }

  setUserPresence(userId: string, online: boolean): void {
    const map = this.getPresenceMap();
    if (online) {
      map[userId] = Date.now();
    } else {
      delete map[userId];
    }
    this.writeJson(DB_KEYS.presence, map);
    this.broadcast({ kind: 'presence', userId, online }, true);
  }
}
