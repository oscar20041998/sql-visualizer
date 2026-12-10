import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import RouteProgressBar from '@/components/ui/RouteProgressBar';
import LoadingOverlay from '@/components/ui/LoadingOverlay';
import ApiActivityOverlay from '@/components/ui/ApiActivityOverlay';
import { trackedFetch } from '@/lib/apiActivity';
import { getT } from '@/lib/i18n';
import { DEFAULT_SETTINGS, useAppStore } from '@/lib/store';

/**
 * The route-change indicator uses a backdrop while a navigation is in flight.
 *
 * 1. Timing. A client-side route change can settle inside one frame, so an indicator that blinks on
 *    and straight back off is worse than none. It must stay suppressed for a short window and, once
 *    shown, outlive a minimum duration.
 */

const APPEAR_DELAY = 120;
const MIN_VISIBLE = 400;

beforeEach(() => {
  useAppStore.setState({ settings: { ...DEFAULT_SETTINGS, locale: 'en' } });
  vi.useFakeTimers();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Advances the fake clock and flushes the React work it triggers. */
function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe('RouteProgressBar', () => {
  it('renders nothing while no navigation is in flight', () => {
    render(<RouteProgressBar active={false} />);

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('shows a labelled progress indicator once a navigation outlasts the appear delay', () => {
    render(<RouteProgressBar active />);

    // Suppressed at first: the route may still settle within the delay.
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();

    advance(APPEAR_DELAY);

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('keeps the indicator up for the minimum window after the page has loaded, then retires it', () => {
    const { rerender } = render(<RouteProgressBar active />);
    advance(APPEAR_DELAY);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();

    // The new route has arrived (`active` goes false).
    rerender(<RouteProgressBar active={false} />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();

    advance(MIN_VISIBLE);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('never flashes for a navigation that settles inside the appear delay', () => {
    const { rerender } = render(<RouteProgressBar active />);
    advance(APPEAR_DELAY / 2);

    rerender(<RouteProgressBar active={false} />);
    advance(MIN_VISIBLE * 2);

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('labels the indicator in the active interface language', () => {
    useAppStore.setState({ settings: { ...DEFAULT_SETTINGS, locale: 'vi' } });
    render(<RouteProgressBar active />);

    advance(APPEAR_DELAY);

    expect(screen.getByRole('progressbar', { name: 'Đang tải trang' })).toBeInTheDocument();
  });

  it('shows a backdrop for an ongoing navigation', () => {
    render(<RouteProgressBar active />);
    advance(APPEAR_DELAY);

    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveClass(
      'fixed',
      'inset-0',
      'bg-[color:color-mix(in_srgb,var(--background)_85%,transparent)]',
      'backdrop-blur-sm'
    );
    expect(bar).toHaveAttribute('aria-busy', 'true');
  });

  it('shows only the highest-priority overlay while navigation, local loading and API requests overlap', async () => {
    let finish!: (response: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockReturnValue(
        new Promise<Response>((resolve) => {
          finish = resolve;
        })
      )
    );
    const renderOverlays = (local: boolean) => (
      <>
        <RouteProgressBar active />
        <LoadingOverlay visible={local} title="Analyzing" />
        <ApiActivityOverlay />
      </>
    );
    const { rerender } = render(renderOverlays(false));
    advance(APPEAR_DELAY);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();

    rerender(renderOverlays(true));
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Analyzing');

    let request!: Promise<Response>;
    act(() => {
      request = trackedFetch('/api/test');
    });
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(getT('en').apiActivityLoading);
    expect(status).toHaveClass(
      'bg-[color:color-mix(in_srgb,var(--background)_85%,transparent)]',
      'backdrop-blur-sm'
    );
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();

    await act(async () => {
      finish(new Response(null, { status: 204 }));
      await request;
    });
    expect(screen.getByRole('status')).toHaveTextContent('Analyzing');
    rerender(renderOverlays(false));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });
});
