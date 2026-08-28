'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type NodeMouseHandler
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { cn } from '@/lib/design';
import type { GraphDocument, GraphNode } from '@/lib/types';
import { EntityNode } from './EntityNode';
import { layoutGraph, neighbourhood, type EntityNode as EntityNodeType } from './layout';
import { EmptyState } from '@/components/ui/states';

/** Defined once, outside the component: React Flow warns if this identity changes. */
const nodeTypes = { entity: EntityNode };

type GraphViewerProps = {
  graph: GraphDocument;
  height?: number | string;
  selectedId?: string | null;
  onSelect?: (node: GraphNode | null) => void;
  /** Dims everything more than N hops from the selected node. */
  focusDepth?: number | null;
  className?: string;
  emptyMessage?: string;
};

function GraphCanvas({
  graph,
  selectedId,
  onSelect,
  focusDepth,
  emptyMessage = 'No connected nodes were returned for these filters.'
}: GraphViewerProps) {
  const { fitView } = useReactFlow();
  const [ready, setReady] = useState(false);

  const highlightedIds = useMemo(
    () => (selectedId && focusDepth ? neighbourhood(graph, selectedId, focusDepth) : null),
    [graph, selectedId, focusDepth]
  );

  const { nodes, edges } = useMemo(
    () => layoutGraph(graph, { selectedId, highlightedIds }),
    [graph, selectedId, highlightedIds]
  );

  // Re-frame when the underlying graph changes — a new risk or depth setting
  // usually produces a differently sized subgraph.
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => fitView({ padding: 0.16, duration: 320 }), 60);
    return () => clearTimeout(timer);
  }, [graph, fitView, ready]);

  const handleNodeClick: NodeMouseHandler<EntityNodeType> = (_event, node) => {
    onSelect?.(node.data.graphNode);
  };

  if (!graph.nodes.length) {
    return <EmptyState title="Nothing to display" description={emptyMessage} />;
  }

  return (
    <ReactFlow<EntityNodeType, Edge>
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodeClick={handleNodeClick}
      onPaneClick={() => onSelect?.(null)}
      onInit={() => setReady(true)}
      fitView
      fitViewOptions={{ padding: 0.16 }}
      minZoom={0.15}
      maxZoom={1.8}
      proOptions={{ hideAttribution: true }}
      nodesDraggable
      nodesConnectable={false}
      elementsSelectable
    >
      <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="#D6DBE4" />
      <Controls showInteractive={false} position="bottom-right" />
    </ReactFlow>
  );
}

/**
 * Wraps the canvas in its own provider so several graphs can coexist on a page
 * (the product page renders one inline while the explorer owns a full screen).
 */
export function GraphViewer({ height = 460, className, ...props }: GraphViewerProps) {
  return (
    <div
      className={cn('overflow-hidden rounded-card border border-line bg-canvas', className)}
      style={{ height }}
    >
      <ReactFlowProvider>
        <GraphCanvas {...props} />
      </ReactFlowProvider>
    </div>
  );
}
