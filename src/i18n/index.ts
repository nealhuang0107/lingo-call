import type { Language } from '../types/models';
import { zhTW, type I18nDict, type I18nKey } from './zh-TW';
import { en } from './en';
import { vi } from './vi';

const DICTIONARIES: Record<Language, I18nDict> = {
  'zh-TW': zhTW,
  en,
  vi,
};

export function detectBrowserLanguage(
  navigatorLang: string = typeof navigator !== 'undefined' ? navigator.language : 'zh-TW',
): Language {
  const lower = navigatorLang.toLowerCase();
  if (lower.startsWith('vi')) return 'vi';
  if (lower.startsWith('en')) return 'en';
  if (lower.startsWith('zh')) return 'zh-TW';
  return 'en';
}

export function translateKey(
  lang: Language,
  key: I18nKey,
  params?: Record<string, string | number>,
): string {
  const dict = DICTIONARIES[lang] ?? DICTIONARIES['zh-TW'];
  let value = dict[key] ?? DICTIONARIES['zh-TW'][key] ?? key;
  if (params) {
    for (const [paramKey, paramValue] of Object.entries(params)) {
      value = value.replaceAll(`{${paramKey}}`, String(paramValue));
    }
  }
  return value;
}

export type { I18nKey, I18nDict };
