'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import {
  addEdge,
  applyEdgeChanges,
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  updateEdge,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
} from 'reactflow';
import 'reactflow/dist/style.css';
import type { LifecycleAnalysisResult, LifecycleDialect } from '@/lib/sql/lifecycle/types';
import { createBrowserLifecycleWorkerClient } from '@/lib/sql/lifecycle/workerClient';
import { getT } from '@/lib/i18n';
import { useAppStore } from '@/lib/store';
import styles from './LifecycleWorkbench.module.css';

const NOT_APPLICABLE_OPERATIONS = new Set(['query-initialization', 'cte', 'final-result']);

function formatLineRange(
  sql: string,
  span: { start: number; end: number },
  lineLabel: string
): string {
  const lineAt = (offset: number) => sql.slice(0, offset).split('\n').length;
  const first = lineAt(span.start);
  const last = lineAt(span.end);
  return first === last ? `${lineLabel} ${first}` : `${lineLabel} ${first}–${last}`;
}

export interface LifecycleWorkbenchProps {
  sql: string;
  dialect: LifecycleDialect;
}

export function LifecycleWorkbench({ sql, dialect }: LifecycleWorkbenchProps) {
  const locale = useAppStore((state) => state.settings.locale);
  const t = getT(locale);
  const [analysis, setAnalysis] = useState<{
    sql: string;
    dialect: LifecycleDialect;
    result: LifecycleAnalysisResult;
  } | null>(null);
  const [analysisError, setAnalysisError] = useState<{
    sql: string;
    dialect: LifecycleDialect;
    message: string;
  } | null>(null);
  const [activeStageId, setActiveStageId] = useState<string | null>(null);
  const [playback, setPlayback] = useState<{
    sql: string;
    dialect: LifecycleDialect;
    status: 'running' | 'paused';
  } | null>(null);
  const [showSql, setShowSql] = useState(true);
  const [showDetails, setShowDetails] = useState(true);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [edgeList, setEdgeList] = useState<Edge[]>([]);
  const requestId = useRef(0);

  useEffect(() => {
    setAnalysis(null);
    setAnalysisError(null);
    setPlayback(null);
    setActiveStageId(null);
    if (!sql.trim()) return;

    const client = createBrowserLifecycleWorkerClient();
    let active = true;
    const request = {
      requestId: ++requestId.current,
      sql,
      dialect,
      nestingLimit: 50,
    };
    void client.analyze(request).then(
      (analysis) => {
        if (active) setAnalysis({ sql, dialect, result: analysis });
      },
      (error: unknown) => {
        if (active) {
          setAnalysisError({
            sql,
            dialect,
            message: error instanceof Error ? error.message : 'Lifecycle analysis failed.',
          });
        }
      }
    );

    return () => {
      active = false;
      client.cancel();
      client.dispose();
    };
  }, [dialect, sql]);

  const result = analysis?.sql === sql && analysis.dialect === dialect ? analysis.result : null;
  const workerError =
    analysisError?.sql === sql && analysisError.dialect === dialect ? analysisError.message : null;
  const model =
    result && (result.status === 'complete' || result.status === 'partial') ? result.model : null;
  const canRun = model !== null && model.stages.length > 0;
  const playbackStatus =
    canRun && playback?.sql === sql && playback.dialect === dialect ? playback.status : null;
  const activeStage =
    model?.stages.find((stage) => stage.id === activeStageId) ?? model?.stages[0] ?? null;
  const activeIndex = model?.stages.findIndex((stage) => stage.id === activeStage?.id) ?? -1;
  const emptyValue = NOT_APPLICABLE_OPERATIONS.has(activeStage?.operation ?? '')
    ? t.lifecycleNotApplicable
    : t.lifecycleUnavailableValue;
  const stageIndexById = new Map(model?.stages.map((stage, index) => [stage.id, index]) ?? []);
  const nodes: Node[] =
    model?.stages.map((stage, index) => {
      const isActive = stage.id === activeStage?.id;
      const isDone = index < activeIndex;
      return {
        id: stage.id,
        type: 'default',
        position: positions[stage.id] ?? { x: 80, y: index * 112 },
        data: { label: `${stage.order + 1}. ${stage.operation}` },
        className: isActive ? styles.activeNode : isDone ? styles.doneNode : styles.idleNode,
        style: {
          width: 240,
          padding: '10px 12px',
          fontSize: 14,
          fontWeight: isActive ? 700 : 600,
          borderWidth: isActive ? 3 : 2,
          borderRadius: 8,
          background: isActive
            ? 'color-mix(in srgb, var(--primary) 22%, var(--card))'
            : isDone
              ? 'color-mix(in srgb, var(--success) 16%, var(--card))'
              : 'var(--card)',
          color: 'var(--foreground)',
          borderColor: isActive
            ? 'var(--primary)'
            : isDone
              ? 'var(--success)'
              : 'color-mix(in srgb, var(--foreground) 35%, var(--border))',
        },
      };
    }) ?? [];
  const edges: Edge[] = edgeList.map((edge) => {
    const isActive = edge.source === activeStage?.id || edge.target === activeStage?.id;
    const isDone = !isActive && (stageIndexById.get(edge.target) ?? Infinity) < activeIndex;
    return {
      ...edge,
      animated: edge.target === activeStage?.id,
      style: {
        stroke: isActive
          ? 'var(--primary)'
          : isDone
            ? 'var(--success)'
            : 'color-mix(in srgb, var(--foreground) 35%, var(--border))',
        strokeWidth: isActive ? 4 : 2,
      },
      markerEnd: { type: MarkerType.ArrowClosed },
    };
  });

  const baseEdges = (): Edge[] =>
    model?.stages.flatMap((stage) =>
      stage.dependencies.map((dependency) => ({
        id: `${dependency}-${stage.id}`,
        source: dependency,
        target: stage.id,
      }))
    ) ?? [];

  useEffect(() => {
    setPositions({});
    setEdgeList(baseEdges());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);

  const resetLayout = () => {
    setPositions({});
    setEdgeList(baseEdges());
  };

  const onNodesChange = (changes: NodeChange[]) => {
    setPositions((current) => {
      let next = current;
      for (const change of changes) {
        if (change.type === 'position' && change.position) {
          if (next === current) next = { ...current };
          next[change.id] = change.position;
        }
      }
      return next;
    });
  };
  const onEdgesChange = (changes: EdgeChange[]) =>
    setEdgeList((current) => applyEdgeChanges(changes, current));
  const onConnect = (connection: Connection) =>
    setEdgeList((current) => addEdge(connection, current));
  const onEdgeUpdate = (oldEdge: Edge, connection: Connection) =>
    setEdgeList((current) => updateEdge(oldEdge, connection, current));

  useEffect(() => {
    setActiveStageId(model?.stages[0]?.id ?? null);
  }, [model?.id]);

  useEffect(() => {
    if (playbackStatus !== 'running' || !model || activeIndex < 0) return;
    if (activeIndex >= model.stages.length - 1) {
      setPlayback(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setActiveStageId(model.stages[activeIndex + 1].id);
      if (activeIndex + 1 === model.stages.length - 1) setPlayback(null);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [activeIndex, model, playbackStatus]);

  const selectStage = (stageId: string) => {
    setActiveStageId(stageId);
    if (playbackStatus === 'running') setPlayback({ sql, dialect, status: 'paused' });
  };

  const togglePlayback = () => {
    if (!canRun || !model) return;
    if (playbackStatus === 'running') {
      setPlayback({ sql, dialect, status: 'paused' });
      return;
    }
    if (playbackStatus !== 'paused' || activeIndex >= model.stages.length - 1) {
      setActiveStageId(model.stages[0].id);
    }
    setPlayback({ sql, dialect, status: 'running' });
  };

  const openPanels = (
    <div className="flex flex-wrap gap-2">
      {!showSql && (
        <button
          type="button"
          className="min-h-11 rounded-md border border-border px-3"
          onClick={() => setShowSql(true)}
        >
          {t.lifecycleOpenSqlPanel}
        </button>
      )}
      {!showDetails && (
        <button
          type="button"
          className="min-h-11 rounded-md border border-border px-3"
          onClick={() => setShowDetails(true)}
        >
          {t.lifecycleOpenDetailsPanel}
        </button>
      )}
    </div>
  );

  return (
    <section
      aria-labelledby="lifecycle-title"
      className="flex h-full min-h-0 flex-col gap-4 p-4 sm:p-6"
    >
      <header>
        <h1 id="lifecycle-title" className="text-2xl font-semibold">
          {t.lifecycleTitle}
        </h1>
        <p role="note" className="text-sm text-muted-foreground">
          {t.lifecycleSimulationNotice}
        </p>
        <p className="mt-2 text-sm font-medium">{dialectLabel(dialect)}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canRun}
            aria-describedby={!canRun ? 'lifecycle-run-hint' : undefined}
            onClick={togglePlayback}
            className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
          >
            {playbackStatus === 'running' ? (
              <Pause aria-hidden="true" className="h-4 w-4" />
            ) : (
              <Play aria-hidden="true" className="h-4 w-4" />
            )}
            {playbackStatus === 'running'
              ? t.lifecyclePause
              : playbackStatus === 'paused'
                ? t.lifecycleResume
                : t.lifecycleRun}
          </button>
          {model && (
            <button
              type="button"
              onClick={resetLayout}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              {t.lifecycleResetLayout}
            </button>
          )}
        </div>
        {!canRun && (
          <p id="lifecycle-run-hint" className="mt-1 text-sm text-muted-foreground">
            {t.lifecycleRunUnavailable}
          </p>
        )}
      </header>

      {!sql.trim() ? (
        <p className="text-muted-foreground">{t.lifecycleEmpty}</p>
      ) : workerError ? (
        <p role="alert">{workerError || t.lifecycleUnavailable}</p>
      ) : !result ? (
        <p role="status">{t.lifecycleAnalyzing}</p>
      ) : result.status === 'error' ? (
        <div role="alert" className="space-y-2">
          {result.diagnostics.map((diagnostic, index) => (
            <p key={`${diagnostic.code}-${index}`}>{diagnostic.message}</p>
          ))}
          <p>{t.lifecycleInvalidAction}</p>
        </div>
      ) : result.status === 'cancelled' ? (
        <p role="status">{t.lifecycleCancelled}</p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          {result.status === 'partial' && (
            <div role="status" className="space-y-1">
              <p>{t.lifecyclePartial}</p>
              {result.model.warnings.map((warning, index) => (
                <p key={`${warning.code}-${index}`}>{warning.message}</p>
              ))}
            </div>
          )}
          {openPanels}
          <div className="flex min-h-[36rem] flex-1 flex-col gap-3 lg:flex-row lg:items-stretch">
            {showSql && (
              <section
                aria-label={t.lifecycleSqlPanel}
                className="order-2 flex min-w-0 flex-col rounded-md border border-border p-3 max-lg:max-h-80 lg:order-1 lg:w-72"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-base font-medium">{t.lifecycleSqlPanel}</h2>
                  <button
                    type="button"
                    aria-label={t.lifecycleCloseSqlPanel}
                    className="min-h-11 min-w-11 rounded-md border border-border px-2"
                    onClick={() => setShowSql(false)}
                  >
                    ×
                  </button>
                </div>
                <pre
                  aria-label={t.lifecycleSqlQuery}
                  className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words text-sm"
                >
                  <code>{renderSql(sql, activeStage?.sourceSpan)}</code>
                </pre>
              </section>
            )}

            <div
              role="region"
              aria-label={t.lifecycleCanvas}
              className="order-1 flex min-h-0 min-w-0 flex-1 flex-col gap-3 lg:order-2"
            >
              <ol aria-label={t.lifecycleStages} className="flex flex-wrap gap-2">
                {model?.stages.map((stage) => (
                  <li key={stage.id} className="min-w-0">
                    <button
                      type="button"
                      aria-pressed={activeStage?.id === stage.id}
                      className="min-h-11 rounded-md border border-border px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-colors aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                      onClick={() => selectStage(stage.id)}
                    >
                      {stage.order + 1}. {stage.operation}
                    </button>
                  </li>
                ))}
              </ol>
              <div className="h-96 min-h-80 flex-1 rounded-md border border-border lg:h-auto">
                <ReactFlow
                  nodes={nodes}
                  edges={edges}
                  fitView
                  minZoom={0.3}
                  maxZoom={1.5}
                  nodesDraggable
                  nodesConnectable
                  edgesUpdatable
                  deleteKeyCode={['Backspace', 'Delete']}
                  onNodesChange={onNodesChange}
                  onEdgesChange={onEdgesChange}
                  onConnect={onConnect}
                  onEdgeUpdate={onEdgeUpdate}
                  onNodeClick={(_, node) => selectStage(node.id)}
                >
                  <Background />
                  <Controls />
                </ReactFlow>
              </div>
            </div>

            {showDetails && (
              <section
                aria-label={t.lifecycleDetailsPanel}
                className="order-3 min-w-0 rounded-md border border-border p-3 lg:w-72"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-base font-medium">{t.lifecycleDetailsPanel}</h2>
                  <button
                    type="button"
                    aria-label={t.lifecycleCloseDetailsPanel}
                    className="min-h-11 min-w-11 rounded-md border border-border px-2"
                    onClick={() => setShowDetails(false)}
                  >
                    ×
                  </button>
                </div>
                {activeStage ? (
                  <dl className="space-y-2 text-sm">
                    <div>
                      <dt className="font-medium">{t.lifecycleSelectedStage}</dt>
                      <dd>{activeStage.operation}</dd>
                    </div>
                    <div>
                      <dt className="font-medium">{t.lifecycleSourceObjects}</dt>
                      <dd>{activeStage.sourceObjects?.join(', ') || emptyValue}</dd>
                    </div>
                    <div>
                      <dt className="font-medium">{t.lifecycleCondition}</dt>
                      <dd className="break-words">{activeStage.condition || emptyValue}</dd>
                    </div>
                    <div>
                      <dt className="font-medium">{t.lifecycleSourceRange}</dt>
                      <dd>
                        {activeStage.sourceSpan
                          ? formatLineRange(sql, activeStage.sourceSpan, t.lifecycleLineLabel)
                          : emptyValue}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p>{t.lifecycleNoStages}</p>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function dialectLabel(dialect: LifecycleDialect): string {
  switch (dialect) {
    case 'mysql':
      return 'MySQL';
    case 'postgresql':
      return 'PostgreSQL';
    case 'sqlserver':
      return 'SQL Server';
    case 'oracle':
      return 'Oracle';
  }
}

function renderSql(
  sql: string,
  span: { start: number; end: number } | null | undefined
): ReactNode {
  if (!span || span.start < 0 || span.end <= span.start || span.end > sql.length) return sql;
  return (
    <>
      {sql.slice(0, span.start)}
      <mark>{sql.slice(span.start, span.end)}</mark>
      {sql.slice(span.end)}
    </>
  );
}
