import { describe, expect, it } from 'vitest';
import {
  formatCallDuration,
  formatFriendListTime,
  formatRelativeTime,
  getLanguageMeta,
} from '../src/utils/language';
import { getAvatarInitial, getAvatarTone } from '../src/utils/avatar';

describe('language and formatting utilities', () => {
  it('returns language metadata for zh-TW, en, vi', () => {
    expect(getLanguageMeta('zh-TW')).toMatchObject({ region: 'TW', nativeName: '繁體中文' });
    expect(getLanguageMeta('en')).toMatchObject({ region: 'US', nativeName: 'English' });
    expect(getLanguageMeta('vi')).toMatchObject({ region: 'VN', nativeName: 'Tiếng Việt' });
  });

  it('formats call duration as MM:SS', () => {
    expect(formatCallDuration(0)).toBe('00:00');
    expect(formatCallDuration(65)).toBe('01:05');
    expect(formatCallDuration(258)).toBe('04:18');
  });

  it('formats relative time accurately', () => {
    const now = Date.parse('2026-12-17T12:00:00.000Z');
    const labels = {
      justNow: 'Just now',
      minutesAgo: (n: number) => `${n}m ago`,
      hoursAgo: (n: number) => `${n}h ago`,
      daysAgo: (n: number) => `${n}d ago`,
    };
    expect(formatRelativeTime('2026-12-17T11:59:30.000Z', labels, now)).toBe('Just now');
    expect(formatRelativeTime('2026-12-17T11:58:00.000Z', labels, now)).toBe('2m ago');
    expect(formatRelativeTime('2026-12-17T09:00:00.000Z', labels, now)).toBe('3h ago');
    expect(formatRelativeTime('2026-12-15T12:00:00.000Z', labels, now)).toBe('2d ago');
  });

  it('formats yesterday in friends list time', () => {
    const now = new Date('2026-12-17T12:00:00');
    const yesterday = new Date('2026-12-16T15:30:00').toISOString();
    expect(formatFriendListTime(yesterday, 'en', 'Yesterday', now)).toBe('Yesterday');
  });

  it('produces deterministic tonal avatar colors and initials', () => {
    const t1 = getAvatarTone('user-1');
    const t2 = getAvatarTone('user-1');
    expect(t1).toEqual(t2);
    expect(t1.bg).toMatch(/^#[0-9A-F]{6}$/i);
    expect(getAvatarInitial('linh')).toBe('L');
    expect(getAvatarInitial('美玲')).toBe('美');
  });
});
