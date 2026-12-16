import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { HomeView } from './home-view.jsx';
import { createHomePresenter } from './home-presenter.js';

export function installHome(actions) {
  const host = document.createElement('div');
  host.id = 'homeRoot';
  document.body.append(host);

  const root = createRoot(host);
  const presenter = createHomePresenter(actions);

  function render() {
    root.render(createElement(HomeView, { presenter }));
  }

  return {
    render,
    show() {
      render();
      document.body.classList.add('atHome');
    },
    hide() {
      document.body.classList.remove('atHome');
    },
    get visible() {
      return document.body.classList.contains('atHome');
    },
  };
}
