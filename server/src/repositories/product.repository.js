import { runRead } from '../config/database.js';
import { int } from '../utils/graph.js';

/**
 * Product-centric traversals: the catalogue view, the bill of materials, and
 * the upstream tiers a bill of materials cannot see.
 */

export async function listProducts() {
  return runRead(`
    MATCH (product:Product)
    OPTIONAL MATCH (product)-[:REQUIRES]->(part:Part)-[supplied:SUPPLIED_BY]->(supplier:Supplier)
    OPTIONAL MATCH (supplier)-[:LOCATED_IN]->(country:Country)

    RETURN product,
           count(DISTINCT part)     AS partCount,
           count(DISTINCT supplier) AS supplierCount,
           count(DISTINCT country)  AS countryCount,
           collect(DISTINCT country.code) AS countryCodes,
           max(country.riskScore)   AS maxCountryRisk,
           count(DISTINCT CASE WHEN supplied.allocationPercent = 100 THEN part END) AS soleSourcedParts
    ORDER BY product.name
  `);
}

/**
 * The product's bill of materials with its direct sourcing.
 *
 * Chained OPTIONAL MATCHes keep a part visible even when it has no supplier
 * recorded, which is exactly the gap a sourcing team wants to see.
 */
export async function findProductWithBillOfMaterials(productId) {
  return runRead(
    `
    MATCH (product:Product { id: $productId })
    OPTIONAL MATCH (product)-[required:REQUIRES]->(part:Part)
    OPTIONAL MATCH (part)-[:BELONGS_TO]->(category:Category)
    OPTIONAL MATCH (part)-[supplied:SUPPLIED_BY]->(supplier:Supplier)
    OPTIONAL MATCH (supplier)-[:LOCATED_IN]->(country:Country)
    RETURN product, required, part, category, supplied, supplier, country
    `,
    { productId }
  );
}

/**
 * MULTI-HOP QUERY — the tiers behind the tier-1 suppliers.
 *
 * A relational BOM stops at the supplier a part is bought from. Here the
 * DEPENDS_ON chain keeps going, so a product that buys nothing from Taiwan can
 * still be shown to depend on a Taiwanese foundry two tiers up.
 */
export async function findUpstreamTiers(productId, maxDepth) {
  return runRead(
    `
    MATCH (product:Product { id: $productId })-[:REQUIRES]->(part:Part)-[supplied:SUPPLIED_BY]->(direct:Supplier)
    MATCH depPath = (direct)-[:DEPENDS_ON*1..5]->(upstream:Supplier)
    WHERE length(depPath) <= $maxDepth
    MATCH (upstream)-[:LOCATED_IN]->(country:Country)
    RETURN part, supplied, direct, upstream, country,
           nodes(depPath) AS depChain,
           length(depPath) AS tier
    ORDER BY tier ASC
    `,
    { productId, maxDepth }
  );
}

/**
 * Every risk event that reaches this product, at any supplier depth. Drives the
 * risk-exposure panel on the product page and its overall exposure score.
 */
export async function findProductRiskExposure(productId, maxDepth) {
  return runRead(
    `
    MATCH (product:Product { id: $productId })-[required:REQUIRES]->(part:Part)-[supplied:SUPPLIED_BY]->(direct:Supplier)
    MATCH depPath = (direct)-[:DEPENDS_ON*0..5]->(supplier:Supplier)
    WHERE length(depPath) <= $maxDepth
    MATCH (supplier)-[:LOCATED_IN]->(country:Country)<-[:AFFECTS]-(risk:RiskEvent)
    RETURN risk, country, supplier, direct, part, supplied, required,
           nodes(depPath) AS depChain,
           length(depPath) AS dependencyDepth
    ORDER BY dependencyDepth ASC
    `,
    { productId, maxDepth }
  );
}

/**
 * DEPENDENCY PATH FINDER — how is this product connected to that supplier?
 *
 * All three relationship types point the same way (Product -> Part -> Supplier
 * -> upstream Supplier), so a single directed variable-length pattern walks the
 * whole chain. Shortest paths come first because they are the ones a planner
 * can actually act on.
 */
export async function findDependencyPaths({ productId, supplierId, maxHops, limit }) {
  return runRead(
    `
    MATCH path = (product:Product { id: $productId })
                 -[:REQUIRES|SUPPLIED_BY|DEPENDS_ON*1..6]->
                 (supplier:Supplier { id: $supplierId })
    WHERE length(path) <= $maxHops
    WITH path, length(path) AS hops
    ORDER BY hops ASC
    LIMIT $limit
    RETURN hops,
           [n IN nodes(path)         | { labels: labels(n), props: properties(n) }] AS pathNodes,
           [r IN relationships(path) | { type: type(r), props: properties(r) }]     AS pathRels
    `,
    { productId, supplierId, maxHops, limit: int(limit) }
  );
}
