import { createReadStream } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { asyncHandler, HttpError } from '../utils/errors.js';
import { requireUuid } from '../utils/validation.js';
import { documentView } from '../views/document.view.js';

export function createDocumentController(documentModel, fileService) {
  return {
    list: asyncHandler(async (req, res) => {
      const items = await documentModel.listForCase(
        req.user.id,
        requireUuid(req.params.caseId, 'caseId'),
      );
      res.json({ documents: items.map(documentView) });
    }),
    upload: asyncHandler(async (req, res) => {
      const caseId = requireUuid(req.params.caseId, 'caseId');
      const id = requireUuid(req.params.documentId, 'documentId');
      let name = '';
      try {
        name = typeof req.get('x-file-name') === 'string'
          ? decodeURIComponent(req.get('x-file-name')).trim().slice(0, 255)
          : '';
      } catch {
        throw new HttpError(400, 'PDF filename encoding is invalid.', 'invalid_file_name');
      }
      if (!name || !name.toLowerCase().endsWith('.pdf')) {
        throw new HttpError(400, 'Provide a PDF filename in X-File-Name.', 'invalid_file_name');
      }
      const storageKey = randomUUID();
      const file = await fileService.writePdf(req, storageKey);
      let item;
      try {
        item = await documentModel.save({
          id,
          caseId,
          ownerId: req.user.id,
          name,
          size: file.size,
          storageKey,
        });
      } catch (error) {
        await fileService.remove(storageKey);
        throw error;
      }
      if (!item) {
        await fileService.remove(storageKey);
        throw new HttpError(404, 'Case not found.', 'case_not_found');
      }
      if (item.previous_storage_key && item.previous_storage_key !== storageKey) {
        await fileService.remove(item.previous_storage_key);
      }
      res.status(201).json({ document: documentView(item) });
    }),
    download: asyncHandler(async (req, res) => {
      const item = await documentModel.findForUser(
        req.user.id,
        requireUuid(req.params.caseId, 'caseId'),
        requireUuid(req.params.documentId, 'documentId'),
      );
      if (!item) throw new HttpError(404, 'Document not found.', 'document_not_found');
      res.type('application/pdf');
      res.set('Content-Length', String(item.byte_size));
      res.set('Content-Disposition', `attachment; filename="${encodeURIComponent(item.original_name)}"`);
      await pipeline(createReadStream(fileService.pathFor(item.storage_key)), res);
    }),
    remove: asyncHandler(async (req, res) => {
      const item = await documentModel.remove(
        req.user.id,
        requireUuid(req.params.caseId, 'caseId'),
        requireUuid(req.params.documentId, 'documentId'),
      );
      if (!item) throw new HttpError(404, 'Document not found.', 'document_not_found');
      await fileService.remove(item.storage_key);
      res.status(204).end();
    }),
  };
}
