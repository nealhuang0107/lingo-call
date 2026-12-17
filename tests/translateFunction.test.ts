import { describe, expect, it, vi } from 'vitest';
import { handleTranslateRequest } from '../supabase/functions/translate/index';

describe('Edge Function: translate', () => {
  it('returns untranslated fallback when no API key is configured and never logs message text', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const secretText = 'PRIVATE_SECRET_MESSAGE_12345';
    const req = new Request('http://localhost/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: secretText, sourceLang: 'zh-TW', targetLang: 'vi' }),
    });

    const res = await handleTranslateRequest(req, {});
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({
      translatedText: secretText,
      untranslated: true,
      reason: 'missing_api_key',
    });

    const allLogs = [...logSpy.mock.calls, ...errSpy.mock.calls].flat().join(' ');
    expect(allLogs).not.toContain(secretText);
    logSpy.mockRestore();
    errSpy.mockRestore();
  });

  it('calls Google Cloud Translation v2 when provider is google', async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ data: { translations: [{ translatedText: 'Xin chào' }] } }),
        { status: 200 },
      ),
    );

    const req = new Request('http://localhost/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '你好', sourceLang: 'zh-TW', targetLang: 'vi' }),
    });

    const res = await handleTranslateRequest(
      req,
      { TRANSLATE_PROVIDER: 'google', GOOGLE_TRANSLATE_API_KEY: 'test-key' },
      mockFetch as unknown as typeof fetch,
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({
      translatedText: 'Xin chào',
      untranslated: false,
      provider: 'google',
    });
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('translation.googleapis.com/language/translate/v2'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('calls Anthropic Messages API with claude-haiku-5-5 when provider is claude', async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ content: [{ type: 'text', text: 'Chào bạn' }] }),
        { status: 200 },
      ),
    );

    const req = new Request('http://localhost/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '你好', sourceLang: 'zh-TW', targetLang: 'vi' }),
    });

    const res = await handleTranslateRequest(
      req,
      { TRANSLATE_PROVIDER: 'claude', ANTHROPIC_API_KEY: 'anth-key' },
      mockFetch as unknown as typeof fetch,
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({
      translatedText: 'Chào bạn',
      untranslated: false,
      provider: 'claude',
    });

    const [, init] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody.model).toBe('claude-haiku-5-5');
  });

  it('handles CORS preflight OPTIONS', async () => {
    const res = await handleTranslateRequest(
      new Request('http://localhost/translate', { method: 'OPTIONS' }),
      {},
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });
});
