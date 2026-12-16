import { Router } from 'express';
import { authenticate as defaultAuthenticate } from '../middleware/authenticate.js';

export function caseRoutes(controller, authenticate = defaultAuthenticate) {
  const router = Router();
  router.use(authenticate);
  router.get('/', controller.list);
  router.post('/', controller.create);
  router.get('/:caseId', controller.get);
  router.patch('/:caseId', controller.rename);
  router.put('/:caseId/metadata', controller.updateMetadata);
  router.delete('/:caseId', controller.remove);
  router.post('/:caseId/open', controller.touch);
  return router;
}
