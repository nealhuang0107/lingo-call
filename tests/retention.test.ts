import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RETENTION_DAYS,
  filterExpiredMessages,
  isMessageExpired,
} from '../src/utils/retention';

describe('retention', () => {
  const NOW = Date.parse('2026-12-17T12:00:00.000Z');
  const DAY = 24 * 60 * 60 * 1000;

  it('defaults to 7 days', () => {
    expect(DEFAULT_RETENTION_DAYS).toBe(7);
  });

  it('filters messages according to 1, 7, and 30 day windows', () => {
    const messages = [
      { id: 'fresh', createdAt: new Date(NOW - 2 * 60 * 60 * 1000).toISOString() }, // 2h ago
      { id: '3d', createdAt: new Date(NOW - 3 * DAY).toISOString() },
      { id: '10d', createdAt: new Date(NOW - 10 * DAY).toISOString() },
      { id: '40d', createdAt: new Date(NOW - 40 * DAY).toISOString() },
    ];

    expect(filterExpiredMessages(messages, 1, NOW).map((m) => m.id)).toEqual(['fresh']);
    expect(filterExpiredMessages(messages, 7, NOW).map((m) => m.id)).toEqual(['fresh', '3d']);
    expect(filterExpiredMessages(messages, 30, NOW).map((m) => m.id)).toEqual([
      'fresh',
      '3d',
      '10d',
    ]);
  });

  it('treats invalid timestamps as expired', () => {
    expect(isMessageExpired({ createdAt: 'not-a-date' }, 30, NOW)).toBe(true);
    expect(filterExpiredMessages([{ id: 'bad', createdAt: 'invalid' }], 30, NOW)).toEqual([]);
  });
});
