export function createTextLinkHandler(context, card, textarea) {
  return () => {
    if (!context.pending) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    if (start === end) {
      context.toast('Select the words in this note first, then tap Link selected text.');
      return;
    }
    context.connect({
      id: context.uid(),
      type: 'text',
      object: card.id,
      start,
      end,
      text: textarea.value.slice(start, end),
    });
  };
}

export function createBoardRenderer(context) {
  const noteResizeObserver = new ResizeObserver(renderNotePins);

  function makePin(anchor) {
    const pin = document.createElement('button');
    pin.className = 'linkPin';
    pin.textContent = '⌁';
    pin.dataset.anchor = anchor.id;
    pin.title = 'Open linked reference';
    pin.setAttribute(
      'aria-label',
      anchor.type === 'text'
        ? `Linked note text: ${anchor.text}`
        : anchor.type === 'ink'
          ? 'Linked handwriting'
          : 'Linked note',
    );
    pin.onpointerdown = event => event.stopPropagation();
    pin.onclick = event => {
      event.stopPropagation();
      context.openAnchorLinks(anchor.id, pin);
    };
    return pin;
  }

  function textAnchorPosition(textarea, offset) {
    const mirror = document.createElement('div');
    const style = getComputedStyle(textarea);
    const copiedProperties = [
      'fontFamily',
      'fontSize',
      'fontWeight',
      'lineHeight',
      'letterSpacing',
      'paddingTop',
      'paddingRight',
      'paddingBottom',
      'paddingLeft',
      'borderTopWidth',
      'borderRightWidth',
      'borderBottomWidth',
      'borderLeftWidth',
      'boxSizing',
      'wordSpacing',
      'tabSize',
    ];

    for (const property of copiedProperties) {
      mirror.style[property] = style[property];
    }

    Object.assign(mirror.style, {
      position: 'fixed',
      left: '-10000px',
      top: '0',
      width: `${textarea.clientWidth}px`,
      whiteSpace: 'pre-wrap',
      overflowWrap: 'break-word',
      visibility: 'hidden',
    });

    mirror.textContent = textarea.value.slice(0, offset);
    const end = document.createElement('span');
    end.textContent = '\u200b';
    mirror.append(end);
    document.body.append(mirror);

    const position = {
      x: end.offsetLeft - textarea.scrollLeft,
      y: end.offsetTop - textarea.scrollTop,
    };
    mirror.remove();
    return position;
  }

  function renderNotePins() {
    const state = context.state;
    const connected = new Set(state.links.flatMap(link => [link.a, link.b]));
    const strokes = new Map(
      context.visibleItems(state, 'strokes').map(stroke => [stroke.id, stroke]),
    );
    const linkedInk = new Set(
      state.anchors
        .filter(anchor => anchor.type === 'ink' && !anchor.orphaned && connected.has(anchor.id))
        .map(anchor => anchor.stroke),
    );

    context.boardVisibility.linked = linkedInk;
    context.$$('[data-stroke]').forEach(element => {
      element.classList.toggle('linkedInk', linkedInk.has(element.dataset.stroke));
    });

    context.$$('.notePins').forEach(element => element.remove());
    context.$('#inkPins').replaceChildren();

    for (const anchor of state.anchors) {
      if (anchor.orphaned || !connected.has(anchor.id)) continue;

      if (anchor.type === 'ink') {
        const stroke = strokes.get(anchor.stroke);
        const point = stroke?.points[0];
        if (!point) continue;

        const pin = makePin(anchor);
        pin.style.left = `${point.x + 10}px`;
        pin.style.top = `${point.y - 28}px`;
        context.$('#inkPins').append(pin);
        continue;
      }

      if (!anchor.object) continue;
      const card = context.$(`[data-card="${anchor.object}"]`);
      if (!card) continue;

      let overlay = card.querySelector('.notePins');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.className = 'notePins';
        card.append(overlay);
      }

      const pin = makePin(anchor);
      const textarea = card.querySelector('textarea');
      let x = card.clientWidth - 68;
      let y = 7;

      if (anchor.type === 'text' && textarea) {
        const position = textAnchorPosition(textarea, anchor.end);
        x = Math.min(textarea.clientWidth - 30, Math.max(0, position.x + 4));
        y = textarea.offsetTop + position.y;
        if (y < textarea.offsetTop || y > textarea.offsetTop + textarea.clientHeight - 24) {
          continue;
        }
      }

      pin.style.left = `${x}px`;
      pin.style.top = `${y}px`;
      overlay.append(pin);
    }
  }

  function cardMarkup(card) {
    const state = context.state;
    const source = state.anchors.find(anchor => anchor.id === card.source);
    const sourceDocument = state.docs.find(document => document.id === source?.doc);
    const sourceIsLinked = source
      && context.linkedDestinations(source.id).some(id =>
        state.anchors.some(anchor => anchor.id === id && anchor.object === card.id));
    const title = card.type === 'excerpt'
      ? '↗ EXCERPT'
      : card.handwritingText
        ? '✎ → TEXT'
        : '✎ RESEARCH NOTE';
    const content = card.type === 'excerpt'
      ? `<div class="quote">${context.escape(card.text)}</div>${sourceIsLinked
        ? `<button class="source" data-source="${source.id}">↗ ${context.escape(sourceDocument?.name || 'Missing source')} · p. ${source.page || '?'}</button>`
        : ''}`
      : `<textarea style="${card.handwritingText ? `min-height:${Number(card.textHeight) || 220}px` : ''}" placeholder="${card.handwritingText ? 'Write here with Apple Pencil…' : 'Start a thought…'}" aria-label="Research note">${context.escape(card.text)}</textarea>${context.pending ? '<button class="confirmTextLink">Link selected text</button>' : ''}`;

    return `<article class="card ${card.type} ${card.handwritingText ? 'boardTextNote' : ''} ${card.id === context.selected ? 'selected' : ''}" data-card="${card.id}" style="left:${card.x}px;top:${card.y}px;${card.handwritingText ? `width:${Number(card.textWidth) || 280}px` : ''}"><div class="cardTop"><span>${title}</span><div><button data-delete="${card.id}" title="Delete note">×</button></div></div>${content}</article>`;
  }

  function bindCardEvents() {
    context.$$('[data-source]').forEach(button => {
      button.onclick = () => context.navigate(button.dataset.source);
    });

    context.$$('[data-delete]').forEach(button => {
      button.onclick = event => {
        event.stopPropagation();
        context.checkpoint();
        context.state.cards = context.state.cards.filter(card => card.id !== button.dataset.delete);
        for (const anchor of context.state.anchors) {
          if (anchor.object === button.dataset.delete) anchor.orphaned = true;
        }
        renderBoard();
        context.save();
      };
    });

    context.$$('.card').forEach(element => {
      const owner = context.state;
      const card = owner.cards.find(item => item.id === element.dataset.card);
      const textarea = element.querySelector('textarea');

      if (textarea) {
        textarea.onfocus = () => {
          context.selected = card.id;
          context.checkpoint();
        };
        textarea.onscroll = renderNotePins;
        noteResizeObserver.observe(textarea);
        textarea.oninput = () => {
          if (context.tool !== 'text'
            || owner !== context.state
            || !context.updateBoardText(owner, card, textarea.value, context.remapRange)) {
            return;
          }
          renderNotePins();
          context.save();
        };

        const confirmLink = element.querySelector('.confirmTextLink');
        if (confirmLink) {
          confirmLink.onpointerdown = event => event.preventDefault();
          confirmLink.onclick = createTextLinkHandler(context, card, textarea);
        }
      }

      element.querySelector('.cardTop').onpointerdown = event => {
        if (event.target.closest('button')) return;
        event.stopPropagation();
        if (context.pending) {
          context.connect({ id: context.uid(), type: 'object', object: card.id });
          return;
        }

        context.checkpoint();
        context.selected = card.id;
        let x = event.clientX;
        let y = event.clientY;
        const handle = event.currentTarget;
        handle.setPointerCapture(event.pointerId);
        handle.onpointermove = moveEvent => {
          card.x += (moveEvent.clientX - x) / context.state.viewport.z;
          card.y += (moveEvent.clientY - y) / context.state.viewport.z;
          x = moveEvent.clientX;
          y = moveEvent.clientY;
          element.style.left = `${card.x}px`;
          element.style.top = `${card.y}px`;
        };
        handle.onpointerup = () => {
          handle.onpointermove = null;
          context.save();
        };
      };
    });
  }

  function renderBoard() {
    const state = context.state;
    const cards = context.visibleItems(state, 'cards');
    const strokes = context.visibleItems(state, 'strokes');

    context.renderNotebook();
    context.strokeIndex.reset(strokes);
    context.boardVisibility.order = new Map(state.strokes.map((stroke, index) => [stroke.id, index]));
    context.lasso.clear();
    noteResizeObserver.disconnect();
    context.transform();
    context.$('#boardHint').hidden = cards.length > 0 || strokes.length > 0;
    context.$('#ink').replaceChildren();
    context.boardVisibility.reset();
    context.$('#cards').innerHTML = cards.map(cardMarkup).join('');
    context.syncBoardTextMode();
    renderNotePins();
    context.drawMarks();
    bindCardEvents();
  }

  return { renderBoard, renderNotePins, noteResizeObserver };
}
