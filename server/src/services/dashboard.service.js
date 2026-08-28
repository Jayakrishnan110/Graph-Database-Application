import * as graphRepository from '../repositories/graph.repository.js';
import * as riskRepository from '../repositories/risk.repository.js';
import * as riskService from './risk.service.js';
import { toPlain } from '../utils/graph.js';
import { aggregateExposure, scorePath } from '../utils/riskScoring.js';

/**
 * One request, one screen.
 *
 * The dashboard deliberately resolves everything server side: the alternative
 * is a homepage that fires a dozen requests and paints in stages.
 */
export async function getDashboard({ maxDepth = 3, topProducts = 6, topSuppliers = 6 } = {}) {
  const [counts, relationshipCounts, risks, criticalSuppliers, exposureRows] = await Promise.all([
    graphRepository.countNodesByLabel(),
    graphRepository.countRelationships(),
    riskService.listRisks(),
    riskService.getCriticalSuppliers({ limit: topSuppliers, maxDepth }),
    // riskId omitted: score every product against every *active* disruption.
    riskRepository.findRiskImpactRows({ riskId: null, maxDepth, activeOnly: true })
  ]);

  const products = new Map();

  for (const row of exposureRows) {
    const risk = toPlain(row.get('risk').properties);
    const country = toPlain(row.get('country').properties);
    const part = toPlain(row.get('part').properties);
    const product = toPlain(row.get('product').properties);
    const supplied = toPlain(row.get('supplied').properties);
    const required = toPlain(row.get('required').properties);

    const score = scorePath({
      severity: risk.severity,
      countryRisk: country.riskScore,
      partCriticality: part.criticality,
      allocationPercent: supplied.allocationPercent,
      dependencyDepth: row.get('dependencyDepth'),
      criticalLine: required.critical === true
    });

    const entry = products.get(product.id) ?? {
      ...product,
      scores: [],
      riskIds: new Set(),
      countryCodes: new Set(),
      partIds: new Set(),
      topRisk: null
    };
    entry.scores.push(score);
    entry.riskIds.add(risk.id);
    entry.countryCodes.add(country.code);
    entry.partIds.add(part.id);

    // Remember which disruption produced the worst path. Without it the card
    // says "6 active risks" and leaves the user to guess which one matters.
    if (!entry.topRisk || score > entry.topRisk.score) {
      entry.topRisk = { id: risk.id, title: risk.title, severity: risk.severity, score };
    }
    products.set(product.id, entry);
  }

  const highRiskProducts = [...products.values()]
    .map(({ scores, riskIds, countryCodes, partIds, ...rest }) => {
      const { score, band } = aggregateExposure(scores, { breadth: partIds.size });
      return {
        ...rest,
        exposureScore: score,
        exposure: band,
        riskCount: riskIds.size,
        countryCodes: [...countryCodes]
      };
    })
    .sort((a, b) => b.exposureScore - a.exposureScore)
    .slice(0, topProducts);

  const activeRisks = risks.filter((risk) => risk.status === 'ACTIVE');

  return {
    stats: {
      products: counts.products ?? 0,
      parts: counts.parts ?? 0,
      suppliers: counts.suppliers ?? 0,
      countries: counts.countries ?? 0,
      risks: counts.risks ?? 0,
      activeRisks: activeRisks.length,
      relationships: relationshipCounts.reduce((sum, r) => sum + r.count, 0)
    },
    relationshipBreakdown: relationshipCounts.sort((a, b) => b.count - a.count),
    highRiskProducts,
    criticalSuppliers,
    risks: risks.slice(0, 5)
  };
}
