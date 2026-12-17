import { describe, expect, it, vi } from 'vitest';
import { MockTranslator } from '../src/backend/demo/MockTranslator';
import { TranslationCache } from '../src/backend/translationCache';
import type { MessageTranslation } from '../src/types/models';

describe('MockTranslator & TranslationCache', () => {
  it('translates common greetings and falls back to [→lang] prefix', async () => {
    const translator = new MockTranslator();

    const greeting = await translator.translate('你好', 'zh-TW', 'vi');
    expect(greeting).toEqual({ translatedText: 'Xin chào', untranslated: false });

    const unknown = await translator.translate('今天台北天氣很好', 'zh-TW', 'vi');
    expect(unknown).toEqual({
      translatedText: '[→vi] 今天台北天氣很好',
      untranslated: false,
    });

    const same = await translator.translate('Hello', 'en', 'en');
    expect(same).toEqual({ translatedText: 'Hello', untranslated: false });
  });

  it('caches translations per (messageId, lang) and deduplicates concurrent requests', async () => {
    const spyTranslate = vi.fn(async (text: string, _src, dst) => ({
      translatedText: `[${dst}] ${text}`,
      untranslated: false,
    }));

    const persisted = new Map<string, MessageTranslation>();
    const mockMessageService = {
      getTranslation: vi.fn(async (id: string, lang: string) => persisted.get(`${id}:${lang}`) ?? null),
      saveTranslation: vi.fn(async (tr: MessageTranslation) => {
        persisted.set(`${tr.messageId}:${tr.lang}`, tr);
      }),
    };

    const cache = new TranslationCache({ translate: spyTranslate }, mockMessageService);
    const msg = { id: 'm1', body: '你好', lang: 'zh-TW' as const };

    // Concurrent requests for same message+lang should only call translator once
    const [r1, r2] = await Promise.all([
      cache.translateMessage(msg, 'vi'),
      cache.translateMessage(msg, 'vi'),
    ]);
    expect(r1.translatedText).toBe('[vi] 你好');
    expect(r2.translatedText).toBe('[vi] 你好');
    expect(spyTranslate).toHaveBeenCalledTimes(1);
    expect(mockMessageService.saveTranslation).toHaveBeenCalledTimes(1);

    // Different target language translates once more
    const r3 = await cache.translateMessage(msg, 'en');
    expect(r3.translatedText).toBe('[en] 你好');
    expect(spyTranslate).toHaveBeenCalledTimes(2);

    // Fresh TranslationCache reads from persisted store without re-calling translator
    const coldCache = new TranslationCache({ translate: spyTranslate }, mockMessageService);
    const r4 = await coldCache.translateMessage(msg, 'vi');
    expect(r4.translatedText).toBe('[vi] 你好');
    expect(spyTranslate).toHaveBeenCalledTimes(2);
  });

  it('does not invoke translator for same-language or system messages', async () => {
    const spyTranslate = vi.fn();
    const cache = new TranslationCache({ translate: spyTranslate });

    const same = await cache.translateMessage({ id: 'm2', body: 'Hi', lang: 'en' }, 'en');
    expect(same).toEqual({ translatedText: 'Hi', untranslated: false });

    const sys = await cache.translateMessage(
      { id: 'm3', body: 'missed_call', lang: 'system' },
      'vi',
    );
    expect(sys).toEqual({ translatedText: 'missed_call', untranslated: false });
    expect(spyTranslate).not.toHaveBeenCalled();
  });
});
