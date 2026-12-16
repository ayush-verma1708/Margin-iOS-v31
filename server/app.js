import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createAuthController } from './controllers/auth.controller.js';
import { createCaseController } from './controllers/case.controller.js';
import { createDocumentController } from './controllers/document.controller.js';
import { createRecordController } from './controllers/record.controller.js';
import { createDocumentModel } from './models/document.model.js';
import { createCaseModel } from './models/case.model.js';
import { createRecordModel } from './models/record.model.js';
import { createUserModel } from './models/user.model.js';
import { createApiRouter } from './routes/index.js';
import { createAuthService } from './services/auth.service.js';
import { createFileService } from './services/file.service.js';
import { errorHandler } from './utils/errors.js';

export function createApp({ pool, config }) {
  const userModel = createUserModel(pool);
  const caseModel = createCaseModel(pool);
  const recordModel = createRecordModel(pool);
  const documentModel = createDocumentModel(pool);
  const authService = createAuthService(userModel, config);
  const fileService = createFileService(config.storagePath, config.maxPdfBytes);
  const auth = createAuthController(authService);
  const cases = createCaseController(caseModel, fileService, config.maxRecordBytes);
  const records = createRecordController(recordModel, config.maxRecordBytes);
  const documents = createDocumentController(documentModel, fileService);
  const api = createApiRouter({
    authController: auth,
    caseController: cases,
    recordController: records,
    documentController: documents,
    maxPdfBytes: config.maxPdfBytes,
    jwtSecret: config.jwtSecret,
  });

  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({
    origin(origin, callback) {
      if (!origin || config.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-File-Name'],
  }));
  app.use(express.json({ limit: '16mb', strict: true }));
  app.use('/api/v1', api);
  app.use((_req, _res, next) => next(Object.assign(new Error('Route not found.'), { status: 404, code: 'not_found' })));
  app.use(errorHandler);
  return app;
}
