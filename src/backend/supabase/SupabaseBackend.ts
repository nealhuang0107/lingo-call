import type { SupabaseClient, RealtimeChannel } from '@supabase/supabase-js';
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
import { getRetentionCutoff } from '../../utils/retention';
import { sortUserPair } from '../../utils/roomId';

interface ProfileRow {
  id: string;
  display_name: string;
  lang: Language;
  friend_code: string;
  created_at: string;
}

interface FriendRequestRow {
  id: string;
  from_id: string;
  to_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
}

interface FriendshipRow {
  user_a: string;
  user_b: string;
  created_at: string;
}

interface BlockRow {
  blocker_id: string;
  blocked_id: string;
  created_at: string;
}

interface MessageRow {
  id: string;
  room_id: string;
  sender_id: string;
  body: string;
  lang: MessageLang;
  created_at: string;
}

interface TranslationRow {
  message_id: string;
  lang: Language;
  text: string;
}

function mapProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    displayName: row.display_name,
    lang: row.lang,
    friendCode: row.friend_code,
    createdAt: row.created_at,
  };
}

function mapMessage(row: MessageRow): Message {
  return {
    id: row.id,
    roomId: row.room_id,
    senderId: row.sender_id,
    body: row.body,
    lang: row.lang,
    createdAt: row.created_at,
  };
}

export class SupabaseBackend implements Backend {
  readonly mode = 'supabase' as const;
  readonly auth: AuthService;
  readonly profiles: ProfileService;
  readonly friends: FriendService;
  readonly messages: MessageService;
  readonly signaling: SignalingService;

  private presenceChannel: RealtimeChannel | null = null;

  constructor(private readonly client: SupabaseClient) {
    this.profiles = {
      getProfile: async (userId: string) => {
        const { data, error } = await this.client
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle();
        if (error) throw error;
        return data ? mapProfile(data as ProfileRow) : null;
      },

      getProfileByFriendCode: async (friendCode: string) => {
        const normalized = normalizeFriendCode(friendCode);
        const { data, error } = await this.client.rpc('lookup_profile_by_friend_code', {
          p_code: normalized,
        });
        if (error) throw error;
        const rows = Array.isArray(data) ? (data as ProfileRow[]) : data ? [data as ProfileRow] : [];
        return rows[0] ? mapProfile(rows[0]) : null;
      },

      ensureProfile: async (userId: string, defaultName: string, defaultLang: Language) => {
        const existing = await this.profiles.getProfile(userId);
        if (existing) return existing;

        const { data, error } = await this.client
          .from('profiles')
          .insert({
            id: userId,
            display_name: defaultName.trim() || 'User',
            lang: defaultLang,
            friend_code: generateFriendCode(),
          })
          .select()
          .single();

        if (error) throw error;
        return mapProfile(data as ProfileRow);
      },

      updateProfile: async (userId, updates) => {
        const patch: Record<string, unknown> = {};
        if (updates.displayName !== undefined) {
          patch.display_name = updates.displayName.trim();
        }
        if (updates.lang !== undefined) {
          patch.lang = updates.lang;
        }

        const { data, error } = await this.client
          .from('profiles')
          .update(patch)
          .eq('id', userId)
          .select()
          .single();
        if (error) throw error;
        return mapProfile(data as ProfileRow);
      },
    };

    this.auth = {
      getSession: async (): Promise<AuthSession | null> => {
        const { data, error } = await this.client.auth.getSession();
        if (error || !data.session?.user) return null;
        return {
          userId: data.session.user.id,
          email: data.session.user.email,
        };
      },

      signInWithMagicLink: async (email: string) => {
        const redirectTo =
          typeof window !== 'undefined'
            ? `${window.location.origin}${window.location.pathname}`
            : undefined;
        const { error } = await this.client.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: redirectTo },
        });
        if (error) throw error;
      },

      signInWithGoogle: async () => {
        const redirectTo =
          typeof window !== 'undefined'
            ? `${window.location.origin}${window.location.pathname}`
            : undefined;
        const { error } = await this.client.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo },
        });
        if (error) throw error;
      },

      signOut: async () => {
        if (this.presenceChannel) {
          await this.client.removeChannel(this.presenceChannel);
          this.presenceChannel = null;
        }
        const { error } = await this.client.auth.signOut();
        if (error) throw error;
      },

      deleteAccount: async (_userId: string) => {
        const { error } = await this.client.rpc('delete_my_account');
        if (error) throw error;
        await this.auth.signOut();
      },

      onAuthStateChange: (listener): Unsubscribe => {
        const { data } = this.client.auth.onAuthStateChange((_event, session) => {
          if (session?.user) {
            listener({ userId: session.user.id, email: session.user.email });
          } else {
            listener(null);
          }
        });
        return () => {
          data.subscription.unsubscribe();
        };
      },
    };

    this.friends = {
      listFriends: async (userId: string): Promise<Friendship[]> => {
        const { data, error } = await this.client
          .from('friendships')
          .select('*')
          .or(`user_a.eq.${userId},user_b.eq.${userId}`);
        if (error) throw error;
        const rows = (data ?? []) as FriendshipRow[];
        if (rows.length === 0) return [];

        const friendIds = rows.map((r) => (r.user_a === userId ? r.user_b : r.user_a));
        const { data: profileRows, error: profileErr } = await this.client
          .from('profiles')
          .select('*')
          .in('id', friendIds);
        if (profileErr) throw profileErr;

        const profileMap = new Map(
          ((profileRows ?? []) as ProfileRow[]).map((p) => [p.id, mapProfile(p)]),
        );

        return rows.map((r) => {
          const friendId = r.user_a === userId ? r.user_b : r.user_a;
          return {
            userA: r.user_a,
            userB: r.user_b,
            createdAt: r.created_at,
            friendProfile: profileMap.get(friendId),
          };
        });
      },

      listFriendRequests: async (userId: string): Promise<FriendRequest[]> => {
        const { data, error } = await this.client
          .from('friend_requests')
          .select('*')
          .eq('status', 'pending')
          .or(`from_id.eq.${userId},to_id.eq.${userId}`);
        if (error) throw error;
        const rows = (data ?? []) as FriendRequestRow[];
        if (rows.length === 0) return [];

        const ids = Array.from(new Set(rows.flatMap((r) => [r.from_id, r.to_id])));
        const { data: profileRows, error: profileErr } = await this.client
          .from('profiles')
          .select('*')
          .in('id', ids);
        if (profileErr) throw profileErr;

        const profileMap = new Map(
          ((profileRows ?? []) as ProfileRow[]).map((p) => [p.id, mapProfile(p)]),
        );

        return rows.map((r) => ({
          id: r.id,
          fromId: r.from_id,
          toId: r.to_id,
          status: r.status,
          createdAt: r.created_at,
          fromProfile: profileMap.get(r.from_id),
          toProfile: profileMap.get(r.to_id),
        }));
      },

      listBlocks: async (userId: string): Promise<Block[]> => {
        const { data, error } = await this.client
          .from('blocks')
          .select('*')
          .eq('blocker_id', userId);
        if (error) throw error;
        const rows = (data ?? []) as BlockRow[];
        if (rows.length === 0) return [];

        const blockedIds = rows.map((r) => r.blocked_id);
        const { data: profileRows } = await this.client
          .from('profiles')
          .select('*')
          .in('id', blockedIds);
        const profileMap = new Map(
          ((profileRows ?? []) as ProfileRow[]).map((p) => [p.id, mapProfile(p)]),
        );

        return rows.map((r) => ({
          blockerId: r.blocker_id,
          blockedId: r.blocked_id,
          createdAt: r.created_at,
          blockedProfile: profileMap.get(r.blocked_id),
        }));
      },

      isBlockedBetween: async (userA: string, userB: string) => {
        const { data, error } = await this.client.rpc('is_blocked_between', {
          u1: userA,
          u2: userB,
        });
        if (error) throw error;
        return Boolean(data);
      },

      areFriends: async (userA: string, userB: string) => {
        const { data, error } = await this.client.rpc('are_friends', {
          u1: userA,
          u2: userB,
        });
        if (error) throw error;
        return Boolean(data);
      },

      sendFriendRequest: async (fromId: string, toId: string): Promise<FriendRequest> => {
        if (fromId === toId) throw new Error('CANNOT_ADD_SELF');
        const { data, error } = await this.client
          .from('friend_requests')
          .insert({ from_id: fromId, to_id: toId, status: 'pending' })
          .select()
          .single();
        if (error) throw error;
        const row = data as FriendRequestRow;
        return {
          id: row.id,
          fromId: row.from_id,
          toId: row.to_id,
          status: row.status,
          createdAt: row.created_at,
        };
      },

      respondFriendRequest: async (requestId, _userId, action) => {
        if (action === 'accepted') {
          const { error } = await this.client.rpc('accept_friend_request', {
            p_request_id: requestId,
          });
          if (error) throw error;
          return;
        }
        const { error } = await this.client
          .from('friend_requests')
          .update({ status: 'declined' })
          .eq('id', requestId);
        if (error) throw error;
      },

      removeFriend: async (userId: string, friendId: string) => {
        const [userA, userB] = sortUserPair(userId, friendId);
        const { error } = await this.client
          .from('friendships')
          .delete()
          .eq('user_a', userA)
          .eq('user_b', userB);
        if (error) throw error;
      },

      blockUser: async (_blockerId: string, blockedId: string) => {
        const { error } = await this.client.rpc('block_user', { p_target_id: blockedId });
        if (error) throw error;
      },

      unblockUser: async (blockerId: string, blockedId: string) => {
        const { error } = await this.client
          .from('blocks')
          .delete()
          .eq('blocker_id', blockerId)
          .eq('blocked_id', blockedId);
        if (error) throw error;
      },

      subscribeChanges: (userId: string, onChange: () => void): Unsubscribe => {
        const channel = this.client
          .channel(`friends:${userId}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'friend_requests' },
            () => onChange(),
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'friendships' },
            () => onChange(),
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'blocks' },
            () => onChange(),
          )
          .subscribe();

        return () => {
          this.client.removeChannel(channel);
        };
      },
    };

    this.messages = {
      listMessages: async (roomId: string, retentionDays: RetentionDays): Promise<Message[]> => {
        const cutoffIso = new Date(getRetentionCutoff(retentionDays)).toISOString();
        const { data, error } = await this.client
          .from('messages')
          .select('*')
          .eq('room_id', roomId)
          .gte('created_at', cutoffIso)
          .order('created_at', { ascending: true });
        if (error) throw error;
        return ((data ?? []) as MessageRow[]).map(mapMessage);
      },

      sendMessage: async (
        roomId: string,
        senderId: string,
        body: string,
        lang: MessageLang,
      ): Promise<Message> => {
        const { data, error } = await this.client
          .from('messages')
          .insert({
            room_id: roomId,
            sender_id: senderId,
            body,
            lang,
          })
          .select()
          .single();
        if (error) throw error;
        return mapMessage(data as MessageRow);
      },

      deleteAllMyMessages: async (_userId: string) => {
        const { error } = await this.client.rpc('delete_my_messages');
        if (error) throw error;
      },

      getTranslation: async (
        messageId: string,
        lang: Language,
      ): Promise<MessageTranslation | null> => {
        const { data, error } = await this.client
          .from('message_translations')
          .select('*')
          .eq('message_id', messageId)
          .eq('lang', lang)
          .maybeSingle();
        if (error) throw error;
        if (!data) return null;
        const row = data as TranslationRow;
        return {
          messageId: row.message_id,
          lang: row.lang,
          text: row.text,
          untranslated: false,
        };
      },

      saveTranslation: async (translation: MessageTranslation) => {
        const { error } = await this.client.from('message_translations').upsert(
          {
            message_id: translation.messageId,
            lang: translation.lang,
            text: translation.text,
          },
          { onConflict: 'message_id,lang' },
        );
        if (error) throw error;
      },

      subscribeRoom: (roomId: string, onMessage: (msg: Message) => void): Unsubscribe => {
        const channel = this.client
          .channel(`room:${roomId}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'messages',
              filter: `room_id=eq.${roomId}`,
            },
            (payload) => {
              if (payload.new) {
                onMessage(mapMessage(payload.new as MessageRow));
              }
            },
          )
          .subscribe();

        return () => {
          this.client.removeChannel(channel);
        };
      },
    };

    this.signaling = {
      sendSignal: async (event: SignalingEvent) => {
        const channel = this.client.channel(`signal:${event.toId}`, {
          config: { broadcast: { self: false } },
        });
        await new Promise<void>((resolve, reject) => {
          channel.subscribe((status) => {
            if (status === 'SUBSCRIBED') {
              channel
                .send({ type: 'broadcast', event: 'signal', payload: event })
                .then(() => {
                  this.client.removeChannel(channel);
                  resolve();
                })
                .catch((err) => {
                  this.client.removeChannel(channel);
                  reject(err);
                });
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
              this.client.removeChannel(channel);
              reject(new Error(`Signal channel error: ${status}`));
            }
          });
        });
      },

      subscribeSignals: (userId: string, onEvent: (event: SignalingEvent) => void): Unsubscribe => {
        const channel = this.client
          .channel(`signal:${userId}`, {
            config: { broadcast: { self: false } },
          })
          .on('broadcast', { event: 'signal' }, ({ payload }) => {
            if (payload) {
              onEvent(payload as SignalingEvent);
            }
          })
          .subscribe();

        return () => {
          this.client.removeChannel(channel);
        };
      },

      announcePresence: async (userId: string, online: boolean) => {
        if (!online) {
          if (this.presenceChannel) {
            await this.presenceChannel.untrack();
          }
          return;
        }
        if (this.presenceChannel) {
          await this.presenceChannel.track({ userId, onlineAt: new Date().toISOString() });
        }
      },

      subscribePresence: (
        userId: string,
        onPresenceChange: (onlineUserIds: Set<string>) => void,
      ): Unsubscribe => {
        const channel = this.client.channel('presence:lingo-call', {
          config: { presence: { key: userId } },
        });
        this.presenceChannel = channel;

        const emitState = () => {
          const state = channel.presenceState();
          onPresenceChange(new Set(Object.keys(state)));
        };

        channel
          .on('presence', { event: 'sync' }, emitState)
          .on('presence', { event: 'join' }, emitState)
          .on('presence', { event: 'leave' }, emitState)
          .subscribe(async (status) => {
            if (status === 'SUBSCRIBED') {
              await channel.track({ userId, onlineAt: new Date().toISOString() });
            }
          });

        return () => {
          this.client.removeChannel(channel);
          if (this.presenceChannel === channel) {
            this.presenceChannel = null;
          }
        };
      },
    };
  }
}
