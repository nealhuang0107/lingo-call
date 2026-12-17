import type { Translator } from '../interfaces';
import type { Language, TranslationResult } from '../../types/models';

interface PhraseEntry {
  'zh-TW': string;
  en: string;
  vi: string;
  aliases?: string[];
}

const PHRASE_DICTIONARY: readonly PhraseEntry[] = [
  {
    'zh-TW': '你好',
    en: 'Hello',
    vi: 'Xin chào',
    aliases: ['嗨', '哈囉', 'hi', 'hey', 'hello', 'chào', 'xin chào'],
  },
  {
    'zh-TW': '早安',
    en: 'Good morning',
    vi: 'Chào buổi sáng',
    aliases: ['good morning', 'chào buổi sáng'],
  },
  {
    'zh-TW': '晚安',
    en: 'Good night',
    vi: 'Chúc ngủ ngon',
    aliases: ['good night', 'chúc ngủ ngon'],
  },
  {
    'zh-TW': '謝謝',
    en: 'Thank you',
    vi: 'Cảm ơn',
    aliases: ['謝謝你', '感謝', 'thanks', 'thank you', 'cảm ơn', 'cảm ơn bạn'],
  },
  {
    'zh-TW': '不客氣',
    en: "You're welcome",
    vi: 'Không có gì',
    aliases: ["you're welcome", 'no problem', 'không có gì'],
  },
  {
    'zh-TW': '你好嗎？',
    en: 'How are you?',
    vi: 'Bạn khỏe không?',
    aliases: ['你好嗎', '最近好嗎', 'how are you', 'bạn khỏe không'],
  },
  {
    'zh-TW': '我很好',
    en: "I'm fine",
    vi: 'Tôi khỏe',
    aliases: ["i'm fine", 'i am fine', 'i am good', 'tôi khỏe'],
  },
  {
    'zh-TW': '吃飽了嗎？',
    en: 'Have you eaten?',
    vi: 'Bạn ăn cơm chưa?',
    aliases: ['吃飯了嗎', '吃飽了嗎', 'have you eaten', 'bạn ăn cơm chưa'],
  },
  {
    'zh-TW': '再見',
    en: 'Goodbye',
    vi: 'Tạm biệt',
    aliases: ['掰掰', '拜拜', 'bye', 'goodbye', 'see you', 'tạm biệt'],
  },
  {
    'zh-TW': '等一下',
    en: 'Wait a moment',
    vi: 'Đợi một chút',
    aliases: ['稍等', 'wait a moment', 'one moment', 'đợi một chút'],
  },
  {
    'zh-TW': '好久不見',
    en: 'Long time no see',
    vi: 'Lâu rồi không gặp',
    aliases: ['long time no see', 'lâu rồi không gặp'],
  },
  {
    'zh-TW': '我想你',
    en: 'I miss you',
    vi: 'Tôi nhớ bạn',
    aliases: ['i miss you', 'tôi nhớ bạn'],
  },
  {
    'zh-TW': '沒問題',
    en: 'No problem',
    vi: 'Không vấn đề gì',
    aliases: ['好的', '好', 'ok', 'okay', 'no problem', 'được rồi', 'không vấn đề gì'],
  },
  {
    'zh-TW': '對不起',
    en: 'Sorry',
    vi: 'Xin lỗi',
    aliases: ['抱歉', 'sorry', 'xin lỗi'],
  },
  {
    'zh-TW': '可以視訊嗎？',
    en: 'Can we video call?',
    vi: 'Chúng ta gọi video được không?',
    aliases: ['可以視訊嗎', '要視訊嗎', 'can we video call', 'chúng ta gọi video được không'],
  },
];

function normalizePhrase(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[！!？?。.，,]/g, '');
}

const LOOKUP_INDEX = new Map<string, PhraseEntry>();
for (const entry of PHRASE_DICTIONARY) {
  LOOKUP_INDEX.set(normalizePhrase(entry['zh-TW']), entry);
  LOOKUP_INDEX.set(normalizePhrase(entry.en), entry);
  LOOKUP_INDEX.set(normalizePhrase(entry.vi), entry);
  for (const alias of entry.aliases ?? []) {
    LOOKUP_INDEX.set(normalizePhrase(alias), entry);
  }
}

export class MockTranslator implements Translator {
  async translate(
    text: string,
    sourceLang: Language,
    targetLang: Language,
  ): Promise<TranslationResult> {
    if (sourceLang === targetLang) {
      return { translatedText: text, untranslated: false };
    }

    const entry = LOOKUP_INDEX.get(normalizePhrase(text));
    if (entry) {
      return {
        translatedText: entry[targetLang],
        untranslated: false,
      };
    }

    return {
      translatedText: `[→${targetLang}] ${text}`,
      untranslated: false,
    };
  }
}
