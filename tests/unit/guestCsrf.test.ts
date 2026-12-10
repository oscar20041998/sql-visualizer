import { describe, expect, it } from 'vitest';
import * as guestCsrf from '@/lib/guestCsrf';

describe('same-origin mutation validation', () => {
  it('accepts a state-changing request with a matching Origin', () => {
    const validate = Reflect.get(guestCsrf, 'isSameOriginMutation');
    expect(validate).toBeTypeOf('function');
    if (typeof validate !== 'function') return;

    const request = new Request('https://app.example/api/session', {
      method: 'POST',
      headers: { origin: 'https://app.example' },
    });

    expect(validate(request)).toBe(true);
  });

  it('rejects missing or cross-site origin evidence', () => {
    const validate = Reflect.get(guestCsrf, 'isSameOriginMutation');
    expect(validate).toBeTypeOf('function');
    if (typeof validate !== 'function') return;

    expect(
      validate(
        new Request('https://app.example/api/session', {
          method: 'POST',
          headers: { origin: 'https://attacker.example' },
        })
      )
    ).toBe(false);
    expect(validate(new Request('https://app.example/api/session', { method: 'POST' }))).toBe(false);
    expect(
      validate(
        new Request('https://app.example/api/session', {
          method: 'POST',
          headers: { origin: 'https://app.example', 'sec-fetch-site': 'cross-site' },
        })
      )
    ).toBe(false);
  });
});
