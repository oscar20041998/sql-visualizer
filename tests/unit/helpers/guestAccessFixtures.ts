import { vi } from 'vitest';
import type { GuestSession } from '@/lib/demoAuth';

const FIXED_GUEST_STARTED_AT = Date.parse('2026-12-09T12:00:00.000Z');

export function makeGuestSession(overrides: Partial<GuestSession> = {}): GuestSession {
  return {
    startedAt: FIXED_GUEST_STARTED_AT,
    locale: 'en',
    ...overrides,
  };
}

export function javaApiJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export function stubJavaApiFetch(responses: Response[]) {
  const fetchMock = vi.fn(async () => {
    const response = responses.shift();
    if (response === undefined) throw new Error('No Java API mock response configured.');
    return response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export function useFixedClock(now = new Date(FIXED_GUEST_STARTED_AT)): () => void {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  return () => vi.useRealTimers();
}
