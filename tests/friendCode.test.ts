import { describe, expect, it } from 'vitest';
import {
  FRIEND_CODE_ALPHABET,
  FRIEND_CODE_LENGTH,
  generateFriendCode,
  isValidFriendCode,
  normalizeFriendCode,
} from '../src/utils/friendCode';

describe('friendCode', () => {
  it('generates an 8-character code without ambiguous characters (0, O, 1, I, L)', () => {
    const ambiguous = ['0', 'O', '1', 'I', 'L'];
    for (let i = 0; i < 100; i++) {
      const code = generateFriendCode();
      expect(code).toHaveLength(FRIEND_CODE_LENGTH);
      expect(isValidFriendCode(code)).toBe(true);
      for (const ch of ambiguous) {
        expect(code).not.toContain(ch);
      }
      for (const ch of code) {
        expect(FRIEND_CODE_ALPHABET).toContain(ch);
      }
    }
  });

  it('produces deterministic output when given random bytes', () => {
    const bytes = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]);
    const code1 = generateFriendCode(bytes);
    const code2 = generateFriendCode(bytes);
    expect(code1).toBe(code2);
    expect(code1).toBe(FRIEND_CODE_ALPHABET.slice(0, 8));
  });

  it('normalizes and validates codes properly', () => {
    expect(normalizeFriendCode(' ab-cd 2345 ')).toBe('ABCD2345');
    expect(isValidFriendCode('abcd2345')).toBe(true);
    expect(isValidFriendCode('ABCD01IL')).toBe(false);
    expect(isValidFriendCode('SHORT')).toBe(false);
  });
});
