import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import QueryHistoryPanel from '@/components/ui/QueryHistoryPanel';
import { getT } from '@/lib/i18n';
import type { QueryHistoryEntry } from '@/lib/queryHistory';
import { useAppStore } from '@/lib/store';
import { resetTestStorage, signInAsDemoUser } from '../utils/test-setup';

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  remove: vi.fn(),
  clear: vi.fn(),
  push: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: mocks.toastError },
}));

vi.mock('@/lib/queryHistoryClient', () => ({
  DEFAULT_QUERY_HISTORY_PAGE_SIZE: 50,
  fetchQueryHistory: mocks.fetch,
  removeQueryHistoryEntry: mocks.remove,
  clearQueryHistory: mocks.clear,
}));

const entries = Array.from(
  { length: 50 },
  (_, index): QueryHistoryEntry => ({
    id: `query-${index + 1}`,
    sql: `SELECT * FROM orders_${index + 1};`,
    dialect: 'mysql',
    tableCount: 1,
    joinCount: 0,
    complexityLevel: 'LOW',
    createdAt: Date.UTC(2025, 0, index + 1),
  })
);

function response(
  items: QueryHistoryEntry[] = entries,
  page = 1,
  totalPages = 3,
  totalItems = 101
) {
  return { items, page, size: 50, totalItems, totalPages };
}

async function renderPanel() {
  const { settings } = useAppStore.getState();
  useAppStore.setState({ settings: { ...settings, locale: 'en' } });
  render(<QueryHistoryPanel />);
  await screen.findByRole('heading', { name: getT('en').queryHistoryTitle });
  return getT('en');
}

beforeEach(async () => {
  vi.clearAllMocks();
  resetTestStorage();
  await signInAsDemoUser();
  mocks.fetch.mockResolvedValue(response());
  mocks.remove.mockResolvedValue(undefined);
  mocks.clear.mockResolvedValue(undefined);
});

describe('Query History backend pagination', () => {
  it('loads the first page and requests the next page within backend totals', async () => {
    const t = await renderPanel();
    expect(await screen.findByText('SELECT * FROM orders_1;')).toBeInTheDocument();
    expect(mocks.fetch).toHaveBeenCalledWith(1, 50, '', expect.any(AbortSignal));
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();

    mocks.fetch.mockResolvedValue(response(entries.slice(0, 1), 2));
    fireEvent.click(screen.getByRole('button', { name: t.nextPage }));

    await screen.findByText('SELECT * FROM orders_1;');
    await waitFor(() =>
      expect(mocks.fetch).toHaveBeenLastCalledWith(2, 50, '', expect.any(AbortSignal))
    );
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
  });

  it('forwards a submitted filter without claiming exact search semantics', async () => {
    const t = await renderPanel();
    await screen.findByText('SELECT * FROM orders_1;');
    mocks.fetch.mockResolvedValue(response([entries[1]], 1, 1, 1));

    fireEvent.change(screen.getByRole('searchbox', { name: t.queryHistorySearchButton }), {
      target: { value: 'orders' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: t.queryHistorySearchButton })[0]);

    expect(await screen.findByText('SELECT * FROM orders_2;')).toBeInTheDocument();
    await waitFor(() =>
      expect(mocks.fetch).toHaveBeenLastCalledWith(1, 50, 'orders', expect.any(AbortSignal))
    );
    expect(screen.getByText(t.queryHistorySearchNote)).toBeInTheDocument();
  });
});

describe('Query History states and actions', () => {
  it('shows loading and empty states', async () => {
    let resolve: (value: ReturnType<typeof response>) => void = () => {};
    mocks.fetch.mockReturnValue(
      new Promise((complete) => {
        resolve = complete;
      })
    );
    const t = await renderPanel();
    expect(screen.getByRole('status')).toHaveTextContent(t.queryHistoryLoading);

    resolve(response([], 1, 0, 0));
    expect(await screen.findByText(t.queryHistoryEmptyTitle)).toBeInTheDocument();
  });

  it('shows a load error and offers retry', async () => {
    const t = await renderPanel();
    mocks.fetch.mockRejectedValueOnce(new Error('offline'));
    await screen.findByText('SELECT * FROM orders_1;');
    fireEvent.click(screen.getByRole('button', { name: t.nextPage }));

    expect(await screen.findByRole('alert')).toHaveTextContent(t.queryHistoryLoadError);
    mocks.fetch.mockResolvedValue(response());
    fireEvent.click(screen.getAllByRole('button', { name: t.queryHistorySearchButton })[0]);
    expect(await screen.findByText('SELECT * FROM orders_1;')).toBeInTheDocument();
  });

  it('loads a history item into the existing analysis route', async () => {
    const t = await renderPanel();
    await screen.findByText('SELECT * FROM orders_1;');
    fireEvent.click(screen.getAllByRole('button', { name: t.queryHistoryLoadButton })[0]);

    expect(mocks.push).toHaveBeenCalledWith('/query-input');
    expect(useAppStore.getState().rawSql).toBe(entries[0].sql);
  });

  it('confirms and deletes one item, then reloads the current page', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const t = await renderPanel();
    await screen.findByText('SELECT * FROM orders_1;');

    fireEvent.click(
      screen.getByRole('button', { name: `${t.queryHistoryDeleteButton}: ${entries[0].sql}` })
    );

    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith(entries[0].id));
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(2));
    expect(confirm).toHaveBeenCalledWith(t.queryHistoryConfirmDelete);
    confirm.mockRestore();
  });

  it('preserves displayed items when deleting fails', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mocks.remove.mockRejectedValue(new Error('offline'));
    const t = await renderPanel();
    await screen.findByText('SELECT * FROM orders_1;');

    fireEvent.click(
      screen.getByRole('button', { name: `${t.queryHistoryDeleteButton}: ${entries[0].sql}` })
    );

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith(t.queryHistoryDeleteError));
    expect(screen.getByText('SELECT * FROM orders_1;')).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it('clears all entries after confirmation', async () => {
    const t = await renderPanel();
    await screen.findByText('SELECT * FROM orders_1;');
    fireEvent.click(screen.getByRole('button', { name: t.queryHistoryClearAllButton }));
    fireEvent.click(screen.getByRole('button', { name: t.queryHistoryConfirmYes }));

    await waitFor(() => expect(mocks.clear).toHaveBeenCalledOnce());
    expect(screen.getByText(t.queryHistoryEmptyTitle)).toBeInTheDocument();
  });

  it('preserves displayed items when clearing fails', async () => {
    const t = await renderPanel();
    await screen.findByText('SELECT * FROM orders_1;');
    mocks.clear.mockRejectedValue(new Error('offline'));

    fireEvent.click(screen.getByRole('button', { name: t.queryHistoryClearAllButton }));
    fireEvent.click(screen.getByRole('button', { name: t.queryHistoryConfirmYes }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith(t.queryHistoryClearError));
    expect(screen.getByText('SELECT * FROM orders_1;')).toBeInTheDocument();
  });
});
