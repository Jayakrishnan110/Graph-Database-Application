/**
 * Exposure scoring.
 *
 * The graph tells us *whether* a product is reachable from a disruption; it does
 * not tell us how badly it would hurt. This module turns the facts along a
 * traversal path into a single 0-100 score so the UI can rank products.
 *
 * Every input comes from a node or relationship property, and the weights are
 * documented in the README so the number is defensible rather than magic.
 */

/**
 * Weights are chosen so the *theoretical* worst case lands at 89, below the
 * clamp. An earlier set summed to 115, which meant every severe path pegged at
 * 100 and the ranking collapsed — a score that saturates cannot order anything.
 *
 *   32 (severity) + 20 (country) + 18 (criticality) + 15 (allocation) + 4 = 89
 */
export const SEVERITY_WEIGHT = { CRITICAL: 32, HIGH: 26, MEDIUM: 18, LOW: 10 };
export const CRITICALITY_WEIGHT = { HIGH: 18, MEDIUM: 11, LOW: 5 };

const DEPTH_PENALTY = 8; // each extra supplier hop dilutes the impact
const COUNTRY_WEIGHT = 0.2; // country riskScore is 0-100
const ALLOCATION_WEIGHT = 0.15; // allocationPercent is 0-100
const CRITICAL_LINE_BONUS = 4; // the product itself flags this part as critical

const clamp = (value, min = 0, max = 100) => Math.min(max, Math.max(min, value));

/**
 * Scores one traversal path from a risk event to a product.
 *
 * @param {object} path
 * @param {string} path.severity        Severity of the risk event.
 * @param {number} path.countryRisk     riskScore of the affected country.
 * @param {string} path.partCriticality Criticality of the part on this path.
 * @param {number} path.allocationPercent Share of the part sourced through this supplier.
 * @param {number} path.dependencyDepth Number of DEPENDS_ON hops (0 = direct supplier).
 * @param {boolean} path.criticalLine   Whether the product marks this part as critical.
 */
export function scorePath({
  severity,
  countryRisk = 0,
  partCriticality = 'MEDIUM',
  allocationPercent = 0,
  dependencyDepth = 0,
  criticalLine = false
}) {
  const base =
    (SEVERITY_WEIGHT[severity] ?? SEVERITY_WEIGHT.MEDIUM) +
    countryRisk * COUNTRY_WEIGHT +
    (CRITICALITY_WEIGHT[partCriticality] ?? CRITICALITY_WEIGHT.MEDIUM) +
    allocationPercent * ALLOCATION_WEIGHT +
    (criticalLine ? CRITICAL_LINE_BONUS : 0) -
    dependencyDepth * DEPTH_PENALTY;

  return Math.round(clamp(base));
}

export function exposureBand(score) {
  if (score >= 70) return 'HIGH';
  if (score >= 45) return 'MEDIUM';
  return 'LOW';
}

/**
 * A product's exposure is driven by its worst path, not the average — one
 * broken sole-source line stops the build regardless of how healthy the rest of
 * the bill of materials is.
 *
 * The worst path alone is not enough to rank on, though: several products can
 * share an identical worst path (in this dataset, the same Taiwanese
 * microcontroller), which leaves them tied. A breadth premium separates them —
 * a product exposed through six components is more fragile than one exposed
 * through a single component, even when the single worst path is the same.
 *
 * Breadth is measured in **distinct exposed components**, not in traversal rows.
 * A row count is a combinatorial artifact: the same part-product pair repeats
 * once per exposed supplier and per dependency chain that reaches it, so it
 * inflates into the hundreds and compresses into a narrow band that cannot
 * discriminate. Distinct parts is what a sourcing team would actually count.
 *
 * The premium is capped so breadth refines the ordering without ever dominating
 * the severity of the worst path.
 */
const MAX_BREADTH_PREMIUM = 10;
const BREADTH_STEP = 2;

export function aggregateExposure(pathScores, { breadth } = {}) {
  if (!pathScores.length) return { score: 0, band: 'LOW' };

  const worst = Math.max(...pathScores);
  const distinct = breadth ?? pathScores.length;
  const premium = Math.min(MAX_BREADTH_PREMIUM, Math.max(0, distinct - 1) * BREADTH_STEP);
  const score = Math.round(Math.min(100, worst + premium));

  return { score, band: exposureBand(score) };
}

/**
 * A supplier is a single point of failure when it is the only source of a part
 * that a product actually uses. `allocationPercent` of 100 encodes exactly that.
 */
export function isSinglePointOfFailure(allocationPercent) {
  return allocationPercent >= 100;
}
