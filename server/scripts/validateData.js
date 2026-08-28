/**
 * Validates the seed dataset before it is written to the graph.
 *
 * Catching referential problems here keeps the seed script simple: by the time
 * it runs, every id it MERGEs on is known to exist.
 */
import { pathToFileURL } from 'node:url';
import { loadDataset } from './lib/loadDataset.js';

const errors = [];
const check = (condition, message) => {
  if (!condition) errors.push(message);
};

export function validateDataset(dataset = loadDataset()) {
  errors.length = 0;
  const { countries, categories, suppliers, parts, products, risks } = dataset;

  const countryCodes = new Set(countries.map((c) => c.code));
  const categoryIds = new Set(categories.map((c) => c.id));
  const supplierIds = new Set(suppliers.map((s) => s.id));
  const partIds = new Set(parts.map((p) => p.id));

  check(new Set(countries.map((c) => c.code)).size === countries.length, 'Duplicate country codes');
  check(new Set(supplierIds).size === suppliers.length, 'Duplicate supplier ids');
  check(new Set(partIds).size === parts.length, 'Duplicate part ids');
  check(new Set(products.map((p) => p.id)).size === products.length, 'Duplicate product ids');
  check(new Set(risks.map((r) => r.id)).size === risks.length, 'Duplicate risk ids');

  for (const supplier of suppliers) {
    check(countryCodes.has(supplier.country), `${supplier.id}: unknown country ${supplier.country}`);
    for (const upstream of supplier.dependsOn) {
      check(supplierIds.has(upstream), `${supplier.id}: unknown upstream supplier ${upstream}`);
      check(upstream !== supplier.id, `${supplier.id}: depends on itself`);
    }
  }

  for (const part of parts) {
    check(categoryIds.has(part.category), `${part.id}: unknown category ${part.category}`);
    const total = part.suppliers.reduce((sum, s) => sum + s.allocationPercent, 0);
    check(total === 100, `${part.id}: supplier allocation totals ${total}%, expected 100%`);
    for (const link of part.suppliers) {
      check(supplierIds.has(link.supplier), `${part.id}: unknown supplier ${link.supplier}`);
    }
  }

  for (const product of products) {
    for (const line of product.parts) {
      check(partIds.has(line.part), `${product.id}: unknown part ${line.part}`);
    }
  }

  for (const risk of risks) {
    for (const code of risk.countries) {
      check(countryCodes.has(code), `${risk.id}: unknown country ${code}`);
    }
  }

  // Every supplier should be reachable from at least one product, otherwise the
  // dataset contains dead weight that never shows up in a traversal.
  const reachable = new Set();
  const visit = (id) => {
    if (reachable.has(id)) return;
    reachable.add(id);
    const supplier = suppliers.find((s) => s.id === id);
    supplier?.dependsOn.forEach(visit);
  };
  const usedParts = new Set(products.flatMap((p) => p.parts.map((l) => l.part)));
  parts
    .filter((p) => usedParts.has(p.id))
    .forEach((p) => p.suppliers.forEach((l) => visit(l.supplier)));

  for (const supplier of suppliers) {
    check(reachable.has(supplier.id), `${supplier.id}: not reachable from any product`);
  }
  for (const part of parts) {
    check(usedParts.has(part.id), `${part.id}: not required by any product`);
  }

  return errors.slice();
}

export function datasetCounts(dataset = loadDataset()) {
  const { countries, categories, suppliers, parts, products, risks } = dataset;
  const relationships =
    suppliers.length + // LOCATED_IN
    suppliers.reduce((n, s) => n + s.dependsOn.length, 0) + // DEPENDS_ON
    parts.length + // BELONGS_TO
    parts.reduce((n, p) => n + p.suppliers.length, 0) + // SUPPLIED_BY
    products.reduce((n, p) => n + p.parts.length, 0) + // REQUIRES
    risks.reduce((n, r) => n + r.countries.length, 0); // AFFECTS

  return {
    nodes: countries.length + categories.length + suppliers.length + parts.length + products.length + risks.length,
    relationships,
    countries: countries.length,
    categories: categories.length,
    suppliers: suppliers.length,
    parts: parts.length,
    products: products.length,
    risks: risks.length
  };
}

// Allow `node scripts/validateData.js` as a standalone check.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = validateDataset();
  const counts = datasetCounts();
  if (problems.length) {
    console.error('Dataset validation failed:');
    problems.forEach((p) => console.error(`  - ${p}`));
    process.exit(1);
  }
  console.log('Dataset is valid.');
  console.table(counts);
}
