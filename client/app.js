import { installDualReader } from "./features/documents/dual-reader.js";
import { ensureNotebook, visibleItems, sectionOf, addSection, activateSection, penSizes } from "./features/cases/notebook.js";
import { installCaseReview } from "./features/cases/case-review.js";
import { createCaseLifecycle } from "./features/cases/case-lifecycle.js";
import { createDocumentWorkflow } from "./features/documents/document-workflow.js";
import { createBoardRenderer } from "./features/board/board-renderer.js";
import { createBoardInput } from "./features/board/board-input.js";
import { prepareDocument } from "./features/documents/word-import.js";
import { installDivider, installPdfScrollbar } from "./shared/panel-controls.js";
import { createWorkspaceHistory } from "./core/workspace-history.js";
import { createScreenRouter } from "./router.js";
import { IncrementalStore, expandStored } from "./features/documents/incremental-store.js";
import { StrokeIndex } from "./features/board/stroke-index.js";
import { installRangeDrag } from "./shared/range-drag.js";
import { BoardVisibility } from "./features/board/board-visibility.js";
import { boardPath } from "./features/board/board-path.js";
import { exportOnIOS } from "./shared/ios-backup.js";
import { installLasso } from "./features/board/board-lasso.js";
import { boardTextNote, updateBoardText } from "./features/board/board-text.js";
import { loadFile, backupBlob } from "./features/documents/pdf-files.js";
import { newCase, migrateCases, activeCase, hydrateCases } from "./features/cases/cases.js?v=large-pdfs-17";
import { initWorkspaceUI } from "./shared/workspace-ui.js?v=large-pdfs-17";
import { installStylusTouchGuard } from "./shared/stylus-touch-guard.js";
import { installTrace, tracePointer, trace } from "./shared/pen-trace.js";
import { pdfjs } from "./features/documents/pdf-engine.js";
import { ContinuousReader } from "./features/documents/pdf-reader.js?v=large-pdfs-17";
import { StrokeSession } from "./features/board/ink-input.js";
import { PdfAnnotations } from "./features/documents/pdf-annotations.js?v=large-pdfs-17";
import { uid, worldPoint, normalizeRect, remapRange, fresh, validate } from "./shared/model.js?v=large-pdfs-17";
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
let library = migrateCases(), ready = false, importing = 0, operationBusy = false;
let dualReader, selectionReader, reviewUI, incrementalStore, homeUI, homeBusy = false, saveIdle = null;
let db, state = activeCase(library), pdf = null, selection = null, tool = "pan", pending = null, selected = null, saveTimer, searchId = 0, back = [];
function toast(t) {
  $("#toast").textContent = t;
  $("#toast").style.display = "block";
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $("#toast").style.display = "none", 3200);
}
const boardStroke = new StrokeSession();
let pdfAnnotations, boardInput;
const savedDocuments =  new Set();
const request = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
let boardRenderer;
const renderBoard = (...args) => boardRenderer.renderBoard(...args);
const renderNotePins = (...args) => boardRenderer.renderNotePins(...args);
const workspaceHistory = createWorkspaceHistory({
  getState: () => state,
  isWriting,
  ensureNotebook,
  switchNotebookSection,
  renderBoard,
  drawMarks,
  getPdfAnnotations: () => pdfAnnotations,
  getDualReader: () => dualReader,
  save
});
const { checkpoint, rememberStroke } = workspaceHistory;
const documentWorkflow = createDocumentWorkflow({
  $,
  get ready() {
    return ready;
  },
  get state() {
    return state;
  },
  get pdf() {
    return pdf;
  },
  set pdf(value) {
    pdf = value;
  },
  get pdfReader() {
    return pdfReader;
  },
  get selection() {
    return selection;
  },
  set selection(value) {
    selection = value;
  },
  get importing() {
    return importing;
  },
  set importing(value) {
    importing = value;
  },
  get erasePointer() {
    return boardInput.erasePointer;
  },
  get db() {
    return db;
  },
  prepareDocument,
  loadFile,
  pdfjs,
  uid,
  transactionDone,
  savedDocuments,
  isWriting,
  toast,
  save,
  renderDocs
});
const { importFiles, openDoc, goPage } = documentWorkflow;
const caseLifecycle = createCaseLifecycle({
  $,
  escape,
  dialog,
  toast,
  isWriting,
  get state() {
    return state;
  },
  set state(value) {
    state = value;
  },
  get library() {
    return library;
  },
  set library(value) {
    library = value;
  },
  get ready() {
    return ready;
  },
  get operationBusy() {
    return operationBusy;
  },
  set operationBusy(value) {
    operationBusy = value;
  },
  get importing() {
    return importing;
  },
  get erasePointer() {
    return boardInput.erasePointer;
  },
  get pointers() {
    return boardInput.pointers;
  },
  get dualReader() {
    return dualReader;
  },
  get pdfAnnotations() {
    return pdfAnnotations;
  },
  get db() {
    return db;
  },
  get incrementalStore() {
    return incrementalStore;
  },
  get savedDocuments() {
    return savedDocuments;
  },
  get homeUI() {
    return homeUI;
  },
  workspaceHistory,
  request,
  transactionDone,
  cancelPendingSave: () => clearTimeout(saveTimer),
  flushSave,
  save,
  resetCaseView,
  renderDocs,
  renderBoard,
  openDoc
});
const {
  confirmAction,
  showOperation,
  endOperation,
  libraryAvailable,
  persistReplacement,
  displayLibrary,
  deleteDocument,
  deleteCase,
  restoreBackup
} = caseLifecycle;
async function init() {
  try {
    const r = indexedDB.open("margin-workspace", 3);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains("records")) r.result.createObjectStore("records");
      if (!r.result.objectStoreNames.contains("projects")) r.result.createObjectStore("projects");
      if (!r.result.objectStoreNames.contains("documents")) r.result.createObjectStore("documents");
    };
    db = await request(r);
    incrementalStore = new IncrementalStore(db);
    const saved = await expandStored(db, await request(db.transaction("projects").objectStore("projects").get("current")));
    if (saved?.version === 1) {
      const tx = db.transaction("projects", "readwrite");
      tx.objectStore("projects").put(saved, "before-case-folders");
      await transactionDone(tx);
    }
    library = await hydrateCases(saved, async (id) => {
      const data = await request(db.transaction("documents").objectStore("documents").get(id));
      if (data instanceof Blob || typeof data === "string") savedDocuments.add(id);
      return data;
    });
    state = activeCase(library);
    ready = true;
    $("#project").value = state.name;
    renderCases();
    homeUI.show();
    save();
  } catch (e) {
    toast("Storage could not open: " + e.message);
    $("#saved").textContent = "Storage unavailable";
  }
}
function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = tx.onabort = () => reject(tx.error || Error("Storage transaction failed"));
  });
}
function isWriting() {
  return !!(boardStroke.active || lasso.active || pdfAnnotations?.session.active || dualReader?.busy);
}
function cancelIdleSave() {
  if (saveIdle !== null) {
    globalThis.cancelIdleCallback?.(saveIdle);
    saveIdle = null;
  }
}
function save() {
  if (!ready) return;
  cancelIdleSave();
  $("#saved").textContent = "Saving…";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (globalThis.requestIdleCallback) saveIdle = requestIdleCallback(() => {
      saveIdle = null;
      flushSave();
    }, { timeout: 2e3 });
    else flushSave();
  }, 900);
}
async function flushSave() {
  cancelIdleSave();
  if (!ready || operationBusy) return false;
  if (isWriting() || boardInput.pointers.size || boardInput.boardGlide.frame || pdfAnnotations?.touches.size || dualReader?.touching) {
    saveTimer = setTimeout(flushSave, 900);
    return false;
  }
  if (!db) {
    $("#saved").textContent = "Not saved";
    return false;
  }
  try {
    const metrics = await incrementalStore.save(library, savedDocuments);
    trace("save-complete", metrics);
    $("#saved").textContent = "✓ Saved on device";
    return true;
  } catch (e) {
    $("#saved").textContent = "Save failed";
    toast("Save failed. Download a backup: " + e.message);
    return false;
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    clearTimeout(saveTimer);
    flushSave();
  }
});
$("#undo").onclick = () => workspaceHistory.undo();
$("#redo").onclick = () => workspaceHistory.redo();
function renderDocs() {
  $("#count").textContent = state.docs.length;
  $("#documents").innerHTML = state.docs.map((d) => `<div class="documentRow"><button class="doc ${d.id === state.active ? "active" : ""}" data-doc="${d.id}">▤ &nbsp; ${escape(d.name)}<small>${d.pages} pages · PDF document</small></button><button class="deleteItem" data-delete-pdf="${d.id}" aria-label="Delete PDF: ${escape(d.name)}" title="Delete PDF">Delete</button></div>`).join("");
  $$("[data-doc]").forEach((b) => b.onclick = async () => {
    reviewUI?.close();
    await openDoc(b.dataset.doc);
    libraryVisible = false;
    updateLibrary();
  });
  $$("[data-delete-pdf]").forEach((b) => b.onclick = () => deleteDocument(b.dataset.deletePdf));
  renderCases();
  dualReader?.updateList();
}
$("#upload").onclick = $("#emptyUpload").onclick = () => $("#files").click();
$("#files").onchange = (e) => importFiles([...e.target.files]);
document.body.ondragover = (e) => e.preventDefault();
document.body.ondrop = (e) => {
  e.preventDefault();
  if (e.dataTransfer.files.length) importFiles([...e.dataTransfer.files]);
};
const pdfReader = new ContinuousReader($("#pdfArea"), $("#pdfStack"), {
  onPage: (page) => {
    state.page = page;
    $("#pageNumber").value = page;
    save();
  },
  onSelection: (value) => {
    selectionReader = pdfReader;
    dualReader?.reader.clearSelection();
    selection = value;
    $("#selectionBar").hidden = !value;
    if (value) $("#selectionLabel").textContent = "Page " + value.page + " · Passage selected";
  },
  onLink: (id, button) => pdfAnnotations.tool === "edit" ? editLinkedAnchor(id) : openAnchorLinks(id, button),
  getAnchors: () => state.anchors,
  getMarks: () => state.marks,
  getLinks: () => state.links,
  notify: toast
});
pdfReader.isBusy = () => !!(boardStroke.active || boardInput.pointers.size || boardInput.boardGlide.frame || pdfAnnotations?.session.active || pdfAnnotations?.touches.size);
pdfAnnotations = new PdfAnnotations(pdfReader, {
  getAnnotations: () => state.pdfAnnotations || [],
  getMarks: () => state.marks,
  settings: () => ({ color: $("#pdfInkColor").value, width: Number($("#pdfInkWidth").value), opacity: Number($("#highlightOpacity").value) / 100 }),
  commit: (a) => {
    const owner = state;
    (owner.pdfAnnotations ??= []).push(a);
    setTimeout(() => {
      rememberStroke("pdfAnnotations", a, owner);
      dualReader?.annotations.redraw();
      save();
    }, 0);
  },
  beforeChange: checkpoint,
  remove: (ids) => {
    state.pdfAnnotations = state.pdfAnnotations.filter((a) => !ids.includes(a.id));
  },
  changed: () => {
    pdfAnnotations.redraw();
    dualReader?.annotations.redraw();
    save();
  },
  onSpot: linkSpot,
  editComment,
  editMark,
  notify: toast
});
pdfReader.onPageRendered = (paper) => pdfAnnotations.draw(paper);
pdfReader.onSpaceRendered = (space) => pdfAnnotations.draw(space);
function choosePdfTool(tool2) {
  if (isWriting()) return;
  pdfAnnotations.setTool(tool2);
  if (tool2 === "spot") {
    if (!pdf) {
      choosePdfTool("read");
      toast("Open a PDF first.");
      return;
    }
    toast("Tap a spot on the PDF to link it.");
  }
  $$("[data-pdf-tool]").forEach((b) => b.classList.toggle("active", b.dataset.pdfTool === tool2));
  $("#pdfToolStatus").textContent = tool2 === "read" ? "Select text or scroll" : tool2 === "comment" ? "Tap the page to add a comment" : tool2 === "edit" ? "Tap an existing highlight to edit" : tool2 === "erase" ? "Erase page ink" : "Pencil or mouse draws · finger pans";
}
$$("[data-pdf-tool]").forEach((b) => b.onclick = () => choosePdfTool(b.dataset.pdfTool));
$("#pdfUndo").onclick = () => workspaceHistory.undo();
$("#pdfRedo").onclick = () => workspaceHistory.redo();
installRangeDrag($("#highlightOpacity"));
$("#highlightOpacity").oninput = () => $("#highlightOpacityValue").textContent = $("#highlightOpacity").value + "%";
$("#pdfZoomIn").onclick = () => stepPdfZoom(1.2);
$("#pdfZoomOut").onclick = () => stepPdfZoom(1 / 1.2);
function stepPdfZoom(f) {
  if (!pdf || isWriting()) return;
  const p = pdfReader.pages.get(state.page), z = Math.max(0.25, Math.min(3, (p?.scale || 1) * f));
  let option = $("#pdfZoom").querySelector("[data-custom]");
  if (!option) {
    option = document.createElement("option");
    option.dataset.custom = "true";
    $("#pdfZoom").append(option);
  }
  option.value = String(z);
  option.textContent = Math.round(z * 100) + "%";
  $("#pdfZoom").value = String(z);
  pdfReader.setZoom(z);
}
function editLinkedAnchor(id) {
  const mark = state.marks.find((m) => m.id === id);
  if (mark) {
    editMark(mark);
    return;
  }
  dialog("<h2>Edit linked location</h2>");
  showUnlinkActions(id);
}
function showUnlinkActions(id) {
  const links = state.links.filter((l) => l.a === id || l.b === id);
  if (!links.length) return;
  const group = document.createElement("section"), title = document.createElement("h3");
  title.textContent = "Cross-links";
  group.append(title);
  for (const link of links) {
    const other = state.anchors.find((a) => a.id === (link.a === id ? link.b : link.a)), card = state.cards.find((c) => c.id === other?.object);
    const dest = other?.type === "pdf" ? (state.docs.find((d) => d.id === other.doc)?.name || "PDF") + " · p. " + other.page + (other.kind === "spot" ? " · Page spot" : other.text ? " · " + other.text.slice(0, 50) : "") : other?.type === "ink" ? "Handwriting" : (other?.text || card?.text || "Research note").slice(0, 60);
    const button = document.createElement("button");
    button.textContent = "Remove cross-link: " + dest;
    button.onclick = () => {
      if (!state.links.includes(link)) return;
      checkpoint();
      state.links = state.links.filter((l) => l !== link);
      renderBoard();
      save();
      $("#dialog").close();
      toast("Cross-link removed. Undo to restore it.");
    };
    group.append(button);
  }
  $("#dialogContent").append(group);
}
function editMark(mark) {
  dialog(`<h2>Edit highlight</h2><label>Colour <input id="editMarkColor" type="color" value="${escape(mark.color || "#f4cf63")}"></label><label>Opacity <input id="editMarkOpacity" type="range" min="5" max="60" value="${Math.round((mark.opacity ?? 0.16) * 100)}"><output id="editMarkValue">${Math.round((mark.opacity ?? 0.16) * 100)}%</output></label><label>Style <select id="editMarkStyle"><option value="highlight">Highlight</option><option value="underline">Underline</option><option value="strike">Strikethrough</option></select></label><button id="applyMark">Apply changes</button><button id="deleteMark">Remove highlight</button><p>Removing a highlight keeps its existing source links.</p>`);
  $("#editMarkStyle").value = mark.style || "highlight";
  $("#editMarkOpacity").oninput = () => $("#editMarkValue").textContent = $("#editMarkOpacity").value + "%";
  $("#applyMark").onclick = () => {
    checkpoint();
    Object.assign(mark, { color: $("#editMarkColor").value, opacity: Number($("#editMarkOpacity").value) / 100, style: $("#editMarkStyle").value });
    drawMarks();
    save();
    $("#dialog").close();
  };
  $("#deleteMark").onclick = () => {
    checkpoint();
    state.marks = state.marks.filter((m) => m.id !== mark.id);
    drawMarks();
    save();
    $("#dialog").close();
  };
  showUnlinkActions(mark.id);
}
function editComment(existing, position) {
  dialog(`<h2>${existing ? "Edit" : "Add"} PDF comment</h2><textarea id="commentText" aria-label="PDF comment text" placeholder="Write your annotation…">${escape(existing?.text || "")}</textarea><button id="saveComment">Save comment</button>${existing ? '<button id="deleteComment">Delete comment</button>' : ""}`);
  $("#commentText").focus();
  $("#saveComment").onclick = () => {
    const text = $("#commentText").value.trim();
    if (!text) {
      toast("Write a comment before saving.");
      return;
    }
    checkpoint();
    if (existing) existing.text = text;
    else (state.pdfAnnotations ??= []).push({ id: uid(), type: "comment", ...position, text });
    pdfAnnotations.redraw();
    dualReader?.annotations.redraw();
    save();
    $("#dialog").close();
  };
  if (existing) $("#deleteComment").onclick = () => {
    checkpoint();
    state.pdfAnnotations = state.pdfAnnotations.filter((a) => a.id !== existing.id);
    pdfAnnotations.redraw();
    dualReader?.annotations.redraw();
    save();
    $("#dialog").close();
  };
}
$("#prev").onclick = () => goPage(state.page - 1);
$("#next").onclick = () => goPage(state.page + 1);
$("#pageNumber").onchange = (e) => goPage(e.target.value);
$("#pdfZoom").onchange = (e) => {
  if (!isWriting()) pdfReader.setZoom(e.target.value);
};
function drawMarks(focus) {
  pdfReader.draw(focus);
  dualReader?.reader.draw(focus);
}
if (navigator.maxTouchPoints > 0) {
  pdfReader.setTapMode(true);
  $("#selectText").classList.add("active");
  $("#selectText").setAttribute("aria-pressed", "true");
  $("#readerFoot").textContent = "Tap the first word, then the last word to select a passage.";
}
$("#selectText").onclick = () => {
  choosePdfTool("read");
  const enabled = !pdfReader.tapMode;
  pdfReader.setTapMode(enabled);
  $("#selectText").classList.toggle("active", enabled);
  $("#selectText").setAttribute("aria-pressed", String(enabled));
  toast(enabled ? "Tap the first word, then the last word." : "Native selection enabled. Long-press a word; use Select text if needed.");
};
// Keep selection active until an explicit toolbar action clears it.
$("#clearSelection").onclick = () => {
  selection = null;
  $("#selectionBar").hidden = true;
  pdfReader.clearSelection();
  dualReader?.reader.clearSelection();
  getSelection()?.removeAllRanges();
};
function highlightSettings() {
  if (dualReader && selectionReader === dualReader.reader) return dualReader.highlightSettings();
  return { color: $("#highlightColor").value, opacity: Number($("#highlightOpacity").value) / 100, style: $("#highlightStyle").value };
}
function source() {
  if (!selection) return null;
  const a = structuredClone(selection);
  a.id = uid();
  state.anchors.push(a);
  state.marks.push({ id: a.id, doc: a.doc, page: a.page, rects: a.rects, ...highlightSettings() });
  return a;
}
$("#highlight").onclick = () => {
  if (!selection) return;
  checkpoint();
  source();
  $("#clearSelection").click();
  drawMarks();
  save();
  toast("Passage highlighted");
};
function newCard(text = "", a = null) {
  const pos = worldPoint({ x: 45 + state.cards.length % 2 * 35, y: 55 + state.cards.length % 3 * 190 }, state.viewport), c = { id: uid(), section: ensureNotebook(state).active, x: pos.x, y: pos.y, text, type: a ? "excerpt" : "note", source: a?.id };
  state.cards.push(c);
  return c;
}
const strokeIndex = new StrokeIndex();
const boardVisibility = new BoardVisibility($("#board"), $("#ink"), () => state);
boardVisibility.candidates = (b) => strokeIndex.query(b);
new ResizeObserver(() => boardVisibility.schedule()).observe($("#board"));
let lasso;
boardInput = createBoardInput({
  $,
  $$,
  document,
  window,
  get state() {
    return state;
  },
  get tool() {
    return tool;
  },
  get pending() {
    return pending;
  },
  get lasso() {
    return lasso;
  },
  boardStroke,
  strokeIndex,
  boardVisibility,
  scheduleBoardTransform,
  flushBoardTransform,
  transform,
  worldPoint,
  ensureNotebook,
  sectionOf,
  renderNotePins,
  rememberStroke,
  save,
  tracePointer,
  toast,
  checkpoint,
  uid,
  isWriting,
  startBoardText,
  chooseBoardTool,
  visibleItems,
  connect
});
lasso = installLasso($("#board"), () => state, checkpoint, (changed) => {
  for (const stroke of changed) {
    const path = $(`[data-stroke="${stroke.id}"]`);
    if (path) {
      path.setAttribute("d", boardPath(stroke));
      path.setAttribute("stroke-width", stroke.width);
    }
    strokeIndex.add(stroke);
  }
  boardVisibility.schedule();
  renderNotePins();
  save();
}, toast, boardInput.clearBoardGestures, (poly) => {
  let x = Infinity, y = Infinity, r = -Infinity, b = -Infinity;
  for (const point of poly) {
    x = Math.min(x, point.x);
    y = Math.min(y, point.y);
    r = Math.max(r, point.x);
    b = Math.max(b, point.y);
  }
  return strokeIndex.query({ x, y, r, b });
});
boardRenderer = createBoardRenderer({
  $,
  $$,
  get state() {
    return state;
  },
  get selected() {
    return selected;
  },
  set selected(value) {
    selected = value;
  },
  get pending() {
    return pending;
  },
  get tool() {
    return tool;
  },
  boardVisibility,
  strokeIndex,
  lasso,
  renderNotebook,
  transform,
  syncBoardTextMode,
  drawMarks,
  visibleItems,
  escape,
  linkedDestinations,
  navigate,
  checkpoint,
  save,
  updateBoardText,
  remapRange,
  connect,
  uid,
  toast,
  openAnchorLinks
});
function syncBoardTextMode() {
  const editable = tool === "text";
  $("#board").classList.toggle("inkWriting", ["pen", "marker", "erase"].includes(tool));
  for (const ta of $$("#cards textarea")) {
    ta.readOnly = !editable;
    if (!editable && document.activeElement === ta) ta.blur();
  }
}
function chooseBoardTool(next) {
  lasso.clear();
  tool = next;
  $("#board").classList.toggle("lassoWriting", next === "lasso");
  if (next === "lasso") toast("Circle ink with Pencil. Drag a corner to resize; drag the centre + to move. Fingers pan and pinch.");
  syncBoardTextMode();
  $("#board").classList.toggle("textWriting", tool === "text");
  $$("[data-tool]").forEach((b) => {
    b.classList.toggle("active", b.dataset.tool === tool);
    b.setAttribute("aria-pressed", String(b.dataset.tool === tool));
  });
}
function startBoardText() {
  if (!ready || isWriting()) return;
  if (tool === "text") {
    return;
  }
  checkpoint();
  const board = $("#board"), view = { ...state, cards: visibleItems(state, "cards"), strokes: visibleItems(state, "strokes") }, card = boardTextNote(view, selected, { width: board.clientWidth, height: board.clientHeight });
  if (!state.cards.includes(card)) {
    card.section = ensureNotebook(state).active;
    state.cards.push(card);
  }
  selected = card.id;
  state.viewport.x = 20 - card.x * state.viewport.z;
  state.viewport.y = 20 - card.y * state.viewport.z;
  chooseBoardTool("text");
  renderBoard();
  $(`[data-card="${card.id}"] textarea`)?.focus();
  save();
}
$("#newNote").onclick = () => {
  if (!ready || isWriting()) return;
  checkpoint();
  const c = newCard();
  selected = c.id;
  chooseBoardTool("text");
  renderBoard();
  $(`[data-card="${c.id}"] textarea`)?.focus();
  save();
};
$("#excerpt").onclick = () => {
  if (!selection) return;
  checkpoint();
  const a = source(), c = newCard(a.text, a), b = { id: uid(), type: "object", object: c.id };
  state.anchors.push(b);
  state.links.push({ id: uid(), a: a.id, b: b.id, label: "Source" });
  drawMarks();
  renderBoard();
  save();
  toast("Excerpt connected to its source");
};
$("#link").onclick = () => {
  if (!selection) return;
  checkpoint();
  if (pending) {
    const a = source();
    connectExisting(a);
    drawMarks();
    return;
  }
  pending = source();
  updatePendingLink();
  renderBoard();
  drawMarks();
  save();
  toast("Select note text, tap handwriting, or choose a passage in another PDF in this case.");
};
function registerPendingSpot() {
  if (pending?.kind === "spot" && !state.anchors.some((a) => a.id === pending.id)) state.anchors.push(pending);
}
function linkSpot({ doc, page, x, y }) {
  if (!doc || !state.docs.some((d) => d.id === doc)) return;
  const a = { id: uid(), type: "pdf", kind: "spot", doc, page, text: "Page spot", rects: [{ x, y, w: 0, h: 0, spot: true }] };
  choosePdfTool("read");
  $("#clearSelection").click();
  if (pending) {
    checkpoint();
    connect(a);
  } else {
    pending = a;
    updatePendingLink();
    renderBoard();
    toast("Spot selected. Link it to a note, a passage, or another spot.");
  }
}
function connectExisting(b) {
  registerPendingSpot();
  state.links.push({ id: uid(), a: pending.id, b: b.id, label: "Related" });
  pending = null;
  updatePendingLink();
  renderBoard();
  save();
  toast("PDF passages connected");
}
function connect(b) {
  if (!pending) return;
  registerPendingSpot();
  state.anchors.push(b);
  state.links.push({ id: uid(), a: pending.id, b: b.id, label: "Related" });
  pending = null;
  updatePendingLink();
  renderBoard();
  save();
  toast("Bidirectional link created");
}
let boardTransformFrame = 0;
function scheduleBoardTransform() {
  if (!boardTransformFrame) boardTransformFrame = requestAnimationFrame(() => {
    boardTransformFrame = 0;
    transform();
  });
}
function flushBoardTransform() {
  if (boardTransformFrame) {
    cancelAnimationFrame(boardTransformFrame);
    boardTransformFrame = 0;
    transform();
  }
}
function transform() {
  boardVisibility.schedule();
  const v = state.viewport;
  paintNotebookBackground();
  $("#world").style.transform = `translate(${v.x}px,${v.y}px) scale(${v.z})`;
  $("#zoomLabel").textContent = Math.round(v.z * 100) + "%";
  if (tool === "lasso") lasso.paint();
}
boardInput.install();
async function navigate(id) {
  if (isWriting()) return;
  const owner = state;
  closeLinkPopover();
  const a = state.anchors.find((a2) => a2.id === id);
  if (!a || a.orphaned) {
    toast("This anchor needs repair because its content was deleted or edited.");
    return;
  }
  back.push({ doc: state.active, page: state.page, section: ensureNotebook(state).active, viewport: { ...state.viewport } });
  if (a.type === "pdf") {
    if ($("#reader").style.display === "none") $("[data-mode=split]").click();
    if (dualReader?.visible && dualReader.reader.docId === a.doc) {
      await dualReader.reader.go(a.page, a.rects[0]);
      drawMarks(a.id);
    } else {
      await openDoc(a.doc, a.page);
      if (owner !== state) return;
      drawMarks(a.id);
      await pdfReader.go(a.page, a.rects[0]);
    }
  } else {
    const c = state.cards.find((c2) => c2.id === a.object), s = state.strokes.find((s2) => s2.id === a.stroke), p = c || s?.points[0];
    if (!p) {
      toast("Destination no longer exists");
      return;
    }
    switchNotebookSection(sectionOf(state, c || s));
    if ($("#notes").style.display === "none") $("[data-mode=split]").click();
    state.viewport = { x: 50 - p.x, y: 70 - p.y, z: 1 };
    selected = c?.id;
    renderBoard();
    if (a.type === "text") {
      const ta = $(`[data-card="${c.id}"] textarea`);
      ta.focus();
      ta.setSelectionRange(a.start, a.end);
    }
  }
  $("#readerFoot").innerHTML = '<button id="back" style="padding:0;min-height:0">← Back to previous location</button>';
  $("#back").onclick = async () => {
    const b = back.pop();
    if (!b) return;
    if (b.section) switchNotebookSection(b.section);
    state.viewport = b.viewport;
    renderBoard();
    if (b.doc) await openDoc(b.doc, b.page);
  };
  save();
}
function dialog(html) {
  $("#dialogContent").innerHTML = html;
  $("#dialog").showModal();
}
$("#closeDialog").onclick = () => $("#dialog").close();
function linkedDestinations(id) {
  return [...new Set(state.links.filter((l) => l.a === id || l.b === id).map((l) => l.a === id ? l.b : l.a))];
}
function closeLinkPopover() {
  $("#linkPopover")?.remove();
}
function openAnchorLinks(id, button) {
  const targets = linkedDestinations(id);
  if (targets.length === 1) {
    navigate(targets[0]);
    return;
  }
  if (!targets.length) return;
  closeLinkPopover();
  const pop = document.createElement("div");
  pop.id = "linkPopover";
  pop.className = "linkPopover";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Linked references");
  const title = document.createElement("strong");
  title.textContent = "Linked references";
  pop.append(title);
  for (const target of targets) {
    const a = state.anchors.find((a2) => a2.id === target), b = document.createElement("button");
    b.textContent = a?.type === "pdf" ? (state.docs.find((d) => d.id === a.doc)?.name || "PDF") + " · p. " + a.page : a?.type === "text" ? "Note: " + a.text : a?.type === "ink" ? "Handwritten note" : "Research note";
    b.onclick = () => navigate(target);
    pop.append(b);
  }
  const close = document.createElement("button");
  close.textContent = "Close";
  close.onclick = closeLinkPopover;
  pop.append(close);
  document.body.append(pop);
  const r = button.getBoundingClientRect();
  pop.style.left = Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.left)) + "px";
  pop.style.top = Math.max(8, Math.min(innerHeight - pop.offsetHeight - 8, r.bottom + 6)) + "px";
}
document.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "pen") return;
  if (!e.target.closest(".linkPopover,.linkPin")) closeLinkPopover();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeLinkPopover();
});
let libraryPreference = null;
try {
  libraryPreference = localStorage.getItem("margin-library");
} catch {
}
let libraryVisible = libraryPreference === null ? false : libraryPreference === "open";
function updateLibrary() {
  document.body.classList.toggle("library-open", libraryVisible);
  document.body.classList.toggle("library-hidden", !libraryVisible);
  $("#libraryToggle").setAttribute("aria-expanded", String(libraryVisible));
  $("#libraryToggle").title = libraryVisible ? "Hide library" : "Show library";
  $("#libraryToggle").setAttribute("aria-label", libraryVisible ? "Hide library" : "Show library");
}
$("#libraryToggle").onclick = () => {
  libraryVisible = !libraryVisible;
  updateLibrary();
  try {
    localStorage.setItem("margin-library", libraryVisible ? "open" : "closed");
  } catch {
  }
};
updateLibrary();
$("#search").onsubmit = async (e) => {
  e.preventDefault();
  if (!pdf) return;
  const q = $("#query").value.trim().toLowerCase();
  if (!q) return;
  const n = ++searchId, doc = pdf, id = state.active;
  $("#results").textContent = "Searching…";
  let hits = [];
  for (let i = 1; i <= doc.numPages; i++) {
    try {
      const p = await doc.getPage(i), t = (await p.getTextContent()).items.map((x) => x.str).join(" "), at = t.toLowerCase().indexOf(q);
      if (at >= 0) hits.push({ page: i, text: t.slice(Math.max(0, at - 30), at + 100) });
      if (n !== searchId) return;
    } catch {
      return;
    }
  }
  $("#results").innerHTML = hits.length ? hits.map((h) => `<button data-result="${h.page}"><b>Page ${h.page}</b><br>${escape(h.text)}</button>`).join("") : "No matches found";
  $$("[data-result]").forEach((b) => b.onclick = () => state.active === id ? goPage(+b.dataset.result) : openDoc(id, +b.dataset.result));
};
$("#backup").onclick = async () => {
  if (!ready) return;
  const button = $("#backup");
  button.disabled = true;
  try {
    const blob = await backupBlob(library), name = "Margin-All-Cases-" + ( new Date()).toISOString().slice(0, 10) + ".json";
    if (await exportOnIOS(blob, name)) return;
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
  } catch (e) {
    toast("Backup did not complete: " + (e.message || e));
  } finally {
    button.disabled = false;
  }
};
$("#restore").onclick = () => $("#restoreFile").click();
$("#restoreFile").onchange = restoreBackup;
$("#project").oninput = (e) => {
  state.name = e.target.value.trim() || "Untitled case";
  renderCases();
  save();
};
$("#theme").onclick = () => document.body.classList.toggle("light");
$$("[data-mode]").forEach((b) => b.onclick = () => {
  const m = b.dataset.mode;
  $("#reader").style.display = m === "notes" ? "none" : "flex";
  $("#notes").style.display = m === "pdf" ? "none" : "flex";
  $("#divider").style.display = m === "split" ? "block" : "none";
  $("#reader").style.width = m === "pdf" ? "100%" : "54%";
  $("#reader").style.height = m === "pdf" ? "100%" : "";
  $$("[data-mode]").forEach((t) => t.classList.toggle("active", t === b));
});
installDivider($("#divider"), $("#panes"), $("#reader"));
installPdfScrollbar($("#pdfArea"), $("#pdfStack"), () => pdfAnnotations?.glide.stop());
$("#help").onclick = () => dialog("<h2>A little room for big ideas.</h2><ol><li>Create or select a case folder in the library, then import its PDFs. Each case has one shared research board.</li><li>Long-press PDF text and adjust the handles, or enable Select text and tap the first and last words. Then highlight it or send it to your board.</li><li>Add a note, or use the pen to write on the board.</li><li>To connect a passage, choose Link passage, then choose a passage in another PDF in this case, select note text, tap a note header, or tap a handwritten stroke.</li><li>Tap the ⌁ symbol beside a linked passage or note to jump to its destination.</li><li>Download a backup to preserve PDFs, ink and links together.</li></ol><p><b>Foundation release.</b> Continuous reader, local storage, typed notes, canvas ink, passage excerpts and links. Rich text, native annotated PDF export and OCR are not implemented yet. Lasso uses Pencil or mouse; fingers pan and pinch. Ink links currently target one stroke. Editing inside a linked text range marks it for repair.</p><p>Use pen-only mode to avoid mouse ink. Touch pans the board. Hardware palm rejection and pressure/tilt need further device testing.</p>");
init();
// Each drawing tool remembers its own colour and width on both surfaces.
function independentTools(buttons, color, width) {
  const values = { pen: { color: color.value, width: width.value }, marker: { color: "#f4cf63", width: width.value } };
  let current = "pen";
  color.addEventListener("input", () => {
    values[current].color = color.value;
  });
  width.addEventListener("change", () => {
    values[current].width = width.value;
  });
  for (const b of buttons) b.addEventListener("click", () => {
    const next = b.dataset.pdfTool || b.dataset.tool;
    if (!values[next]) return;
    values[current] = { color: color.value, width: width.value };
    current = next;
    color.value = values[next].color;
    width.value = values[next].width;
  });
}
for (const id of ["width", "pdfInkWidth"]) {
  const select = $("#" + id), value = select.value;
  select.replaceChildren(...penSizes.map((size) => {
    const o = document.createElement("option");
    o.value = String(size);
    o.textContent = size + " px";
    return o;
  }));
  select.value = value;
}
independentTools($$("[data-tool]"), $("#color"), $("#width"));
independentTools($$("[data-pdf-tool]"), $("#pdfInkColor"), $("#pdfInkWidth"));
// Prevent rapid Pencil taps from selecting page text outside the reader.
document.addEventListener("selectstart", (e) => {
  if (!e.target.closest("textarea,input") && !e.target.closest(":is(#pdfArea,#pdfArea2):not(.annotating):not(.tapSelect) .textLayer")) e.preventDefault();
});
installTrace(() => ({ boardTool: tool, boardActive: boardStroke.active?.pointerId ?? null, boardFingers: boardInput.pointers.size, boardGesture: !!boardInput.gesture, boardLasso: lasso.active, boardPan: !!boardInput.pan, pdfTool: pdfAnnotations.tool, pdfActive: pdfAnnotations.session.active?.pointerId ?? null, pdfFingers: pdfAnnotations.touches.size, pdfPinch: !!pdfAnnotations.pinch }));
installStylusTouchGuard($("#board"), () => ["pen", "marker", "erase", "lasso"].includes(tool), (event) => trace("native-stylus-gesture-cancelled", { surface: "board", event }));
installStylusTouchGuard($("#pdfArea"), () => ["pen", "marker", "erase"].includes(pdfAnnotations.tool), (event) => trace("native-stylus-gesture-cancelled", { surface: "pdf", event }));
initWorkspaceUI(isWriting);
installNotebook();
dualReader = installDualReader({
  getCase: () => state,
  isWriting,
  canChange: libraryAvailable,
  toast,
  checkpoint,
  onSelection: (value, reader) => {
    selectionReader = reader;
    pdfReader.clearSelection();
    selection = value;
    $("#selectionBar").hidden = !value;
    if (value) $("#selectionLabel").textContent = "Second PDF · page " + value.page + " · Passage selected";
  },
  clearSelection: () => $("#clearSelection").click(),
  openAnchorLinks,
  editLinkedAnchor,
  editComment,
  editMark,
  onSpot: linkSpot,
  commit: (a) => {
    const owner = state;
    owner.pdfAnnotations.push(a);
    setTimeout(() => {
      rememberStroke("pdfAnnotations", a, owner);
      pdfAnnotations.redraw();
      save();
    }, 0);
  },
  remove: (ids) => {
    state.pdfAnnotations = state.pdfAnnotations.filter((a) => !ids.includes(a.id));
  },
  changed: () => {
    pdfAnnotations.redraw();
    dualReader?.annotations.redraw();
    save();
  },
  undo: () => workspaceHistory.undo(),
  redo: () => workspaceHistory.redo()
});
installCasesUI();
reviewUI = installCaseReview({ getCase: () => state, canOpen: () => {
  if (!libraryAvailable() || homeBusy) return false;
  boardInput.boardGlide.stop();
  flushBoardTransform();
  pdfAnnotations.glide.stop();
  return true;
}, save, navigate: async ({ doc, page }) => {
  if ($("#reader").style.display === "none") $("[data-mode=split]").click();
  await openDoc(doc, page);
  await pdfReader.go(page);
}, toast });
homeUI = createScreenRouter({ homeActions: { getLibrary: () => library, isReady: () => ready, openCase: enterCase, createCase: () => caseNameDialog(), renameCase: (c) => caseNameDialog(c), deleteCase: (c) => deleteCase(c), backup: () => $("#backup").click(), restore: () => $("#restore").click() } }).home;
homeUI.show();
function installCasesUI() {
  const controls = document.createElement("div");
  controls.id = "caseControls";
  controls.innerHTML = '<div class="caseHeading"><strong>CASE FOLDERS</strong><button id="newCase" title="Create a case folder">＋ New case</button></div><div id="caseList" role="list" aria-label="Case folders"></div><div class="caseDocumentsHeading"><span id="caseDocumentsLabel">DOCUMENTS</span><div><button id="renameCase" title="Rename this case">Rename</button><button id="deleteCase" class="deleteItem" title="Delete this case">Delete case</button></div></div>';
  $("#library").insertBefore(controls, $("#upload"));
  const badge = document.createElement("button");
  badge.id = "caseBadge";
  badge.title = "Open case folders";
  badge.setAttribute("aria-label", "Open case folders");
  $("header").insertBefore(badge, $("header .tabs"));
  badge.onclick = showHome;
  badge.textContent = "⌂ Home";
  const linkStatus = document.createElement("div");
  linkStatus.id = "caseLinkStatus";
  linkStatus.hidden = true;
  linkStatus.innerHTML = '<span></span><button id="chooseLinkDocument">Choose PDF</button><button id="cancelCaseLink">Cancel</button>';
  $("#reader").insertBefore(linkStatus, $("#selectionBar"));
  $("#chooseLinkDocument").onclick = () => {
    if (!libraryVisible) $("#libraryToggle").click();
  };
  $("#cancelCaseLink").onclick = () => {
    pending = null;
    updatePendingLink();
    renderBoard();
  };
  $("#deleteCase").onclick = () => deleteCase();
  $("#newCase").onclick = () => caseNameDialog();
  $("#renameCase").onclick = () => caseNameDialog(state);
  $("#backup").textContent = "↓ Backup all cases";
  $("#restore").textContent = "↑ Restore cases";
  $("#project").setAttribute("aria-label", "Case name");
  $(".workspaceMenuBody>label").textContent = "CURRENT CASE";
  $("#upload").textContent = "＋ Add PDFs to case";
  renderCases();
  updatePendingLink();
}
function renderCases() {
  if (!$("#caseList")) return;
  homeUI?.render();
  $("#caseBadge").textContent = "⌂ Home";
  $("#caseBadge").title = "Return to case library";
  $("#caseDocumentsLabel").textContent = "PDFs · " + state.name;
}
function caseNameDialog(existing = null) {
  if (!ready) return;
  dialog(`<h2>${existing ? "Rename case" : "New case folder"}</h2><label for="caseNameInput">Case name</label><input id="caseNameInput" maxlength="120" placeholder="e.g. Sharma v. ABC Insurance" value="${escape(existing?.name || "")}"><p>All PDFs in this case share one right-side notepad. Links stay within this case.</p><button id="saveCaseName">${existing ? "Save name" : "Create case"}</button>`);
  $("#caseNameInput").focus();
  $("#saveCaseName").onclick = async () => {
    const name = $("#caseNameInput").value.trim();
    if (!name) {
      toast("Enter a case name.");
      return;
    }
    if (isWriting() || boardInput.erasePointer !== null) {
      toast("Finish your stroke first.");
      return;
    }
    if (existing) {
      existing.name = name;
      $("#project").value = state.name;
      renderCases();
      save();
      $("#dialog").close();
    } else {
      const c = newCase(name);
      library.cases.push(c);
      $("#dialog").close();
      await enterCase(c.id);
      save();
    }
  };
  $("#caseNameInput").onkeydown = (e) => {
    if (e.key === "Enter") $("#saveCaseName").click();
  };
}
function updatePendingLink() {
  if (pending && tool === "lasso") chooseBoardTool("pan");
  pdfReader.pendingSpot = pending?.kind === "spot" ? pending : null;
  if (dualReader) dualReader.reader.pendingSpot = pdfReader.pendingSpot;
  if (!$("#caseLinkStatus")) return;
  $("#caseLinkStatus").hidden = !pending;
  $("#link").textContent = pending ? "⌁ Finish link" : "⌁ Link passage";
  if (pending) {
    const d = state.docs.find((d2) => d2.id === pending.doc);
    $("#caseLinkStatus span").textContent = "Linking from " + (d?.name || "PDF") + " · p. " + pending.page + ". Choose notes, another passage, or Link spot in this case.";
  }
}
function resetCaseView() {
  dualReader?.close();
  reviewUI?.close();
  pdfAnnotations.glide.stop();
  boardInput.boardGlide.stop();
  flushBoardTransform();
  if (tool === "text") chooseBoardTool("pan");
  documentWorkflow.invalidatePendingOpen();
  ++searchId;
  selection = null;
  pending = null;
  selected = null;
  back = [];
  closeLinkPopover();
  getSelection()?.removeAllRanges();
  // Release captures after clearing the pointer map so cancellation cannot finish a stroke.
  boardInput.releasePointers();
  const pdfIds = [...pdfAnnotations.touches.keys()];
  pdfAnnotations.touches.clear();
  pdfAnnotations.pinch = null;
  for (const id of pdfIds) if ($("#pdfArea").hasPointerCapture(id)) $("#pdfArea").releasePointerCapture(id);
  pdfReader.reset();
  pdfReader.docId = null;
  pdfReader.pdf = null;
  pdfReader.inkPage = null;
  $("#pdfStack").style.transform = "";
  const old = pdf;
  pdf = null;
  old?.destroy();
  $("#pdfStack").hidden = true;
  $("#empty").style.display = "";
  $("#docName").textContent = "Document reader";
  $("#total").textContent = "/ 0";
  $("#pageNumber").value = 1;
  $("#pageNumber").max = 1;
  $("#selectionBar").hidden = true;
  $("#results").replaceChildren();
  $("#query").value = "";
  $("#readerFoot").replaceChildren();
  updatePendingLink();
}
async function switchCase(id) {
  if (!ready) return;
  if (id === state.id) {
    renderDocs();
    renderBoard();
    if (state.active && !pdf) await openDoc(state.active, state.page);
    return;
  }
  const next = library.cases.find((c) => c.id === id);
  if (!next) return;
  if (isWriting() || boardInput.erasePointer !== null) {
    toast("Finish your stroke before switching cases.");
    return;
  }
  workspaceHistory.storeCase(state.id);
  resetCaseView();
  state = next;
  library.activeCase = id;
  workspaceHistory.activateCase(id);
  $("#project").value = state.name;
  renderCases();
  renderDocs();
  renderBoard();
  save();
  if (state.active) await openDoc(state.active, state.page);
}
async function showHome() {
  if (!libraryAvailable() || homeBusy) return;
  homeBusy = true;
  boardInput.boardGlide.stop();
  flushBoardTransform();
  try {
    state.readerView = { doc: state.active, page: state.page, top: $("#pdfArea").scrollTop, left: $("#pdfArea").scrollLeft, zoom: pdfReader.zoom };
    clearTimeout(saveTimer);
    if (!await flushSave()) return;
    resetCaseView();
    $("#ink").replaceChildren();
    $("#cards").replaceChildren();
    $("#inkPins").replaceChildren();
    boardVisibility.entries = [];
    strokeIndex.reset([]);
    homeUI.show();
  } finally {
    homeBusy = false;
  }
}
async function enterCase(id) {
  if (!ready || homeBusy || operationBusy) return;
  homeBusy = true;
  try {
    clearTimeout(saveTimer);
    if (!await flushSave()) return;
    homeUI.hide();
    await new Promise(requestAnimationFrame);
    await switchCase(id);
    const view = state.readerView;
    if (view && view.doc === state.active && pdf) {
      if (view.zoom !== pdfReader.zoom) await pdfReader.setZoom(view.zoom);
      $("#pdfArea").scrollTop = view.top;
      $("#pdfArea").scrollLeft = view.left;
    }
    state.lastOpened = Date.now();
    renderCases();
    save();
  } catch (e) {
    toast("Could not open case: " + e.message);
    homeUI.show();
  } finally {
    homeBusy = false;
  }
}
// Notebook sections share one case-wide content store so link IDs stay stable.
function installNotebook() {
  const bar = document.createElement("div");
  bar.id = "notebookBar";
  bar.innerHTML = '<label for="notebookSection">Notebook</label><select id="notebookSection" aria-label="Notebook section"></select><button id="addNotebookSection" title="Add notebook section">＋ Section</button><button id="renameNotebookSection" title="Rename notebook section">Rename</button><select id="notebookBackground" aria-label="Notebook background" title="Notebook background"><option value="dotted">Dotted</option><option value="ruled">Ruled</option><option value="plain">Plain</option></select><select id="notebookPaperColor" aria-label="Notebook background colour" title="Paper colour"><option value="theme">App theme</option><option value="yellow">Light yellow</option><option value="white">White</option></select>';
  $("#notes").insertBefore(bar, $("#notes .tools"));
  $("#notebookPaperColor").onchange = (e) => {
    if (!libraryAvailable()) {
      paintNotebookBackground();
      return;
    }
    const n = ensureNotebook(state);
    n.sections.find((s) => s.id === n.active).paperColor = e.target.value;
    paintNotebookBackground();
    save();
  };
  $("#notebookBackground").onchange = (e) => {
    if (!libraryAvailable()) {
      paintNotebookBackground();
      return;
    }
    const n = ensureNotebook(state);
    n.sections.find((s) => s.id === n.active).background = e.target.value;
    paintNotebookBackground();
    save();
  };
  $("#notebookSection").onchange = (e) => {
    if (!switchNotebookSection(e.target.value)) renderNotebook();
  };
  $("#addNotebookSection").onclick = () => editNotebookSection(false);
  $("#renameNotebookSection").onclick = () => editNotebookSection(true);
}
function renderNotebook() {
  const select = $("#notebookSection");
  if (!select) return;
  const n = ensureNotebook(state);
  select.replaceChildren(...n.sections.map((s) => {
    const o = document.createElement("option");
    o.value = s.id;
    o.textContent = s.name;
    return o;
  }));
  select.value = n.active;
  paintNotebookBackground();
}
function switchNotebookSection(id) {
  if (!ready || isWriting() || boardInput.erasePointer !== null || boardInput.pointers.size) {
    toast("Finish the current stroke or gesture first.");
    return false;
  }
  boardInput.clearBoardGestures();
  closeLinkPopover();
  if (tool === "text") chooseBoardTool("pan");
  if (!activateSection(state, id)) return false;
  selected = null;
  renderBoard();
  save();
  return true;
}
function editNotebookSection(rename) {
  if (!libraryAvailable()) return;
  const owner = state, n = ensureNotebook(owner), section = n.sections.find((s) => s.id === n.active);
  dialog(`<h2>${rename ? "Rename section" : "New notebook section"}</h2><label for="notebookName">Section name</label><input id="notebookName" maxlength="100" placeholder="Evidence, Arguments, Hearing Notes…" value="${rename ? escape(section.name) : ""}"><button id="saveNotebookName">${rename ? "Rename" : "Create section"}</button><p>Each section has its own canvas, expanding freely in every direction.</p>`);
  $("#notebookName").focus();
  $("#saveNotebookName").onclick = () => {
    if (owner !== state || !libraryAvailable()) return;
    const name = $("#notebookName").value.trim();
    if (!name) {
      toast("Enter a section name.");
      return;
    }
    if (rename) {
      section.name = name;
      renderNotebook();
      save();
    } else {
      const next = addSection(state, name);
      switchNotebookSection(next.id);
    }
    $("#dialog").close();
  };
  $("#notebookName").onkeydown = (e) => {
    if (e.key === "Enter") $("#saveNotebookName").click();
  };
}
function paintNotebookBackground() {
  const n = state.notebook, section = n?.sections.find((s) => s.id === n.active), background = ["dotted", "ruled", "plain"].includes(section?.background) ? section.background : "dotted";
  const board = $("#board"), v = state.viewport;
  board.dataset.background = background;
  board.dataset.paperColor = ["theme", "yellow", "white"].includes(section?.paperColor) ? section.paperColor : "theme";
  const colour = $("#notebookPaperColor");
  if (colour) colour.value = board.dataset.paperColor;
  board.style.setProperty("--paper-x", v.x + "px");
  board.style.setProperty("--paper-y", v.y + "px");
  board.style.setProperty("--dot-step", 22 * v.z + "px");
  board.style.setProperty("--rule-step", 32 * v.z + "px");
  const select = $("#notebookBackground");
  if (select) select.value = background;
}
