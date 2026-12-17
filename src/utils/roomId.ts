/**
 * Builds a deterministic room_id for a pair of users by sorting their IDs lexicographically.
 */
export function buildRoomId(userIdA: string, userIdB: string): string {
  const a = userIdA.trim();
  const b = userIdB.trim();
  if (!a || !b) {
    throw new Error('Both user IDs must be non-empty');
  }
  if (a === b) {
    throw new Error('Cannot create a room with the same user');
  }
  return a < b ? `${a}__${b}` : `${b}__${a}`;
}

/**
 * Returns [userA, userB] with userA < userB (matching friendships table constraint).
 */
export function sortUserPair(userIdA: string, userIdB: string): [string, string] {
  if (!userIdA || !userIdB || userIdA === userIdB) {
    throw new Error('User pair must contain two distinct non-empty IDs');
  }
  return userIdA < userIdB ? [userIdA, userIdB] : [userIdB, userIdA];
}

export function parseRoomParticipants(roomId: string): [string, string] | null {
  const parts = roomId.split('__');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return [parts[0], parts[1]];
}
