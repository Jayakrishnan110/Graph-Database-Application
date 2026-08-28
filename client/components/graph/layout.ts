import dagre from '@dagrejs/dagre';
import type { Edge, Node } from '@xyflow/react';
import type { GraphDocument, GraphNode } from '@/lib/types';

export const NODE_WIDTH = 208;
export const NODE_HEIGHT = 58;

export type EntityNodeData = {
  graphNode: GraphNode;
  isSelected: boolean;
  isDimmed: boolean;
};

export type EntityNode = Node<EntityNodeData, 'entity'>;

/**
 * React Flow positions nothing on its own, and a supply chain drawn with a
 * force layout looks like a hairball. Dagre's layered layout matches the shape
 * of the data: each DEPENDS_ON / SUPPLIED_BY hop becomes a column, so depth is
 * readable straight off the canvas.
 */
export function layoutGraph(
  graph: GraphDocument,
  {
    selectedId,
    highlightedIds,
    rankdir = 'LR'
  }: { selectedId?: string | null; highlightedIds?: Set<string> | null; rankdir?: 'LR' | 'TB' } = {}
): { nodes: EntityNode[]; edges: Edge[] } {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({
    rankdir,
    nodesep: rankdir === 'LR' ? 22 : 40,
    ranksep: rankdir === 'LR' ? 68 : 72,
    marginx: 24,
    marginy: 24
  });

  const nodeIds = new Set(graph.nodes.map((node) => node.id));
  graph.nodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  });

  // Guard against edges that reference a node the query did not return.
  const validEdges = graph.edges.filter((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target));
  validEdges.forEach((edge) => dagreGraph.setEdge(edge.source, edge.target));

  dagre.layout(dagreGraph);

  const nodes: EntityNode[] = graph.nodes.map((node) => {
    const position = dagreGraph.node(node.id);
    return {
      id: node.id,
      type: 'entity',
      position: {
        x: (position?.x ?? 0) - NODE_WIDTH / 2,
        y: (position?.y ?? 0) - NODE_HEIGHT / 2
      },
      data: {
        graphNode: node,
        isSelected: node.id === selectedId,
        isDimmed: Boolean(highlightedIds) && !highlightedIds!.has(node.id)
      }
    };
  });

  const edges: Edge[] = validEdges.map((edge) => {
    const dimmed = Boolean(highlightedIds) && !(highlightedIds!.has(edge.source) && highlightedIds!.has(edge.target));
    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: edge.type,
      type: 'smoothstep',
      animated: edge.type === 'AFFECTS',
      labelShowBg: true,
      labelBgPadding: [4, 2] as [number, number],
      labelBgBorderRadius: 3,
      style: dimmed ? { opacity: 0.15 } : undefined,
      markerEnd: { type: 'arrowclosed', width: 14, height: 14, color: dimmed ? '#E4E7EC' : '#B6BECC' } as Edge['markerEnd']
    };
  });

  return { nodes, edges };
}

/** Node ids within `depth` hops of `rootId`, treating edges as undirected. */
export function neighbourhood(graph: GraphDocument, rootId: string, depth = 1): Set<string> {
  const adjacency = new Map<string, string[]>();
  graph.edges.forEach((edge) => {
    adjacency.set(edge.source, [...(adjacency.get(edge.source) ?? []), edge.target]);
    adjacency.set(edge.target, [...(adjacency.get(edge.target) ?? []), edge.source]);
  });

  const seen = new Set([rootId]);
  let frontier = [rootId];
  for (let i = 0; i < depth; i += 1) {
    const next: string[] = [];
    frontier.forEach((id) =>
      (adjacency.get(id) ?? []).forEach((neighbour) => {
        if (!seen.has(neighbour)) {
          seen.add(neighbour);
          next.push(neighbour);
        }
      })
    );
    frontier = next;
  }
  return seen;
}
