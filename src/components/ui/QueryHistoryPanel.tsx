'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { History, Loader2, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { getT } from '@/lib/i18n';
import { useAppStore } from '@/lib/store';
import type { QueryHistoryEntry } from '@/lib/queryHistory';
import {
  clearQueryHistory,
  DEFAULT_QUERY_HISTORY_PAGE_SIZE,
  fetchQueryHistory,
  removeQueryHistoryEntry,
} from '@/lib/queryHistoryClient';
import { currentSessionOwner } from '@/lib/demoAuth';

export default function QueryHistoryPanel() {
  const router = useRouter();
  const settings = useAppStore((store) => store.settings);
  const t = getT(settings.locale);
  const [history, setHistory] = useState<QueryHistoryEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isClearing, setIsClearing] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setLoadError(false);
    fetchQueryHistory(page, DEFAULT_QUERY_HISTORY_PAGE_SIZE, query, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setHistory(response.items);
        setTotalPages(Math.max(1, response.totalPages));
        if (response.page !== page) setPage(response.page);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error('[QueryHistory] Failed to load history', error);
        setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [page, query, reload]);

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(settings.locale === 'vi' ? 'vi-VN' : 'en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    [settings.locale]
  );

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setQuery(searchInput.trim());
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setQuery('');
    setPage(1);
  };

  const handleLoad = (entry: QueryHistoryEntry) => {
    const store = useAppStore.getState();
    store.setDialect(entry.dialect);
    store.setInputMode('sql');
    store.setRawSql(entry.sql);
    store.setUnifiedSql(entry.sql, currentSessionOwner());
    store.setPendingEditorJump(null);
    store.beginNavigation('/query-input');
    router.push('/query-input');
  };

  const handleDelete = async (entry: QueryHistoryEntry) => {
    if (deletingId || !window.confirm(t.queryHistoryConfirmDelete)) return;
    setDeletingId(entry.id);
    try {
      await removeQueryHistoryEntry(entry.id);
      if (history.length === 1 && page > 1) setPage(page - 1);
      else setReload((value) => value + 1);
    } catch (error) {
      console.error('[QueryHistory] Failed to delete query', error);
      toast.error(t.queryHistoryDeleteError);
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearAll = async () => {
    if (isClearing) return;
    setIsClearing(true);
    try {
      await clearQueryHistory();
      setHistory([]);
      setTotalPages(1);
      setPage(1);
      setQuery('');
      setSearchInput('');
      setConfirmClearAll(false);
    } catch (error) {
      console.error('[QueryHistory] Failed to clear history', error);
      toast.error(t.queryHistoryClearError);
    } finally {
      setIsClearing(false);
    }
  };

  const complexityLabels: Record<string, string> = {
    LOW: t.complexityLow,
    MEDIUM: t.complexityMedium,
    HIGH: t.complexityHigh,
    SUPER_HIGH: t.complexitySuperHigh,
  };

  return (
    <div className="mx-auto max-w-[112rem] space-y-6 px-4 py-5 sm:px-6 lg:px-7">
      <header className="floating-header px-4 py-3 sm:px-5">
        <h1 className="flex items-center gap-2 text-page-title text-foreground">
          <span className="floating-header-icon">
            <History size={20} aria-hidden="true" />
          </span>
          {t.queryHistoryTitle}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.queryHistorySubtitle}</p>
      </header>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <form className="flex min-w-0 flex-1 flex-wrap items-center gap-2" onSubmit={handleSearch}>
          <input
            type="search"
            aria-label={t.queryHistorySearchButton}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder={t.queryHistorySearchPlaceholder}
            className="min-h-11 min-w-0 flex-1 rounded-md border border-border bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-lg"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Search size={14} aria-hidden="true" />
            {t.queryHistorySearchButton}
          </button>
          {searchInput && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="min-h-11 px-2 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t.queryHistoryClearSearch}
            </button>
          )}
        </form>
        {history.length > 0 &&
          (confirmClearAll ? (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span>{t.queryHistoryConfirmClearAll}</span>
              <button
                type="button"
                disabled={isClearing}
                onClick={() => void handleClearAll()}
                className="min-h-11 text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                {t.queryHistoryConfirmYes}
              </button>
              <button
                type="button"
                disabled={isClearing}
                onClick={() => setConfirmClearAll(false)}
                className="min-h-11 text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t.queryHistoryConfirmCancel}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Trash2 size={14} aria-hidden="true" />
              {t.queryHistoryClearAllButton}
            </button>
          ))}
      </div>
      <p className="text-xs text-muted-foreground">{t.queryHistorySearchNote}</p>

      {isLoading ? (
        <p
          role="status"
          aria-busy="true"
          className="flex items-center gap-2 py-8 text-sm text-muted-foreground"
        >
          <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true" />
          {t.queryHistoryLoading}
        </p>
      ) : loadError ? (
        <div className="py-8">
          <p role="alert" className="text-sm text-danger">
            {t.queryHistoryLoadError}
          </p>
          <button
            type="button"
            onClick={() => setReload((value) => value + 1)}
            className="mt-3 min-h-11 text-sm text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t.queryHistorySearchButton}
          </button>
        </div>
      ) : history.length === 0 ? (
        <div className="py-8">
          <p className="text-sm font-medium text-foreground">
            {query ? t.queryHistoryNoResults : t.queryHistoryEmptyTitle}
          </p>
          {!query && (
            <p className="mt-1 text-sm text-muted-foreground">{t.queryHistoryEmptyHint}</p>
          )}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-border bg-card text-xs text-muted-foreground">
                <tr>
                  {[
                    t.queryHistoryColumnQuery,
                    t.queryHistoryColumnDialect,
                    t.queryHistoryColumnDate,
                    t.queryHistoryColumnDetails,
                    t.queryHistoryColumnActions,
                  ].map((heading) => (
                    <th key={heading} scope="col" className="px-4 py-3 font-medium">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.map((entry) => (
                  <tr key={entry.id} className="align-top">
                    <td className="w-2/5 px-4 py-3">
                      <pre className="max-h-20 overflow-hidden whitespace-pre-wrap break-words font-mono text-code text-foreground">
                        {entry.sql}
                      </pre>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{entry.dialect}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {dateFormatter.format(new Date(entry.createdAt))}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {entry.complexityLevel && (
                        <span className="block text-foreground">
                          {complexityLabels[entry.complexityLevel] ?? entry.complexityLevel}
                        </span>
                      )}
                      <span>
                        {t.queryHistoryTablesCount.replace('{n}', String(entry.tableCount))} /{' '}
                        {t.queryHistoryJoinsCount.replace('{n}', String(entry.joinCount))}
                      </span>
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleLoad(entry)}
                          className="min-h-11 px-2 text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {t.queryHistoryLoadButton}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(entry)}
                          disabled={deletingId !== null}
                          aria-label={`${t.queryHistoryDeleteButton}: ${entry.sql.slice(0, 60)}`}
                          className="flex min-h-11 min-w-11 items-center justify-center text-muted-foreground hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav
            aria-label={t.queryHistoryTitle}
            className="flex flex-wrap items-center justify-end gap-3 text-sm"
          >
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="min-h-11 px-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              {t.previousPage}
            </button>
            <span className="text-muted-foreground">
              {t.queryHistoryPage
                .replace('{current}', String(page))
                .replace('{total}', String(totalPages))}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || isLoading}
              onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
              className="min-h-11 px-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              {t.nextPage}
            </button>
          </nav>
        </>
      )}
    </div>
  );
}
