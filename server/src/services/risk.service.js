import * as riskRepository from '../repositories/risk.repository.js';
import { ApiError } from '../utils/ApiError.js';
import { GraphBuilder, addDependencyChain, toPlain } from '../utils/graph.js';
import { aggregateExposure, isSinglePointOfFailure, scorePath } from '../utils/riskScoring.js';

export async function listRisks() {
  const records = await riskRepository.listRisks();

  return records.map((record) => ({
    ...toPlain(record.get('risk').properties),
    countries: toPlain(record.get('countries')),
    impact: {
      directSuppliers: record.get('directSuppliers'),
      supplierDependencies: record.get('supplierDependencies'),
      affectedParts: record.get('affectedParts'),
      affectedProducts: record.get('affectedProducts')
    }
  }));
}

/**
 * Turns the flagship traversal into the shape the impact screen renders:
 * a summary, a ranked product list, the exposed suppliers, and the subgraph
 * that connects them.
 *
 * Scoring happens here rather than in Cypher deliberately — the weights are
 * business policy, and keeping them in one JavaScript module makes them easy to
 * read, test and change without touching a query.
 */
export async function getRiskImpact(riskId, { maxDepth }) {
  const header = await riskRepository.findRiskById(riskId);
  if (!header) throw ApiError.notFound(`No risk event with id "${riskId}".`);

  const risk = toPlain(header.get('risk').properties);
  const countries = header.get('countries').map((c) => toPlain(c.properties));

  const rows = await riskRepository.findRiskImpactRows({ riskId, maxDepth });
  const graph = new GraphBuilder();
  const products = new Map();
  const suppliers = new Map();
  let pathCount = 0;

  // Seed the graph with the risk and its regions even when nothing downstream
  // matches, so the explorer still renders something meaningful.
  graph.addNode(header.get('risk'));
  header.get('countries').forEach((country) => {
    graph.addNode(country);
    graph.addEdge(header.get('risk'), 'AFFECTS', country);
  });

  for (const row of rows) {
    const [countryNode, originNode, downstreamNode, partNode, productNode] = [
      row.get('country'),
      row.get('origin'),
      row.get('downstream'),
      row.get('part'),
      row.get('product')
    ];
    const supplied = toPlain(row.get('supplied').properties);
    const required = toPlain(row.get('required').properties);
    const dependencyDepth = row.get('dependencyDepth');
    const country = toPlain(countryNode.properties);
    const part = toPlain(partNode.properties);
    const product = toPlain(productNode.properties);

    pathCount += 1;

    const score = scorePath({
      severity: risk.severity,
      countryRisk: country.riskScore,
      partCriticality: part.criticality,
      allocationPercent: supplied.allocationPercent,
      dependencyDepth,
      criticalLine: required.critical === true
    });

    // ---- product roll-up -------------------------------------------------
    const productEntry = products.get(product.id) ?? {
      ...product,
      scores: [],
      minDepth: Number.POSITIVE_INFINITY,
      pathCount: 0,
      partIds: new Set(),
      supplierIds: new Set(),
      countryCodes: new Set(),
      soleSourced: false
    };
    productEntry.scores.push(score);
    productEntry.minDepth = Math.min(productEntry.minDepth, dependencyDepth);
    productEntry.pathCount += 1;
    productEntry.partIds.add(part.id);
    productEntry.supplierIds.add(downstreamNode.properties.id);
    productEntry.countryCodes.add(country.code);
    if (isSinglePointOfFailure(supplied.allocationPercent)) productEntry.soleSourced = true;
    products.set(product.id, productEntry);

    // ---- supplier roll-up ------------------------------------------------
    const origin = toPlain(originNode.properties);
    const supplierEntry = suppliers.get(origin.id) ?? {
      ...origin,
      country: country.name,
      countryCode: country.code,
      productIds: new Set(),
      partIds: new Set(),
      soleSourcedParts: new Set()
    };
    supplierEntry.productIds.add(product.id);
    supplierEntry.partIds.add(part.id);
    if (isSinglePointOfFailure(supplied.allocationPercent)) supplierEntry.soleSourcedParts.add(part.id);
    suppliers.set(origin.id, supplierEntry);

    // ---- graph -----------------------------------------------------------
    graph.addNode(countryNode);
    graph.addNode(originNode, { exposed: true });
    addDependencyChain(graph, row.get('depChain'), { forward: false });
    graph.addNode(downstreamNode);
    graph.addNode(partNode);
    graph.addNode(productNode);
    graph.addEdge(originNode, 'LOCATED_IN', countryNode);
    graph.addEdge(partNode, 'SUPPLIED_BY', downstreamNode, supplied);
    graph.addEdge(productNode, 'REQUIRES', partNode, required);
  }

  const rankedProducts = [...products.values()]
    .map(({ scores, partIds, supplierIds, countryCodes, ...rest }) => {
      const { score, band } = aggregateExposure(scores, { breadth: partIds.size });
      return {
        ...rest,
        exposureScore: score,
        exposure: band,
        partCount: partIds.size,
        supplierCount: supplierIds.size,
        countryCodes: [...countryCodes],
        minDepth: Number.isFinite(rest.minDepth) ? rest.minDepth : null
      };
    })
    .sort((a, b) => b.exposureScore - a.exposureScore || a.name.localeCompare(b.name));

  rankedProducts.forEach((product) =>
    graph.markNode(product.id, { exposure: product.exposure, exposureScore: product.exposureScore })
  );

  const exposedSuppliers = [...suppliers.values()]
    .map(({ productIds, partIds, soleSourcedParts, ...rest }) => ({
      ...rest,
      affectedProducts: productIds.size,
      affectedParts: partIds.size,
      soleSourcedParts: soleSourcedParts.size,
      singlePointOfFailure: soleSourcedParts.size > 0
    }))
    .sort((a, b) => b.affectedProducts - a.affectedProducts);

  return {
    risk,
    countries,
    maxDepth,
    summary: {
      affectedProducts: rankedProducts.length,
      supplierDependencies: new Set(rows.map((r) => r.get('downstream').properties.id)).size,
      criticalSuppliers: exposedSuppliers.filter((s) => s.singlePointOfFailure).length,
      dependencyPaths: pathCount,
      highExposureProducts: rankedProducts.filter((p) => p.exposure === 'HIGH').length
    },
    products: rankedProducts,
    suppliers: exposedSuppliers,
    graph: graph.toJSON()
  };
}

/** Suppliers ranked by how much of the catalogue depends on them, direct or not. */
export async function getCriticalSuppliers({ limit, maxDepth }) {
  const records = await riskRepository.findCriticalSuppliers({ limit, maxDepth });

  return records.map((record) => {
    const supplier = toPlain(record.get('supplier').properties);
    const country = toPlain(record.get('country').properties);
    return {
      ...supplier,
      country: country.name,
      countryCode: country.code,
      countryRiskScore: country.riskScore,
      affectedProducts: record.get('affectedProducts'),
      affectedParts: record.get('affectedParts'),
      closestTier: record.get('closestTier'),
      soleSourcedParts: record.get('soleSourcedParts'),
      singlePointOfFailure: record.get('soleSourcedParts') > 0
    };
  });
}

/** Node/edge view of one risk's blast radius, for the explorer. */
export async function getRiskSubgraph(riskId, { maxDepth }) {
  const { graph } = await getRiskImpact(riskId, { maxDepth });
  return graph;
}

