import type { Language } from '../types/models';

export interface LanguageBadgeInfo {
  region: string;
  shortCode: string;
  compactLabel: string;
  nativeName: string;
}

const LANGUAGE_META: Record<Language, LanguageBadgeInfo> = {
  'zh-TW': {
    region: 'TW',
    shortCode: '中文',
    compactLabel: '中文',
    nativeName: '繁體中文',
  },
  en: {
    region: 'US',
    shortCode: 'EN',
    compactLabel: 'EN',
    nativeName: 'English',
  },
  vi: {
    region: 'VN',
    shortCode: 'VI',
    compactLabel: 'VI',
    nativeName: 'Tiếng Việt',
  },
};

export function getLanguageMeta(lang: Language): LanguageBadgeInfo {
  return LANGUAGE_META[lang] ?? LANGUAGE_META.en;
}

export function formatMessageTime(isoDate: string, uiLang: Language): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const locale = uiLang === 'zh-TW' ? 'zh-TW' : uiLang === 'vi' ? 'vi-VN' : 'en-US';
  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatFriendListTime(
  isoDate: string,
  uiLang: Language,
  yesterdayLabel: string,
  now: Date = new Date(),
): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMsgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round(
    (startOfToday.getTime() - startOfMsgDay.getTime()) / (24 * 60 * 60 * 1000),
  );

  const locale = uiLang === 'zh-TW' ? 'zh-TW' : uiLang === 'vi' ? 'vi-VN' : 'en-US';

  if (diffDays === 0) {
    return formatMessageTime(isoDate, uiLang);
  }
  if (diffDays === 1) {
    return yesterdayLabel;
  }
  if (diffDays > 1 && diffDays < 7) {
    return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
  }
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(date);
}

export function formatRelativeTime(
  isoDate: string,
  labels: {
    justNow: string;
    minutesAgo: (n: number) => string;
    hoursAgo: (n: number) => string;
    daysAgo: (n: number) => string;
  },
  nowMs: number = Date.now(),
): string {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return labels.justNow;
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return labels.justNow;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return labels.minutesAgo(diffMin);
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return labels.hoursAgo(diffHr);
  const diffDays = Math.floor(diffHr / 24);
  return labels.daysAgo(diffDays);
}

export function formatCallDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
