import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspaceHistory } from '../client/core/workspace-history.js';

function createHistory(getState) {
  return createWorkspaceHistory({
    getState,
    isWriting: () => false,
    ensureNotebook: () => ({ active: 'section' }),
    switchNotebookSection() {},
    renderBoard() {},
    drawMarks() {},
    getPdfAnnotations: () => null,
    getDualReader: () => null,
    save() {},
  });
}

test('history keeps delayed stroke edits with their original case', () => {
  const first = {
    id: 'first',
    strokes: [],
    cards: [],
    anchors: [],
    links: [],
    marks: [],
    pdfAnnotations: [],
  };
  const second = { ...first, id: 'second', strokes: [] };
  let state = first;
  const history = createHistory(() => state);
  history.storeCase(first.id);
  history.activateCase(second.id);
  state = second;
  first.strokes.push({ id: 'late-stroke', points: [{ x: 1, y: 1 }] });
  history.rememberStroke('strokes', first.strokes[0], first);

  history.activateCase(first.id);
  state = first;
  history.undo();
  assert.deepEqual(first.strokes, []);
});

test('undo and redo preserve geometry snapshots and stroke operations', () => {
  const stroke = { id: 'ink', width: 2, points: [{ x: 1, y: 2 }] };
  const state = {
    id: 'case',
    strokes: [stroke],
    cards: [],
    anchors: [],
    links: [],
    marks: [],
    pdfAnnotations: [],
  };
  const history = createHistory(() => state);

  history.rememberStroke('strokes', stroke);
  history.checkpoint();
  stroke.points = [{ x: 100, y: 200 }];

  history.undo();
  history.undo();
  assert.deepEqual(state.strokes, []);
  history.redo();
  assert.deepEqual(state.strokes[0].points, [{ x: 1, y: 2 }]);
  history.redo();
  assert.deepEqual(state.strokes[0].points, [{ x: 100, y: 200 }]);
});
