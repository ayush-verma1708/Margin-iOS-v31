import { ScrollGlide } from '../documents/scroll-glide.js';
import { LiveInk } from './live-ink.js';
import { samples, hitsStroke } from './ink-input.js';
import { boardPath } from './board-path.js';

export function createBoardInput(context) {
  const pointers = new Map();
  const linkPointers = new Set();
  let gesture = null;
  let pan = null;
  let erasePointer = null;

  const boardGlide = new ScrollGlide({
    get scrollLeft() {
      return -context.state.viewport.x;
    },
    set scrollLeft(value) {
      context.state.viewport.x = -value;
      context.scheduleBoardTransform();
    },
    get scrollTop() {
      return -context.state.viewport.y;
    },
    set scrollTop(value) {
      context.state.viewport.y = -value;
      context.scheduleBoardTransform();
    },
  }, () => context.state.id);

  function releasePointers() {
    const ids = [...pointers.keys()];
    pointers.clear();
    gesture = null;
    pan = null;
    linkPointers.clear();
    for (const id of ids) {
      if (context.$('#board').hasPointerCapture(id)) {
        context.$('#board').releasePointerCapture(id);
      }
    }
  }

  function clearBoardGestures() {
    boardGlide.stop();
    context.flushBoardTransform();
    const ids = [...pointers.keys()];
    pointers.clear();
    gesture = null;
    pan = null;
    for (const id of ids) {
      if (context.$('#board').hasPointerCapture(id)) {
        context.$('#board').releasePointerCapture(id);
      }
    }
  }

  function local(event) {
    const bounds = context.$('#board').getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  function eraseBoard(event) {
    const point = context.worldPoint(local(event), context.state.viewport);
    const radius = 9 / context.state.viewport.z;
    const removed = context.strokeIndex
      .around(point, radius + 3)
      .filter(stroke => hitsStroke(point, stroke, Math.max(radius, stroke.width / 2 + 3)));
    if (!removed.length) return;

    context.state.strokes = context.state.strokes.filter(stroke => !removed.includes(stroke));
    for (const stroke of removed) {
      context.strokeIndex.remove(stroke.id);
      context.$(`[data-stroke="${stroke.id}"]`)?.remove();
    }
    context.renderNotePins();
  }

  function pointerDown(event) {
    const board = context.$('#board');
    boardGlide.stop();
    context.flushBoardTransform();
    context.tracePointer('board-down-enter', event, {
      tool: context.tool,
      active: context.boardStroke.active?.pointerId ?? null,
    });

    if (event.target.closest('.zoom,.linkPin,.linkPopover')
      || (event.target.closest('.card') && !(context.tool === 'text' && event.pointerType === 'touch'))
      || (event.button !== 0 && event.pointerType !== 'pen')) {
      context.tracePointer('board-down-rejected', event, { reason: 'control-target-or-button' });
      return;
    }

    if (context.pending) {
      event.preventDefault();
      linkPointers.add(event.pointerId);
      const point = context.worldPoint(local(event), context.state.viewport);
      const nearby = new Set(context.strokeIndex.around(point, 14 / context.state.viewport.z));
      const stroke = [...context.state.strokes]
        .reverse()
        .find(item => nearby.has(item)
          && hitsStroke(point, item, Math.max(item.width / 2, 14 / context.state.viewport.z)));
      if (stroke) {
        context.connect({ id: context.uid(), type: 'ink', stroke: stroke.id });
      } else {
        context.toast('Tap near a handwritten stroke, or select words in a note.');
      }
      return;
    }

    if (context.boardStroke.active && event.pointerType !== 'touch') {
      end({ pointerId: context.boardStroke.active.pointerId, type: 'recover' });
    }
    if (erasePointer !== null && event.pointerType !== 'touch') {
      end({ pointerId: erasePointer, type: 'recover' });
    }
    if (context.boardStroke.active || erasePointer !== null || context.lasso.active) {
      context.tracePointer('board-down-rejected', event, { reason: 'active-pointer' });
      return;
    }

    // Pencil remains available to Scribble; only touch participates in Text-mode gestures.
    if (context.tool === 'text' && event.pointerType !== 'touch') return;

    const point = local(event);
    const shouldDraw = event.pointerType !== 'touch'
      && ['pen', 'marker', 'erase'].includes(context.tool)
      && (!context.$('#penOnly').checked || event.pointerType === 'pen');

    if (shouldDraw) {
      event.preventDefault();
      clearBoardGestures();
      board.setPointerCapture(event.pointerId);

      if (context.tool === 'erase') {
        context.checkpoint();
        erasePointer = event.pointerId;
        eraseBoard(event);
        return;
      }

      const world = context.worldPoint(point, context.state.viewport);
      const stroke = {
        id: context.uid(),
        section: context.ensureNotebook(context.state).active,
        points: [world],
        color: context.$('#color').value,
        width: Number(context.$('#width').value) * (context.tool === 'marker' ? 4 : 1),
        marker: context.tool === 'marker',
        opacity: context.tool === 'marker' ? 0.16 : 1,
      };
      const path = context.document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.dataset.stroke = stroke.id;
      const attributes = {
        d: `M${world.x},${world.y}`,
        fill: 'none',
        stroke: stroke.color,
        'stroke-width': stroke.width,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        opacity: stroke.opacity,
      };
      for (const [name, value] of Object.entries(attributes)) {
        path.setAttribute(name, String(value));
      }
      path.style.pointerEvents = 'stroke';

      const live = new LiveInk(
        board,
        stroke.color,
        stroke.width * context.state.viewport.z,
        stroke.opacity,
      );
      live.add(point);
      context.tracePointer('board-start-accepted', event);
      context.boardStroke.start(event.pointerId, {
        stroke,
        path,
        live,
        tail: `M${world.x},${world.y}`,
      });
      context.$('#boardHint').hidden = true;
      return;
    }

    // Pencil input is drawing-only and must never start a finger pan.
    if (event.pointerType === 'pen') {
      context.tracePointer('board-down-rejected', event, { reason: 'pan-tool' });
      return;
    }
    if (context.tool === 'text' && context.document.activeElement?.closest('#cards textarea')) {
      context.document.activeElement.blur();
    }

    pointers.set(event.pointerId, point);
    board.setPointerCapture(event.pointerId);
    if (pointers.size === 2) {
      pan = null;
      const [first, second] = [...pointers.values()];
      gesture = {
        distance: Math.hypot(first.x - second.x, first.y - second.y) || 1,
        zoom: context.state.viewport.z,
        world: context.worldPoint(
          { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
          context.state.viewport,
        ),
      };
    } else {
      pan = { id: event.pointerId, ...point, time: event.timeStamp, vx: 0, vy: 0 };
    }
  }

  function pointerMove(event) {
    if (linkPointers.has(event.pointerId)) return;
    if ((context.tool === 'text' && event.pointerType !== 'touch')
      || (event.target.closest('textarea,input')
        && !(context.tool === 'text' && event.pointerType === 'touch'))) {
      return;
    }

    const board = context.$('#board');
    if (event.pointerType === 'pen'
      && (event.buttons & 1)
      && !context.boardStroke.active
      && erasePointer === null
      && ['pen', 'marker', 'erase'].includes(context.tool)) {
      board.onpointerdown(event);
    }

    if (context.boardStroke.owns(event.pointerId)) {
      event.preventDefault();
      const active = context.boardStroke.active.data;
      const bounds = board.getBoundingClientRect();
      for (const sample of samples(event)) {
        const point = { x: sample.clientX - bounds.left, y: sample.clientY - bounds.top };
        active.stroke.points.push(context.worldPoint(point, context.state.viewport));
        active.live.add(point);
      }
      return;
    }

    if (erasePointer === event.pointerId) {
      event.preventDefault();
      eraseBoard(event);
      return;
    }
    if (context.boardStroke.active
      || erasePointer !== null
      || context.lasso.active
      || !pointers.has(event.pointerId)) {
      return;
    }

    const point = local(event);
    pointers.set(event.pointerId, point);
    if (gesture && pointers.size === 2) {
      const [first, second] = [...pointers.values()];
      const zoom = Math.min(
        4,
        Math.max(0.2, gesture.zoom * Math.hypot(first.x - second.x, first.y - second.y) / gesture.distance),
      );
      context.state.viewport = {
        z: zoom,
        x: (first.x + second.x) / 2 - gesture.world.x * zoom,
        y: (first.y + second.y) / 2 - gesture.world.y * zoom,
      };
      context.scheduleBoardTransform();
    } else if (pan?.id === event.pointerId) {
      context.state.viewport.x += point.x - pan.x;
      context.state.viewport.y += point.y - pan.y;
      const elapsed = event.timeStamp - pan.time;
      pan = {
        id: event.pointerId,
        ...point,
        time: event.timeStamp,
        vx: elapsed > 0 ? (point.x - pan.x) / elapsed : 0,
        vy: elapsed > 0 ? (point.y - pan.y) / elapsed : 0,
      };
      context.scheduleBoardTransform();
    }
  }

  function end(event) {
    context.tracePointer('board-end-enter', event, {
      active: context.boardStroke.active?.pointerId ?? null,
    });
    const board = context.$('#board');
    if (event.type === 'lostpointercapture' && board.hasPointerCapture(event.pointerId)) return;

    const endedPan = pan?.id === event.pointerId ? pan : null;
    linkPointers.delete(event.pointerId);
    const wasGesturePointer = pointers.delete(event.pointerId);
    if (pointers.size < 2) gesture = null;
    if (pan?.id === event.pointerId || !pointers.size) pan = null;
    if (wasGesturePointer && pointers.size === 1) {
      const [id, point] = [...pointers][0];
      pan = { id, ...point };
    }

    if (context.boardStroke.owns(event.pointerId)) {
      const active = context.boardStroke.finish(event.pointerId);
      if (board.hasPointerCapture(event.pointerId)) board.releasePointerCapture(event.pointerId);
      if (event.type === 'pointerup') {
        active.stroke.points.push(context.worldPoint(local(event), context.state.viewport));
        active.live.add(local(event));
      }

      const owner = context.state;
      owner.strokes.push(active.stroke);
      context.strokeIndex.add(active.stroke);
      context.boardVisibility.order?.set(active.stroke.id, owner.strokes.length - 1);
      active.live.retire(() => {
        if (context.state === owner
          && owner.strokes.includes(active.stroke)
          && context.sectionOf(owner, active.stroke) === context.ensureNotebook(owner).active) {
          if (active.stroke.points.length === 1) {
            active.stroke.points = [
              ...active.stroke.points,
              { ...active.stroke.points[0], x: active.stroke.points[0].x + 0.01 },
            ];
          }
          active.path.setAttribute('d', boardPath(active.stroke));
          context.$(`[data-stroke="${active.stroke.id}"]`)?.remove();
          context.$('#ink').append(active.path);
          context.boardVisibility.add(active.stroke, active.path);
        }
        context.rememberStroke('strokes', active.stroke, owner);
        context.save();
      });
    } else if (erasePointer === event.pointerId) {
      erasePointer = null;
      context.$('#boardHint').hidden = !!(
        context.visibleItems(context.state, 'cards').length
        || context.visibleItems(context.state, 'strokes').length
      );
      context.save();
    } else if (wasGesturePointer) {
      if (event.type === 'pointerup' && endedPan && !pointers.size && event.timeStamp - endedPan.time < 80) {
        boardGlide.start(-endedPan.vx, -endedPan.vy);
      }
      context.flushBoardTransform();
      context.save();
    }

    if (board.hasPointerCapture(event.pointerId)) board.releasePointerCapture(event.pointerId);
  }

  function zoom(factor) {
    if (context.isWriting()) return;
    if (context.tool === 'text' && context.document.activeElement?.closest('#cards textarea')) {
      context.document.activeElement.blur();
    }
    const board = context.$('#board');
    const center = { x: board.clientWidth / 2, y: board.clientHeight / 2 };
    const world = context.worldPoint(center, context.state.viewport);
    const scale = Math.max(0.2, Math.min(4, context.state.viewport.z * factor));
    context.state.viewport = {
      z: scale,
      x: center.x - world.x * scale,
      y: center.y - world.y * scale,
    };
    context.transform();
    context.save();
  }

  function bindEvents() {
    const board = context.$('#board');
    board.onpointerdown = pointerDown;
    board.onpointermove = pointerMove;
    context.window.addEventListener('pointerup', end, true);
    context.window.addEventListener('pointercancel', end, true);
    board.addEventListener('lostpointercapture', end);
    board.oncontextmenu = event => {
      if (!event.target.closest('textarea,input')) event.preventDefault();
    };

    context.$$('[data-tool]').forEach(button => {
      button.onclick = () => {
        if (context.isWriting()) return;
        if (button.dataset.tool === 'text') context.startBoardText();
        else context.chooseBoardTool(button.dataset.tool);
      };
    });

    context.$('#zoomIn').onclick = () => zoom(1.2);
    context.$('#zoomOut').onclick = () => zoom(1 / 1.2);
    context.$('#home').onclick = () => {
      const card = context.visibleItems(context.state, 'cards')[0];
      const point = context.visibleItems(context.state, 'strokes')[0]?.points[0];
      context.state.viewport = {
        x: 30 - (card?.x ?? point?.x ?? 0),
        y: 30 - (card?.y ?? point?.y ?? 0),
        z: 1,
      };
      context.transform();
      context.save();
    };
    board.onwheel = event => {
      if (event.target.closest('textarea') && !event.ctrlKey) return;
      event.preventDefault();
      if (event.ctrlKey) {
        zoom(event.deltaY < 0 ? 1.05 : 1 / 1.05);
      } else {
        context.state.viewport.x -= event.deltaX;
        context.state.viewport.y -= event.deltaY;
        context.transform();
        context.save();
      }
    };
  }

  let installed = false;
  function install() {
    if (installed) return;
    bindEvents();
    installed = true;
  }

  return {
    get pointers() {
      return pointers;
    },
    get linkPointers() {
      return linkPointers;
    },
    get gesture() {
      return gesture;
    },
    get pan() {
      return pan;
    },
    get erasePointer() {
      return erasePointer;
    },
    boardGlide,
    install,
    clearBoardGestures,
    releasePointers,
    end,
    zoom,
  };
}
