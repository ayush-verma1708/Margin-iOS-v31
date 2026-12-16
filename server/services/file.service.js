import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { HttpError } from '../utils/errors.js';

export function createFileService(root, maxBytes) {
  return {
    async writePdf(request, storageKey = randomUUID()) {
      await mkdir(root, { recursive: true });
      const destination = path.join(root, `${storageKey}.pdf`);
      const temporary = `${destination}.partial`;
      let size = 0;
      let header = Buffer.alloc(0);
      const validator = new Transform({
        transform(chunk, _encoding, callback) {
          size += chunk.length;
          if (size > maxBytes) {
            callback(new HttpError(413, 'PDF exceeds the configured size limit.', 'pdf_too_large'));
            return;
          }
          if (header.length < 1024) header = Buffer.concat([header, chunk.subarray(0, 1024 - header.length)]);
          callback(null, chunk);
        },
        flush(callback) {
          if (!header.includes(Buffer.from('%PDF-'))) {
            callback(new HttpError(400, 'Uploaded file is not a PDF.', 'invalid_pdf'));
            return;
          }
          callback();
        },
      });

      try {
        await pipeline(request, validator, createWriteStream(temporary, { flags: 'wx' }));
        await rename(temporary, destination);
        return { storageKey, size, path: destination };
      } catch (error) {
        await rm(temporary, { force: true });
        throw error;
      }
    },
    pathFor(storageKey) {
      return path.join(root, `${storageKey}.pdf`);
    },
    async remove(storageKey) {
      await rm(this.pathFor(storageKey), { force: true });
    },
  };
}
