/**
 * Runs every service-level query against the live database and prints what came
 * back. Use it straight after seeding to confirm the traversals behave before
 * the UI is involved.
 *
 *   npm run verify
 */
import { closeDriver, verifyConnectivity } from '../src/config/database.js';
import { config } from '../src/config/env.js';
import * as dashboardService from '../src/services/dashboard.service.js';
import * as productService from '../src/services/product.service.js';
import * as supplierService from '../src/services/supplier.service.js';
import * as riskService from '../src/services/risk.service.js';
import * as graphService from '../src/services/graph.service.js';

const results = [];

async function check(name, fn) {
  const startedAt = Date.now();
  try {
    const summary = await fn();
    results.push({ check: name, status: 'pass', ms: Date.now() - startedAt, detail: summary });
  } catch (error) {
    results.push({ check: name, status: 'FAIL', ms: Date.now() - startedAt, detail: error.message });
  }
}

try {
  console.log('\n  SupplyGraph query verification\n');

  const status = await verifyConnectivity();
  if (!status.ok) {
    console.error(`  Could not reach CognoDB at ${config.database.uri}\n  ${status.error}\n`);
    process.exit(1);
  }

  await check('graph schema', async () => {
    const schema = await graphService.getSchema();
    return `${Object.values(schema.labels).reduce((a, b) => a + b, 0)} nodes, ${schema.relationships.length} relationship types`;
  });

  await check('dashboard', async () => {
    const data = await dashboardService.getDashboard({});
    return `${data.stats.products} products, ${data.highRiskProducts.length} ranked, ${data.criticalSuppliers.length} critical suppliers`;
  });

  await check('products list', async () => {
    const products = await productService.listProducts();
    return `${products.length} products, first: ${products[0]?.name}`;
  });

  await check('product dependencies (prod_001, depth 3)', async () => {
    const data = await productService.getProductDependencies('prod_001', { maxDepth: 3 });
    return `${data.summary.partCount} parts, ${data.summary.supplierCount} direct + ${data.summary.upstreamSupplierCount} upstream suppliers, exposure ${data.product.exposure}`;
  });

  await check('risk blast radius (risk_001, depth 3)', async () => {
    const data = await riskService.getRiskImpact('risk_001', { maxDepth: 3 });
    return `${data.summary.affectedProducts} products via ${data.summary.dependencyPaths} paths, ${data.graph.nodes.length} graph nodes`;
  });

  await check('risk blast radius grows with depth', async () => {
    const shallow = await riskService.getRiskImpact('risk_001', { maxDepth: 0 });
    const deep = await riskService.getRiskImpact('risk_001', { maxDepth: 3 });
    if (deep.summary.affectedProducts < shallow.summary.affectedProducts) {
      throw new Error('deeper traversal returned fewer products');
    }
    return `depth 0: ${shallow.summary.affectedProducts} products, depth 3: ${deep.summary.affectedProducts} products`;
  });

  await check('critical suppliers', async () => {
    const suppliers = await riskService.getCriticalSuppliers({ limit: 5, maxDepth: 3 });
    return suppliers.map((s) => `${s.name} (${s.affectedProducts})`).join(', ');
  });

  await check('supplier impact (sup_004, depth 3)', async () => {
    const data = await supplierService.getSupplierImpact('sup_004', { maxDepth: 3 });
    return `${data.summary.affectedProducts} products, ${data.summary.affectedParts} parts`;
  });

  await check('dependency path (prod_001 -> sup_004)', async () => {
    const data = await productService.getDependencyPaths({
      productId: 'prod_001',
      supplierId: 'sup_004',
      maxHops: 6,
      limit: 5
    });
    if (!data.found) throw new Error('no path found — check DEPENDS_ON direction');
    return `${data.paths.length} paths, shortest ${data.shortestHops} hops: ${data.paths[0].steps.map((s) => s.label).join(' -> ')}`;
  });

  await check('full network', async () => {
    const graph = await graphService.getNetwork({ maxDepth: 3, includeCategories: false });
    return `${graph.nodes.length} nodes, ${graph.edges.length} edges`;
  });

  await check('neighbours (sup_001)', async () => {
    const data = await graphService.getNeighbours('sup_001', { limit: 50 });
    return `${data.nodes.length} nodes around ${data.focus.label}`;
  });

  await check('search "sensor"', async () => {
    const hits = await graphService.search('sensor', { limit: 10 });
    return `${hits.length} hits: ${hits.map((h) => h.label).join(', ')}`;
  });

  console.table(results);
  const failed = results.filter((r) => r.status === 'FAIL');
  if (failed.length) {
    console.error(`\n  ${failed.length} check(s) failed.\n`);
    process.exitCode = 1;
  } else {
    console.log('\n  All checks passed.\n');
  }
} finally {
  await closeDriver();
}
