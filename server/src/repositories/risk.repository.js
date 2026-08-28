import { runRead } from '../config/database.js';
import { int } from '../utils/graph.js';

/**
 * Risk-event traversals — the heart of the application.
 *
 * A note on `*0..5` plus a `length()` filter: Cypher does not accept a
 * parameter as the upper bound of a variable-length pattern, so the pattern
 * carries the hard ceiling (config.maxTraversalDepth) and the caller's depth is
 * applied as a predicate. Keeping the literal and the config value in step is
 * why `maxTraversalDepth` lives in one place.
 */

export async function listRisks() {
  const records = await runRead(`
    MATCH (risk:RiskEvent)-[:AFFECTS]->(country:Country)

    // Everything downstream of the affected region, to depth 3.
    OPTIONAL MATCH (country)<-[:LOCATED_IN]-(origin:Supplier)
    OPTIONAL MATCH (origin)<-[:DEPENDS_ON*0..3]-(downstream:Supplier)
                   <-[:SUPPLIED_BY]-(part:Part)
                   <-[:REQUIRES]-(product:Product)

    RETURN risk,
           collect(DISTINCT { code: country.code, name: country.name, riskScore: country.riskScore }) AS countries,
           count(DISTINCT origin)     AS directSuppliers,
           count(DISTINCT downstream) AS supplierDependencies,
           count(DISTINCT part)       AS affectedParts,
           count(DISTINCT product)    AS affectedProducts
    ORDER BY CASE risk.severity
               WHEN 'CRITICAL' THEN 0
               WHEN 'HIGH'     THEN 1
               WHEN 'MEDIUM'   THEN 2
               ELSE 3
             END,
             affectedProducts DESC
  `);

  return records;
}

export async function findRiskById(riskId) {
  const records = await runRead(
    `
    MATCH (risk:RiskEvent { id: $riskId })
    OPTIONAL MATCH (risk)-[:AFFECTS]->(country:Country)
    RETURN risk, collect(country) AS countries
    `,
    { riskId }
  );
  return records[0] ?? null;
}

/**
 * FLAGSHIP QUERY — the blast radius of a disruption.
 *
 *   RiskEvent -> Country <- Supplier <- (0..n DEPENDS_ON) <- Supplier <- Part <- Product
 *
 * The `DEPENDS_ON*0..5` segment is what makes this a graph problem: the number
 * of supplier tiers between the disrupted region and the finished product is
 * not known in advance, and a length-0 match keeps directly-affected suppliers
 * in the same result set as indirect ones.
 *
 * Passing `riskId` as null widens the query to every active risk, which is how
 * the dashboard ranks products without a second query shape.
 */
export async function findRiskImpactRows({ riskId = null, maxDepth = 3, activeOnly = false }) {
  return runRead(
    `
    MATCH (risk:RiskEvent)-[:AFFECTS]->(country:Country)
    WHERE ($riskId IS NULL OR risk.id = $riskId)
      AND (NOT $activeOnly OR risk.status = 'ACTIVE')

    // Suppliers physically exposed to the disrupted region.
    MATCH (country)<-[:LOCATED_IN]-(origin:Supplier)

    // Walk *down* the dependency chain: who relies on that exposed supplier?
    MATCH depPath = (origin)<-[:DEPENDS_ON*0..5]-(downstream:Supplier)
    WHERE length(depPath) <= $maxDepth

    // ...and out to the parts and finished products they feed.
    MATCH (downstream)<-[supplied:SUPPLIED_BY]-(part:Part)<-[required:REQUIRES]-(product:Product)

    RETURN risk, country, origin, downstream, supplied, part, required, product,
           nodes(depPath) AS depChain,
           length(depPath) AS dependencyDepth
    ORDER BY dependencyDepth ASC
    `,
    { riskId, maxDepth, activeOnly }
  );
}

/**
 * Suppliers that carry the most product exposure, counting indirect tiers.
 *
 * Walking *up* through DEPENDS_ON is what separates this from a bill-of-
 * materials report: a wafer foundry that no product lists directly still shows
 * up here with every product that transitively depends on it.
 */
export async function findCriticalSuppliers({ limit, maxDepth }) {
  return runRead(
    `
    MATCH (product:Product)-[:REQUIRES]->(part:Part)-[supplied:SUPPLIED_BY]->(direct:Supplier)
    MATCH depPath = (direct)-[:DEPENDS_ON*0..5]->(supplier:Supplier)
    WHERE length(depPath) <= $maxDepth
    MATCH (supplier)-[:LOCATED_IN]->(country:Country)

    RETURN supplier,
           country,
           count(DISTINCT product) AS affectedProducts,
           count(DISTINCT part)    AS affectedParts,
           min(length(depPath))    AS closestTier,
           count(DISTINCT CASE WHEN supplied.allocationPercent = 100 THEN part END) AS soleSourcedParts
    ORDER BY affectedProducts DESC, soleSourcedParts DESC, supplier.reliabilityScore ASC
    LIMIT $limit
    `,
    { limit: int(limit), maxDepth }
  );
}
