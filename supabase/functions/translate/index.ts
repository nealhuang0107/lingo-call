// Supabase Edge Function: translate
// Supports provider "google" (Google Cloud Translation v2) or "claude" (Anthropic Messages API, claude-haiku-5-5).
// Privacy rule: NEVER log original or translated message content.

export type SupportedLang = 'zh-TW' | 'en' | 'vi';

export interface TranslatePayload {
  text: string;
  sourceLang: SupportedLang;
  targetLang: SupportedLang;
}

export interface TranslateEnv {
  TRANSLATE_PROVIDER?: string;
  GOOGLE_TRANSLATE_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
}

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const LANG_NAMES: Record<SupportedLang, string> = {
  'zh-TW': 'Traditional Chinese (Taiwan)',
  en: 'English',
  vi: 'Vietnamese',
};

function isSupportedLang(value: unknown): value is SupportedLang {
  return value === 'zh-TW' || value === 'en' || value === 'vi';
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

async function translateWithGoogle(
  text: string,
  sourceLang: SupportedLang,
  targetLang: SupportedLang,
  apiKey: string,
  fetchImpl: typeof fetch,
): Promise<string> {
  const url = `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(apiKey)}`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      q: text,
      source: sourceLang,
      target: targetLang,
      format: 'text',
    }),
  });

  if (!res.ok) {
    throw new Error(`GOOGLE_HTTP_${res.status}`);
  }

  const data = (await res.json()) as {
    data?: { translations?: Array<{ translatedText?: string }> };
  };
  const translated = data?.data?.translations?.[0]?.translatedText;
  if (!translated) {
    throw new Error('GOOGLE_EMPTY_RESPONSE');
  }
  return translated;
}

async function translateWithClaude(
  text: string,
  sourceLang: SupportedLang,
  targetLang: SupportedLang,
  apiKey: string,
  fetchImpl: typeof fetch,
): Promise<string> {
  const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-haiku-5-5',
      max_tokens: 1024,
      system: `You are a translator for a private friend chat app. Translate the user's message from ${LANG_NAMES[sourceLang]} into ${LANG_NAMES[targetLang]}. Output ONLY the translated text with natural conversational tone. Do not add explanations, quotes, or notes.`,
      messages: [{ role: 'user', content: text }],
    }),
  });

  if (!res.ok) {
    throw new Error(`CLAUDE_HTTP_${res.status}`);
  }

  const data = (await res.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const block = data?.content?.find((item) => item.type === 'text' && item.text);
  if (!block?.text) {
    throw new Error('CLAUDE_EMPTY_RESPONSE');
  }
  return block.text.trim();
}

export async function handleTranslateRequest(
  req: Request,
  env: TranslateEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  let payload: Partial<TranslatePayload>;
  try {
    payload = (await req.json()) as Partial<TranslatePayload>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const { text, sourceLang, targetLang } = payload;
  if (
    typeof text !== 'string' ||
    !text.trim() ||
    !isSupportedLang(sourceLang) ||
    !isSupportedLang(targetLang)
  ) {
    return jsonResponse({ error: 'Invalid translation parameters' }, 400);
  }

  if (sourceLang === targetLang) {
    return jsonResponse({ translatedText: text, untranslated: false });
  }

  const preferredProvider = (env.TRANSLATE_PROVIDER ?? '').trim().toLowerCase();
  const provider =
    preferredProvider === 'claude' || preferredProvider === 'google'
      ? preferredProvider
      : env.GOOGLE_TRANSLATE_API_KEY
        ? 'google'
        : env.ANTHROPIC_API_KEY
          ? 'claude'
          : '';

  if (provider === 'google' && env.GOOGLE_TRANSLATE_API_KEY) {
    try {
      const translatedText = await translateWithGoogle(
        text,
        sourceLang,
        targetLang,
        env.GOOGLE_TRANSLATE_API_KEY,
        fetchImpl,
      );
      return jsonResponse({ translatedText, untranslated: false, provider: 'google' });
    } catch {
      // Do NOT log text or translatedText
      return jsonResponse({
        translatedText: text,
        untranslated: true,
        reason: 'provider_error',
      });
    }
  }

  if (provider === 'claude' && env.ANTHROPIC_API_KEY) {
    try {
      const translatedText = await translateWithClaude(
        text,
        sourceLang,
        targetLang,
        env.ANTHROPIC_API_KEY,
        fetchImpl,
      );
      return jsonResponse({ translatedText, untranslated: false, provider: 'claude' });
    } catch {
      // Do NOT log text or translatedText
      return jsonResponse({
        translatedText: text,
        untranslated: true,
        reason: 'provider_error',
      });
    }
  }

  // No API key configured: return original text marked as untranslated
  return jsonResponse({
    translatedText: text,
    untranslated: true,
    reason: 'missing_api_key',
  });
}

// Deno entrypoint for Supabase Edge Functions runtime
declare const Deno:
  | {
      serve: (handler: (req: Request) => Promise<Response> | Response) => void;
      env: { get: (key: string) => string | undefined };
    }
  | undefined;

if (typeof Deno !== 'undefined' && typeof Deno.serve === 'function') {
  Deno.serve((req: Request) =>
    handleTranslateRequest(req, {
      TRANSLATE_PROVIDER: Deno.env.get('TRANSLATE_PROVIDER'),
      GOOGLE_TRANSLATE_API_KEY: Deno.env.get('GOOGLE_TRANSLATE_API_KEY'),
      ANTHROPIC_API_KEY: Deno.env.get('ANTHROPIC_API_KEY'),
    }),
  );
}
