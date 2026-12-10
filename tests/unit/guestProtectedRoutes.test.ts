import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as generate } from '@/app/api/ai/generate/route';
import { POST as stream } from '@/app/api/ai/generate/stream/route';
import { POST as embed } from '@/app/api/ai/embed/route';
import { POST as docsContext } from '@/app/api/ai/docs-context/route';
import { POST as models } from '@/app/api/ai/models/route';
import { POST as speech } from '@/app/api/ai/speech/route';
import { encodeSession } from '@/lib/sessionCookie';

const originalSessionSecret = process.env.SESSION_SECRET;
const protectedRoutes: Array<[string, (request: Request) => Promise<Response>]> = [
  ['/api/ai/generate', generate],
  ['/api/ai/generate/stream', stream],
  ['/api/ai/embed', embed],
  ['/api/ai/docs-context', docsContext],
  ['/api/ai/models', models],
  ['/api/ai/speech', speech],
];

describe('protected AI route direct checks', () => {
  beforeEach(() => {
    process.env.SESSION_SECRET = 'guest-protected-routes-test-secret';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Protected request must not reach a provider.');
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalSessionSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = originalSessionSecret;
  });

  for (const [path, handler] of protectedRoutes) {
    it(`${path} refuses missing identity before protected work`, async () => {
      const response = await handler(
        new Request(`http://localhost${path}`, {
          method: 'POST',
          body: JSON.stringify({}),
        })
      );

      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ code: 'AI_SESSION_REQUIRED' });
      expect(fetch).not.toHaveBeenCalled();
    });

    it(`${path} refuses a guest before protected work`, async () => {
      const response = await handler(
        new Request(`http://localhost${path}`, {
          method: 'POST',
          headers: { cookie: `sqlv_session=${encodeSession('guest', 1)}` },
          body: JSON.stringify({}),
        })
      );

      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({
        code: 'AI_SESSION_REQUIRED',
        sessionKind: 'guest',
      });
      expect(fetch).not.toHaveBeenCalled();
    });
  }
});
