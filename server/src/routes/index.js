import { Router } from 'express';
import * as controller from '../controllers/index.js';

/**
 * The whole public surface — eleven endpoints, each backed by one traversal.
 * Routes stay declarative; parsing lives in the controller, Cypher in the
 * repository.
 */
const router = Router();

router.get('/health', controller.health);
router.get('/live', controller.liveness);

router.get('/dashboard', controller.getDashboard);

router.get('/products', controller.listProducts);
router.get('/products/:id/dependencies', controller.getProductDependencies);

router.get('/suppliers', controller.listSuppliers);
router.get('/suppliers/critical', controller.getCriticalSuppliers);
router.get('/suppliers/:id', controller.getSupplier);
router.get('/suppliers/:id/impact', controller.getSupplierImpact);

router.get('/countries', controller.listCountries);

router.get('/risks', controller.listRisks);
router.get('/risks/:id/impact', controller.getRiskImpact);

router.get('/graph/network', controller.getNetwork);
router.get('/graph/schema', controller.getSchema);
router.get('/graph/neighbours/:id', controller.getNeighbours);

router.get('/paths', controller.getPaths);
router.get('/search', controller.search);

export default router;
