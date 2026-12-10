import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ApiActivityOverlay from '@/components/ui/ApiActivityOverlay';
import WorkspaceLayout from '@/components/WorkspaceLayout';
import { dismissApiError, getApiActivity, trackedFetch } from '@/lib/apiActivity';
import { getT } from '@/lib/i18n';
import { DEFAULT_SETTINGS, useAppStore } from '@/lib/store';

vi.mock('next/navigation', () => ({
  usePathname: () => '/login',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  dismissApiError();
});

it('keeps the backdrop until every request and response body completes', async () => {
  useAppStore.setState({ settings: { ...DEFAULT_SETTINGS, locale: 'en' } });
  let endStream: () => void = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('chunk'));
      endStream = () => controller.close();
    },
  });
  let finishSecond: (response: Response) => void = () => {};
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(new Response(stream))
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          finishSecond = resolve;
        })
      )
  );
  render(<ApiActivityOverlay />);

  let response!: Response;
  let second!: Promise<Response>;
  await act(async () => {
    response = await trackedFetch('/api/stream');
    second = trackedFetch('/api/other');
  });
  expect(screen.getByRole('status')).toHaveTextContent(getT('en').apiActivityLoading);
  const body = response.text();
  await act(async () => {
    finishSecond(new Response(null, { status: 204 }));
    await second;
  });
  expect(screen.getByRole('status')).toBeInTheDocument();
  await act(async () => {
    endStream();
    expect(await body).toBe('chunk');
  });
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

it('keeps an error backdrop until dismissed without retrying a failed POST', async () => {
  useAppStore.setState({ settings: { ...DEFAULT_SETTINGS, locale: 'en' } });
  const fetchMock = vi.fn().mockResolvedValue(new Response('error', { status: 500 }));
  vi.stubGlobal('fetch', fetchMock);
  render(<ApiActivityOverlay />);

  await act(async () => {
    const response = await trackedFetch('/api/write', { method: 'POST' });
    expect(response.status).toBe(500);
  });
  expect(screen.getByRole('alertdialog')).toHaveTextContent('An API request failed.');
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledOnce();
});

it('treats aborts as cancellation rather than an API failure', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('Aborted', 'AbortError')));
  await expect(trackedFetch('/api/test')).rejects.toMatchObject({ name: 'AbortError' });
  expect(getApiActivity()).toEqual({ pending: 0, failed: false });
});

it('ends activity when a response is aborted after headers', async () => {
  const abort = new AbortController();
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new Uint8Array([1]));
          },
        })
      )
    )
  );
  await trackedFetch('/api/test', { signal: abort.signal });
  expect(getApiActivity().pending).toBe(1);
  abort.abort();
  expect(getApiActivity()).toEqual({ pending: 0, failed: false });
});

it('waits for other requests after one fails before offering dismissal', async () => {
  useAppStore.setState({ settings: { ...DEFAULT_SETTINGS, locale: 'en' } });
  let finish: (response: Response) => void = () => {};
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          finish = resolve;
        })
      )
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
  );
  render(<ApiActivityOverlay />);
  let pending!: Promise<Response>;
  await act(async () => {
    pending = trackedFetch('/api/slow');
    await trackedFetch('/api/failure');
  });
  expect(screen.getByRole('status')).toBeInTheDocument();
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  await act(async () => {
    finish(new Response(null, { status: 204 }));
    await pending;
  });
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
});

it('blocks interaction with the workspace while requests are pending', async () => {
  let finish: (response: Response) => void = () => {};
  vi.stubGlobal(
    'fetch',
    vi.fn().mockReturnValue(
      new Promise<Response>((resolve) => {
        finish = resolve;
      })
    )
  );
  render(
    <WorkspaceLayout>
      <button type="button">Workspace action</button>
    </WorkspaceLayout>
  );
  const workspace = screen.getByRole('button', { name: 'Workspace action' }).parentElement;
  let pending!: Promise<Response>;
  act(() => {
    pending = trackedFetch('/api/test');
  });
  expect(workspace).toHaveAttribute('inert');
  await act(async () => {
    finish(new Response(null, { status: 204 }));
    await pending;
  });
  expect(workspace).not.toHaveAttribute('inert');
});

it('reports network errors and drains ignored successful response bodies', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockRejectedValueOnce(new TypeError('network'))
      .mockResolvedValueOnce(new Response('deleted'))
  );
  await expect(trackedFetch('/api/test')).rejects.toThrow('network');
  expect(getApiActivity()).toEqual({ pending: 0, failed: true });
  dismissApiError();
  await trackedFetch('/api/delete', { method: 'DELETE' }, { discardBody: true });
  await waitFor(() => expect(getApiActivity()).toEqual({ pending: 0, failed: false }));
});
