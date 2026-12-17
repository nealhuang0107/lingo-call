import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DemoBackend } from '../src/backend/demo/DemoBackend';
import { buildRoomId } from '../src/utils/roomId';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (idx: number) => Array.from(map.keys())[idx] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('DemoBackend friend, messaging, and block flows', () => {
  let storage: Storage;
  let backendA: DemoBackend;
  let backendB: DemoBackend;

  beforeEach(() => {
    storage = createMemoryStorage();
    backendA = new DemoBackend({ storage, slot: 'alice', channelName: 'test-demo-channel' });
    backendB = new DemoBackend({ storage, slot: 'bob', channelName: 'test-demo-channel' });
  });

  afterEach(() => {
    backendA.store.dispose();
    backendB.store.dispose();
  });

  it('supports isolated sessions per ?as slot while sharing demo DB', async () => {
    const alice = await backendA.auth.signInDemo!('Alice', 'zh-TW');
    const bob = await backendB.auth.signInDemo!('Bob', 'vi');

    expect((await backendA.auth.getSession())?.userId).toBe(alice.id);
    expect((await backendB.auth.getSession())?.userId).toBe(bob.id);

    // Bob looks up Alice via friend code
    const foundAlice = await backendB.profiles.getProfileByFriendCode(alice.friendCode);
    expect(foundAlice?.id).toBe(alice.id);

    // Cannot chat before becoming friends
    const roomId = buildRoomId(alice.id, bob.id);
    await expect(
      backendA.messages.sendMessage(roomId, alice.id, '你好', 'zh-TW'),
    ).rejects.toThrow('NOT_FRIENDS_OR_BLOCKED');

    // Bob sends request -> Alice sees and accepts
    const req = await backendB.friends.sendFriendRequest(bob.id, alice.id);
    const aliceReqs = await backendA.friends.listFriendRequests(alice.id);
    expect(aliceReqs).toHaveLength(1);
    expect(aliceReqs[0].fromId).toBe(bob.id);

    await backendA.friends.respondFriendRequest(req.id, alice.id, 'accepted');

    // Both see each other in friends list
    const aliceFriends = await backendA.friends.listFriends(alice.id);
    const bobFriends = await backendB.friends.listFriends(bob.id);
    expect(aliceFriends.map((f) => f.friendProfile?.id)).toEqual([bob.id]);
    expect(bobFriends.map((f) => f.friendProfile?.id)).toEqual([alice.id]);

    // Messaging works now
    await backendA.messages.sendMessage(roomId, alice.id, '你好', 'zh-TW');
    const msgs = await backendB.messages.listMessages(roomId, 7);
    expect(msgs).toHaveLength(1);
    expect(msgs[0].body).toBe('你好');
  });

  it('enforces blocking: removes friendship and prevents invites, messages, calls, and presence', async () => {
    const alice = await backendA.auth.signInDemo!('Alice', 'zh-TW');
    const bob = await backendB.auth.signInDemo!('Bob', 'vi');
    const roomId = buildRoomId(alice.id, bob.id);

    const req = await backendB.friends.sendFriendRequest(bob.id, alice.id);
    await backendA.friends.respondFriendRequest(req.id, alice.id, 'accepted');

    // Bob announces presence -> Alice sees Bob online
    await backendB.signaling.announcePresence(bob.id, true);
    let aliceSeenOnline = new Set<string>();
    const unsub = backendA.signaling.subscribePresence(alice.id, (s) => {
      aliceSeenOnline = s;
    });
    expect(aliceSeenOnline.has(bob.id)).toBe(true);

    // Bob blocks Alice
    await backendB.friends.blockUser(bob.id, alice.id);

    // Friendship removed
    expect(await backendA.friends.listFriends(alice.id)).toHaveLength(0);
    expect(await backendB.friends.listFriends(bob.id)).toHaveLength(0);

    // Alice cannot invite, message, or call Bob
    await expect(backendA.friends.sendFriendRequest(alice.id, bob.id)).rejects.toThrow(
      'USER_BLOCKED',
    );
    await expect(
      backendA.messages.sendMessage(roomId, alice.id, 'hi', 'zh-TW'),
    ).rejects.toThrow('NOT_FRIENDS_OR_BLOCKED');
    await expect(
      backendA.signaling.sendSignal({
        type: 'call-invite',
        roomId,
        fromId: alice.id,
        toId: bob.id,
        callId: 'c1',
      }),
    ).rejects.toThrow('NOT_FRIENDS_OR_BLOCKED');

    // Wait for BroadcastChannel delivery of block update, then verify presence is hidden
    await new Promise((r) => setTimeout(r, 30));
    expect(aliceSeenOnline.has(bob.id)).toBe(false);
    unsub();
  });

  it('supports deleting own messages and deleting account', async () => {
    const alice = await backendA.auth.signInDemo!('Alice', 'zh-TW');
    const bob = await backendB.auth.signInDemo!('Bob', 'vi');
    const roomId = buildRoomId(alice.id, bob.id);

    const req = await backendB.friends.sendFriendRequest(bob.id, alice.id);
    await backendA.friends.respondFriendRequest(req.id, alice.id, 'accepted');

    await backendA.messages.sendMessage(roomId, alice.id, 'from alice', 'zh-TW');
    await backendB.messages.sendMessage(roomId, bob.id, 'from bob', 'vi');

    await backendA.messages.deleteAllMyMessages(alice.id);
    const remaining = await backendB.messages.listMessages(roomId, 7);
    expect(remaining.map((m) => m.body)).toEqual(['from bob']);

    await backendA.auth.deleteAccount(alice.id);
    expect(await backendA.auth.getSession()).toBeNull();
    expect(await backendB.profiles.getProfile(alice.id)).toBeNull();
  });
});
