import test from 'node:test';
import assert from 'node:assert/strict';
import { createHomePresenter } from '../client/screens/home/home-presenter.js';

function fixture(ready = true) {
  const calls = [];
  const library = {
    activeCase: 'recent',
    cases: [
      { id: 'recent', name: 'Zeta', docs: [], lastOpened: 20 },
      { id: 'older', name: 'Alpha', docs: [], lastOpened: 10 },
    ],
  };
  const presenter = createHomePresenter({
    getLibrary: () => library,
    isReady: () => ready,
    openCase: id => calls.push(['open', id]),
    createCase: () => calls.push(['create']),
    renameCase: item => calls.push(['rename', item.id]),
    deleteCase: item => calls.push(['delete', item.id]),
    backup: () => calls.push(['backup']),
    restore: () => calls.push(['restore']),
  });
  return { calls, presenter };
}

test('Home presenter exposes loading state and sorted case view models', () => {
  const { presenter } = fixture(false);
  assert.deepEqual(presenter.getViewModel('', 'recent'), {
    ready: false,
    cases: [],
    lastCase: null,
    countLabel: '',
  });

  const ready = fixture();
  const model = ready.presenter.getViewModel('', 'name');
  assert.equal(model.ready, true);
  assert.deepEqual(model.cases.map(item => item.id), ['older', 'recent']);
  assert.equal(model.lastCase.id, 'recent');
  assert.equal(model.countLabel, '2 cases');
});

test('Home presenter routes view actions to the existing case services', () => {
  const { calls, presenter } = fixture();
  presenter.openCase('recent');
  presenter.createCase();
  presenter.renameCase('older');
  presenter.deleteCase('missing');
  presenter.backup();
  presenter.restore();
  assert.deepEqual(calls, [
    ['open', 'recent'],
    ['create'],
    ['rename', 'older'],
    ['backup'],
    ['restore'],
  ]);
});
