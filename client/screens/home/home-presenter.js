import { orderedCases } from './home-model.js';

export function createHomePresenter(actions) {
  function caseById(id) {
    return actions.getLibrary().cases.find(item => item.id === id);
  }

  return {
    getViewModel(query, sort) {
      if (!actions.isReady()) {
        return { ready: false, cases: [], lastCase: null, countLabel: '' };
      }

      const library = actions.getLibrary();
      const cases = orderedCases(library.cases, query, sort);
      const lastCase = library.cases.find(item => item.id === library.activeCase) || null;
      return {
        ready: true,
        cases: cases.map(item => ({
          ...item,
          openedLabel: item.lastOpened
            ? `Opened ${new Date(item.lastOpened).toLocaleDateString()}`
            : 'Ready for your research',
        })),
        lastCase,
        countLabel: `${cases.length} case${cases.length === 1 ? '' : 's'}`,
      };
    },
    openCase(id) {
      actions.openCase(id);
    },
    createCase() {
      actions.createCase();
    },
    renameCase(id) {
      const item = caseById(id);
      if (item) actions.renameCase(item);
    },
    deleteCase(id) {
      const item = caseById(id);
      if (item) actions.deleteCase(item);
    },
    backup() {
      actions.backup();
    },
    restore() {
      actions.restore();
    },
  };
}
