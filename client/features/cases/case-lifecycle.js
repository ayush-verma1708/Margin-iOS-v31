import { activeCase, allDocuments, caseMetadata, migrateCases } from './cases.js';
import { withoutCase, withoutDocument } from './case-delete.js';
import { remapReview } from './case-review-model.js';
import { readBackup } from '../documents/backup-reader.js';
import { uid } from '../../shared/model.js';

export function createCaseLifecycle(context) {
  function confirmAction(title, message, label) {
    return new Promise(resolve => {
      context.dialog(
        `<h2>${context.escape(title)}</h2><p>${context.escape(message)}</p><div class="dialogActions"><button id="cancelAction">Cancel</button><button id="confirmAction" class="primary">${context.escape(label)}</button></div>`,
      );
      const modal = context.$('#dialog');
      let accepted = false;
      modal.addEventListener('close', () => resolve(accepted), { once: true });
      context.$('#cancelAction').onclick = () => modal.close();
      context.$('#confirmAction').onclick = () => {
        accepted = true;
        modal.close();
      };
    });
  }

  function requestConfirmation(title, message, label) {
    return context.confirmAction
      ? context.confirmAction(title, message, label)
      : confirmAction(title, message, label);
  }

  function showOperation(title) {
    context.dialog(
      `<h2>${context.escape(title)}</h2><p id="operationStatus" role="status">Preparing…</p><progress id="operationProgress" max="100" value="0"></progress><p>Keep Margin open until this finishes. Your existing cases stay in place until the new data is saved.</p>`,
    );
    context.$('#closeDialog').hidden = true;
    context.$('#dialog').oncancel = event => event.preventDefault();
  }

  function endOperation() {
    context.operationBusy = false;
    context.$('#closeDialog').hidden = false;
    context.$('#dialog').oncancel = null;
    context.$('#dialog').close();
  }

  function libraryAvailable() {
    const unavailable = !context.ready
      || context.operationBusy
      || context.importing
      || context.isWriting()
      || context.erasePointer !== null
      || context.pointers.size
      || context.dualReader?.touching
      || context.pdfAnnotations?.touches.size;
    if (unavailable) context.toast('Finish the current operation first.');
    return !unavailable;
  }

  async function persistReplacement(next, removeIds = []) {
    const transaction = context.db.transaction(['projects', 'documents'], 'readwrite');
    transaction.objectStore('projects').put(caseMetadata(next), 'current');
    for (const id of removeIds) transaction.objectStore('documents').delete(id);
    await context.transactionDone(transaction);
  }

  async function displayLibrary(next) {
    context.incrementalStore?.invalidate();
    context.resetCaseView();
    context.library = next;
    context.state = activeCase(context.library);
    context.workspaceHistory.clear();
    context.savedDocuments.clear();
    for (const document of allDocuments(context.library)) {
      context.savedDocuments.add(document.id);
    }
    context.$('#project').value = context.state.name;
    context.renderDocs();
    context.$('#saved').textContent = '✓ Saved on device';
    if (context.homeUI?.visible) {
      context.homeUI.render();
      return;
    }
    context.renderBoard();
    if (context.state.active) await context.openDoc(context.state.active, context.state.page);
  }

  async function deleteDocument(id) {
    if (!libraryAvailable()) return;
    const owner = context.state;
    const document = owner.docs.find(item => item.id === id);
    if (!document) return;
    if (!await requestConfirmation(
      'Delete PDF?',
      `Delete “${document.name}”, its page/margin annotations and links to this PDF? Shared notes, handwriting and excerpt text will stay. This cannot be undone. Export a backup first if needed.`,
      'Delete PDF',
    )) return;
    if (!libraryAvailable() || context.state !== owner) return;
    context.cancelPendingSave();
    if (!await context.flushSave()) return;
    context.operationBusy = true;
    showOperation('Deleting PDF');
    try {
      const next = {
        ...context.library,
        cases: context.library.cases.map(item => item === owner ? withoutDocument(item, id) : item),
      };
      await persistReplacement(next, [id]);
      await displayLibrary(next);
      context.toast('PDF deleted. Shared notes kept.');
    } catch (error) {
      context.toast(`Could not delete PDF: ${error.message}`);
    } finally {
      endOperation();
      context.save();
    }
  }

  async function deleteCase(target = context.state) {
    if (!libraryAvailable()) return;
    const owner = target;
    if (!await requestConfirmation(
      'Delete case?',
      `Delete “${owner.name}” and all ${owner.docs.length} PDFs, annotations, shared notes and links in it? This cannot be undone. Export a backup first if needed.`,
      'Delete case',
    )) return;
    if (!libraryAvailable() || !context.library.cases.includes(owner)) return;
    context.cancelPendingSave();
    if (!await context.flushSave()) return;
    context.operationBusy = true;
    showOperation('Deleting case');
    try {
      const next = withoutCase(context.library, owner.id);
      await persistReplacement(next, owner.docs.map(document => document.id));
      await displayLibrary(next);
      context.toast('Case deleted.');
    } catch (error) {
      context.toast(`Could not delete case: ${error.message}`);
    } finally {
      endOperation();
      context.save();
    }
  }

  async function restoreBackup(event) {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    let committed = false;
    let started = false;
    const staged = [];
    try {
      if (!libraryAvailable()) return;
      if (!await requestConfirmation(
        'Restore all cases?',
        `Replace all current cases with “${file.name}”? Export your current cases first if you want to keep them.`,
        'Restore backup',
      )) return;
      if (!libraryAvailable()) return;
      context.cancelPendingSave();
      if (!await context.flushSave()) return;
      context.operationBusy = true;
      started = true;
      showOperation('Restoring backup');
      const ids = new Map();
      let count = 0;
      const parsed = await readBackup(file, {
        onProgress: progress => {
          context.$('#operationProgress').value = Math.min(95, Math.round(progress * 95));
          context.$('#operationStatus').textContent =
            `Reading backup: ${Math.round(progress * 100)}% · ${count} PDFs saved`;
        },
        onDocument: async document => {
          if (typeof document.id !== 'string' || ids.has(document.id)
            || !(document.data instanceof Blob) || !document.data.size) {
            throw Error('Invalid or duplicate PDF record');
          }
          const header = await document.data.slice(0, 1024).text();
          if (!header.includes('%PDF-')) throw Error('A document in this backup is not a PDF');
          const id = uid();
          ids.set(document.id, id);
          staged.push(id);
          let transaction = context.db.transaction('documents', 'readwrite');
          transaction.objectStore('documents').put(document.data, id);
          await context.transactionDone(transaction);
          document.data = await context.request(
            context.db.transaction('documents').objectStore('documents').get(id),
          );
          count++;
          return document;
        },
      });
      const next = migrateCases(parsed);
      for (const item of next.cases) {
        remapReview(item.review, ids);
        for (const document of item.docs) document.id = ids.get(document.id);
        item.active = ids.get(item.active) || null;
        for (const anchor of [...item.anchors, ...item.marks, ...item.pdfAnnotations]) {
          if (anchor.doc && ids.has(anchor.doc)) anchor.doc = ids.get(anchor.doc);
        }
      }
      context.$('#operationStatus').textContent = 'Saving restored cases…';
      context.$('#operationProgress').value = 98;
      await persistReplacement(next, allDocuments(context.library).map(document => document.id));
      committed = true;
      await displayLibrary(next);
      context.$('#operationProgress').value = 100;
      context.toast(`Restored ${next.cases.length} cases and ${count} PDFs.`);
    } catch (error) {
      if (!committed && staged.length) {
        try {
          const transaction = context.db.transaction('documents', 'readwrite');
          for (const id of staged) transaction.objectStore('documents').delete(id);
          await context.transactionDone(transaction);
        } catch {
          context.toast('Restore failed and temporary PDF cleanup could not be completed.');
        }
      }
      context.toast(error.name === 'QuotaExceededError'
        ? 'Not enough device storage to restore safely. Current cases were kept.'
        : `Restore failed: ${error.message}`);
    } finally {
      input.value = '';
      if (started) {
        endOperation();
        context.save();
      }
    }
  }

  return {
    confirmAction,
    showOperation,
    endOperation,
    libraryAvailable,
    persistReplacement,
    displayLibrary,
    deleteDocument,
    deleteCase,
    restoreBackup,
  };
}
