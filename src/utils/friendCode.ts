/**
 * Unambiguous 32-character alphabet: excludes 0, O, 1, I, L to avoid visual confusion.
 */
export const FRIEND_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const FRIEND_CODE_LENGTH = 8;

export function generateFriendCode(randomBytes?: Uint8Array): string {
  const bytes = randomBytes ?? new Uint8Array(FRIEND_CODE_LENGTH);
  if (!randomBytes) {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < FRIEND_CODE_LENGTH; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
  }

  let code = '';
  for (let i = 0; i < FRIEND_CODE_LENGTH; i++) {
    code += FRIEND_CODE_ALPHABET[bytes[i] % FRIEND_CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeFriendCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidFriendCode(code: string): boolean {
  const normalized = normalizeFriendCode(code);
  if (normalized.length !== FRIEND_CODE_LENGTH) return false;
  for (const ch of normalized) {
    if (!FRIEND_CODE_ALPHABET.includes(ch)) return false;
  }
  return true;
}
