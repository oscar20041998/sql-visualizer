import { getApplicationAuthSession } from '@/lib/demoAuth';
import { trackedFetch } from '@/lib/apiActivity';
import type { SqlDialect } from '@/lib/sql/sqlAnalyzer';
import type { QueryHistoryEntry } from './queryHistory';

export const DEFAULT_QUERY_HISTORY_PAGE_SIZE = 50;

export interface QueryHistoryPage {
  items: QueryHistoryEntry[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export type NewQueryHistoryEntry = Omit<QueryHistoryEntry, 'id' | 'createdAt' | 'embeddingModel'>;

function applicationToken(): string {
  const session = getApplicationAuthSession();
  if (!session) throw new Error('Sign in to access query history.');
  return session.token;
}

function historyApiUrl(path: string): string {
  const configuredBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (!configuredBaseUrl) throw new Error('Public API base URL is not configured.');
  return new URL(path.replace(/^\/+/, ''), `${configuredBaseUrl.replace(/\/+$/, '')}/`).toString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseHistoryEntry(value: unknown): QueryHistoryEntry {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.sql !== 'string' ||
    typeof value.dialect !== 'string' ||
    typeof value.tableCount !== 'number' ||
    !Number.isFinite(value.tableCount) ||
    typeof value.joinCount !== 'number' ||
    !Number.isFinite(value.joinCount) ||
    (typeof value.complexityLevel !== 'string' &&
      value.complexityLevel !== null &&
      value.complexityLevel !== undefined) ||
    typeof value.createdAt !== 'string' ||
    !Number.isFinite(Date.parse(value.createdAt)) ||
    (typeof value.embeddingModel !== 'string' &&
      value.embeddingModel !== null &&
      value.embeddingModel !== undefined)
  ) {
    throw new Error('The history API returned an invalid item.');
  }

  return {
    id: value.id,
    sql: value.sql,
    dialect: value.dialect as SqlDialect,
    tableCount: value.tableCount,
    joinCount: value.joinCount,
    ...(typeof value.complexityLevel === 'string'
      ? { complexityLevel: value.complexityLevel }
      : {}),
    createdAt: Date.parse(value.createdAt),
    ...(typeof value.embeddingModel === 'string' ? { embeddingModel: value.embeddingModel } : {}),
  };
}

function parseHistoryPage(value: unknown): QueryHistoryPage {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    typeof value.page !== 'number' ||
    !Number.isInteger(value.page) ||
    typeof value.size !== 'number' ||
    !Number.isInteger(value.size) ||
    typeof value.totalItems !== 'number' ||
    !Number.isInteger(value.totalItems) ||
    typeof value.totalPages !== 'number' ||
    !Number.isInteger(value.totalPages) ||
    (typeof value.page === 'number' && value.page < 1) ||
    (typeof value.size === 'number' && value.size < 1) ||
    (typeof value.totalItems === 'number' && value.totalItems < 0) ||
    (typeof value.totalPages === 'number' && value.totalPages < 0)
  ) {
    throw new Error('The history API returned an invalid page.');
  }
  return {
    items: value.items.map(parseHistoryEntry),
    page: value.page,
    size: value.size,
    totalItems: value.totalItems,
    totalPages: value.totalPages,
  };
}

async function historyRequest(path: string, method: 'GET' | 'POST' | 'DELETE', body?: unknown) {
  const response = await trackedFetch(
    historyApiUrl(path),
    {
      method,
      headers: {
        Authorization: `Bearer ${applicationToken()}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: 'no-store',
    },
    { discardBody: method === 'DELETE' }
  );
  if (!response.ok) throw new Error(`History API request failed (${response.status}).`);
  return response;
}

export async function fetchQueryHistory(
  page = 1,
  size = DEFAULT_QUERY_HISTORY_PAGE_SIZE,
  query?: string,
  signal?: AbortSignal
): Promise<QueryHistoryPage> {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (query?.trim()) params.set('query', query.trim());
  const response = await trackedFetch(`${historyApiUrl('history')}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${applicationToken()}` },
    cache: 'no-store',
    signal,
  });
  if (!response.ok) throw new Error(`History API request failed (${response.status}).`);
  return parseHistoryPage(await response.json());
}

export async function saveQueryHistoryEntry(
  entry: NewQueryHistoryEntry
): Promise<QueryHistoryEntry> {
  const response = await historyRequest('history', 'POST', {
    sql: entry.sql,
    dialect: entry.dialect,
    tableCount: entry.tableCount,
    joinCount: entry.joinCount,
    complexityLevel: entry.complexityLevel ?? null,
  });
  return parseHistoryEntry(await response.json());
}

export async function removeQueryHistoryEntry(id: string): Promise<void> {
  await historyRequest(`history/${encodeURIComponent(id)}`, 'DELETE');
}

export async function clearQueryHistory(): Promise<void> {
  await historyRequest('history', 'DELETE');
}
