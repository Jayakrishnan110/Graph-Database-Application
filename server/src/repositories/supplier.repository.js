import { runRead } from '../config/database.js';

/**
 * Supplier-centric traversals: the directory, one supplier's profile, and the
 * downstream blast radius of losing it.
 */

export async function listSuppliers() {
  return runRead(`
    MATCH (supplier:Supplier)-[:LOCATED_IN]->(country:Country)
    OPTIONAL MATCH (supplier)<-[supplied:SUPPLIED_BY]-(part:Part)<-[:REQUIRES]-(product:Product)
    OPTIONAL MATCH (supplier)-[:DEPENDS_ON]->(upstream:Supplier)

    RETURN supplier,
           country,
           count(DISTINCT part)     AS partCount,
           count(DISTINCT product)  AS directProducts,
           count(DISTINCT upstream) AS upstreamCount,
           count(DISTINCT CASE WHEN supplied.allocationPercent = 100 THEN part END) AS soleSourcedParts
    ORDER BY supplier.name
  `);
}

export async function findSupplierProfile(supplierId) {
  return runRead(
    `
    MATCH (supplier:Supplier { id: $supplierId })-[:LOCATED_IN]->(country:Country)
    OPTIONAL MATCH (supplier)-[:DEPENDS_ON]->(upstream:Supplier)-[:LOCATED_IN]->(upstreamCountry:Country)
    OPTIONAL MATCH (supplier)<-[:DEPENDS_ON]-(dependent:Supplier)
    OPTIONAL MATCH (supplier)<-[supplied:SUPPLIED_BY]-(part:Part)

    RETURN supplier,
           country,
           collect(DISTINCT { supplier: upstream, country: upstreamCountry }) AS upstream,
           collect(DISTINCT dependent) AS dependents,
           collect(DISTINCT { part: part, allocationPercent: supplied.allocationPercent, leadTimeDays: supplied.leadTimeDays }) AS parts
    `,
    { supplierId }
  );
}

/**
 * SUPPLIER BLAST RADIUS — if this supplier stops, what stops with it?
 *
 * The `DEPENDS_ON*0..5` segment walks *downstream*: every supplier that relies
 * on this one, then the parts and products they feed. Depth 0 keeps the
 * supplier's own direct customers in the same result.
 */
export async function findSupplierImpact(supplierId, maxDepth) {
  return runRead(
    `
    MATCH (supplier:Supplier { id: $supplierId })
    MATCH depPath = (supplier)<-[:DEPENDS_ON*0..5]-(downstream:Supplier)
    WHERE length(depPath) <= $maxDepth
    MATCH (downstream)<-[supplied:SUPPLIED_BY]-(part:Part)<-[required:REQUIRES]-(product:Product)
    OPTIONAL MATCH (supplier)-[:LOCATED_IN]->(country:Country)<-[:AFFECTS]-(risk:RiskEvent)

    RETURN supplier, country, risk, downstream, supplied, part, required, product,
           nodes(depPath) AS depChain,
           length(depPath) AS dependencyDepth
    ORDER BY dependencyDepth ASC
    `,
    { supplierId, maxDepth }
  );
}

/** Countries with their supplier footprint — used by the explorer filters. */
export async function listCountries() {
  return runRead(`
    MATCH (country:Country)
    OPTIONAL MATCH (country)<-[:LOCATED_IN]-(supplier:Supplier)
    OPTIONAL MATCH (country)<-[:AFFECTS]-(risk:RiskEvent)
    RETURN country,
           count(DISTINCT supplier) AS supplierCount,
           count(DISTINCT risk)     AS riskCount
    ORDER BY country.riskScore DESC
  `);
}
