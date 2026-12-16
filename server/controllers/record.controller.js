import { asyncHandler, HttpError } from '../utils/errors.js';
import { recordCollections, requireUuid, validateRecord } from '../utils/validation.js';
import { recordView } from '../views/record.view.js';

export function createRecordController(recordModel, maxBytes) {
  return {
    list: asyncHandler(async (req, res) => {
      const caseId = requireUuid(req.params.caseId, 'caseId');
      const items = await recordModel.listForCase(req.user.id, caseId, req.query.collection);
      res.json({ records: items.map(recordView) });
    }),
    save: asyncHandler(async (req, res) => {
      const caseId = requireUuid(req.params.caseId, 'caseId');
      const recordId = requireUuid(req.params.recordId, 'recordId');
      const data = validateRecord(req.params.collection, recordId, req.body, maxBytes);
      const item = await recordModel.save(req.user.id, caseId, req.params.collection, recordId, data);
      if (!item) throw new HttpError(404, 'Case not found.', 'case_not_found');
      res.json({ record: recordView(item) });
    }),
    remove: asyncHandler(async (req, res) => {
      if (!recordCollections.has(req.params.collection)) {
        throw new HttpError(400, 'Unsupported case record collection.', 'invalid_collection');
      }
      const removed = await recordModel.remove(
        req.user.id,
        requireUuid(req.params.caseId, 'caseId'),
        req.params.collection,
        requireUuid(req.params.recordId, 'recordId'),
      );
      if (!removed) throw new HttpError(404, 'Record not found.', 'record_not_found');
      res.status(204).end();
    }),
  };
}
