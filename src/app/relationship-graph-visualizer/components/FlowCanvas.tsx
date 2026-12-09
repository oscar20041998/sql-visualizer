'use client';

import React, {
  useCallback,
  useEffect,
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ReactFlow,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type ReactFlowInstance,
  type NodeChange,
  MarkerType,
  Background,
  Controls,
  MiniMap,
  BackgroundVariant,
  type NodeTypes,
  type EdgeTypes,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { useAppStore } from '@/lib/store';
import type { JoinType, JoinEdge, TableNode as SqlTableNode } from '@/lib/sql/sqlAnalyzer';
import TableNode, { type TableNodeData } from './TableNode';
import LabeledEdge from './LabeledEdge';
import { getJoinColor } from '@/app/common/colorConstant';
import { CATEGORY_CHROME, CATEGORY_CHROME_LIGHT } from '../lib/graphVisibility';
import {
  computePlacements,
  queryFingerprint,
  reducePlacement,
  type PlacementState,
} from '../lib/graphLayout';

const CHART_BG_DARK = '#0f172a';
const CHART_BG_LIGHT = '#f8fafc';
const CHART_DOT_DARK = '#334155';
const CHART_DOT_LIGHT = '#cbd5e1';
const PERF_THRESHOLD = 50; // Enable simplified mode for 50+ nodes

function getTableColor(
  tableId: string,
  joins: { source: string; target: string; joinType: JoinType }[],
  theme: 'dark' | 'light'
): string {
  const join = joins.find((j) => j.source === tableId || j.target === tableId);
  if (join) return getJoinColor(join.joinType, theme);
  return theme === 'light' ? '#0f766e' : '#22d3ee';
}

// ─── Node and Edge Type Definitions ────────────────────────────────────────
const nodeTypes: NodeTypes = {
  tableNode: TableNode as unknown as NodeTypes['tableNode'],
};

const edgeTypes: EdgeTypes = {
  labeled: LabeledEdge,
};

// ─── Layout helper ────────────────────────────────────────────────────────────
function computeLayout(
  tables: SqlTableNode[],
  joins: JoinEdge[]
): Map<string, { x: number; y: number }> {
  const result = new Map<string, { x: number; y: number }>();
  if (tables.length === 0) return result;

  const connectedIds = new Set<string>();
  joins.forEach((join) => {
    connectedIds.add(join.source);
    connectedIds.add(join.target);
  });

  const connected = tables.filter((table) => connectedIds.has(table.id));
  const isolated = tables.filter((table) => !connectedIds.has(table.id));

  const xGap = 380;
  const yGap = 320;
  const left = 80;
  const top = 80;

  const connectedCols = Math.max(2, Math.ceil(Math.sqrt(Math.max(connected.length, 1))));
  connected.forEach((table, idx) => {
    result.set(table.id, {
      x: (idx % connectedCols) * xGap + left,
      y: Math.floor(idx / connectedCols) * yGap + top,
    });
  });

  const connectedRows = connected.length === 0 ? 0 : Math.ceil(connected.length / connectedCols);
  const isolatedStartY = top + connectedRows * yGap + (connected.length > 0 ? 180 : 0);
  const isolatedCols = Math.max(2, Math.ceil(Math.sqrt(Math.max(isolated.length, 1))));

  isolated.forEach((table, idx) => {
    result.set(table.id, {
      x: (idx % isolatedCols) * xGap + left,
      y: isolatedStartY + Math.floor(idx / isolatedCols) * yGap,
    });
  });

  return result;
}

export interface FlowCanvasHandle {
  getNodes: () => Node[];
  getEdges: () => Edge[];
  getImageViewport: () => { element: HTMLElement | null; zoom: number } | null;
  fitView: () => void;
  relayout: () => void;
}

interface FlowCanvasProps {
  tables?: SqlTableNode[];
  joins?: JoinEdge[];
}

const FlowCanvas = forwardRef<FlowCanvasHandle, FlowCanvasProps>(({ tables, joins }, ref) => {
  const { analysisResult, selectedNodeId, setSelectedNodeId, settings } = useAppStore();
  const [nodes, setNodes, onNodesChange] = useNodesState<TableNodeData>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const placementRef = useRef<PlacementState | null>(null);
  const instanceRef = useRef<ReactFlowInstance | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [placementVersion, setPlacementVersion] = useState(0);
  const graphTheme = settings.theme === 'light' ? 'light' : 'dark';
  const chartBg = graphTheme === 'light' ? CHART_BG_LIGHT : CHART_BG_DARK;
  const chartDot = graphTheme === 'light' ? CHART_DOT_LIGHT : CHART_DOT_DARK;

  const graphTables = tables ?? analysisResult?.tables ?? [];
  const graphJoins = joins ?? analysisResult?.joins ?? [];

  // Manual toggle OR automatic threshold; both must be reactive so the switch takes effect
  // immediately instead of waiting for some unrelated dependency (e.g. a node click) to force
  // the nodes/edges effect below to re-run.
  const isPerformanceMode = useMemo(
    () => settings.performanceMode || graphTables.length >= PERF_THRESHOLD,
    [settings.performanceMode, graphTables.length]
  );

  const placementTables = analysisResult?.tables ?? graphTables;
  const placementJoins = analysisResult?.joins ?? graphJoins;
  const fingerprint = queryFingerprint(analysisResult?.rawSql ?? '', analysisResult?.dialect ?? '');

  const relayout = useCallback(() => {
    const current = placementRef.current ?? {
      fingerprint,
      layout: settings.graphLayout,
      spacing: settings.nodeSpacing,
      positions: new Map(),
    };
    placementRef.current = reducePlacement(current, {
      type: 'relayout',
      layout: settings.graphLayout,
      spacing: settings.nodeSpacing,
      tables: placementTables,
      joins: placementJoins,
    });
    setPlacementVersion((version) => version + 1);
  }, [fingerprint, placementJoins, placementTables, settings.graphLayout, settings.nodeSpacing]);

  useImperativeHandle(ref, () => ({
    getNodes: () => nodes,
    getEdges: () => edges,
    getImageViewport: () =>
      instanceRef.current
        ? {
            element:
              containerRef.current?.querySelector<HTMLElement>('.react-flow__viewport') ?? null,
            zoom: instanceRef.current.getZoom(),
          }
        : null,
    fitView: () => instanceRef.current?.fitView({ padding: 0.3 }),
    relayout,
  }));

  useEffect(() => {
    const current = placementRef.current;
    const next = !current
      ? {
          fingerprint,
          layout: settings.graphLayout,
          spacing: settings.nodeSpacing,
          positions: computePlacements(
            placementTables,
            placementJoins,
            settings.graphLayout,
            settings.nodeSpacing
          ),
        }
      : current.fingerprint !== fingerprint
        ? reducePlacement(current, {
            type: 'query',
            fingerprint,
            layout: settings.graphLayout,
            spacing: settings.nodeSpacing,
            tables: placementTables,
            joins: placementJoins,
          })
        : current.layout !== settings.graphLayout
          ? reducePlacement(current, {
              type: 'layout',
              layout: settings.graphLayout,
              spacing: settings.nodeSpacing,
              tables: placementTables,
              joins: placementJoins,
            })
          : current.spacing !== settings.nodeSpacing
            ? reducePlacement(current, {
                type: 'spacing',
                layout: settings.graphLayout,
                spacing: settings.nodeSpacing,
                tables: placementTables,
                joins: placementJoins,
              })
            : reducePlacement(current, {
                type: 'query',
                fingerprint,
                layout: settings.graphLayout,
                spacing: settings.nodeSpacing,
                tables: placementTables,
                joins: placementJoins,
              });
    if (next !== current) {
      placementRef.current = next;
      setPlacementVersion((version) => version + 1);
    }
  }, [fingerprint, placementJoins, placementTables, settings.graphLayout, settings.nodeSpacing]);

  useEffect(() => {
    if (!analysisResult && !tables && !joins) {
      setNodes([]);
      setEdges([]);
      return;
    }

    const positions =
      placementRef.current?.positions ??
      computePlacements(graphTables, graphJoins, settings.graphLayout, settings.nodeSpacing);

    // Build nodes
    const rfNodes: Node<TableNodeData>[] = graphTables.map((table, i) => {
      const nodeColor = (graphTheme === 'light' ? CATEGORY_CHROME_LIGHT : CATEGORY_CHROME)[
        table.sourceType
      ];
      const isHighlighted =
        selectedNodeId === null ||
        selectedNodeId === table.id ||
        graphJoins.some(
          (j) =>
            (j.source === selectedNodeId && j.target === table.id) ||
            (j.target === selectedNodeId && j.source === table.id)
        );
      return {
        id: table.id,
        type: 'tableNode',
        position: positions.get(table.id) ?? { x: 80 + i * 120, y: 80 },
        data: {
          ...table,
          nodeColor,
          theme: graphTheme,
          isHighlighted,
          isSelected: selectedNodeId === table.id,
          // While performance mode is active, only the clicked node is rendered in full detail —
          // every other node stays simplified exactly as it was, instead of the whole graph
          // flipping between simplified/detailed together.
          isSimplified: isPerformanceMode && selectedNodeId !== table.id,
        },
      };
    });

    // Build edges
    const rfEdges: Edge[] = graphJoins
      .map((join, idx) => {
        const color = getJoinColor(join.joinType, graphTheme);
        const isConnected =
          selectedNodeId === null ||
          selectedNodeId === join.source ||
          selectedNodeId === join.target;
        const dimmed = selectedNodeId !== null && !isConnected;

        const sourceExists = graphTables.some((t) => t.id === join.source);
        const targetExists = graphTables.some((t) => t.id === join.target);
        if (!sourceExists || !targetExists) return null;

        return {
          id: `edge-${idx}-${join.source}-${join.target}`,
          source: join.source,
          target: join.target,
          type: 'labeled',
          data: {
            color,
            theme: graphTheme,
            joinLabel: join.joinType,
            onCondition: join.condition ?? '',
            dimmed,
            isSimplified: isPerformanceMode,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color,
            width: 18,
            height: 18,
          },
          style: {
            stroke: color,
            strokeWidth: 3,
          },
          zIndex: dimmed ? 0 : 10,
        } as Edge;
      })
      .filter(Boolean) as Edge[];

    setNodes(rfNodes);
    setEdges(rfEdges);
  }, [
    analysisResult,
    graphTables,
    graphJoins,
    tables,
    joins,
    selectedNodeId,
    graphTheme,
    settings.edgeStyle,
    settings.graphLayout,
    settings.nodeSpacing,
    placementVersion,
    isPerformanceMode,
    setNodes,
    setEdges,
  ]);

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      setSelectedNodeId(node.id === selectedNodeId ? null : node.id);
    },
    [selectedNodeId, setSelectedNodeId]
  );

  const onPaneClick = useCallback(() => {
    setSelectedNodeId(null);
  }, [setSelectedNodeId]);

  return (
    <div ref={containerRef} className="w-full h-full" style={{ background: chartBg }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onInit={(instance) => {
          instanceRef.current = instance;
        }}
        onNodesChange={(changes: NodeChange[]) => {
          onNodesChange(changes);
          if (!placementRef.current) return;
          for (const change of changes) {
            if (change.type === 'position' && change.position) {
              placementRef.current = reducePlacement(placementRef.current, {
                type: 'drag',
                id: change.id,
                x: change.position.x,
                y: change.position.y,
              });
            }
          }
        }}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        minZoom={0.1}
        maxZoom={2.5}
        proOptions={{ hideAttribution: true }}
        attributionPosition="bottom-left"
        elevateEdgesOnSelect={!isPerformanceMode} // Disable for performance
        defaultEdgeOptions={{
          style: { strokeWidth: 2 },
        }}
        style={{ background: chartBg }}
      >
        <Background
          variant={settings.theme === 'dark' ? BackgroundVariant.Dots : BackgroundVariant.Lines}
          gap={24}
          size={1.5}
          color={chartDot}
          style={{ background: chartBg }}
        />
        <Controls
          showInteractive={false}
          style={{
            background: settings.theme === 'dark' ? '#1e2435' : '#f0f0f0',
            border: `1px solid ${settings.theme === 'dark' ? '#2d3348' : '#d0d0d0'}`,
            borderRadius: 8,
          }}
        />
        <MiniMap
          nodeColor={(node) => (node.data as TableNodeData)?.nodeColor ?? '#6ee7f7'}
          maskColor="rgba(26, 31, 46, 0.75)"
          style={{
            borderRadius: 8,
            background: settings.theme === 'dark' ? '#1e2435' : '#f0f0f0',
            border: `1px solid ${settings.theme === 'dark' ? '#2d3348' : '#d0d0d0'}`,
          }}
        />
      </ReactFlow>
    </div>
  );
});

FlowCanvas.displayName = 'FlowCanvas';

export default FlowCanvas;
