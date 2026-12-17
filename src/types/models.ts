export type Language = 'zh-TW' | 'en' | 'vi';

export const SUPPORTED_LANGUAGES: readonly Language[] = ['zh-TW', 'en', 'vi'] as const;

export type RetentionDays = 1 | 7 | 30;

export const RETENTION_OPTIONS: readonly RetentionDays[] = [1, 7, 30] as const;

export type MessageLang = Language | 'system';

export type SystemMessageCode = 'missed_call' | 'call_declined';

export interface Profile {
  id: string;
  displayName: string;
  lang: Language;
  friendCode: string;
  createdAt: string;
}

export type FriendRequestStatus = 'pending' | 'accepted' | 'declined';

export interface FriendRequest {
  id: string;
  fromId: string;
  toId: string;
  status: FriendRequestStatus;
  createdAt: string;
  fromProfile?: Profile;
  toProfile?: Profile;
}

export interface Friendship {
  userA: string;
  userB: string;
  createdAt: string;
  friendProfile?: Profile;
}

export interface Block {
  blockerId: string;
  blockedId: string;
  createdAt: string;
  blockedProfile?: Profile;
}

export interface Message {
  id: string;
  roomId: string;
  senderId: string;
  body: string;
  lang: MessageLang;
  createdAt: string;
}

export interface MessageTranslation {
  messageId: string;
  lang: Language;
  text: string;
  untranslated?: boolean;
}

export interface TranslationResult {
  translatedText: string;
  untranslated: boolean;
}

export type SignalingEvent =
  | { type: 'call-invite'; roomId: string; fromId: string; toId: string; callId: string }
  | { type: 'call-accept'; roomId: string; fromId: string; toId: string; callId: string }
  | { type: 'call-decline'; roomId: string; fromId: string; toId: string; callId: string }
  | { type: 'call-end'; roomId: string; fromId: string; toId: string; callId: string; reason?: string }
  | {
      type: 'webrtc-offer';
      roomId: string;
      fromId: string;
      toId: string;
      callId: string;
      sdp: RTCSessionDescriptionInit;
      iceRestart?: boolean;
    }
  | {
      type: 'webrtc-answer';
      roomId: string;
      fromId: string;
      toId: string;
      callId: string;
      sdp: RTCSessionDescriptionInit;
    }
  | {
      type: 'webrtc-ice';
      roomId: string;
      fromId: string;
      toId: string;
      callId: string;
      candidate: RTCIceCandidateInit;
    }
  | {
      type: 'webrtc-ice-restart-request';
      roomId: string;
      fromId: string;
      toId: string;
      callId: string;
    }
  | {
      type: 'typing';
      roomId: string;
      fromId: string;
      toId: string;
      isTyping: boolean;
    };

export interface AuthSession {
  userId: string;
  email?: string;
}

export type CallState =
  | 'idle'
  | 'starting_media'
  | 'calling'
  | 'ringing'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'failed';
