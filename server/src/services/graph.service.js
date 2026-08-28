import * as graphRepository from '../repositories/graph.repository.js';
import * as riskService from './risk.service.js';
import * as productService from './product.service.js';
import { ApiError } from '../utils/ApiError.js';
import { GraphBuilder, mapNode } from '../utils/graph.js';

/** Folds `{ source, rel, target }` records into a de-duplicated graph. */
function buildFromTriples(records, keys = { source: 'source', rel: 'rel', target: 'target' }) {
  const graph = new GraphBuilder();
  for (const record of records) {
    const source = record.get(keys.source);
    const target = record.get(keys.target);
    const rel = record.get(keys.rel);
    graph.addNode(source);
    graph.addNode(target);
    graph.addEdge(source, rel.type, target, rel.properties);
  }
  return graph.toJSON();
}

/**
 * The explorer's data source. Each filter maps to the traversal that answers it
 * rather than to a generic "fetch everything then filter" path, so the depth
 * control actually changes the query the database runs.
 */
export async function getNetwork({ riskId, productId, countryCode, maxDepth, includeCategories }) {
  if (riskId) return riskService.getRiskSubgraph(riskId, { maxDepth });

  if (productId) {
    const { graph } = await productService.getProductDependencies(productId, { maxDepth });
    return graph;
  }

  if (countryCode) {
    const records = await graphRepository.findNetworkByCountry(countryCode, maxDepth);
    if (!records.length) return { nodes: [], edges: [] };

    const graph = new GraphBuilder();
    for (const record of records) {
      const country = record.get('country');
      const origin = record.get('origin');
      const supplier = record.get('supplier');
      const part = record.get('part');
      const product = record.get('product');

      graph.addNode(country);
      graph.addNode(origin, { exposed: true });
      graph.addNode(supplier);
      graph.addNode(part);
      graph.addNode(product);
      graph.addEdge(origin, 'LOCATED_IN', country);
      graph.addEdge(part, 'SUPPLIED_BY', supplier, record.get('supplied').properties);
      graph.addEdge(product, 'REQUIRES', part, record.get('required').properties);
    }
    return graph.toJSON();
  }

  const records = await graphRepository.findFullNetwork({ includeCategories });
  return buildFromTriples(records);
}

/** One-hop expansion, used when a node is opened on the canvas. */
export async function getNeighbours(nodeId, { limit }) {
  const focus = await graphRepository.findNodeById(nodeId);
  if (!focus) throw ApiError.notFound(`No node with id "${nodeId}".`);

  const records = await graphRepository.findNeighbours(nodeId, limit);
  const graph = buildFromTriples(records);

  // A node with no relationships still needs to come back so the UI can show it.
  if (!graph.nodes.length) graph.nodes.push(mapNode(focus));

  return { focus: mapNode(focus), ...graph };
}

export async function search(term, { limit }) {
  if (!term || term.trim().length < 2) {
    throw ApiError.badRequest('Provide at least two characters to search for.');
  }
  return graphRepository.search(term.trim(), limit);
}

export async function getSchema() {
  const [labels, relationships] = await Promise.all([
    graphRepository.countNodesByLabel(),
    graphRepository.countRelationships()
  ]);
  return { labels, relationships };
}
