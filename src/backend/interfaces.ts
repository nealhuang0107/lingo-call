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
  TranslationResult,
} from '../types/models';

export type Unsubscribe = () => void;

export interface AuthService {
  getSession(): Promise<AuthSession | null>;
  signInDemo?(nickname: string, lang: Language): Promise<Profile>;
  signInWithMagicLink?(email: string): Promise<void>;
  signInWithGoogle?(): Promise<void>;
  signOut(): Promise<void>;
  deleteAccount(userId: string): Promise<void>;
  onAuthStateChange(listener: (session: AuthSession | null) => void): Unsubscribe;
}

export interface ProfileService {
  getProfile(userId: string): Promise<Profile | null>;
  getProfileByFriendCode(friendCode: string): Promise<Profile | null>;
  ensureProfile(userId: string, defaultName: string, defaultLang: Language): Promise<Profile>;
  updateProfile(
    userId: string,
    updates: Partial<Pick<Profile, 'displayName' | 'lang'>>,
  ): Promise<Profile>;
}

export interface FriendService {
  listFriends(userId: string): Promise<Friendship[]>;
  listFriendRequests(userId: string): Promise<FriendRequest[]>;
  listBlocks(userId: string): Promise<Block[]>;
  isBlockedBetween(userA: string, userB: string): Promise<boolean>;
  areFriends(userA: string, userB: string): Promise<boolean>;
  sendFriendRequest(fromId: string, toId: string): Promise<FriendRequest>;
  respondFriendRequest(
    requestId: string,
    userId: string,
    action: 'accepted' | 'declined',
  ): Promise<void>;
  removeFriend(userId: string, friendId: string): Promise<void>;
  blockUser(blockerId: string, blockedId: string): Promise<void>;
  unblockUser(blockerId: string, blockedId: string): Promise<void>;
  subscribeChanges(userId: string, onChange: () => void): Unsubscribe;
}

export interface MessageService {
  listMessages(roomId: string, retentionDays: RetentionDays): Promise<Message[]>;
  sendMessage(
    roomId: string,
    senderId: string,
    body: string,
    lang: MessageLang,
  ): Promise<Message>;
  deleteAllMyMessages(userId: string): Promise<void>;
  getTranslation(messageId: string, lang: Language): Promise<MessageTranslation | null>;
  saveTranslation(translation: MessageTranslation): Promise<void>;
  subscribeRoom(roomId: string, onMessage: (msg: Message) => void): Unsubscribe;
}

export interface SignalingService {
  sendSignal(event: SignalingEvent): Promise<void>;
  subscribeSignals(userId: string, onEvent: (event: SignalingEvent) => void): Unsubscribe;
  announcePresence(userId: string, online: boolean): Promise<void>;
  subscribePresence(
    userId: string,
    onPresenceChange: (onlineUserIds: Set<string>) => void,
  ): Unsubscribe;
}

export interface Backend {
  readonly mode: 'demo' | 'supabase';
  readonly auth: AuthService;
  readonly profiles: ProfileService;
  readonly friends: FriendService;
  readonly messages: MessageService;
  readonly signaling: SignalingService;
}

export interface Translator {
  translate(text: string, sourceLang: Language, targetLang: Language): Promise<TranslationResult>;
}
