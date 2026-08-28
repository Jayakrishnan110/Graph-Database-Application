import neo4j from 'neo4j-driver';

/**
 * Translation layer between the driver's result shape and the JSON the client
 * consumes. Raw Neo4j nodes are never sent over the wire: the frontend gets a
 * flat `{ nodes, edges }` document that React Flow can render directly.
 */

const LABEL_TO_TYPE = {
  Product: 'product',
  Part: 'part',
  Supplier: 'supplier',
  Country: 'country',
  RiskEvent: 'risk',
  Category: 'category'
};

/** Converts driver Integer instances to plain numbers. */
export function toNumber(value) {
  if (value === null || value === undefined) return value;
  return neo4j.isInt(value) ? value.toNumber() : value;
}

/** Recursively normalises a property bag coming back from the driver. */
export function toPlain(value) {
  if (value === null || value === undefined) return value;
  if (neo4j.isInt(value)) return value.toNumber();
  if (Array.isArray(value)) return value.map(toPlain);
  if (typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toPlain(v)]));
  }
  return value;
}

export function nodeType(node) {
  const label = node?.labels?.find((l) => LABEL_TO_TYPE[l]);
  return LABEL_TO_TYPE[label] ?? 'unknown';
}

/** Stable business key for a node — never the internal database id. */
export function nodeKey(node) {
  const props = node?.properties ?? {};
  return props.id ?? props.code ?? null;
}

export function nodeLabel(node) {
  const props = node?.properties ?? {};
  return props.name ?? props.title ?? props.id ?? props.code ?? 'Unknown';
}

export function mapNode(node) {
  if (!node) return null;
  return {
    id: nodeKey(node),
    type: nodeType(node),
    label: nodeLabel(node),
    properties: toPlain(node.properties ?? {})
  };
}

export const edgeId = (source, type, target) => `${source}|${type}|${target}`;

/**
 * Accumulates a de-duplicated node/edge set while walking query results.
 * Rows from a traversal repeat the same nodes many times, so the builder is
 * what keeps the payload small.
 */
export class GraphBuilder {
  constructor() {
    this.nodes = new Map();
    this.edges = new Map();
  }

  addNode(node, extra = {}) {
    const mapped = mapNode(node);
    if (!mapped?.id) return null;
    const existing = this.nodes.get(mapped.id);
    if (existing) {
      Object.assign(existing.properties, extra);
      return existing;
    }
    mapped.properties = { ...mapped.properties, ...extra };
    this.nodes.set(mapped.id, mapped);
    return mapped;
  }

  /** Adds a node that has already been projected (e.g. from a path result). */
  addMappedNode({ id, type, label, properties = {} }, extra = {}) {
    if (!id) return null;
    const existing = this.nodes.get(id);
    if (existing) {
      Object.assign(existing.properties, extra);
      return existing;
    }
    const node = { id, type, label, properties: { ...toPlain(properties), ...extra } };
    this.nodes.set(id, node);
    return node;
  }

  addEdge(sourceNode, type, targetNode, properties = {}) {
    const source = typeof sourceNode === 'string' ? sourceNode : nodeKey(sourceNode);
    const target = typeof targetNode === 'string' ? targetNode : nodeKey(targetNode);
    if (!source || !target) return null;

    const id = edgeId(source, type, target);
    if (!this.edges.has(id)) {
      this.edges.set(id, { id, source, target, type, properties: toPlain(properties) });
    }
    return this.edges.get(id);
  }

  markNode(id, extra) {
    const node = this.nodes.get(id);
    if (node) Object.assign(node.properties, extra);
  }

  toJSON() {
    return {
      nodes: [...this.nodes.values()],
      edges: [...this.edges.values()]
    };
  }
}

/**
 * Expands a `[n IN nodes(path) | properties(n)]`-style projection into the
 * ordered hop list the path finder UI renders.
 */
export function mapPathProjection({ nodes, relationships, hops }) {
  const steps = nodes.map((node, index) => ({
    id: node.props.id ?? node.props.code,
    type: LABEL_TO_TYPE[node.labels.find((l) => LABEL_TO_TYPE[l])] ?? 'unknown',
    label: node.props.name ?? node.props.title ?? node.props.id ?? node.props.code,
    properties: toPlain(node.props),
    // Relationship that led *into* this node; null for the first hop.
    via: index === 0 ? null : { type: relationships[index - 1].type, properties: toPlain(relationships[index - 1].props) }
  }));

  return { hops: toNumber(hops), steps };
}

/**
 * Cypher requires a true Integer for LIMIT/SKIP — a plain JS number is sent as
 * a Float and the server rejects it. Every numeric parameter used in those
 * positions goes through here.
 */
export const int = (value) => neo4j.int(Math.trunc(Number(value)));

/**
 * Adds the intermediate DEPENDS_ON hops returned by `nodes(depPath)`.
 *
 * `forward` describes how the path was matched:
 *   (a)-[:DEPENDS_ON]->(b)  => forward  (a depends on b)
 *   (a)<-[:DEPENDS_ON]-(b)  => reverse  (b depends on a)
 */
export function addDependencyChain(builder, chain, { forward = true } = {}) {
  if (!Array.isArray(chain)) return;
  chain.forEach((node) => builder.addNode(node));
  for (let i = 0; i < chain.length - 1; i += 1) {
    const [a, b] = [chain[i], chain[i + 1]];
    if (forward) builder.addEdge(a, 'DEPENDS_ON', b);
    else builder.addEdge(b, 'DEPENDS_ON', a);
  }
}
