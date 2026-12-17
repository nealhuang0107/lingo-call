import { readAppEnv, type AppEnv } from '../config/env';
import type { Backend, Translator } from './interfaces';
import { DemoBackend } from './demo/DemoBackend';
import { MockTranslator } from './demo/MockTranslator';
import { createSupabaseClient } from './supabase/client';
import { SupabaseBackend } from './supabase/SupabaseBackend';
import { SupabaseTranslator } from './supabase/SupabaseTranslator';
import { TranslationCache } from './translationCache';

export interface BackendBundle {
  backend: Backend;
  translator: Translator;
  translationCache: TranslationCache;
  env: AppEnv;
}

export function createBackendBundle(env: AppEnv = readAppEnv()): BackendBundle {
  if (env.isDemoMode) {
    const backend = new DemoBackend();
    const translator = new MockTranslator();
    const translationCache = new TranslationCache(translator, backend.messages);
    return { backend, translator, translationCache, env };
  }

  const client = createSupabaseClient(env);
  const backend = new SupabaseBackend(client);
  const translator = new SupabaseTranslator(client);
  const translationCache = new TranslationCache(translator, backend.messages);
  return { backend, translator, translationCache, env };
}
