import { describe, expect, it } from 'vitest';
import { buildRoomId, parseRoomParticipants, sortUserPair } from '../src/utils/roomId';

describe('roomId', () => {
  it('builds identical room_id regardless of user order', () => {
    const idA = 'user-alpha';
    const idB = 'user-beta';
    expect(buildRoomId(idA, idB)).toBe('user-alpha__user-beta');
    expect(buildRoomId(idB, idA)).toBe('user-alpha__user-beta');
  });

  it('parses room participants back out', () => {
    const roomId = buildRoomId('z-id', 'a-id');
    expect(parseRoomParticipants(roomId)).toEqual(['a-id', 'z-id']);
    expect(parseRoomParticipants('invalid-room')).toBeNull();
  });

  it('throws on identical or empty IDs', () => {
    expect(() => buildRoomId('same', 'same')).toThrow();
    expect(() => buildRoomId('', 'other')).toThrow();
    expect(() => sortUserPair('same', 'same')).toThrow();
  });

  it('sorts user pair with userA < userB', () => {
    expect(sortUserPair('u2', 'u1')).toEqual(['u1', 'u2']);
    expect(sortUserPair('u1', 'u2')).toEqual(['u1', 'u2']);
  });
});
