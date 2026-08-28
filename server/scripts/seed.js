/**
 * SupplyGraph seeder.
 *
 * Loads the committed JSON dataset into CognoDB. Every statement is
 * parameterised and driven by UNWIND, so the number of round trips stays
 * constant regardless of dataset size, and the script is safe to re-run: nodes
 * are MERGEd on their business key.
 *
 *   npm run seed
 */
import { closeDriver, runWrite, verifyConnectivity } from '../src/config/database.js';
import { config } from '../src/config/env.js';
import { loadDataset } from './lib/loadDataset.js';
import { datasetCounts, validateDataset } from './validateData.js';

const tick = (message) => console.log(`  ✓ ${message}`);
const step = (message) => console.log(`  · ${message}`);

/**
 * Uniqueness constraints double as indexes on the properties every traversal
 * starts from. CognoDB is openCypher-compatible but constraint DDL is the most
 * dialect-specific thing here, so a failure is reported and the seed continues.
 *
 * These are the only statements in the codebase built by interpolation: labels
 * and property names can never be Cypher parameters. The interpolated values
 * come from the hard-coded list below and never from user input — every
 * statement that touches data is parameterised.
 */
async function createConstraints() {
  const constraints = [
    ['product_id', 'Product', 'id'],
    ['part_id', 'Part', 'id'],
    ['supplier_id', 'Supplier', 'id'],
    ['risk_id', 'RiskEvent', 'id'],
    ['category_id', 'Category', 'id'],
    ['country_code', 'Country', 'code']
  ];

  let created = 0;
  for (const [name, label, property] of constraints) {
    try {
      await runWrite(
        `CREATE CONSTRAINT ${name} IF NOT EXISTS
         FOR (n:${label}) REQUIRE n.${property} IS UNIQUE`
      );
      created += 1;
    } catch (error) {
      console.warn(`    ! constraint ${name} not created: ${error.cause?.message ?? error.message}`);
    }
  }
  return created;
}

/** Removes only the labels this project owns, never the whole database. */
async function clearDemoData() {
  await runWrite(`
    MATCH (n)
    WHERE n:Product OR n:Part OR n:Supplier OR n:Country OR n:RiskEvent OR n:Category
    DETACH DELETE n
  `);
}

async function seed() {
  console.log('\n  SupplyGraph Seeder\n');

  const dataset = loadDataset();
  const problems = validateDataset(dataset);
  if (problems.length) {
    console.error('  Dataset validation failed:');
    problems.forEach((p) => console.error(`    - ${p}`));
    process.exit(1);
  }
  tick('Dataset validated');

  const status = await verifyConnectivity();
  if (!status.ok) {
    console.error(`\n  Could not reach CognoDB at ${config.database.uri}`);
    console.error(`  ${status.error}\n`);
    console.error('  Check COGNODB_URI / COGNODB_USERNAME / COGNODB_PASSWORD in server/.env\n');
    process.exit(1);
  }
  tick(`Connected to CognoDB (${config.database.uri})`);

  const constraintCount = await createConstraints();
  tick(`${constraintCount} constraints ensured`);

  step('Clearing existing SupplyGraph data');
  await clearDemoData();

  const { countries, categories, suppliers, parts, products, risks } = dataset;

  // ---- nodes ---------------------------------------------------------------
  await runWrite(
    `UNWIND $rows AS row
     MERGE (c:Country { code: row.code })
     SET c.name = row.name, c.region = row.region, c.riskScore = row.riskScore`,
    { rows: countries }
  );
  tick(`${countries.length} countries created`);

  await runWrite(
    `UNWIND $rows AS row
     MERGE (c:Category { id: row.id })
     SET c.name = row.name`,
    { rows: categories }
  );
  tick(`${categories.length} categories created`);

  await runWrite(
    `UNWIND $rows AS row
     MERGE (s:Supplier { id: row.id })
     SET s.name = row.name,
         s.tier = row.tier,
         s.reliabilityScore = row.reliabilityScore,
         s.leadTimeDays = row.leadTimeDays,
         s.specialisation = row.specialisation`,
    { rows: suppliers }
  );
  tick(`${suppliers.length} suppliers created`);

  await runWrite(
    `UNWIND $rows AS row
     MERGE (p:Part { id: row.id })
     SET p.name = row.name,
         p.partNumber = row.partNumber,
         p.criticality = row.criticality`,
    { rows: parts }
  );
  tick(`${parts.length} parts created`);

  await runWrite(
    `UNWIND $rows AS row
     MERGE (p:Product { id: row.id })
     SET p.name = row.name,
         p.sku = row.sku,
         p.price = row.price,
         p.category = row.category`,
    { rows: products }
  );
  tick(`${products.length} products created`);

  await runWrite(
    `UNWIND $rows AS row
     MERGE (r:RiskEvent { id: row.id })
     SET r.title = row.title,
         r.type = row.type,
         r.severity = row.severity,
         r.status = row.status,
         r.startedOn = row.startedOn,
         r.description = row.description`,
    { rows: risks }
  );
  tick(`${risks.length} risk events created`);

  // ---- relationships -------------------------------------------------------
  let relationships = 0;

  const located = suppliers.map((s) => ({ supplier: s.id, country: s.country }));
  await runWrite(
    `UNWIND $rows AS row
     MATCH (s:Supplier { id: row.supplier })
     MATCH (c:Country { code: row.country })
     MERGE (s)-[:LOCATED_IN]->(c)`,
    { rows: located }
  );
  relationships += located.length;

  const dependsOn = suppliers.flatMap((s) => s.dependsOn.map((upstream) => ({ from: s.id, to: upstream })));
  await runWrite(
    `UNWIND $rows AS row
     MATCH (from:Supplier { id: row.from })
     MATCH (to:Supplier { id: row.to })
     MERGE (from)-[:DEPENDS_ON]->(to)`,
    { rows: dependsOn }
  );
  relationships += dependsOn.length;

  const belongsTo = parts.map((p) => ({ part: p.id, category: p.category }));
  await runWrite(
    `UNWIND $rows AS row
     MATCH (p:Part { id: row.part })
     MATCH (c:Category { id: row.category })
     MERGE (p)-[:BELONGS_TO]->(c)`,
    { rows: belongsTo }
  );
  relationships += belongsTo.length;

  const suppliedBy = parts.flatMap((p) =>
    p.suppliers.map((link) => ({
      part: p.id,
      supplier: link.supplier,
      allocationPercent: link.allocationPercent,
      leadTimeDays: link.leadTimeDays
    }))
  );
  await runWrite(
    `UNWIND $rows AS row
     MATCH (p:Part { id: row.part })
     MATCH (s:Supplier { id: row.supplier })
     MERGE (p)-[rel:SUPPLIED_BY]->(s)
     SET rel.allocationPercent = row.allocationPercent,
         rel.leadTimeDays = row.leadTimeDays`,
    { rows: suppliedBy }
  );
  relationships += suppliedBy.length;

  const requires = products.flatMap((p) =>
    p.parts.map((line) => ({
      product: p.id,
      part: line.part,
      quantity: line.quantity,
      critical: line.critical
    }))
  );
  await runWrite(
    `UNWIND $rows AS row
     MATCH (prod:Product { id: row.product })
     MATCH (part:Part { id: row.part })
     MERGE (prod)-[rel:REQUIRES]->(part)
     SET rel.quantity = row.quantity,
         rel.critical = row.critical`,
    { rows: requires }
  );
  relationships += requires.length;

  const affects = risks.flatMap((r) => r.countries.map((code) => ({ risk: r.id, country: code })));
  await runWrite(
    `UNWIND $rows AS row
     MATCH (r:RiskEvent { id: row.risk })
     MATCH (c:Country { code: row.country })
     MERGE (r)-[:AFFECTS]->(c)`,
    { rows: affects }
  );
  relationships += affects.length;

  tick(`${relationships} relationships created`);

  const expected = datasetCounts(dataset);
  console.log(`\n  Database seeded successfully — ${expected.nodes} nodes, ${expected.relationships} relationships.\n`);
}

try {
  await seed();
} catch (error) {
  console.error('\n  Seeding failed:', error.cause?.message ?? error.message, '\n');
  process.exitCode = 1;
} finally {
  await closeDriver();
}
