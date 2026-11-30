import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearQueryHistory,
  fetchQueryHistory,
  removeQueryHistoryEntry,
  saveQueryHistoryEntry,
} from '@/lib/queryHistoryClient';
import { APPLICATION_AUTH_STORAGE_KEY } from '@/lib/demoAuth';
import { resetTestStorage } from '../utils/test-setup';

const backendItem = {
  id: 'history-1',
  sql: 'SELECT * FROM orders;',
  dialect: 'mysql',
  tableCount: 1,
  joinCount: 0,
  complexityLevel: 'LOW',
  createdAt: '2025-01-02T03:04:05Z',
  embeddingModel: null,
};

const fetchMock = vi.fn();

beforeEach(async () => {
  resetTestStorage();
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://localhost:8080/api');
  window.localStorage.setItem(
    APPLICATION_AUTH_STORAGE_KEY,
    JSON.stringify({
      token: 'application-token',
      refreshToken: 'application-refresh',
      lastLoginAt: null,
    })
  );
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('backend query history client', () => {
  it('uses the application bearer token and parses paginated results', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ items: [backendItem], page: 2, size: 50, totalItems: 51, totalPages: 2 }),
        { status: 200 }
      )
    );

    const result = await fetchQueryHistory(2, 50, ' orders ');

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8080/api/history?page=2&size=50&query=orders',
      expect.objectContaining({
        headers: { Authorization: expect.stringMatching(/^Bearer /) },
        cache: 'no-store',
      })
    );
    expect(result).toMatchObject({
      page: 2,
      size: 50,
      totalItems: 51,
      totalPages: 2,
      items: [{ id: 'history-1', createdAt: Date.parse(backendItem.createdAt) }],
    });
  });

  it('posts only analysis fields and never sends embedding data', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(backendItem), { status: 201 }));

    const result = await saveQueryHistoryEntry({
      sql: backendItem.sql,
      dialect: 'mysql',
      tableCount: 1,
      joinCount: 0,
      complexityLevel: 'LOW',
    });

    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://localhost:8080/api/history');
    expect(options.method).toBe('POST');
    expect(new Headers(options.headers).get('authorization')).toMatch(/^Bearer /);
    expect(JSON.parse(String(options.body))).toEqual({
      sql: backendItem.sql,
      dialect: 'mysql',
      tableCount: 1,
      joinCount: 0,
      complexityLevel: 'LOW',
    });
    expect(String(options.body)).not.toContain('embedding');
    expect(result.createdAt).toBe(Date.parse(backendItem.createdAt));
  });

  it('deletes one item and clears the collection through authenticated requests', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await removeQueryHistoryEntry('history/one');
    await clearQueryHistory();

    const calls = fetchMock.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(calls.map(([url, options]) => [url, options.method])).toEqual([
      ['http://localhost:8080/api/history/history%2Fone', 'DELETE'],
      ['http://localhost:8080/api/history', 'DELETE'],
    ]);
    for (const [, options] of calls) {
      expect(new Headers(options.headers).get('authorization')).toMatch(/^Bearer /);
    }
  });

  it('reports backend errors rather than returning success-shaped empty data', async () => {
    fetchMock.mockResolvedValue(new Response('unauthorized', { status: 401 }));

    await expect(clearQueryHistory()).rejects.toThrow('History API request failed (401).');
  });
});
