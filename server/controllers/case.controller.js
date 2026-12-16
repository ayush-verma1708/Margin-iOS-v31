import { randomUUID } from 'node:crypto';
import { asyncHandler, HttpError } from '../utils/errors.js';
import { requireUuid, validateCaseMetadata, validateCaseName } from '../utils/validation.js';
import { caseView } from '../views/case.view.js';

export function createCaseController(caseModel, fileService, maxMetadataBytes) {
  return {
    list: asyncHandler(async (req, res) => {
      const items = await caseModel.listForUser(req.user.id);
      res.json({ cases: items.map(caseView) });
    }),
    create: asyncHandler(async (req, res) => {
      const item = await caseModel.create({
        id: randomUUID(),
        ownerId: req.user.id,
        name: validateCaseName(req.body?.name),
      });
      res.status(201).json({ case: caseView(item) });
    }),
    get: asyncHandler(async (req, res) => {
      const item = await caseModel.findForUser(req.user.id, requireUuid(req.params.caseId, 'caseId'));
      if (!item) throw new HttpError(404, 'Case not found.', 'case_not_found');
      res.json({ case: caseView(item) });
    }),
    rename: asyncHandler(async (req, res) => {
      const item = await caseModel.rename(
        req.user.id,
        requireUuid(req.params.caseId, 'caseId'),
        validateCaseName(req.body?.name),
      );
      if (!item) throw new HttpError(404, 'Case not found.', 'case_not_found');
      res.json({ case: caseView(item) });
    }),
    updateMetadata: asyncHandler(async (req, res) => {
      const item = await caseModel.updateMetadata(
        req.user.id,
        requireUuid(req.params.caseId, 'caseId'),
        validateCaseMetadata(req.body, maxMetadataBytes),
      );
      if (!item) throw new HttpError(404, 'Case not found.', 'case_not_found');
      res.json({ case: caseView(item) });
    }),
    remove: asyncHandler(async (req, res) => {
      const result = await caseModel.remove(req.user.id, requireUuid(req.params.caseId, 'caseId'));
      if (!result.removed) throw new HttpError(404, 'Case not found.', 'case_not_found');
      for (const storageKey of result.storageKeys) await fileService.remove(storageKey);
      res.status(204).end();
    }),
    touch: asyncHandler(async (req, res) => {
      const item = await caseModel.touch(req.user.id, requireUuid(req.params.caseId, 'caseId'));
      if (!item) throw new HttpError(404, 'Case not found.', 'case_not_found');
      res.json({ case: caseView(item) });
    }),
  };
}
