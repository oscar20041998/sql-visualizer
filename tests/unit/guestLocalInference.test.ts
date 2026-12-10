import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_AI_CONFIG } from '@/lib/store';
import { getCapability, isLockedForGuest, resolveFeatureAccess } from '@/lib/capabilities';
import { GUEST_AUTH_STORAGE_KEY } from '@/lib/demoAuth';
import { generateWithAI, GuestNotEntitledError } from '@/lib/ai/aiService';
import { encodeSession } from '@/lib/sessionCookie';

function configFor(provider: 'ollama' | 'openai', ollamaBaseUrl: string) {
  return {
    ...DEFAULT_AI_CONFIG,
    provider,
    baseUrls: { ...DEFAULT_AI_CONFIG.baseUrls, ollama: ollamaBaseUrl },
  };
}

describe('guest local inference policy', () => {
  const originalSessionSecret = process.env.SESSION_SECRET;
  const originalSpeechProvider = process.env.AI_SPEECH_PROVIDER;

  beforeEach(() => {
    window.localStorage.clear();
    vi.unstubAllGlobals();
    process.env.SESSION_SECRET = 'guest-local-inference-test-secret';
    process.env.AI_SPEECH_PROVIDER = 'piper';
  });

  afterEach(() => {
    if (originalSessionSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = originalSessionSecret;
    if (originalSpeechProvider === undefined) delete process.env.AI_SPEECH_PROVIDER;
    else process.env.AI_SPEECH_PROVIDER = originalSpeechProvider;
  });

  it('allows configured Ollama only when its endpoint is on the visitor device', () => {
    const capability = getCapability('sql-explainer');
    expect(capability).toBeDefined();
    if (!capability) return;

    const localConfig = configFor('ollama', 'http://localhost:11434');
    expect(isLockedForGuest(capability, localConfig)).toBe(false);
    expect(resolveFeatureAccess('sql-explainer', 'guest', localConfig)).toBe('ALLOWED');
    expect(isLockedForGuest(capability, configFor('ollama', 'http://127.0.0.1:11434'))).toBe(
      false
    );
    expect(
      isLockedForGuest(capability, configFor('ollama', 'https://models.example.com'))
    ).toBe(true);
    expect(isLockedForGuest(capability, configFor('openai', 'http://localhost:11434'))).toBe(true);
  });

  it('sends local Ollama directly and refuses remote or cloud requests before fetch', async () => {
    window.localStorage.setItem(
      GUEST_AUTH_STORAGE_KEY,
      JSON.stringify({ startedAt: 1, locale: 'en' })
    );
    const fetchMock = vi.fn(async () =>
      Response.json({ choices: [{ message: { content: 'local answer' } }] })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      generateWithAI(configFor('ollama', 'http://localhost:11434'), { prompt: 'test' })
    ).resolves.toBe('local answer');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://localhost:11434/v1/chat/completions');

    fetchMock.mockClear();
    await expect(
      generateWithAI(configFor('ollama', 'https://models.example.com'), { prompt: 'test' })
    ).rejects.toBeInstanceOf(GuestNotEntitledError);
    await expect(
      generateWithAI(configFor('openai', 'http://localhost:11434'), { prompt: 'test' })
    ).rejects.toBeInstanceOf(GuestNotEntitledError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses guest requests to server-side Piper before parsing or synthesis', async () => {
    const { POST } = await import('@/app/api/ai/speech/route');
    const request = new Request('http://localhost/api/ai/speech', {
      method: 'POST',
      headers: { cookie: `sqlv_session=${encodeSession('guest', 1)}` },
      body: 'not-json',
    });

    const response = await POST(request);
    expect(response.status).toBe(401);
  });
});
