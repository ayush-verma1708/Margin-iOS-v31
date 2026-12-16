export function createDocumentWorkflow(context) {
  let opening = 0;

  async function importFiles(files) {
    if (!context.ready || context.importing) {
      context.toast('Please wait for the current import to finish.');
      return;
    }

    const owner = context.state;
    context.importing++;
    try {
      for (const [index, source] of files.entries()) {
        let loaded;
        let file = source;
        try {
          file = await context.prepareDocument(source);
          context.toast(`Importing ${file.name} into ${owner.name}`);
          loaded = await context.loadFile(context.pdfjs, file);
          const document = { id: context.uid(), name: file.name, data: file, pages: loaded.numPages };
          const transaction = context.db.transaction('documents', 'readwrite');
          transaction.objectStore('documents').put(file, document.id);
          await context.transactionDone(transaction);
          context.savedDocuments.add(document.id);
          owner.docs.push(document);
          context.save();
          context.renderDocs();
          if (index === files.length - 1
            && owner === context.state
            && !context.isWriting()
            && context.erasePointer === null) {
            const prepared = loaded;
            loaded = null;
            await openDoc(document.id, 1, prepared);
          }
        } catch (error) {
          context.toast(error.name === 'QuotaExceededError'
            ? `Not enough device storage for ${file.name}`
            : `Could not import ${file.name}: ${error.message}`);
        } finally {
          await loaded?.destroy();
        }
      }
    } finally {
      context.importing--;
      context.$('#files').value = '';
    }
  }

  async function openDoc(id, page = 1, prepared = null) {
    if (!context.ready || context.isWriting() || context.erasePointer !== null) return;
    const owner = context.state;
    const document = owner.docs.find(item => item.id === id);
    if (!document) return;
    const currentPdf = context.pdf;
    const reader = context.pdfReader;

    if (currentPdf
      && owner.active === id
      && reader.docId === id
      && reader.pages.size === currentPdf.numPages) {
      await reader.go(page);
      return;
    }

    const request = ++opening;
    context.selection = null;
    context.$('#selectionBar').hidden = true;
    try {
      const next = prepared || await context.loadFile(context.pdfjs, document.data);
      if (request !== opening || owner !== context.state) {
        next.destroy();
        return;
      }

      const old = context.pdf;
      reader.reset();
      context.pdf = next;
      owner.active = id;
      owner.page = Math.max(1, Math.min(page, next.numPages));
      context.$('#empty').style.display = 'none';
      context.$('#pdfStack').hidden = false;
      context.$('#docName').textContent = document.name;
      context.$('#total').textContent = `/ ${next.numPages}`;
      context.$('#pageNumber').max = next.numPages;
      context.renderDocs();
      await reader.mount(next, id, owner.page);
      old?.destroy();
      if (request === opening && owner === context.state) context.save();
    } catch (error) {
      if (request === opening && owner === context.state) {
        context.toast(`Unable to open PDF: ${error.message}`);
      }
    }
  }

  async function goPage(value) {
    if (context.pdf) await context.pdfReader.go(value);
  }

  return {
    importFiles,
    openDoc,
    goPage,
    invalidatePendingOpen() {
      opening++;
    },
  };
}
