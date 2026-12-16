import { undoState } from '../features/board/undo-state.js';

export function createWorkspaceHistory({
  getState,
  isWriting,
  ensureNotebook,
  switchNotebookSection,
  renderBoard,
  drawMarks,
  getPdfAnnotations,
  getDualReader,
  save,
}) {
  let history = [];
  let future = [];
  const caseHistories = new Map();

  function snapshot() {
    return { type: 'snapshot', section: getState().notebook?.active, value: undoState(getState()) };
  }

  function remember(entry) {
    entry.section ??= ensureNotebook(getState()).active;
    history.push(entry);
    if (history.length > 60) history.shift();
    future = [];
  }

  function checkpoint() {
    remember(snapshot());
  }

  function rememberStroke(collection, item, owner = getState()) {
    if (owner === getState()) {
      remember({ type: 'remove', collection, item, section: item.section });
      return;
    }

    const saved = caseHistories.get(owner.id);
    if (saved) {
      saved.history.push({ type: 'remove', collection, item, section: item.section });
      saved.future.length = 0;
    }
  }

  function travel(from, to) {
    if (isWriting() || !from.length) return;
    const entry = from.pop();
    if (entry.section) switchNotebookSection(entry.section);
    if (entry.type === 'snapshot') {
      to.push(snapshot());
      Object.assign(getState(), undoState(entry.value));
    } else if (typeof entry === 'string') {
      to.push(snapshot());
      Object.assign(getState(), JSON.parse(entry));
    } else {
      const state = getState();
      const items = state[entry.collection] ??= [];
      if (entry.type === 'remove') {
        const at = items.findIndex(item => item.id === entry.item.id);
        const removed = at >= 0 ? items.splice(at, 1)[0] : entry.item;
        to.push({ ...entry, item: removed, type: 'add' });
      } else {
        items.push(entry.item);
        to.push({ ...entry, type: 'remove' });
      }
    }
    renderBoard();
    drawMarks();
    getPdfAnnotations()?.redraw();
    getDualReader()?.annotations.redraw();
    save();
  }

  return {
    checkpoint,
    rememberStroke,
    undo() {
      travel(history, future);
    },
    redo() {
      travel(future, history);
    },
    storeCase(id) {
      caseHistories.set(id, { history, future });
    },
    activateCase(id) {
      const saved = caseHistories.get(id) || { history: [], future: [] };
      history = saved.history;
      future = saved.future;
    },
    clear() {
      caseHistories.clear();
      history = [];
      future = [];
    },
  };
}
