import { Router } from 'express';
import { authenticate as defaultAuthenticate } from '../middleware/authenticate.js';

export function documentRoutes(controller, maxBytes, authenticate = defaultAuthenticate) {
  const router = Router();
  router.use(authenticate);
  router.get('/cases/:caseId/documents', controller.list);
  router.put('/cases/:caseId/documents/:documentId', (req, res, next) => {
    if (req.get('content-type') !== 'application/pdf') {
      res.status(415).json({ error: { code: 'unsupported_media_type', message: 'Send a PDF as the request body.' } });
      return;
    }
    const length = Number(req.get('content-length'));
    if (Number.isFinite(length) && length > maxBytes) {
      res.status(413).json({ error: { code: 'pdf_too_large', message: 'PDF exceeds the configured size limit.' } });
      return;
    }
    next();
  }, controller.upload);
  router.get('/cases/:caseId/documents/:documentId', controller.download);
  router.delete('/cases/:caseId/documents/:documentId', controller.remove);
  return router;
}
