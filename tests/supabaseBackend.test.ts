import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseBackend } from '../src/backend/supabase/SupabaseBackend';
import { SupabaseTranslator } from '../src/backend/supabase/SupabaseTranslator';

function createQueryBuilder(result: { data: unknown; error: unknown }) {
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  for (const method of ['select', 'insert', 'update', 'delete', 'upsert', 'eq', 'or', 'in', 'gte', 'order']) {
    builder[method] = vi.fn(chain);
  }
  builder.single = vi.fn(async () => result);
  builder.maybeSingle = vi.fn(async () => result);
  builder.then = (resolve: (value: unknown) => void) => resolve(result);
  return builder;
}

describe('SupabaseBackend (mocked SupabaseClient)', () => {
  it('handles auth session, magic link, Google OAuth, and deleteAccount RPC', async () => {
    const rpc = vi.fn(async () => ({ data: null, error: null }));
    const signInWithOtp = vi.fn(async () => ({ error: null }));
    const signInWithOAuth = vi.fn(async () => ({ error: null }));
    const signOut = vi.fn(async () => ({ error: null }));

    const mockClient = {
      auth: {
        getSession: vi.fn(async () => ({
          data: { session: { user: { id: 'u1', email: 'a@test.com' } } },
          error: null,
        })),
        signInWithOtp,
        signInWithOAuth,
        signOut,
        onAuthStateChange: vi.fn(() => ({
          data: { subscription: { unsubscribe: vi.fn() } },
        })),
      },
      rpc,
      from: vi.fn(),
      channel: vi.fn(),
      removeChannel: vi.fn(),
    } as unknown as SupabaseClient;

    const backend = new SupabaseBackend(mockClient);
    const session = await backend.auth.getSession();
    expect(session).toEqual({ userId: 'u1', email: 'a@test.com' });

    await backend.auth.signInWithMagicLink!('a@test.com');
    expect(signInWithOtp).toHaveBeenCalledTimes(1);

    await backend.auth.signInWithGoogle!();
    expect(signInWithOAuth).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'google' }),
    );

    await backend.auth.deleteAccount('u1');
    expect(rpc).toHaveBeenCalledWith('delete_my_account');
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('maps profiles, friend lookup RPC, accept/block RPCs, and messages with retention cutoff', async () => {
    const messageBuilder = createQueryBuilder({
      data: [
        {
          id: 'm1',
          room_id: 'u1__u2',
          sender_id: 'u1',
          body: '你好',
          lang: 'zh-TW',
          created_at: '2026-12-17T10:00:00.000Z',
        },
      ],
      error: null,
    });

    const rpc = vi.fn(async (name: string) => {
      if (name === 'lookup_profile_by_friend_code') {
        return {
          data: [
            {
              id: 'u2',
              display_name: 'Minh',
              lang: 'vi',
              friend_code: 'ABCD2345',
              created_at: '2026-12-17T00:00:00.000Z',
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });

    const mockClient = {
      auth: {
        getSession: vi.fn(),
        onAuthStateChange: vi.fn(),
        signOut: vi.fn(),
      },
      rpc,
      from: vi.fn((table: string) => {
        if (table === 'messages') return messageBuilder;
        return createQueryBuilder({ data: [], error: null });
      }),
      channel: vi.fn(() => {
        const ch = {
          on: vi.fn().mockReturnThis(),
          subscribe: vi.fn((cb?: (status: string) => void) => {
            cb?.('SUBSCRIBED');
            return ch;
          }),
          send: vi.fn(async () => 'ok'),
          track: vi.fn(async () => 'ok'),
          untrack: vi.fn(async () => 'ok'),
          presenceState: vi.fn(() => ({ u2: [{}] })),
        };
        return ch;
      }),
      removeChannel: vi.fn(),
    } as unknown as SupabaseClient;

    const backend = new SupabaseBackend(mockClient);

    const found = await backend.profiles.getProfileByFriendCode('abcd2345');
    expect(found).toEqual({
      id: 'u2',
      displayName: 'Minh',
      lang: 'vi',
      friendCode: 'ABCD2345',
      createdAt: '2026-12-17T00:00:00.000Z',
    });

    await backend.friends.respondFriendRequest('req-1', 'u1', 'accepted');
    expect(rpc).toHaveBeenCalledWith('accept_friend_request', { p_request_id: 'req-1' });

    await backend.friends.blockUser('u1', 'u2');
    expect(rpc).toHaveBeenCalledWith('block_user', { p_target_id: 'u2' });

    const msgs = await backend.messages.listMessages('u1__u2', 7);
    expect(msgs).toHaveLength(1);
    expect(msgs[0].body).toBe('你好');
    expect(messageBuilder.gte).toHaveBeenCalledWith('created_at', expect.any(String));

    await backend.signaling.sendSignal({
      type: 'call-invite',
      roomId: 'u1__u2',
      fromId: 'u1',
      toId: 'u2',
      callId: 'c1',
    });
    expect(mockClient.channel).toHaveBeenCalledWith('signal:u2', expect.any(Object));
  });
});

describe('SupabaseTranslator', () => {
  it('invokes Edge Function translate and falls back to untranslated on failure', async () => {
    const invoke = vi
      .fn()
      .mockResolvedValueOnce({
        data: { translatedText: 'Xin chào', untranslated: false },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { translatedText: '你好', untranslated: true },
        error: null,
      })
      .mockResolvedValueOnce({
        data: null,
        error: new Error('network error'),
      });

    const translator = new SupabaseTranslator({ functions: { invoke } });

    expect(await translator.translate('你好', 'zh-TW', 'vi')).toEqual({
      translatedText: 'Xin chào',
      untranslated: false,
    });
    expect(await translator.translate('你好', 'zh-TW', 'vi')).toEqual({
      translatedText: '你好',
      untranslated: true,
    });
    expect(await translator.translate('你好', 'zh-TW', 'vi')).toEqual({
      translatedText: '你好',
      untranslated: true,
    });
  });
});
