import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocumentWorkflow } from '../client/features/documents/document-workflow.js';

function createWorkflow(overrides = {}) {
  const calls = [];
  const elements = new Map();
  const context = {
    ready: true,
    state: { id: 'a', name: 'A', docs: [] },
    pdf: null,
    selection: null,
    importing: 0,
    erasePointer: null,
    db: { transaction: () => ({ objectStore: () => ({ put() {} }) }) },
    transactionDone: async () => {},
    savedDocuments: new Set(),
    isWriting: () => false,
    toast: message => calls.push(message),
    save: () => calls.push('save'),
    renderDocs: () => calls.push('render'),
    prepareDocument: async file => file,
    loadFile: async () => ({ numPages: 1, destroy() {} }),
    pdfjs: {},
    uid: () => 'document-id',
    pdfReader: {
      docId: null,
      pages: new Map(),
      reset() {},
      mount() { calls.push('mount'); },
      async go() {},
    },
    $: selector => {
      if (!elements.has(selector)) {
        elements.set(selector, { hidden: false, value: '', style: {}, textContent: '', max: 0 });
      }
      return elements.get(selector);
    },
  };
  Object.assign(context, overrides);
  return { context, calls, workflow: createDocumentWorkflow(context) };
}

test('a delayed import remains owned by its original case after switching', async () => {
  let resolve;
  const wait = new Promise(done => { resolve = done; });
  const first = { id: 'a', name: 'A', docs: [] };
  const second = { id: 'b', name: 'B', docs: [] };
  const { context, workflow } = createWorkflow({
    state: first,
    loadFile: async () => {
      await wait;
      return { numPages: 1, destroy() {} };
    },
  });
  const task = workflow.importFiles([{ name: 'evidence.pdf' }]);
  context.state = second;
  resolve();
  await task;
  assert.equal(first.docs.length, 1);
  assert.equal(second.docs.length, 0);
  assert.equal(second.active, undefined);
  assert.equal(context.importing, 0);
});

test('a stale PDF load is destroyed instead of mounting into a newly selected case', async () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  let destroyed = 0;
  let mounted = 0;
  const first = { id: 'a', docs: [{ id: 'document-id', data: 'data' }] };
  const second = { id: 'b', docs: [] };
  const { context, workflow } = createWorkflow({
    state: first,
    loadFile: () => promise,
    pdfReader: {
      docId: null,
      pages: new Map(),
      reset() {},
      mount() { mounted++; },
      async go() {},
    },
  });
  const task = workflow.openDoc('document-id');
  context.state = second;
  resolve({ numPages: 1, destroy() { destroyed++; } });
  await task;
  assert.equal(destroyed, 1);
  assert.equal(mounted, 0);
  assert.equal(second.active, undefined);
});

test('opening a document mounts it and updates the active page', async () => {
  const document = { id: 'document-id', name: 'evidence.pdf', data: 'data' };
  const state = { id: 'case', docs: [document], active: null, page: 1 };
  const pdf = { numPages: 4, destroy() {} };
  let mounted;
  const { context, workflow } = createWorkflow({
    state,
    loadFile: async () => pdf,
    pdfReader: {
      docId: null,
      pages: new Map(),
      reset() {},
      mount: async (...args) => { mounted = args; },
      async go() {},
    },
  });

  await workflow.openDoc(document.id, 9);

  assert.equal(context.pdf, pdf);
  assert.equal(state.active, document.id);
  assert.equal(state.page, 4);
  assert.deepEqual(mounted, [pdf, document.id, 4]);
  assert.ok(context.$('#pdfStack').hidden === false);
});
