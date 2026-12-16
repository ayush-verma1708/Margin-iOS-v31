import { useState } from 'react';

export function HomeView({ presenter }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('recent');
  const model = presenter.getViewModel(query, sort);

  return (
    <section id="homeScreen" aria-label="Case library">
      <div className="homeTop">
        <div className="homeBrand">▥ margin</div>
        <div>
          <button id="homeBackup" onClick={() => presenter.backup()}>↓ Backup</button>
          <button id="homeRestore" onClick={() => presenter.restore()}>↑ Restore</button>
        </div>
      </div>
      <div className="homeIntro">
        <div>
          <span className="homeEyebrow">YOUR CASE LIBRARY</span>
          <h1>A place for every case.</h1>
          <p>Your documents, notes and connected thinking. Together.</p>
        </div>
        <button className="primary" id="homeNew" onClick={() => presenter.createCase()}>
          ＋ New case
        </button>
      </div>
      {!model.ready ? (
        <p className="homeNoResults" role="status">Opening your cases…</p>
      ) : (
        <>
          {model.lastCase && (
            <div id="homeContinue">
              <button
                className="continueCase"
                data-open={model.lastCase.id}
                onClick={() => presenter.openCase(model.lastCase.id)}
              >
                <span>
                  CONTINUE LAST CASE
                  <strong>{model.lastCase.name}</strong>
                  <small>{model.lastCase.docs.length} PDFs · Resume your workspace</small>
                </span>
                <span aria-hidden="true">↗</span>
              </button>
            </div>
          )}
          <div className="homeFilters">
            <label>
              <span className="srOnly">Search cases</span>
              <input
                id="homeSearch"
                type="search"
                placeholder="Search your cases…"
                value={query}
                onChange={event => setQuery(event.target.value)}
              />
            </label>
            <select
              id="homeSort"
              aria-label="Sort cases"
              value={sort}
              onChange={event => setSort(event.target.value)}
            >
              <option value="recent">Recently opened</option>
              <option value="name">Name A–Z</option>
            </select>
            <span id="homeCount">{model.countLabel}</span>
          </div>
          <div id="homeCases">
            {model.cases.length ? model.cases.map(item => (
              <article className="homeCase" key={item.id}>
                <button
                  className="caseOpen"
                  data-open={item.id}
                  onClick={() => presenter.openCase(item.id)}
                >
                  <span className="folderIcon">▱</span>
                  <h2>{item.name}</h2>
                  <p>{item.docs.length} PDF{item.docs.length === 1 ? '' : 's'} · Shared notepad</p>
                  <small>{item.openedLabel}</small>
                </button>
                <div className="caseActions">
                  <button data-rename={item.id} onClick={() => presenter.renameCase(item.id)}>
                    Rename
                  </button>
                  <button data-delete={item.id} onClick={() => presenter.deleteCase(item.id)}>
                    Delete
                  </button>
                </div>
              </article>
            )) : (
              <p className="homeNoResults">No cases match your search.</p>
            )}
          </div>
        </>
      )}
      <p className="homeFoot">Stored on this device · Back up your cases regularly.</p>
    </section>
  );
}
