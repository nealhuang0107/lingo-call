import type { MessageService, Translator } from './interfaces';
import type { Language, Message, TranslationResult } from '../types/models';

/**
 * Caches message translations per (messageId, targetLang) in memory and in the backend store,
 * ensuring each message is translated at most once per target language.
 */
export class TranslationCache {
  private readonly memory = new Map<string, TranslationResult>();
  private readonly inflight = new Map<string, Promise<TranslationResult>>();

  constructor(
    private readonly translator: Translator,
    private readonly messageService?: Pick<MessageService, 'getTranslation' | 'saveTranslation'>,
  ) {}

  private key(messageId: string, targetLang: Language): string {
    return `${messageId}:${targetLang}`;
  }

  getCached(messageId: string, targetLang: Language): TranslationResult | undefined {
    return this.memory.get(this.key(messageId, targetLang));
  }

  async translateMessage(
    message: Pick<Message, 'id' | 'body' | 'lang'>,
    targetLang: Language,
  ): Promise<TranslationResult> {
    if (message.lang === 'system' || message.lang === targetLang) {
      return { translatedText: message.body, untranslated: false };
    }

    const cacheKey = this.key(message.id, targetLang);
    const hit = this.memory.get(cacheKey);
    if (hit) {
      return hit;
    }

    const pending = this.inflight.get(cacheKey);
    if (pending) {
      return pending;
    }

    const task = this.resolveTranslation(message, targetLang, cacheKey);
    this.inflight.set(cacheKey, task);
    try {
      return await task;
    } finally {
      this.inflight.delete(cacheKey);
    }
  }

  private async resolveTranslation(
    message: Pick<Message, 'id' | 'body' | 'lang'>,
    targetLang: Language,
    cacheKey: string,
  ): Promise<TranslationResult> {
    if (this.messageService) {
      try {
        const persisted = await this.messageService.getTranslation(message.id, targetLang);
        if (persisted) {
          const result: TranslationResult = {
            translatedText: persisted.text,
            untranslated: Boolean(persisted.untranslated),
          };
          this.memory.set(cacheKey, result);
          return result;
        }
      } catch {
        // Proceed to fresh translation if cache lookup fails
      }
    }

    const sourceLang: Language = message.lang === 'system' ? targetLang : message.lang;
    const result = await this.translator.translate(message.body, sourceLang, targetLang);
    this.memory.set(cacheKey, result);

    if (this.messageService && !result.untranslated) {
      try {
        await this.messageService.saveTranslation({
          messageId: message.id,
          lang: targetLang,
          text: result.translatedText,
          untranslated: result.untranslated,
        });
      } catch {
        // Non-fatal: translation is still cached in memory
      }
    }

    return result;
  }

  clear(): void {
    this.memory.clear();
    this.inflight.clear();
  }
}
