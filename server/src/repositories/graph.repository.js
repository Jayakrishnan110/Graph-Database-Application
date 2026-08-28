import { runRead } from '../config/database.js';

/**
 * Queries that describe the network as a whole: counts, free-text lookup,
 * the full graph for the explorer, and one-node expansion.
 */

/**
 * A single round trip for the dashboard counters. UNION ALL keeps each branch a
 * plain aggregation, which is both portable and index friendly.
 */
export async function countNodesByLabel() {
  const records = await runRead(`
    MATCH (n:Product)   RETURN 'products'  AS key, count(n) AS value
    UNION ALL
    MATCH (n:Part)      RETURN 'parts'     AS key, count(n) AS value
    UNION ALL
    MATCH (n:Supplier)  RETURN 'suppliers' AS key, count(n) AS value
    UNION ALL
    MATCH (n:Country)   RETURN 'countries' AS key, count(n) AS value
    UNION ALL
    MATCH (n:RiskEvent) RETURN 'risks'     AS key, count(n) AS value
  `);

  return Object.fromEntries(records.map((r) => [r.get('key'), r.get('value')]));
}

export async function countRelationships() {
  const records = await runRead(`
    MATCH ()-[r]->() RETURN type(r) AS type, count(r) AS value
  `);
  return records.map((r) => ({ type: r.get('type'), count: r.get('value') }));
}

/**
 * Free-text lookup across the labels a user would search for.
 *
 * Written as a UNION of label-scoped MATCHes rather than a single scan with a
 * label predicate: each branch can use its own index and the shape stays
 * explicit.
 */
export async function search(term, limit) {
  const records = await runRead(
    `
    MATCH (n:Product)
    WHERE toLower(n.name) CONTAINS $term OR toLower(n.sku) CONTAINS $term
    RETURN n.id AS id, n.name AS label, 'product' AS type, n.sku AS meta
    UNION
    MATCH (n:Part)
    WHERE toLower(n.name) CONTAINS $term OR toLower(n.partNumber) CONTAINS $term
    RETURN n.id AS id, n.name AS label, 'part' AS type, n.partNumber AS meta
    UNION
    MATCH (n:Supplier)
    WHERE toLower(n.name) CONTAINS $term
    RETURN n.id AS id, n.name AS label, 'supplier' AS type, n.specialisation AS meta
    UNION
    MATCH (n:Country)
    WHERE toLower(n.name) CONTAINS $term
    RETURN n.code AS id, n.name AS label, 'country' AS type, n.region AS meta
    UNION
    MATCH (n:RiskEvent)
    WHERE toLower(n.title) CONTAINS $term
    RETURN n.id AS id, n.title AS label, 'risk' AS type, n.severity AS meta
    `,
    { term: term.toLowerCase() }
  );

  return records.slice(0, limit).map((r) => ({
    id: r.get('id'),
    label: r.get('label'),
    type: r.get('type'),
    meta: r.get('meta')
  }));
}

/**
 * The whole network, minus Category nodes unless asked for. At ~90 nodes the
 * dataset is small enough to send in one payload; the explorer filters client
 * side from there.
 */
export async function findFullNetwork({ includeCategories }) {
  return runRead(
    `
    MATCH (source)-[rel]->(target)
    WHERE $includeCategories OR (NOT source:Category AND NOT target:Category)
    RETURN source, rel, target
    `,
    { includeCategories }
  );
}

/** Suppliers in one country plus everything they feed into. */
export async function findNetworkByCountry(countryCode, maxDepth) {
  return runRead(
    `
    MATCH (country:Country { code: $countryCode })<-[located:LOCATED_IN]-(origin:Supplier)
    OPTIONAL MATCH depPath = (origin)<-[:DEPENDS_ON*1..5]-(downstream:Supplier)
    WHERE length(depPath) <= $maxDepth
    WITH country, located, origin, collect(DISTINCT downstream) AS downstreams
    UNWIND (downstreams + origin) AS supplier
    MATCH (supplier)<-[supplied:SUPPLIED_BY]-(part:Part)<-[required:REQUIRES]-(product:Product)
    RETURN country, located, origin, supplier, supplied, part, required, product
    `,
    { countryCode, maxDepth }
  );
}

/** One hop out from any node, in both directions, with direction preserved. */
export async function findNeighbours(nodeId, limit) {
  return runRead(
    `
    MATCH (n)-[rel]->(other)
    WHERE n.id = $nodeId OR n.code = $nodeId
    RETURN n AS source, rel, other AS target
    UNION
    MATCH (other)-[rel]->(n)
    WHERE n.id = $nodeId OR n.code = $nodeId
    RETURN other AS source, rel, n AS target
    `,
    { nodeId }
  ).then((records) => records.slice(0, limit));
}

/** Resolves any node by its business key so the explorer can show a detail panel. */
export async function findNodeById(nodeId) {
  const records = await runRead(
    `
    MATCH (n)
    WHERE n.id = $nodeId OR n.code = $nodeId
    RETURN n
    LIMIT 1
    `,
    { nodeId }
  );
  return records[0]?.get('n') ?? null;
}
