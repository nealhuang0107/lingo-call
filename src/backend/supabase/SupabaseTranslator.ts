import type { SupabaseClient } from '@supabase/supabase-js';
import type { Translator } from '../interfaces';
import type { Language, TranslationResult } from '../../types/models';

export interface SupabaseFunctionsClient {
  functions: Pick<SupabaseClient['functions'], 'invoke'>;
}

export class SupabaseTranslator implements Translator {
  constructor(private readonly client: SupabaseFunctionsClient) {}

  async translate(
    text: string,
    sourceLang: Language,
    targetLang: Language,
  ): Promise<TranslationResult> {
    if (sourceLang === targetLang) {
      return { translatedText: text, untranslated: false };
    }

    try {
      const { data, error } = await this.client.functions.invoke('translate', {
        body: { text, sourceLang, targetLang },
      });

      if (error || !data || typeof data.translatedText !== 'string') {
        return { translatedText: text, untranslated: true };
      }

      return {
        translatedText: data.translatedText,
        untranslated: Boolean(data.untranslated),
      };
    } catch {
      return { translatedText: text, untranslated: true };
    }
  }
}
