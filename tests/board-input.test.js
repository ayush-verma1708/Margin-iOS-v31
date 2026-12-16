import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoardInput } from '../client/features/board/board-input.js';

function createInput({ tool = 'pan', pending = null, state } = {}) {
  const captured = new Set();
  const elements = new Map();
  const board = {
    clientWidth: 500,
    clientHeight: 400,
    onpointerdown: null,
    onpointermove: null,
    addEventListener() {},
    setPointerCapture(id) { captured.add(id); },
    hasPointerCapture(id) { return captured.has(id); },
    releasePointerCapture(id) { captured.delete(id); },
    getBoundingClientRect() { return { left: 0, top: 0 }; },
  };
  const getElement = selector => {
    if (selector === '#board') return board;
    if (!elements.has(selector)) {
      elements.set(selector, { checked: false, value: '#000000', hidden: false });
    }
    return elements.get(selector);
  };
  const context = {
    document: { activeElement: null },
    window: { addEventListener() {} },
    $: getElement,
    $$: () => [],
    state: state || { id: 'case', strokes: [], viewport: { x: 0, y: 0, z: 1 } },
    tool,
    pending,
    lasso: { active: false },
    boardStroke: { active: null, owns: () => false, start() {} },
    strokeIndex: { around: () => [], add() {}, remove() {} },
    boardVisibility: { order: new Map(), add() {} },
    scheduleBoardTransform() {},
    flushBoardTransform() {},
    transform() {},
    worldPoint: point => point,
    ensureNotebook: () => ({ active: 'original' }),
    sectionOf: () => 'original',
    renderNotePins() {},
    rememberStroke() {},
    save() {},
    tracePointer() {},
    toast() {},
    checkpoint() {},
    uid: () => 'anchor-id',
    isWriting: () => false,
    startBoardText() {},
    chooseBoardTool() {},
    visibleItems: (currentState, collection) => currentState[collection],
    connect() {},
  };
  const input = createBoardInput(context);
  input.install();
  return { board, captured, context, input };
}

function pointerEvent(pointerId, pointerType, x = 0, type = 'pointerdown') {
  return {
    pointerId,
    pointerType,
    button: 0,
    buttons: 1,
    clientX: x,
    clientY: 0,
    timeStamp: 0,
    type,
    target: { closest: () => null },
    preventDefault() {},
  };
}

test('a pending ink link consumes pointer movement and links a nearby stroke', () => {
  const stroke = { id: 'ink1', width: 2, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] };
  const connected = [];
  const { board, input, context } = createInput({ tool: 'pen', pending: { id: 'pdf1' } });
  context.state.strokes = [stroke];
  context.strokeIndex.around = () => [stroke];
  context.connect = anchor => connected.push(anchor);

  const event = pointerEvent(9, 'pen', 50);
  event.clientY = 6;
  board.onpointerdown(event);
  assert.equal(connected.length, 1);
  assert.equal(connected[0].stroke, 'ink1');

  context.pending = null;
  board.onpointermove(event);
  assert.ok(input.linkPointers.has(9));
});

test('text mode ignores Pencil input rather than capturing it as ink', () => {
  const { board, input } = createInput({ tool: 'text' });
  const event = pointerEvent(1, 'pen');
  event.preventDefault = () => { throw Error('Text mode prevented the default'); };

  board.onpointerdown(event);
  board.onpointermove(event);
  assert.equal(input.pointers.size, 0);
});

test('two-finger gestures zoom around their midpoint and release captures on cancel', () => {
  const state = { id: 'case', strokes: [], viewport: { x: 0, y: 0, z: 1 } };
  const { board, captured, input } = createInput({ tool: 'text', state });
  const first = pointerEvent(1, 'touch', 0);
  const second = pointerEvent(2, 'touch', 100);

  board.onpointerdown(first);
  board.onpointerdown(second);
  board.onpointermove(pointerEvent(2, 'touch', 200, 'pointermove'));
  assert.equal(state.viewport.z, 2);
  assert.equal(state.viewport.x, 0);

  input.end(pointerEvent(2, 'touch', 200, 'pointercancel'));
  assert.equal(input.pointers.size, 1);
  assert.equal(input.gesture, null);
  input.end(pointerEvent(1, 'touch', 0, 'pointerup'));
  assert.equal(input.pointers.size, 0);
  assert.equal(captured.size, 0);
});
