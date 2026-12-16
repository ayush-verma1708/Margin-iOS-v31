import { Router } from 'express';
import { authRoutes } from './auth.routes.js';
import { caseRoutes } from './case.routes.js';
import { documentRoutes } from './document.routes.js';
import { recordRoutes } from './record.routes.js';
import { createAuthenticate } from '../middleware/authenticate.js';

export function createApiRouter({
  authController,
  caseController,
  recordController,
  documentController,
  maxPdfBytes,
  jwtSecret,
}) {
  const router = Router();
  const authenticate = createAuthenticate(jwtSecret);
  router.get('/health', (_req, res) => res.json({ status: 'ok' }));
  router.use('/auth', authRoutes(authController, authenticate));
  router.use('/cases', caseRoutes(caseController, authenticate));
  router.use('/', recordRoutes(recordController, authenticate));
  router.use('/', documentRoutes(documentController, maxPdfBytes, authenticate));
  return router;
}
