/**
 * Removes the SupplyGraph dataset.
 *
 * Scoped to the six labels this project owns rather than `MATCH (n) DETACH
 * DELETE n`, so it cannot wipe unrelated data sharing the instance.
 *
 *   npm run clear
 */
import { closeDriver, runWrite, verifyConnectivity } from '../src/config/database.js';
import { config } from '../src/config/env.js';

try {
  const status = await verifyConnectivity();
  if (!status.ok) {
    console.error(`\n  Could not reach CognoDB at ${config.database.uri}\n  ${status.error}\n`);
    process.exit(1);
  }

  const result = await runWrite(`
    MATCH (n)
    WHERE n:Product OR n:Part OR n:Supplier OR n:Country OR n:RiskEvent OR n:Category
    DETACH DELETE n
    RETURN count(n) AS deleted
  `);

  const deleted = result.records[0]?.get('deleted') ?? 0;
  console.log(`\n  Removed ${deleted} SupplyGraph nodes and their relationships.\n`);
} catch (error) {
  console.error('\n  Clear failed:', error.cause?.message ?? error.message, '\n');
  process.exitCode = 1;
} finally {
  await closeDriver();
}
