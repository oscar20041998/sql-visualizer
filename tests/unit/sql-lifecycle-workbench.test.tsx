import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  LifecycleAnalysisResult,
  LifecycleDialect,
  LifecycleModel,
} from '@/lib/sql/lifecycle/types';
import { LifecycleWorkbench } from '@/app/sql-lifecycle/components/LifecycleWorkbench';

const workerClient = vi.hoisted(() => ({
  analyze: vi.fn(),
  cancel: vi.fn(),
  setSession: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock('@/lib/sql/lifecycle/workerClient', () => ({
  createBrowserLifecycleWorkerClient: () => workerClient,
}));

vi.mock('reactflow', () => ({
  Background: () => null,
  Controls: () => null,
  addEdge: (_connection: unknown, edges: unknown[]) => edges,
  applyEdgeChanges: (_changes: unknown[], edges: unknown[]) => edges,
  updateEdge: (_edge: unknown, _connection: unknown, edges: unknown[]) => edges,
  MarkerType: { ArrowClosed: 'arrowclosed' },
  ReactFlow: () => <div aria-label="Diagram canvas" />,
}));

function completeResult(dialect: LifecycleDialect): {
  status: 'complete';
  requestId: number;
  model: LifecycleModel;
} {
  const stages = ['source', 'filter', 'projection'].map((operation, order) => ({
    id: `stage-${order}`,
    order,
    operation,
    sourceSpan: null,
    condition: null,
    dependencies: [],
    sourceObjects: null,
    nestedLifecycleId: null,
    inputSchema: null,
    outputSchema: null,
  }));
  return {
    status: 'complete',
    requestId: 1,
    model: {
      id: 'lifecycle',
      dialect,
      mode: 'logical-simulation',
      status: 'complete',
      stages,
      warnings: [],
      nestedLifecycles: [],
    },
  };
}

describe('LifecycleWorkbench', () => {
  beforeEach(() => {
    workerClient.analyze.mockReset();
    workerClient.cancel.mockReset();
    workerClient.dispose.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows the existing SQL and dialect with ordered stages and simulation disclosure', async () => {
    workerClient.analyze.mockResolvedValue(completeResult('mysql'));
    render(<LifecycleWorkbench sql="SELECT id FROM users" dialect="mysql" />);

    const list = await screen.findByRole('list', { name: /lifecycle stages/i });
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent?.replace(/^\d+\./, '').trim()))
      .toEqual(['source', 'filter', 'projection']);
    expect(screen.getByText(/logical simulation/i)).toBeInTheDocument();
    expect(screen.getByText('MySQL')).toBeInTheDocument();
    expect(screen.getByText('SELECT id FROM users')).toBeInTheDocument();
    expect(workerClient.analyze).toHaveBeenCalledWith(
      expect.objectContaining({
        sql: 'SELECT id FROM users',
        dialect: 'mysql',
        nestingLimit: 50,
      })
    );
  });

  it('shows loading, empty, error, and partial outcomes without fabricated stages', async () => {
    let resolveAnalysis!: (result: LifecycleAnalysisResult) => void;
    workerClient.analyze.mockImplementation(
      () => new Promise<LifecycleAnalysisResult>((resolve) => { resolveAnalysis = resolve; })
    );
    const { rerender } = render(<LifecycleWorkbench sql="SELECT id FROM users" dialect="mysql" />);
    expect(screen.getByRole('status')).toHaveTextContent(/analyzing/i);
    await act(async () => resolveAnalysis({
      status: 'error',
      requestId: 1,
      diagnostics: [{ severity: 'error', code: 'invalid', message: 'Invalid SQL.' }],
    }));
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid SQL.');
    expect(screen.queryByRole('list', { name: /lifecycle stages/i })).not.toBeInTheDocument();

    rerender(<LifecycleWorkbench sql="" dialect="mysql" />);
    expect(screen.getByText(/enter a select query/i)).toBeInTheDocument();
  });

  it('announces partial analysis limitations', async () => {
    workerClient.analyze.mockResolvedValue({
      ...completeResult('mysql'),
      status: 'partial',
      model: {
        ...completeResult('mysql').model,
        status: 'partial',
        warnings: [{ code: 'window', message: 'Window semantics are not modeled.' }],
      },
    });
    render(<LifecycleWorkbench sql="SELECT id FROM users" dialect="mysql" />);
    expect(await screen.findByText('Window semantics are not modeled.')).toBeInTheDocument();
    expect(await screen.findByText(/partial analysis/i)).toBeInTheDocument();
  });

  it('only enables running after complete analysis with stages', async () => {
    let resolveAnalysis!: (result: LifecycleAnalysisResult) => void;
    workerClient.analyze.mockImplementation(
      () => new Promise<LifecycleAnalysisResult>((resolve) => { resolveAnalysis = resolve; })
    );
    const { rerender } = render(<LifecycleWorkbench sql="SELECT id FROM users" dialect="mysql" />);
    expect(screen.getByRole('button', { name: /run lifecycle/i })).toBeDisabled();
    await act(async () => resolveAnalysis({
      status: 'error',
      requestId: 1,
      diagnostics: [{ severity: 'error', code: 'invalid', message: 'Invalid SQL.' }],
    }));
    expect(screen.getByRole('button', { name: /run lifecycle/i })).toBeDisabled();

    rerender(<LifecycleWorkbench sql="SELECT id FROM orders" dialect="mysql" />);
    await act(async () => resolveAnalysis({
      ...completeResult('mysql'),
      status: 'partial',
      model: { ...completeResult('mysql').model, status: 'partial' },
    }));
    expect(screen.getByRole('button', { name: /run lifecycle/i })).    toBeEnabled();

        rerender(<LifecycleWorkbench sql="SELECT id FROM teams" dialect="mysql" />);
    await act(async () => resolveAnalysis({
      ...completeResult('mysql'),
      model: { ...completeResult('mysql').model, stages: [] },
    }));
    expect(screen.getByRole('button', { name: /run lifecycle/i })).toBeDisabled();

    rerender(<LifecycleWorkbench sql="SELECT id FROM accounts" dialect="mysql" />);
    await act(async () => resolveAnalysis(completeResult('mysql')));
    expect(screen.getByRole('button', { name: /run lifecycle/i })).toBeEnabled();
  });

  it('runs through the stages and can replay after reaching the end', async () => {
    workerClient.analyze.mockResolvedValue(completeResult('mysql'));
    render(<LifecycleWorkbench sql="SELECT id FROM users" dialect="mysql" />);
    await screen.findByRole('button', { name: /1\. source/i });
    const run = screen.getByRole('button', { name: /run lifecycle/i });
    vi.useFakeTimers();

    fireEvent.click(run);
    expect(screen.getByRole('button', { name: /1\. source/i })).toHaveAttribute('aria-pressed', 'true');
    act(() => vi.advanceTimersByTime(1200));
    expect(screen.getByRole('button', { name: /2\. filter/i })).toHaveAttribute('aria-pressed', 'true');
    act(() => vi.advanceTimersByTime(1200));
    expect(screen.getByRole('button', { name: /3\. projection/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /run lifecycle/i })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: /run lifecycle/i }));
    expect(screen.getByRole('button', { name: /1\. source/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('pauses and resumes playback without advancing while paused', async () => {
    workerClient.analyze.mockResolvedValue(completeResult('mysql'));
    render(<LifecycleWorkbench sql="SELECT id FROM users" dialect="mysql" />);
    await screen.findByRole('button', { name: /1\. source/i });
    const run = screen.getByRole('button', { name: /run lifecycle/i });
    vi.useFakeTimers();

    fireEvent.click(run);
    fireEvent.click(screen.getByRole('button', { name: /pause lifecycle/i }));
    act(() => vi.advanceTimersByTime(2400));
    expect(screen.getByRole('button', { name: /1\. source/i })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /resume lifecycle/i }));
    act(() => vi.advanceTimersByTime(1200));
    expect(screen.getByRole('button', { name: /2\. filter/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('discards playback when changing queries and never resumes it on returning', async () => {
    workerClient.analyze.mockResolvedValue(completeResult('mysql'));
    const { rerender } = render(<LifecycleWorkbench sql="SELECT id FROM users" dialect="mysql" />);
    await screen.findByRole('button', { name: /1\. source/i });
    const run = screen.getByRole('button', { name: /run lifecycle/i });
    vi.useFakeTimers();

    fireEvent.click(run);
    workerClient.analyze.mockImplementation(() => new Promise<LifecycleAnalysisResult>(() => {}));
    rerender(<LifecycleWorkbench sql="SELECT id FROM orders" dialect="mysql" />);
    expect(screen.getByRole('button', { name: /run lifecycle/i })).toBeDisabled();
    act(() => vi.advanceTimersByTime(2400));
    workerClient.analyze.mockResolvedValue(completeResult('mysql'));
    await act(async () => {
      rerender(<LifecycleWorkbench sql="SELECT id FROM users" dialect="mysql" />);
    });
    expect(screen.getByRole('button', { name: /run lifecycle/i })).toBeEnabled();
    act(() => vi.advanceTimersByTime(2400));
    expect(screen.getByRole('button', { name: /1\. source/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('pauses on manual selection and disposes its timer on unmount', async () => {
    workerClient.analyze.mockResolvedValue(completeResult('mysql'));
    const { unmount } = render(<LifecycleWorkbench sql="SELECT id FROM users" dialect="mysql" />);
    await screen.findByRole('button', { name: /1\. source/i });
    const run = screen.getByRole('button', { name: /run lifecycle/i });
    vi.useFakeTimers();

    fireEvent.click(run);
    fireEvent.click(screen.getByRole('button', { name: /2\. filter/i }));
    expect(screen.getByRole('button', { name: /resume lifecycle/i })).toBeEnabled();
    act(() => vi.advanceTimersByTime(2400));
    expect(screen.getByRole('button', { name: /2\. filter/i })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /resume lifecycle/i }));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps the stage canvas primary and lets SQL and detail panels close and reopen', async () => {
    workerClient.analyze.mockResolvedValue(completeResult('mysql'));
    render(<LifecycleWorkbench sql="SELECT id FROM users" dialect="mysql" />);

    expect(await screen.findByRole('region', { name: /lifecycle canvas/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /sql panel/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /stage details/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /close sql panel/i }));
    expect(screen.queryByRole('region', { name: /sql panel/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /open sql panel/i }));
    expect(screen.getByRole('region', { name: /sql panel/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /2\. filter/i }));
    expect(
      within(screen.getByRole('region', { name: /stage details/i })).getByText('filter')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close stage details/i }));
    expect(screen.queryByRole('region', { name: /stage details/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /open stage details/i }));
    expect(screen.getByRole('region', { name: /stage details/i })).toBeInTheDocument();
  });
});
