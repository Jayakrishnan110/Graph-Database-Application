import * as supplierRepository from '../repositories/supplier.repository.js';
import { ApiError } from '../utils/ApiError.js';
import { GraphBuilder, addDependencyChain, toPlain } from '../utils/graph.js';
import { aggregateExposure, isSinglePointOfFailure, scorePath } from '../utils/riskScoring.js';

export async function listSuppliers() {
  const records = await supplierRepository.listSuppliers();

  return records.map((record) => {
    const supplier = toPlain(record.get('supplier').properties);
    const country = toPlain(record.get('country').properties);
    const soleSourcedParts = record.get('soleSourcedParts');

    return {
      ...supplier,
      country: country.name,
      countryCode: country.code,
      countryRiskScore: country.riskScore,
      region: country.region,
      partCount: record.get('partCount'),
      directProducts: record.get('directProducts'),
      upstreamCount: record.get('upstreamCount'),
      soleSourcedParts,
      singlePointOfFailure: soleSourcedParts > 0
    };
  });
}

export async function getSupplierProfile(supplierId) {
  const records = await supplierRepository.findSupplierProfile(supplierId);
  if (!records.length) throw ApiError.notFound(`No supplier with id "${supplierId}".`);

  const record = records[0];
  const supplier = toPlain(record.get('supplier').properties);
  const country = toPlain(record.get('country').properties);

  const upstream = record
    .get('upstream')
    .filter((entry) => entry.supplier)
    .map((entry) => ({
      ...toPlain(entry.supplier.properties),
      country: toPlain(entry.country?.properties ?? {}).name ?? null
    }));

  const parts = record
    .get('parts')
    .filter((entry) => entry.part)
    .map((entry) => ({
      ...toPlain(entry.part.properties),
      allocationPercent: entry.allocationPercent,
      leadTimeDays: entry.leadTimeDays,
      soleSource: isSinglePointOfFailure(entry.allocationPercent)
    }))
    .sort((a, b) => b.allocationPercent - a.allocationPercent);

  return {
    ...supplier,
    country: country.name,
    countryCode: country.code,
    countryRiskScore: country.riskScore,
    region: country.region,
    upstream,
    dependents: record.get('dependents').filter(Boolean).map((n) => toPlain(n.properties)),
    parts
  };
}

/**
 * The downstream blast radius of losing one supplier, with the same exposure
 * scoring the risk screen uses so the two views agree.
 */
export async function getSupplierImpact(supplierId, { maxDepth }) {
  const profile = await getSupplierProfile(supplierId);
  const rows = await supplierRepository.findSupplierImpact(supplierId, maxDepth);

  const graph = new GraphBuilder();
  const products = new Map();
  const parts = new Map();
  const risks = new Map();
  let pathCount = 0;

  for (const row of rows) {
    const supplierNode = row.get('supplier');
    const downstreamNode = row.get('downstream');
    const partNode = row.get('part');
    const productNode = row.get('product');
    const countryNode = row.get('country');
    const riskNode = row.get('risk');

    const supplied = toPlain(row.get('supplied').properties);
    const required = toPlain(row.get('required').properties);
    const dependencyDepth = row.get('dependencyDepth');
    const part = toPlain(partNode.properties);
    const product = toPlain(productNode.properties);

    pathCount += 1;

    // Without a live risk event the severity input is the supplier's own
    // fragility, expressed through country risk and its reliability score.
    const severity = riskNode ? toPlain(riskNode.properties).severity : 'MEDIUM';
    const score = scorePath({
      severity,
      countryRisk: profile.countryRiskScore,
      partCriticality: part.criticality,
      allocationPercent: supplied.allocationPercent,
      dependencyDepth,
      criticalLine: required.critical === true
    });

    const productEntry = products.get(product.id) ?? {
      ...product,
      scores: [],
      minDepth: Number.POSITIVE_INFINITY,
      partIds: new Set(),
      soleSourced: false
    };
    productEntry.scores.push(score);
    productEntry.minDepth = Math.min(productEntry.minDepth, dependencyDepth);
    productEntry.partIds.add(part.id);
    if (isSinglePointOfFailure(supplied.allocationPercent)) productEntry.soleSourced = true;
    products.set(product.id, productEntry);

    const partEntry = parts.get(part.id) ?? {
      ...part,
      allocationPercent: supplied.allocationPercent,
      productIds: new Set(),
      viaSupplier: toPlain(downstreamNode.properties).name,
      dependencyDepth
    };
    partEntry.productIds.add(product.id);
    parts.set(part.id, partEntry);

    if (riskNode) {
      const risk = toPlain(riskNode.properties);
      risks.set(risk.id, risk);
      graph.addNode(riskNode);
      if (countryNode) graph.addEdge(riskNode, 'AFFECTS', countryNode);
    }

    graph.addNode(supplierNode, { focus: true });
    if (countryNode) {
      graph.addNode(countryNode);
      graph.addEdge(supplierNode, 'LOCATED_IN', countryNode);
    }
    addDependencyChain(graph, row.get('depChain'), { forward: false });
    graph.addNode(partNode);
    graph.addNode(productNode);
    graph.addEdge(partNode, 'SUPPLIED_BY', downstreamNode, supplied);
    graph.addEdge(productNode, 'REQUIRES', partNode, required);
  }

  const rankedProducts = [...products.values()]
    .map(({ scores, partIds, ...rest }) => {
      const { score, band } = aggregateExposure(scores, { breadth: partIds.size });
      return {
        ...rest,
        exposureScore: score,
        exposure: band,
        partCount: partIds.size,
        minDepth: Number.isFinite(rest.minDepth) ? rest.minDepth : null
      };
    })
    .sort((a, b) => b.exposureScore - a.exposureScore);

  rankedProducts.forEach((p) => graph.markNode(p.id, { exposure: p.exposure, exposureScore: p.exposureScore }));

  return {
    supplier: profile,
    maxDepth,
    summary: {
      affectedProducts: rankedProducts.length,
      affectedParts: parts.size,
      dependencyPaths: pathCount,
      soleSourcedParts: [...parts.values()].filter((p) => isSinglePointOfFailure(p.allocationPercent)).length,
      activeRisks: risks.size
    },
    products: rankedProducts,
    parts: [...parts.values()]
      .map(({ productIds, ...rest }) => ({ ...rest, productCount: productIds.size }))
      .sort((a, b) => b.productCount - a.productCount),
    risks: [...risks.values()],
    graph: graph.toJSON()
  };
}

export async function listCountries() {
  const records = await supplierRepository.listCountries();
  return records.map((record) => ({
    ...toPlain(record.get('country').properties),
    supplierCount: record.get('supplierCount'),
    riskCount: record.get('riskCount')
  }));
}
