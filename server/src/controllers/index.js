import * as dashboardService from '../services/dashboard.service.js';
import * as productService from '../services/product.service.js';
import * as supplierService from '../services/supplier.service.js';
import * as riskService from '../services/risk.service.js';
import * as graphService from '../services/graph.service.js';
import { getConnectivity, verifyConnectivity } from '../config/database.js';
import { parseBoolean, parseDepth, parseInteger, parseLimit, requireParam } from '../utils/validate.js';

/**
 * Controllers translate HTTP into service calls and back. They hold no Cypher
 * and no domain logic — parameter parsing, then a single service call.
 *
 * `asHandler` keeps every route free of repetitive try/catch: any thrown error,
 * including the ApiError instances the database layer produces, lands on the
 * error middleware.
 */
const asHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res)).then((data) => res.json({ success: true, data })).catch(next);

export const health = async (_req, res) => {
  const status = await verifyConnectivity();
  res.status(status.ok ? 200 : 503).json({
    success: status.ok,
    data: {
      service: 'supplygraph-api',
      database: status.ok ? 'connected' : 'unreachable',
      checkedAt: status.checkedAt,
      uptimeSeconds: Math.round(process.uptime())
    },
    ...(status.ok
      ? {}
      : {
          error: {
            code: 'DATABASE_UNAVAILABLE',
            message: 'Supply-chain data is temporarily unavailable. The graph database could not be reached.'
          }
        })
  });
};

export const liveness = (_req, res) =>
  res.json({ success: true, data: { service: 'supplygraph-api', database: getConnectivity().ok } });

export const getDashboard = asHandler((req) =>
  dashboardService.getDashboard({ maxDepth: parseDepth(req.query.depth, 3) })
);

export const listProducts = asHandler(() => productService.listProducts());

export const getProductDependencies = asHandler((req) =>
  productService.getProductDependencies(req.params.id, { maxDepth: parseDepth(req.query.depth, 3) })
);

export const listSuppliers = asHandler(() => supplierService.listSuppliers());

export const getSupplier = asHandler((req) => supplierService.getSupplierProfile(req.params.id));

export const getSupplierImpact = asHandler((req) =>
  supplierService.getSupplierImpact(req.params.id, { maxDepth: parseDepth(req.query.depth, 3) })
);

export const listCountries = asHandler(() => supplierService.listCountries());

export const listRisks = asHandler(() => riskService.listRisks());

export const getRiskImpact = asHandler((req) =>
  riskService.getRiskImpact(req.params.id, { maxDepth: parseDepth(req.query.depth, 3) })
);

export const getCriticalSuppliers = asHandler((req) =>
  riskService.getCriticalSuppliers({
    limit: parseLimit(req.query.limit, 10, 50),
    maxDepth: parseDepth(req.query.depth, 3)
  })
);

export const getNetwork = asHandler((req) =>
  graphService.getNetwork({
    riskId: req.query.riskId,
    productId: req.query.productId,
    countryCode: req.query.country,
    maxDepth: parseDepth(req.query.depth, 3),
    includeCategories: parseBoolean(req.query.includeCategories, false)
  })
);

export const getNeighbours = asHandler((req) =>
  graphService.getNeighbours(req.params.id, { limit: parseLimit(req.query.limit, 50, 200) })
);

export const getPaths = asHandler((req) =>
  productService.getDependencyPaths({
    productId: requireParam(req.query.productId, 'productId'),
    supplierId: requireParam(req.query.supplierId, 'supplierId'),
    maxHops: parseInteger(req.query.maxHops, { name: 'maxHops', fallback: 6, min: 1, max: 6 }),
    limit: parseLimit(req.query.limit, 5, 25)
  })
);

export const search = asHandler((req) =>
  graphService.search(req.query.q ?? '', { limit: parseLimit(req.query.limit, 10, 50) })
);

export const getSchema = asHandler(() => graphService.getSchema());
