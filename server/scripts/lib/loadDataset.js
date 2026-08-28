import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');

const read = (file) => JSON.parse(readFileSync(join(dataDir, file), 'utf8'));

export function loadDataset() {
  return {
    countries: read('countries.json'),
    categories: read('categories.json'),
    suppliers: read('suppliers.json'),
    parts: read('parts.json'),
    products: read('products.json'),
    risks: read('risks.json')
  };
}
