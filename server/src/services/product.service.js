import * as productRepository from '../repositories/product.repository.js';
import { ApiError } from '../utils/ApiError.js';
import { GraphBuilder, addDependencyChain, mapPathProjection, toPlain } from '../utils/graph.js';
import { aggregateExposure, exposureBand, isSinglePointOfFailure, scorePath } from '../utils/riskScoring.js';

export async function listProducts() {
  const records = await productRepository.listProducts();

  return records.map((record) => {
    const product = toPlain(record.get('product').properties);
    const maxCountryRisk = record.get('maxCountryRisk') ?? 0;
    const soleSourcedParts = record.get('soleSourcedParts');

    // A cheap indicator for the catalogue view; the product page computes the
    // real, traversal-based exposure.
    const supplyRisk = exposureBand(Math.round(maxCountryRisk * 0.7 + soleSourcedParts * 8));

    return {
      ...product,
      partCount: record.get('partCount'),
      supplierCount: record.get('supplierCount'),
      countryCount: record.get('countryCount'),
      countryCodes: record.get('countryCodes').filter(Boolean),
      maxCountryRisk,
      soleSourcedParts,
      supplyRisk
    };
  });
}

/**
 * Everything the product page needs: the bill of materials, the supplier tiers
 * behind it, the risk events that reach it, and a subgraph tying it together.
 */
export async function getProductDependencies(productId, { maxDepth }) {
  const [bomRecords, upstreamRecords, exposureRecords] = await Promise.all([
    productRepository.findProductWithBillOfMaterials(productId),
    productRepository.findUpstreamTiers(productId, maxDepth),
    productRepository.findProductRiskExposure(productId, maxDepth)
  ]);

  if (!bomRecords.length) throw ApiError.notFound(`No product with id "${productId}".`);

  const productNode = bomRecords[0].get('product');
  const product = toPlain(productNode.properties);
  const graph = new GraphBuilder();
  graph.addNode(productNode);

  // ---- bill of materials ---------------------------------------------------
  const parts = new Map();
  const countries = new Map();
  const directSuppliers = new Set();

  for (const row of bomRecords) {
    const partNode = row.get('part');
    if (!partNode) continue;

    const required = toPlain(row.get('required')?.properties ?? {});
    const part = toPlain(partNode.properties);
    const entry = parts.get(part.id) ?? {
      ...part,
      category: toPlain(row.get('category')?.properties ?? {}).name ?? null,
      quantity: required.quantity ?? null,
      critical: required.critical ?? false,
      suppliers: []
    };

    graph.addNode(partNode);
    graph.addEdge(productNode, 'REQUIRES', partNode, required);

    const supplierNode = row.get('supplier');
    if (supplierNode) {
      const supplied = toPlain(row.get('supplied').properties);
      const countryNode = row.get('country');
      const country = countryNode ? toPlain(countryNode.properties) : null;

      entry.suppliers.push({
        ...toPlain(supplierNode.properties),
        allocationPercent: supplied.allocationPercent,
        leadTimeDays: supplied.leadTimeDays,
        soleSource: isSinglePointOfFailure(supplied.allocationPercent),
        country: country?.name ?? null,
        countryCode: country?.code ?? null
      });

      directSuppliers.add(supplierNode.properties.id);
      graph.addNode(supplierNode);
      graph.addEdge(partNode, 'SUPPLIED_BY', supplierNode, supplied);

      if (countryNode) {
        graph.addNode(countryNode);
        graph.addEdge(supplierNode, 'LOCATED_IN', countryNode);
        const existing = countries.get(country.code) ?? { ...country, supplierIds: new Set(), tiers: new Set() };
        existing.supplierIds.add(supplierNode.properties.id);
        existing.tiers.add(1);
        countries.set(country.code, existing);
      }
    }

    parts.set(part.id, entry);
  }

  // ---- upstream tiers ------------------------------------------------------
  const upstreamSuppliers = new Map();

  for (const row of upstreamRecords) {
    const upstreamNode = row.get('upstream');
    const countryNode = row.get('country');
    const country = toPlain(countryNode.properties);
    const hops = row.get('tier'); // DEPENDS_ON hops from the direct supplier
    const upstream = toPlain(upstreamNode.properties);

    addDependencyChain(graph, row.get('depChain'), { forward: true });
    graph.addNode(countryNode);
    graph.addEdge(upstreamNode, 'LOCATED_IN', countryNode);

    const entry = upstreamSuppliers.get(upstream.id) ?? {
      ...upstream,
      country: country.name,
      countryCode: country.code,
      countryRiskScore: country.riskScore,
      hops: Number.POSITIVE_INFINITY,
      reachedVia: new Set()
    };
    entry.hops = Math.min(entry.hops, hops);
    entry.reachedVia.add(toPlain(row.get('direct').properties).name);
    upstreamSuppliers.set(upstream.id, entry);

    const existing = countries.get(country.code) ?? { ...country, supplierIds: new Set(), tiers: new Set() };
    existing.supplierIds.add(upstream.id);
    existing.tiers.add(hops + 1);
    countries.set(country.code, existing);
  }

  // ---- risk exposure -------------------------------------------------------
  const risks = new Map();
  const allScores = [];
  const exposedPartIds = new Set();

  for (const row of exposureRecords) {
    const riskNode = row.get('risk');
    const risk = toPlain(riskNode.properties);
    const country = toPlain(row.get('country').properties);
    const part = toPlain(row.get('part').properties);
    const supplied = toPlain(row.get('supplied').properties);
    const required = toPlain(row.get('required').properties);
    const dependencyDepth = row.get('dependencyDepth');

    const score = scorePath({
      severity: risk.severity,
      countryRisk: country.riskScore,
      partCriticality: part.criticality,
      allocationPercent: supplied.allocationPercent,
      dependencyDepth,
      criticalLine: required.critical === true
    });
    allScores.push(score);
    exposedPartIds.add(part.id);

    graph.addNode(riskNode);
    graph.addNode(row.get('country'));
    graph.addEdge(riskNode, 'AFFECTS', row.get('country'));
    addDependencyChain(graph, row.get('depChain'), { forward: true });

    const entry = risks.get(risk.id) ?? {
      ...risk,
      countries: new Set(),
      partIds: new Set(),
      supplierIds: new Set(),
      minDepth: Number.POSITIVE_INFINITY,
      scores: []
    };
    entry.countries.add(country.name);
    entry.partIds.add(part.id);
    entry.supplierIds.add(toPlain(row.get('supplier').properties).id);
    entry.minDepth = Math.min(entry.minDepth, dependencyDepth);
    entry.scores.push(score);
    risks.set(risk.id, entry);
  }

  const exposure = aggregateExposure(allScores, { breadth: exposedPartIds.size });
  graph.markNode(product.id, { exposure: exposure.band, exposureScore: exposure.score });

  const partList = [...parts.values()].sort(
    (a, b) => Number(b.critical) - Number(a.critical) || a.name.localeCompare(b.name)
  );

  return {
    product: { ...product, exposure: exposure.band, exposureScore: exposure.score },
    summary: {
      partCount: partList.length,
      supplierCount: directSuppliers.size,
      upstreamSupplierCount: upstreamSuppliers.size,
      countryCount: countries.size,
      soleSourcedParts: partList.filter((p) => p.suppliers.some((s) => s.soleSource)).length,
      activeRisks: risks.size
    },
    parts: partList,
    upstreamSuppliers: [...upstreamSuppliers.values()]
      .map(({ reachedVia, ...rest }) => ({ ...rest, reachedVia: [...reachedVia] }))
      .sort((a, b) => a.hops - b.hops || b.countryRiskScore - a.countryRiskScore),
    countries: [...countries.values()]
      .map(({ tiers, supplierIds, ...rest }) => ({
        ...rest,
        supplierCount: supplierIds.size,
        tiers: [...tiers].sort((a, b) => a - b)
      }))
      .sort((a, b) => b.riskScore - a.riskScore),
    risks: [...risks.values()]
      .map(({ countries: c, partIds, supplierIds, scores, ...rest }) => {
        const agg = aggregateExposure(scores, { breadth: partIds.size });
        return {
          ...rest,
          countries: [...c],
          affectedParts: partIds.size,
          affectedSuppliers: supplierIds.size,
          exposure: agg.band,
          exposureScore: agg.score
        };
      })
      .sort((a, b) => b.exposureScore - a.exposureScore),
    graph: graph.toJSON()
  };
}

/**
 * Resolves the concrete chains linking a product to a supplier. Returns both the
 * ordered hop lists (for the step view) and a merged subgraph (for the canvas).
 */
export async function getDependencyPaths({ productId, supplierId, maxHops, limit }) {
  const records = await productRepository.findDependencyPaths({ productId, supplierId, maxHops, limit });

  const paths = records.map((record) =>
    mapPathProjection({
      nodes: record.get('pathNodes'),
      relationships: record.get('pathRels'),
      hops: record.get('hops')
    })
  );

  const graph = new GraphBuilder();
  for (const path of paths) {
    path.steps.forEach((step, index) => {
      graph.addMappedNode(step, { onPath: true });
      if (index > 0) {
        graph.addEdge(path.steps[index - 1].id, step.via.type, step.id, step.via.properties);
      }
    });
  }

  return {
    productId,
    supplierId,
    found: paths.length > 0,
    shortestHops: paths.length ? paths[0].hops : null,
    paths,
    graph: graph.toJSON()
  };
}
