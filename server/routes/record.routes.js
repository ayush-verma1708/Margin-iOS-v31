import { Router } from 'express';
import { authenticate as defaultAuthenticate } from '../middleware/authenticate.js';

export function recordRoutes(controller, authenticate = defaultAuthenticate) {
  const router = Router();
  router.use(authenticate);
  router.get('/cases/:caseId/records', controller.list);
  router.put('/cases/:caseId/records/:collection/:recordId', controller.save);
  router.delete('/cases/:caseId/records/:collection/:recordId', controller.remove);
  return router;
}
