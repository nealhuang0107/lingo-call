import type { Message, RetentionDays } from '../types/models';

export const DEFAULT_RETENTION_DAYS: RetentionDays = 7;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getRetentionCutoff(
  retentionDays: RetentionDays,
  nowMs: number = Date.now(),
): number {
  return nowMs - retentionDays * MS_PER_DAY;
}

export function isMessageExpired(
  message: Pick<Message, 'createdAt'>,
  retentionDays: RetentionDays,
  nowMs: number = Date.now(),
): boolean {
  const createdMs = Date.parse(message.createdAt);
  if (Number.isNaN(createdMs)) return true;
  return createdMs < getRetentionCutoff(retentionDays, nowMs);
}

export function filterExpiredMessages<T extends Pick<Message, 'createdAt'>>(
  messages: readonly T[],
  retentionDays: RetentionDays,
  nowMs: number = Date.now(),
): T[] {
  const cutoff = getRetentionCutoff(retentionDays, nowMs);
  return messages.filter((msg) => {
    const createdMs = Date.parse(msg.createdAt);
    return !Number.isNaN(createdMs) && createdMs >= cutoff;
  });
}
