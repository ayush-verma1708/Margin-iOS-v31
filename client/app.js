import {installDualReader} from './features/documents/dual-reader.js';
import {ensureNotebook,visibleItems,sectionOf,addSection,activateSection,penSizes} from './features/cases/notebook.js';
import {installCaseReview} from './features/cases/case-review.js';
import {remapReview} from './features/cases/case-review-model.js';
import {prepareDocument} from './features/documents/word-import.js';
import {installDivider,installPdfScrollbar} from './shared/panel-controls.js';
import {undoState} from './features/board/undo-state.js';
import {createScreenRouter} from './router.js';
import {IncrementalStore,expandStored} from './features/documents/incremental-store.js';
import {StrokeIndex} from './features/board/stroke-index.js';
import {ScrollGlide} from './features/documents/scroll-glide.js';
import {installRangeDrag} from './shared/range-drag.js';
import {BoardVisibility} from './features/board/board-visibility.js';
import {boardPath} from './features/board/board-path.js';
import {readBackup} from './features/documents/backup-reader.js';
import {withoutDocument,withoutCase} from './features/cases/case-delete.js';
import {exportOnIOS} from './shared/ios-backup.js';
import {installLasso} from './features/board/board-lasso.js';
import {boardTextNote,updateBoardText} from './features/board/board-text.js';
import {loadFile,backupBlob} from './features/documents/pdf-files.js';
import {newCase,migrateCases,activeCase,allDocuments,caseMetadata,hydrateCases} from './features/cases/cases.js?v=large-pdfs-17';
import {initWorkspaceUI} from './shared/workspace-ui.js?v=large-pdfs-17';
import {installStylusTouchGuard} from './shared/stylus-touch-guard.js';
import {installTrace,tracePointer,trace} from './shared/pen-trace.js';
import {LiveInk} from './features/board/live-ink.js';
import { pdfjs } from './features/documents/pdf-engine.js';
import { ContinuousReader } from './features/documents/pdf-reader.js?v=large-pdfs-17';
import {StrokeSession,samples,pathData,hitsStroke} from './features/board/ink-input.js';
import {PdfAnnotations} from './features/documents/pdf-annotations.js?v=large-pdfs-17';
import {uid,worldPoint,normalizeRect,remapRange,fresh,validate} from './shared/model.js?v=large-pdfs-17';

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let library=migrateCases(),ready=false,importing=0,operationBusy=false;const caseHistories=new Map();
let dualReader,selectionReader,reviewUI,incrementalStore,homeUI,homeBusy=false,saveIdle=null;
let db,state=activeCase(library),pdf=null,selection=null,tool='pan',pending=null,selected=null,history=[],future=[],saveTimer,searchId=0,back=[];
function toast(t){$('#toast').textContent=t;$('#toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').style.display='none',3200)}
const noteResizeObserver=new ResizeObserver(()=>renderNotePins());
const boardStroke=new StrokeSession();let pdfAnnotations;const savedDocuments=new Set();
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
async function init(){try{const r=indexedDB.open('margin-workspace',3);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('records'))r.result.createObjectStore('records');if(!r.result.objectStoreNames.contains('projects'))r.result.createObjectStore('projects');if(!r.result.objectStoreNames.contains('documents'))r.result.createObjectStore('documents')};db=await request(r);
 incrementalStore=new IncrementalStore(db);const saved=await expandStored(db,await request(db.transaction('projects').objectStore('projects').get('current')));
 if(saved?.version===1){const tx=db.transaction('projects','readwrite');tx.objectStore('projects').put(saved,'before-case-folders');await transactionDone(tx);}
 library=await hydrateCases(saved,async id=>{const data=await request(db.transaction('documents').objectStore('documents').get(id));if(data instanceof Blob||typeof data==='string')savedDocuments.add(id);return data});state=activeCase(library);ready=true;
 $('#project').value=state.name;renderCases();homeUI.show();save();
 }catch(e){toast('Storage could not open: '+e.message);$('#saved').textContent='Storage unavailable'}}
function transactionDone(tx){return new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error||Error('Storage transaction failed'))})}
function isWriting(){return !!(boardStroke.active||lasso.active||pdfAnnotations?.session.active||dualReader?.busy)}
function cancelIdleSave(){if(saveIdle!==null){globalThis.cancelIdleCallback?.(saveIdle);saveIdle=null}}
function save(){if(!ready)return;cancelIdleSave();$('#saved').textContent='Saving…';clearTimeout(saveTimer);saveTimer=setTimeout(()=>{if(globalThis.requestIdleCallback)saveIdle=requestIdleCallback(()=>{saveIdle=null;flushSave()},{timeout:2000});else flushSave()},900)}
async function flushSave(){cancelIdleSave();if(!ready||operationBusy)return false;if(isWriting()||pointers.size||boardGlide.frame||pdfAnnotations?.touches.size||dualReader?.touching){saveTimer=setTimeout(flushSave,900);return false}if(!db){$('#saved').textContent='Not saved';return false}
 try{const metrics=await incrementalStore.save(library,savedDocuments);trace('save-complete',metrics);$('#saved').textContent='✓ Saved on device';return true;
 }catch(e){$('#saved').textContent='Save failed';toast('Save failed. Download a backup: '+e.message);return false}}
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(saveTimer);flushSave()}});
const snapshot=()=>({type:'snapshot',section:state.notebook?.active,value:undoState(state)});
function remember(entry){entry.section??=ensureNotebook(state).active;history.push(entry);if(history.length>60)history.shift();future=[]}
function checkpoint(){remember(snapshot())}
function rememberStroke(collection,item,owner=state){if(owner===state)remember({type:'remove',collection,item,section:item.section});else{const h=caseHistories.get(owner.id);if(h){h.history.push({type:'remove',collection,item,section:item.section});h.future.length=0;}}}
function travel(from,to){if(isWriting()||!from.length)return;const entry=from.pop();if(entry.section)switchNotebookSection(entry.section);if(entry.type==='snapshot'){to.push(snapshot());Object.assign(state,undoState(entry.value))}else if(typeof entry==='string'){to.push(snapshot());Object.assign(state,JSON.parse(entry))}else{const items=state[entry.collection]??=[];if(entry.type==='remove'){const at=items.findIndex(x=>x.id===entry.item.id);const removed=at>=0?items.splice(at,1)[0]:entry.item;to.push({...entry,item:removed,type:'add'})}else{items.push(entry.item);to.push({...entry,type:'remove'})}}
 renderBoard();drawMarks();pdfAnnotations?.redraw();if(typeof dualReader!=='undefined')dualReader?.annotations.redraw();save()}
$('#undo').onclick=()=>travel(history,future);$('#redo').onclick=()=>travel(future,history);
function renderDocs(){$('#count').textContent=state.docs.length;$('#documents').innerHTML=state.docs.map(d=>`<div class="documentRow"><button class="doc ${d.id===state.active?'active':''}" data-doc="${d.id}">▤ &nbsp; ${escape(d.name)}<small>${d.pages} pages · PDF document</small></button><button class="deleteItem" data-delete-pdf="${d.id}" aria-label="Delete PDF: ${escape(d.name)}" title="Delete PDF">Delete</button></div>`).join('');$$('[data-doc]').forEach(b=>b.onclick=async()=>{reviewUI?.close();await openDoc(b.dataset.doc);libraryVisible=false;updateLibrary()});$$('[data-delete-pdf]').forEach(b=>b.onclick=()=>deleteDocument(b.dataset.deletePdf));renderCases();dualReader?.updateList();}

async function importFiles(files){if(!ready||importing){toast('Please wait for the current import to finish.');return}const owner=state;importing++;try{for(const [index,source] of files.entries()){let loaded;let file=source;try{file=await prepareDocument(source);toast('Importing '+file.name+' into '+owner.name);loaded=await loadFile(pdfjs,file);const d={id:uid(),name:file.name,data:file,pages:loaded.numPages};const tx=db.transaction('documents','readwrite');tx.objectStore('documents').put(file,d.id);await transactionDone(tx);savedDocuments.add(d.id);owner.docs.push(d);save();renderDocs();if(index===files.length-1&&owner===state&&!isWriting()&&erasePointer===null){const prepared=loaded;loaded=null;await openDoc(d.id,1,prepared)}}catch(e){toast(e.name==='QuotaExceededError'?'Not enough device storage for '+file.name:'Could not import '+file.name+': '+e.message)}finally{await loaded?.destroy()}}}finally{importing--;$('#files').value='';}}
$('#upload').onclick=$('#emptyUpload').onclick=()=>$('#files').click();$('#files').onchange=e=>importFiles([...e.target.files]);document.body.ondragover=e=>e.preventDefault();document.body.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length)importFiles([...e.dataTransfer.files])};
const pdfReader=new ContinuousReader($('#pdfArea'),$('#pdfStack'),{
 onPage:page=>{state.page=page;$('#pageNumber').value=page;save()},
 onSelection:value=>{selectionReader=pdfReader;dualReader?.reader.clearSelection();selection=value;$('#selectionBar').hidden=!value;if(value)$('#selectionLabel').textContent='Page '+value.page+' · Passage selected'},
 onLink:(id,button)=>pdfAnnotations.tool==='edit'?editLinkedAnchor(id):openAnchorLinks(id,button),getAnchors:()=>state.anchors,getMarks:()=>state.marks,getLinks:()=>state.links,notify:toast
});
pdfReader.isBusy=()=>!!(boardStroke.active||pointers.size||boardGlide.frame||pdfAnnotations?.session.active||pdfAnnotations?.touches.size);
pdfAnnotations=new PdfAnnotations(pdfReader,{
 getAnnotations:()=>state.pdfAnnotations||[],getMarks:()=>state.marks,
 settings:()=>({color:$('#pdfInkColor').value,width:Number($('#pdfInkWidth').value),opacity:Number($('#highlightOpacity').value)/100}),
 commit:a=>{const owner=state;(owner.pdfAnnotations??=[]).push(a);setTimeout(()=>{rememberStroke('pdfAnnotations',a,owner);dualReader?.annotations.redraw();save()},0)},
 beforeChange:checkpoint,remove:ids=>{state.pdfAnnotations=state.pdfAnnotations.filter(a=>!ids.includes(a.id))},changed:()=>{pdfAnnotations.redraw();dualReader?.annotations.redraw();save()},
 onSpot:linkSpot,editComment,editMark,notify:toast
});
pdfReader.onPageRendered=paper=>pdfAnnotations.draw(paper);pdfReader.onSpaceRendered=space=>pdfAnnotations.draw(space);
function choosePdfTool(tool){if(isWriting())return;pdfAnnotations.setTool(tool);if(tool==='spot'){if(!pdf){choosePdfTool('read');toast('Open a PDF first.');return}toast('Tap a spot on the PDF to link it.');}$$('[data-pdf-tool]').forEach(b=>b.classList.toggle('active',b.dataset.pdfTool===tool));$('#pdfToolStatus').textContent=tool==='read'?'Select text or scroll':tool==='comment'?'Tap the page to add a comment':tool==='edit'?'Tap an existing highlight to edit':tool==='erase'?'Erase page ink':'Pencil or mouse draws · finger pans';}
$$('[data-pdf-tool]').forEach(b=>b.onclick=()=>choosePdfTool(b.dataset.pdfTool));
$('#pdfUndo').onclick=()=>travel(history,future);$('#pdfRedo').onclick=()=>travel(future,history);
installRangeDrag($('#highlightOpacity'));
$('#highlightOpacity').oninput=()=>$('#highlightOpacityValue').textContent=$('#highlightOpacity').value+'%';
$('#pdfZoomIn').onclick=()=>stepPdfZoom(1.2);$('#pdfZoomOut').onclick=()=>stepPdfZoom(1/1.2);
function stepPdfZoom(f){if(!pdf||isWriting())return;const p=pdfReader.pages.get(state.page),z=Math.max(.25,Math.min(3,(p?.scale||1)*f));let option=$('#pdfZoom').querySelector('[data-custom]');if(!option){option=document.createElement('option');option.dataset.custom='true';$('#pdfZoom').append(option)}option.value=String(z);option.textContent=Math.round(z*100)+'%';$('#pdfZoom').value=String(z);pdfReader.setZoom(z);}
function editLinkedAnchor(id){const mark=state.marks.find(m=>m.id===id);if(mark){editMark(mark);return}dialog('<h2>Edit linked location</h2>');showUnlinkActions(id)}
function showUnlinkActions(id){
 const links=state.links.filter(l=>l.a===id||l.b===id);if(!links.length)return;
 const group=document.createElement('section'),title=document.createElement('h3');title.textContent='Cross-links';group.append(title);
 for(const link of links){const other=state.anchors.find(a=>a.id===(link.a===id?link.b:link.a)),card=state.cards.find(c=>c.id===other?.object);
 const dest=other?.type==='pdf'?(state.docs.find(d=>d.id===other.doc)?.name||'PDF')+' · p. '+other.page+(other.kind==='spot'?' · Page spot':other.text?' · '+other.text.slice(0,50):''):other?.type==='ink'?'Handwriting':(other?.text||card?.text||'Research note').slice(0,60);
 const button=document.createElement('button');button.textContent='Remove cross-link: '+dest;button.onclick=()=>{if(!state.links.includes(link))return;checkpoint();state.links=state.links.filter(l=>l!==link);renderBoard();save();$('#dialog').close();toast('Cross-link removed. Undo to restore it.')};group.append(button)}
 $('#dialogContent').append(group)
}
function editMark(mark){dialog(`<h2>Edit highlight</h2><label>Colour <input id="editMarkColor" type="color" value="${escape(mark.color||'#f4cf63')}"></label><label>Opacity <input id="editMarkOpacity" type="range" min="5" max="60" value="${Math.round((mark.opacity??.16)*100)}"><output id="editMarkValue">${Math.round((mark.opacity??.16)*100)}%</output></label><label>Style <select id="editMarkStyle"><option value="highlight">Highlight</option><option value="underline">Underline</option><option value="strike">Strikethrough</option></select></label><button id="applyMark">Apply changes</button><button id="deleteMark">Remove highlight</button><p>Removing a highlight keeps its existing source links.</p>`);$('#editMarkStyle').value=mark.style||'highlight';$('#editMarkOpacity').oninput=()=>$('#editMarkValue').textContent=$('#editMarkOpacity').value+'%';$('#applyMark').onclick=()=>{checkpoint();Object.assign(mark,{color:$('#editMarkColor').value,opacity:Number($('#editMarkOpacity').value)/100,style:$('#editMarkStyle').value});drawMarks();save();$('#dialog').close()};$('#deleteMark').onclick=()=>{checkpoint();state.marks=state.marks.filter(m=>m.id!==mark.id);drawMarks();save();$('#dialog').close()};showUnlinkActions(mark.id)}
function editComment(existing,position){dialog(`<h2>${existing?'Edit':'Add'} PDF comment</h2><textarea id="commentText" aria-label="PDF comment text" placeholder="Write your annotation…">${escape(existing?.text||'')}</textarea><button id="saveComment">Save comment</button>${existing?'<button id="deleteComment">Delete comment</button>':''}`);$('#commentText').focus();$('#saveComment').onclick=()=>{const text=$('#commentText').value.trim();if(!text){toast('Write a comment before saving.');return}checkpoint();if(existing)existing.text=text;else(state.pdfAnnotations??=[]).push({id:uid(),type:'comment',...position,text});pdfAnnotations.redraw();dualReader?.annotations.redraw();save();$('#dialog').close()};if(existing)$('#deleteComment').onclick=()=>{checkpoint();state.pdfAnnotations=state.pdfAnnotations.filter(a=>a.id!==existing.id);pdfAnnotations.redraw();dualReader?.annotations.redraw();save();$('#dialog').close()};}
let opening=0;
async function openDoc(id,page=1,prepared=null){
 if(!ready||isWriting()||erasePointer!==null)return;const owner=state,d=owner.docs.find(d=>d.id===id);if(!d)return;
 if(pdf&&state.active===id&&pdfReader.docId===id&&pdfReader.pages.size===pdf.numPages){await pdfReader.go(page);return}
 const n=++opening;selection=null;$('#selectionBar').hidden=true;
 try{const next=prepared||await loadFile(pdfjs,d.data);if(n!==opening||owner!==state){next.destroy();return}
 const old=pdf;pdfReader.reset();pdf=next;state.active=id;state.page=Math.max(1,Math.min(page,pdf.numPages));
 $('#empty').style.display='none';$('#pdfStack').hidden=false;$('#docName').textContent=d.name;$('#total').textContent='/ '+pdf.numPages;$('#pageNumber').max=pdf.numPages;renderDocs();
 await pdfReader.mount(pdf,id,state.page);old?.destroy();if(n===opening&&owner===state)save();
 }catch(e){if(n===opening&&owner===state)toast('Unable to open PDF: '+e.message)}
}
async function goPage(value){if(pdf)await pdfReader.go(value)}
$('#prev').onclick=()=>goPage(state.page-1);$('#next').onclick=()=>goPage(state.page+1);$('#pageNumber').onchange=e=>goPage(e.target.value);
$('#pdfZoom').onchange=e=>{if(!isWriting())pdfReader.setZoom(e.target.value)};
function drawMarks(focus){pdfReader.draw(focus);dualReader?.reader.draw(focus)}
if(navigator.maxTouchPoints>0){pdfReader.setTapMode(true);$('#selectText').classList.add('active');$('#selectText').setAttribute('aria-pressed','true');$('#readerFoot').textContent='Tap the first word, then the last word to select a passage.'}
$('#selectText').onclick=()=>{choosePdfTool('read');const enabled=!pdfReader.tapMode;pdfReader.setTapMode(enabled);$('#selectText').classList.toggle('active',enabled);$('#selectText').setAttribute('aria-pressed',String(enabled));toast(enabled?'Tap the first word, then the last word.':'Native selection enabled. Long-press a word; use Select text if needed.')};
// Selection is captured in state; toolbar buttons must keep normal click behavior.
$('#clearSelection').onclick=()=>{selection=null;$('#selectionBar').hidden=true;pdfReader.clearSelection();dualReader?.reader.clearSelection();getSelection()?.removeAllRanges()};
function highlightSettings(){if(dualReader&&selectionReader===dualReader.reader)return dualReader.highlightSettings();return {color:$('#highlightColor').value,opacity:Number($('#highlightOpacity').value)/100,style:$('#highlightStyle').value}}
function source(){if(!selection)return null;const a=structuredClone(selection);a.id=uid();state.anchors.push(a);state.marks.push({id:a.id,doc:a.doc,page:a.page,rects:a.rects,...highlightSettings()});return a}
$('#highlight').onclick=()=>{if(!selection)return;checkpoint();source();$('#clearSelection').click();drawMarks();save();toast('Passage highlighted')};
function newCard(text='',a=null){const pos=worldPoint({x:45+(state.cards.length%2)*35,y:55+(state.cards.length%3)*190},state.viewport),c={id:uid(),section:ensureNotebook(state).active,x:pos.x,y:pos.y,text,type:a?'excerpt':'note',source:a?.id};state.cards.push(c);return c}
const strokeIndex=new StrokeIndex();
const boardVisibility=new BoardVisibility($('#board'),$('#ink'),()=>state);boardVisibility.candidates=b=>strokeIndex.query(b);
new ResizeObserver(()=>boardVisibility.schedule()).observe($('#board'));
const lasso=installLasso($('#board'),()=>state,checkpoint,changed=>{for(const s of changed){const p=$(`[data-stroke="${s.id}"]`);if(p){p.setAttribute('d',boardPath(s));p.setAttribute('stroke-width',s.width)}strokeIndex.add(s)}boardVisibility.schedule();renderNotePins();save()},toast,clearBoardGestures,poly=>{let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;for(const p of poly){x=Math.min(x,p.x);y=Math.min(y,p.y);r=Math.max(r,p.x);b=Math.max(b,p.y)}return strokeIndex.query({x,y,r,b})});
function syncBoardTextMode(){const editable=tool==='text';$('#board').classList.toggle('inkWriting',['pen','marker','erase'].includes(tool));for(const ta of $$('#cards textarea')){ta.readOnly=!editable;if(!editable&&document.activeElement===ta)ta.blur();}}
function chooseBoardTool(next){lasso.clear();tool=next;$('#board').classList.toggle('lassoWriting',next==='lasso');if(next==='lasso')toast('Circle ink with Pencil. Drag a corner to resize; drag the centre + to move. Fingers pan and pinch.');syncBoardTextMode();$('#board').classList.toggle('textWriting',tool==='text');$$('[data-tool]').forEach(b=>{b.classList.toggle('active',b.dataset.tool===tool);b.setAttribute('aria-pressed',String(b.dataset.tool===tool))});}
function startBoardText(){if(!ready||isWriting())return;if(tool==='text'){return}checkpoint();const board=$('#board'),view={...state,cards:visibleItems(state,'cards'),strokes:visibleItems(state,'strokes')},card=boardTextNote(view,selected,{width:board.clientWidth,height:board.clientHeight});if(!state.cards.includes(card)){card.section=ensureNotebook(state).active;state.cards.push(card)}selected=card.id;state.viewport.x=20-card.x*state.viewport.z;state.viewport.y=20-card.y*state.viewport.z;chooseBoardTool('text');renderBoard();$(`[data-card="${card.id}"] textarea`)?.focus();save()}
$('#newNote').onclick=()=>{if(!ready||isWriting())return;checkpoint();const c=newCard();selected=c.id;chooseBoardTool('text');renderBoard();$(`[data-card="${c.id}"] textarea`)?.focus();save()};
$('#excerpt').onclick=()=>{if(!selection)return;checkpoint();const a=source(),c=newCard(a.text,a),b={id:uid(),type:'object',object:c.id};state.anchors.push(b);state.links.push({id:uid(),a:a.id,b:b.id,label:'Source'});drawMarks();renderBoard();save();toast('Excerpt connected to its source')};
$('#link').onclick=()=>{if(!selection)return;checkpoint();if(pending){const a=source();connectExisting(a);drawMarks();return}pending=source();updatePendingLink();renderBoard();drawMarks();save();toast('Select note text, tap handwriting, or choose a passage in another PDF in this case.')};
function registerPendingSpot(){if(pending?.kind==='spot'&&!state.anchors.some(a=>a.id===pending.id))state.anchors.push(pending)}
function linkSpot({doc,page,x,y}){if(!doc||!state.docs.some(d=>d.id===doc))return;const a={id:uid(),type:'pdf',kind:'spot',doc,page,text:'Page spot',rects:[{x,y,w:0,h:0,spot:true}]};choosePdfTool('read');$('#clearSelection').click();if(pending){checkpoint();connect(a)}else{pending=a;updatePendingLink();renderBoard();toast('Spot selected. Link it to a note, a passage, or another spot.')}}
function connectExisting(b){registerPendingSpot();state.links.push({id:uid(),a:pending.id,b:b.id,label:'Related'});pending=null;updatePendingLink();renderBoard();save();toast('PDF passages connected')}
function connect(b){if(!pending)return;registerPendingSpot();state.anchors.push(b);state.links.push({id:uid(),a:pending.id,b:b.id,label:'Related'});pending=null;updatePendingLink();renderBoard();save();toast('Bidirectional link created')}
let boardTransformFrame=0;
function scheduleBoardTransform(){if(!boardTransformFrame)boardTransformFrame=requestAnimationFrame(()=>{boardTransformFrame=0;transform()})}
function flushBoardTransform(){if(boardTransformFrame){cancelAnimationFrame(boardTransformFrame);boardTransformFrame=0;transform()}}
function transform(){boardVisibility.schedule();const v=state.viewport;paintNotebookBackground();$('#world').style.transform=`translate(${v.x}px,${v.y}px) scale(${v.z})`;$('#zoomLabel').textContent=Math.round(v.z*100)+'%';if(tool==='lasso')lasso.paint()}
function strokeHTML(s){return `<path data-stroke="${s.id}" d="${boardPath(s)}" fill="none" stroke="${s.color}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round" opacity="${s.opacity??(s.marker?.16:1)}" style="pointer-events:stroke"/>`}
function renderBoard(){renderNotebook();strokeIndex.reset(visibleItems(state,'strokes'));boardVisibility.order=new Map(state.strokes.map((s,i)=>[s.id,i]));lasso.clear();noteResizeObserver.disconnect();transform();$('#boardHint').hidden=!!(visibleItems(state,'cards').length||visibleItems(state,'strokes').length);$('#ink').replaceChildren();boardVisibility.reset();$('#cards').innerHTML=visibleItems(state,'cards').map(c=>{const a=state.anchors.find(a=>a.id===c.source),d=state.docs.find(d=>d.id===a?.doc);return `<article class="card ${c.type} ${c.handwritingText?'boardTextNote':''} ${c.id===selected?'selected':''}" data-card="${c.id}" style="left:${c.x}px;top:${c.y}px;${c.handwritingText?`width:${Number(c.textWidth)||280}px`: ''}"><div class="cardTop"><span>${c.type==='excerpt'?'↗ EXCERPT':(c.handwritingText?'✎ → TEXT':'✎ RESEARCH NOTE')}</span><div><button data-delete="${c.id}" title="Delete note">×</button></div></div>${c.type==='excerpt'?`<div class="quote">${escape(c.text)}</div>${a&&linkedDestinations(a.id).some(id=>state.anchors.some(t=>t.id===id&&t.object===c.id))?`<button class="source" data-source="${a?.id}">↗ ${escape(d?.name||'Missing source')} · p. ${a?.page||'?'}</button>`:''}`:`<textarea style="${c.handwritingText?`min-height:${Number(c.textHeight)||220}px`: ''}" placeholder="${c.handwritingText?'Write here with Apple Pencil…':'Start a thought…'}" aria-label="Research note">${escape(c.text)}</textarea>${pending?'<button class="confirmTextLink">Link selected text</button>':''}`}</article>`}).join('');syncBoardTextMode();renderNotePins();drawMarks();
$$('[data-source]').forEach(b=>b.onclick=()=>navigate(b.dataset.source));$$('[data-delete]').forEach(b=>b.onclick=e=>{e.stopPropagation();checkpoint();state.cards=state.cards.filter(c=>c.id!==b.dataset.delete);for(const a of state.anchors)if(a.object===b.dataset.delete)a.orphaned=true;renderBoard();save()});
$$('.card').forEach(el=>{const owner=state,c=owner.cards.find(c=>c.id===el.dataset.card),ta=el.querySelector('textarea');if(ta){ta.onfocus=()=>{selected=c.id;checkpoint()};ta.onscroll=()=>renderNotePins();noteResizeObserver.observe(ta);ta.oninput=()=>{if(tool!=='text'||owner!==state||!updateBoardText(owner,c,ta.value,remapRange))return;renderNotePins();save()};const confirm=el.querySelector('.confirmTextLink');if(confirm){confirm.onpointerdown=e=>e.preventDefault();confirm.onclick=()=>{if(!pending)return;const start=ta.selectionStart,end=ta.selectionEnd;if(start===end){toast('Select the words in this note first, then tap Link selected text.');return}connect({id:uid(),type:'text',object:c.id,start,end,text:ta.value.slice(start,end)})}}}el.querySelector('.cardTop').onpointerdown=e=>{if(e.target.closest('button'))return;e.stopPropagation();if(pending){connect({id:uid(),type:'object',object:c.id});return}checkpoint();selected=c.id;let x=e.clientX,y=e.clientY;const handle=e.currentTarget;handle.setPointerCapture(e.pointerId);handle.onpointermove=ev=>{c.x+=(ev.clientX-x)/state.viewport.z;c.y+=(ev.clientY-y)/state.viewport.z;x=ev.clientX;y=ev.clientY;el.style.left=c.x+'px';el.style.top=c.y+'px'};handle.onpointerup=()=>{handle.onpointermove=null;save()}}});
 }
let pointers=new Map(),gesture=null,pan=null,erasePointer=null;const linkPointers=new Set();
const boardGlide=new ScrollGlide({get scrollLeft(){return -state.viewport.x},set scrollLeft(v){state.viewport.x=-v;scheduleBoardTransform()},get scrollTop(){return -state.viewport.y},set scrollTop(v){state.viewport.y=-v;scheduleBoardTransform()}},()=>state.id);
function clearBoardGestures(){boardGlide.stop();flushBoardTransform();const ids=[...pointers.keys()];pointers.clear();gesture=null;pan=null;for(const id of ids)if($('#board').hasPointerCapture(id))$('#board').releasePointerCapture(id);}
const local=e=>{const b=$('#board').getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top}};
function eraseBoard(e){const p=worldPoint(local(e),state.viewport),radius=9/state.viewport.z;const removed=strokeIndex.around(p,radius+3).filter(s=>hitsStroke(p,s,Math.max(radius,s.width/2+3)));if(!removed.length)return;state.strokes=state.strokes.filter(s=>!removed.includes(s));for(const item of removed){strokeIndex.remove(item.id);const path=$(`[data-stroke="${item.id}"]`);path?.remove()}renderNotePins()}
$('#board').onpointerdown=e=>{
 boardGlide.stop();flushBoardTransform();tracePointer('board-down-enter',e,{tool,active:boardStroke.active?.pointerId??null});
 if(e.target.closest('.zoom,.linkPin,.linkPopover')||(e.target.closest('.card')&&!(tool==='text'&&e.pointerType==='touch'))||(e.button!==0&&e.pointerType!=='pen')){tracePointer('board-down-rejected',e,{reason:'control-target-or-button'});return;}
 if(pending){e.preventDefault();linkPointers.add(e.pointerId);const point=worldPoint(local(e),state.viewport),near=new Set(strokeIndex.around(point,14/state.viewport.z)),stroke=[...state.strokes].reverse().find(s=>near.has(s)&&hitsStroke(point,s,Math.max(s.width/2,14/state.viewport.z)));if(stroke)connect({id:uid(),type:'ink',stroke:stroke.id});else toast('Tap near a handwritten stroke, or select words in a note.');return}
 if(boardStroke.active&&e.pointerType!=='touch')end({pointerId:boardStroke.active.pointerId,type:'recover'});if(erasePointer!==null&&e.pointerType!=='touch')end({pointerId:erasePointer,type:'recover'});if(boardStroke.active||erasePointer!==null||lasso.active){tracePointer('board-down-rejected',e,{reason:'active-pointer'});return;}
 if(tool==='text'&&e.pointerType!=='touch')return; // Pencil goes to Scribble; fingers use board gestures.
 const p=local(e),draw=e.pointerType!=='touch'&&['pen','marker','erase'].includes(tool)&&(!$('#penOnly').checked||e.pointerType==='pen');
 if(draw){e.preventDefault();clearBoardGestures();$('#board').setPointerCapture(e.pointerId);
 if(tool==='erase'){checkpoint();erasePointer=e.pointerId;eraseBoard(e);return}
 const w=worldPoint(p,state.viewport),stroke={id:uid(),section:ensureNotebook(state).active,points:[w],color:$('#color').value,width:Number($('#width').value)*(tool==='marker'?4:1),marker:tool==='marker',opacity:tool==='marker'?.16:1};
 const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.dataset.stroke=stroke.id;for(const [k,v]of Object.entries({d:`M${w.x},${w.y}`,fill:'none',stroke:stroke.color,'stroke-width':stroke.width,'stroke-linecap':'round','stroke-linejoin':'round',opacity:stroke.opacity}))path.setAttribute(k,String(v));path.style.pointerEvents='stroke';const live=new LiveInk($('#board'),stroke.color,stroke.width*state.viewport.z,stroke.opacity);live.add(p);
 tracePointer('board-start-accepted',e);boardStroke.start(e.pointerId,{stroke,path,live,tail:`M${w.x},${w.y}`});$('#boardHint').hidden=true;return;}
 if(e.pointerType==='pen'){tracePointer('board-down-rejected',e,{reason:'pan-tool'});return;} // Pencil never participates in finger gestures.
 if(tool==='text'&&document.activeElement?.closest('#cards textarea'))document.activeElement.blur();
 pointers.set(e.pointerId,p);$('#board').setPointerCapture(e.pointerId);
 if(pointers.size===2){pan=null;const [a,b]=[...pointers.values()];gesture={distance:Math.hypot(a.x-b.x,a.y-b.y)||1,z:state.viewport.z,world:worldPoint({x:(a.x+b.x)/2,y:(a.y+b.y)/2},state.viewport)}}else pan={id:e.pointerId,...p,time:e.timeStamp,vx:0,vy:0};
};
$('#board').onpointermove=e=>{
 if(linkPointers.has(e.pointerId))return;
 if((tool==='text'&&e.pointerType!=='touch')||(e.target.closest('textarea,input')&&!(tool==='text'&&e.pointerType==='touch')))return;
 if(e.pointerType==='pen'&&(e.buttons&1)&&!boardStroke.active&&erasePointer===null&&['pen','marker','erase'].includes(tool))$('#board').onpointerdown(e);
 if(boardStroke.owns(e.pointerId)){e.preventDefault();const a=boardStroke.active.data,rect=$('#board').getBoundingClientRect();for(const ev of samples(e)){const point={x:ev.clientX-rect.left,y:ev.clientY-rect.top},p=worldPoint(point,state.viewport);a.stroke.points.push(p);a.live.add(point);}return}
 if(erasePointer===e.pointerId){e.preventDefault();eraseBoard(e);return}if(boardStroke.active||erasePointer!==null||lasso.active||!pointers.has(e.pointerId))return;
 const p=local(e);pointers.set(e.pointerId,p);if(gesture&&pointers.size===2){const [a,b]=[...pointers.values()],z=Math.min(4,Math.max(.2,gesture.z*Math.hypot(a.x-b.x,a.y-b.y)/gesture.distance));state.viewport={z,x:(a.x+b.x)/2-gesture.world.x*z,y:(a.y+b.y)/2-gesture.world.y*z};scheduleBoardTransform()}else if(pan?.id===e.pointerId){state.viewport.x+=p.x-pan.x;state.viewport.y+=p.y-pan.y;const dt=e.timeStamp-pan.time;pan={id:e.pointerId,...p,time:e.timeStamp,vx:dt>0?(p.x-pan.x)/dt:0,vy:dt>0?(p.y-pan.y)/dt:0};scheduleBoardTransform()}
};
function end(e){
 tracePointer('board-end-enter',e,{active:boardStroke.active?.pointerId??null});
 if(e.type==='lostpointercapture'&&$('#board').hasPointerCapture(e.pointerId))return;
 const endedPan=pan?.id===e.pointerId?pan:null;linkPointers.delete(e.pointerId);const wasGesturePointer=pointers.delete(e.pointerId);if(pointers.size<2)gesture=null;if(pan?.id===e.pointerId||!pointers.size)pan=null;if(wasGesturePointer&&pointers.size===1){const [id,p]=[...pointers][0];pan={id,...p};}
 if(boardStroke.owns(e.pointerId)){const a=boardStroke.finish(e.pointerId);if($('#board').hasPointerCapture(e.pointerId))$('#board').releasePointerCapture(e.pointerId);if(e.type==='pointerup'){a.stroke.points.push(worldPoint(local(e),state.viewport));a.live.add(local(e));}const owner=state;owner.strokes.push(a.stroke);strokeIndex.add(a.stroke);boardVisibility.order?.set(a.stroke.id,owner.strokes.length-1);a.live.retire(()=>{if(state===owner&&owner.strokes.includes(a.stroke)&&sectionOf(owner,a.stroke)===ensureNotebook(owner).active){if(a.stroke.points.length===1)a.stroke.points=[...a.stroke.points,{...a.stroke.points[0],x:a.stroke.points[0].x+.01}];a.path.setAttribute('d',boardPath(a.stroke));$(`[data-stroke="${a.stroke.id}"]`)?.remove();$('#ink').append(a.path);boardVisibility.add(a.stroke,a.path)}rememberStroke('strokes',a.stroke,owner);save()});}
 else if(erasePointer===e.pointerId){erasePointer=null;$('#boardHint').hidden=!!(visibleItems(state,'cards').length||visibleItems(state,'strokes').length);save()}
 else if(wasGesturePointer){if(e.type==='pointerup'&&endedPan&&!pointers.size&&e.timeStamp-endedPan.time<80)boardGlide.start(-endedPan.vx,-endedPan.vy);flushBoardTransform();save()}
 if($('#board').hasPointerCapture(e.pointerId))$('#board').releasePointerCapture(e.pointerId);
}
window.addEventListener('pointerup',end,true);window.addEventListener('pointercancel',end,true);$('#board').addEventListener('lostpointercapture',end);$('#board').oncontextmenu=e=>{if(!e.target.closest('textarea,input'))e.preventDefault()};
$$('[data-tool]').forEach(b=>b.onclick=()=>{if(isWriting())return;if(b.dataset.tool==='text')startBoardText();else chooseBoardTool(b.dataset.tool)});
function zoom(f){if(isWriting())return;if(tool==='text'&&document.activeElement?.closest('#cards textarea'))document.activeElement.blur();const b=$('#board'),p={x:b.clientWidth/2,y:b.clientHeight/2},w=worldPoint(p,state.viewport),z=Math.max(.2,Math.min(4,state.viewport.z*f));state.viewport={z,x:p.x-w.x*z,y:p.y-w.y*z};transform();save()}$('#zoomIn').onclick=()=>zoom(1.2);$('#zoomOut').onclick=()=>zoom(1/1.2);$('#home').onclick=()=>{const c=visibleItems(state,'cards')[0],s=visibleItems(state,'strokes')[0]?.points[0];state.viewport={x:30-(c?.x??s?.x??0),y:30-(c?.y??s?.y??0),z:1};transform();save()};$('#board').onwheel=e=>{if(e.target.closest('textarea')&&!e.ctrlKey)return;e.preventDefault();if(e.ctrlKey)zoom(e.deltaY<0?1.05:1/1.05);else{state.viewport.x-=e.deltaX;state.viewport.y-=e.deltaY;transform();save()}};
async function navigate(id){if(isWriting())return;const owner=state;closeLinkPopover();const a=state.anchors.find(a=>a.id===id);if(!a||a.orphaned){toast('This anchor needs repair because its content was deleted or edited.');return}back.push({doc:state.active,page:state.page,section:ensureNotebook(state).active,viewport:{...state.viewport}});if(a.type==='pdf'){if($('#reader').style.display==='none')$('[data-mode=split]').click();if(dualReader?.visible&&dualReader.reader.docId===a.doc){await dualReader.reader.go(a.page,a.rects[0]);drawMarks(a.id)}else{await openDoc(a.doc,a.page);if(owner!==state)return;drawMarks(a.id);await pdfReader.go(a.page,a.rects[0]);}}else{const c=state.cards.find(c=>c.id===a.object),s=state.strokes.find(s=>s.id===a.stroke),p=c||s?.points[0];if(!p){toast('Destination no longer exists');return}switchNotebookSection(sectionOf(state,c||s));if($('#notes').style.display==='none')$('[data-mode=split]').click();state.viewport={x:50-p.x,y:70-p.y,z:1};selected=c?.id;renderBoard();if(a.type==='text'){const ta=$(`[data-card="${c.id}"] textarea`);ta.focus();ta.setSelectionRange(a.start,a.end)}}$('#readerFoot').innerHTML='<button id="back" style="padding:0;min-height:0">← Back to previous location</button>';$('#back').onclick=async()=>{const b=back.pop();if(!b)return;if(b.section)switchNotebookSection(b.section);state.viewport=b.viewport;renderBoard();if(b.doc)await openDoc(b.doc,b.page)};save()}
function dialog(html){$('#dialogContent').innerHTML=html;$('#dialog').showModal()}$('#closeDialog').onclick=()=>$('#dialog').close();
function linkedDestinations(id){return [...new Set(state.links.filter(l=>l.a===id||l.b===id).map(l=>l.a===id?l.b:l.a))]}
function closeLinkPopover(){$('#linkPopover')?.remove()}
function openAnchorLinks(id,button){
 const targets=linkedDestinations(id);if(targets.length===1){navigate(targets[0]);return}if(!targets.length)return;
 closeLinkPopover();const pop=document.createElement('div');pop.id='linkPopover';pop.className='linkPopover';pop.setAttribute('role','dialog');pop.setAttribute('aria-label','Linked references');
 const title=document.createElement('strong');title.textContent='Linked references';pop.append(title);
 for(const target of targets){const a=state.anchors.find(a=>a.id===target),b=document.createElement('button');b.textContent=a?.type==='pdf'?(state.docs.find(d=>d.id===a.doc)?.name||'PDF')+' · p. '+a.page:a?.type==='text'?'Note: '+a.text:a?.type==='ink'?'Handwritten note':'Research note';b.onclick=()=>navigate(target);pop.append(b)}
 const close=document.createElement('button');close.textContent='Close';close.onclick=closeLinkPopover;pop.append(close);document.body.append(pop);
 const r=button.getBoundingClientRect();pop.style.left=Math.max(8,Math.min(innerWidth-pop.offsetWidth-8,r.left))+'px';pop.style.top=Math.max(8,Math.min(innerHeight-pop.offsetHeight-8,r.bottom+6))+'px';
}
document.addEventListener('pointerdown',e=>{if(e.pointerType==='pen')return;if(!e.target.closest('.linkPopover,.linkPin'))closeLinkPopover()});document.addEventListener('keydown',e=>{if(e.key==='Escape')closeLinkPopover()});
function makePin(a){const pin=document.createElement('button');pin.className='linkPin';pin.textContent='⌁';pin.dataset.anchor=a.id;pin.title='Open linked reference';pin.setAttribute('aria-label',a.type==='text'?'Linked note text: '+a.text:a.type==='ink'?'Linked handwriting':'Linked note');pin.onpointerdown=e=>e.stopPropagation();pin.onclick=e=>{e.stopPropagation();openAnchorLinks(a.id,pin)};return pin}
function textAnchorPosition(ta,offset){
 const mirror=document.createElement('div'),style=getComputedStyle(ta);
 for(const key of ['fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','paddingTop','paddingRight','paddingBottom','paddingLeft','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','boxSizing','wordSpacing','tabSize'])mirror.style[key]=style[key];
 Object.assign(mirror.style,{position:'fixed',left:'-10000px',top:'0',width:ta.clientWidth+'px',whiteSpace:'pre-wrap',overflowWrap:'break-word',visibility:'hidden'});
 mirror.textContent=ta.value.slice(0,offset);const end=document.createElement('span');end.textContent='\u200b';mirror.append(end);document.body.append(mirror);
 const result={x:end.offsetLeft-ta.scrollLeft,y:end.offsetTop-ta.scrollTop};mirror.remove();return result;
}
function renderNotePins(){
 const connected=new Set(state.links.flatMap(l=>[l.a,l.b])),strokes=new Map(visibleItems(state,'strokes').map(s=>[s.id,s])),linkedInk=new Set(state.anchors.filter(a=>a.type==='ink'&&!a.orphaned&&connected.has(a.id)).map(a=>a.stroke));
 boardVisibility.linked=linkedInk;$$('[data-stroke]').forEach(el=>el.classList.toggle('linkedInk',linkedInk.has(el.dataset.stroke)));
 $$('.notePins').forEach(el=>el.remove());$('#inkPins').replaceChildren();
 for(const a of state.anchors){if(a.orphaned||!connected.has(a.id))continue;
 if(a.type==='ink'){const s=strokes.get(a.stroke),p=s?.points[0];if(!p)continue;const pin=makePin(a);pin.style.left=p.x+10+'px';pin.style.top=p.y-28+'px';$('#inkPins').append(pin);continue}
 if(!a.object)continue;const card=$(`[data-card="${a.object}"]`);if(!card)continue;
 let overlay=card.querySelector('.notePins');if(!overlay){overlay=document.createElement('div');overlay.className='notePins';card.append(overlay)}
 const pin=makePin(a),ta=card.querySelector('textarea');let x=card.clientWidth-68,y=7;
 if(a.type==='text'&&ta){const point=textAnchorPosition(ta,a.end);x=Math.min(ta.clientWidth-30,Math.max(0,point.x+4));y=ta.offsetTop+point.y;if(y<ta.offsetTop||y>ta.offsetTop+ta.clientHeight-24)continue;}
 pin.style.left=x+'px';pin.style.top=y+'px';overlay.append(pin);
 }
}
let libraryPreference=null;try{libraryPreference=localStorage.getItem('margin-library')}catch{}
let libraryVisible=libraryPreference===null?false:libraryPreference==='open';
function updateLibrary(){document.body.classList.toggle('library-open',libraryVisible);document.body.classList.toggle('library-hidden',!libraryVisible);$('#libraryToggle').setAttribute('aria-expanded',String(libraryVisible));$('#libraryToggle').title=libraryVisible?'Hide library':'Show library';$('#libraryToggle').setAttribute('aria-label',libraryVisible?'Hide library':'Show library');}
$('#libraryToggle').onclick=()=>{libraryVisible=!libraryVisible;updateLibrary();try{localStorage.setItem('margin-library',libraryVisible?'open':'closed')}catch{}};updateLibrary();
$('#search').onsubmit=async e=>{e.preventDefault();if(!pdf)return;const q=$('#query').value.trim().toLowerCase();if(!q)return;const n=++searchId,doc=pdf,id=state.active;$('#results').textContent='Searching…';let hits=[];for(let i=1;i<=doc.numPages;i++){try{const p=await doc.getPage(i),t=(await p.getTextContent()).items.map(x=>x.str).join(' '),at=t.toLowerCase().indexOf(q);if(at>=0)hits.push({page:i,text:t.slice(Math.max(0,at-30),at+100)});if(n!==searchId)return}catch{return}}$('#results').innerHTML=hits.length?hits.map(h=>`<button data-result="${h.page}"><b>Page ${h.page}</b><br>${escape(h.text)}</button>`).join(''):'No matches found';$$('[data-result]').forEach(b=>b.onclick=()=>state.active===id?goPage(+b.dataset.result):openDoc(id,+b.dataset.result))};
$('#backup').onclick=async()=>{if(!ready)return;const button=$('#backup');button.disabled=true;try{const blob=await backupBlob(library),name='Margin-All-Cases-'+new Date().toISOString().slice(0,10)+'.json';if(await exportOnIOS(blob,name))return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){toast('Backup did not complete: '+(e.message||e))}finally{button.disabled=false}};
$('#restore').onclick=()=>$('#restoreFile').click();$('#restoreFile').onchange=restoreBackup;
$('#project').oninput=e=>{state.name=e.target.value.trim()||'Untitled case';renderCases();save()};$('#theme').onclick=()=>document.body.classList.toggle('light');
$$('[data-mode]').forEach(b=>b.onclick=()=>{const m=b.dataset.mode;$('#reader').style.display=m==='notes'?'none':'flex';$('#notes').style.display=m==='pdf'?'none':'flex';$('#divider').style.display=m==='split'?'block':'none';$('#reader').style.width=m==='pdf'?'100%':'54%';$('#reader').style.height=m==='pdf'?'100%':'';$$('[data-mode]').forEach(t=>t.classList.toggle('active',t===b))});
installDivider($('#divider'),$('#panes'),$('#reader'));
installPdfScrollbar($('#pdfArea'),$('#pdfStack'),()=>pdfAnnotations?.glide.stop());
$('#help').onclick=()=>dialog('<h2>A little room for big ideas.</h2><ol><li>Create or select a case folder in the library, then import its PDFs. Each case has one shared research board.</li><li>Long-press PDF text and adjust the handles, or enable Select text and tap the first and last words. Then highlight it or send it to your board.</li><li>Add a note, or use the pen to write on the board.</li><li>To connect a passage, choose Link passage, then choose a passage in another PDF in this case, select note text, tap a note header, or tap a handwritten stroke.</li><li>Tap the ⌁ symbol beside a linked passage or note to jump to its destination.</li><li>Download a backup to preserve PDFs, ink and links together.</li></ol><p><b>Foundation release.</b> Continuous reader, local storage, typed notes, canvas ink, passage excerpts and links. Rich text, native annotated PDF export and OCR are not implemented yet. Lasso uses Pencil or mouse; fingers pan and pinch. Ink links currently target one stroke. Editing inside a linked text range marks it for repair.</p><p>Use pen-only mode to avoid mouse ink. Touch pans the board. Hardware palm rejection and pressure/tilt need further device testing.</p>');
init();

// Each drawing tool remembers its own colour and width on both surfaces.
function independentTools(buttons,color,width){const values={pen:{color:color.value,width:width.value},marker:{color:'#f4cf63',width:width.value}};let current='pen';color.addEventListener('input',()=>{values[current].color=color.value});width.addEventListener('change',()=>{values[current].width=width.value});for(const b of buttons)b.addEventListener('click',()=>{const next=b.dataset.pdfTool||b.dataset.tool;if(!values[next])return;values[current]={color:color.value,width:width.value};current=next;color.value=values[next].color;width.value=values[next].width;});}
for(const id of ['width','pdfInkWidth']){const select=$('#'+id),value=select.value;select.replaceChildren(...penSizes.map(size=>{const o=document.createElement('option');o.value=String(size);o.textContent=size+' px';return o}));select.value=value;}
independentTools($$('[data-tool]'),$('#color'),$('#width'));independentTools($$('[data-pdf-tool]'),$('#pdfInkColor'),$('#pdfInkWidth'));
// Prevent rapid Pencil taps from invoking browser text selection outside reading.
document.addEventListener('selectstart',e=>{if(!e.target.closest('textarea,input')&&!e.target.closest(':is(#pdfArea,#pdfArea2):not(.annotating):not(.tapSelect) .textLayer'))e.preventDefault()});

installTrace(()=>({boardTool:tool,boardActive:boardStroke.active?.pointerId??null,boardFingers:pointers.size,boardGesture:!!gesture,boardLasso:lasso.active,boardPan:!!pan,pdfTool:pdfAnnotations.tool,pdfActive:pdfAnnotations.session.active?.pointerId??null,pdfFingers:pdfAnnotations.touches.size,pdfPinch:!!pdfAnnotations.pinch}));

installStylusTouchGuard($("#board"),()=>["pen","marker","erase","lasso"].includes(tool),event=>trace("native-stylus-gesture-cancelled",{surface:"board",event}));
installStylusTouchGuard($("#pdfArea"),()=>["pen","marker","erase"].includes(pdfAnnotations.tool),event=>trace("native-stylus-gesture-cancelled",{surface:"pdf",event}));

initWorkspaceUI(isWriting);
installNotebook();
dualReader=installDualReader({getCase:()=>state,isWriting,canChange:libraryAvailable,toast,checkpoint,
 onSelection:(value,reader)=>{selectionReader=reader;pdfReader.clearSelection();selection=value;$('#selectionBar').hidden=!value;if(value)$('#selectionLabel').textContent='Second PDF · page '+value.page+' · Passage selected'},
 clearSelection:()=>$('#clearSelection').click(),openAnchorLinks,editLinkedAnchor,editComment,editMark,onSpot:linkSpot,
 commit:a=>{const owner=state;owner.pdfAnnotations.push(a);setTimeout(()=>{rememberStroke('pdfAnnotations',a,owner);pdfAnnotations.redraw();save()},0)},
 remove:ids=>{state.pdfAnnotations=state.pdfAnnotations.filter(a=>!ids.includes(a.id))},
 changed:()=>{pdfAnnotations.redraw();dualReader?.annotations.redraw();save()},undo:()=>travel(history,future),redo:()=>travel(future,history)
});
installCasesUI();
reviewUI=installCaseReview({getCase:()=>state,canOpen:()=>{if(!libraryAvailable()||homeBusy)return false;boardGlide.stop();flushBoardTransform();pdfAnnotations.glide.stop();return true},save,navigate:async({doc,page})=>{if($('#reader').style.display==='none')$('[data-mode=split]').click();await openDoc(doc,page);await pdfReader.go(page)},toast});
homeUI=createScreenRouter({homeActions:{getLibrary:()=>library,isReady:()=>ready,openCase:enterCase,createCase:()=>caseNameDialog(),renameCase:c=>caseNameDialog(c),deleteCase:c=>deleteCase(c),backup:()=>$('#backup').click(),restore:()=>$('#restore').click()}}).home;homeUI.show();

function installCasesUI(){
 const controls=document.createElement('div');controls.id='caseControls';controls.innerHTML='<div class="caseHeading"><strong>CASE FOLDERS</strong><button id="newCase" title="Create a case folder">＋ New case</button></div><div id="caseList" role="list" aria-label="Case folders"></div><div class="caseDocumentsHeading"><span id="caseDocumentsLabel">DOCUMENTS</span><div><button id="renameCase" title="Rename this case">Rename</button><button id="deleteCase" class="deleteItem" title="Delete this case">Delete case</button></div></div>';
 $('#library').insertBefore(controls,$('#upload'));
 const badge=document.createElement('button');badge.id='caseBadge';badge.title='Open case folders';badge.setAttribute('aria-label','Open case folders');$('header').insertBefore(badge,$('header .tabs'));badge.onclick=showHome;badge.textContent='⌂ Home';
 const linkStatus=document.createElement('div');linkStatus.id='caseLinkStatus';linkStatus.hidden=true;linkStatus.innerHTML='<span></span><button id="chooseLinkDocument">Choose PDF</button><button id="cancelCaseLink">Cancel</button>';$('#reader').insertBefore(linkStatus,$('#selectionBar'));
 $('#chooseLinkDocument').onclick=()=>{if(!libraryVisible)$('#libraryToggle').click()};$('#cancelCaseLink').onclick=()=>{pending=null;updatePendingLink();renderBoard()};
 $('#deleteCase').onclick=()=>deleteCase();$('#newCase').onclick=()=>caseNameDialog();$('#renameCase').onclick=()=>caseNameDialog(state);
 $('#backup').textContent='↓ Backup all cases';$('#restore').textContent='↑ Restore cases';$('#project').setAttribute('aria-label','Case name');$('.workspaceMenuBody>label').textContent='CURRENT CASE';$('#upload').textContent='＋ Add PDFs to case';
 renderCases();updatePendingLink();
}
function renderCases(){if(!$('#caseList'))return;
 homeUI?.render();$('#caseBadge').textContent='⌂ Home';$('#caseBadge').title='Return to case library';$('#caseDocumentsLabel').textContent='PDFs · '+state.name;
}
function caseNameDialog(existing=null){if(!ready)return;dialog(`<h2>${existing?'Rename case':'New case folder'}</h2><label for="caseNameInput">Case name</label><input id="caseNameInput" maxlength="120" placeholder="e.g. Sharma v. ABC Insurance" value="${escape(existing?.name||'')}"><p>All PDFs in this case share one right-side notepad. Links stay within this case.</p><button id="saveCaseName">${existing?'Save name':'Create case'}</button>`);$('#caseNameInput').focus();$('#saveCaseName').onclick=async()=>{const name=$('#caseNameInput').value.trim();if(!name){toast('Enter a case name.');return}if(isWriting()||erasePointer!==null){toast('Finish your stroke first.');return}if(existing){existing.name=name;$('#project').value=state.name;renderCases();save();$('#dialog').close()}else{const c=newCase(name);library.cases.push(c);$('#dialog').close();await enterCase(c.id);save()}};$('#caseNameInput').onkeydown=e=>{if(e.key==='Enter')$('#saveCaseName').click()};}
function updatePendingLink(){if(pending&&tool==='lasso')chooseBoardTool('pan');pdfReader.pendingSpot=pending?.kind==='spot'?pending:null;if(dualReader)dualReader.reader.pendingSpot=pdfReader.pendingSpot;if(!$('#caseLinkStatus'))return;$('#caseLinkStatus').hidden=!pending;$('#link').textContent=pending?'⌁ Finish link':'⌁ Link passage';if(pending){const d=state.docs.find(d=>d.id===pending.doc);$('#caseLinkStatus span').textContent='Linking from '+(d?.name||'PDF')+' · p. '+pending.page+'. Choose notes, another passage, or Link spot in this case.';}}
function resetCaseView(){dualReader?.close();reviewUI?.close();pdfAnnotations.glide.stop();boardGlide.stop();flushBoardTransform();
 if(tool==='text')chooseBoardTool('pan');
 ++opening;++searchId;selection=null;pending=null;selected=null;back=[];closeLinkPopover();getSelection()?.removeAllRanges();
 // Clear gestures before releasing their captures; no pen session is interrupted.
 const boardIds=[...pointers.keys()];pointers.clear();gesture=null;pan=null;linkPointers.clear();for(const id of boardIds)if($('#board').hasPointerCapture(id))$('#board').releasePointerCapture(id);
 const pdfIds=[...pdfAnnotations.touches.keys()];pdfAnnotations.touches.clear();pdfAnnotations.pinch=null;for(const id of pdfIds)if($('#pdfArea').hasPointerCapture(id))$('#pdfArea').releasePointerCapture(id);
 pdfReader.reset();pdfReader.docId=null;pdfReader.pdf=null;pdfReader.inkPage=null;$('#pdfStack').style.transform='';const old=pdf;pdf=null;old?.destroy();
 $('#pdfStack').hidden=true;$('#empty').style.display='';$('#docName').textContent='Document reader';$('#total').textContent='/ 0';$('#pageNumber').value=1;$('#pageNumber').max=1;$('#selectionBar').hidden=true;$('#results').replaceChildren();$('#query').value='';$('#readerFoot').replaceChildren();updatePendingLink();
}
async function switchCase(id){if(!ready)return;if(id===state.id){renderDocs();renderBoard();if(state.active&&!pdf)await openDoc(state.active,state.page);return;}const next=library.cases.find(c=>c.id===id);if(!next)return;if(isWriting()||erasePointer!==null){toast('Finish your stroke before switching cases.');return}
 caseHistories.set(state.id,{history,future});resetCaseView();state=next;library.activeCase=id;const h=caseHistories.get(id)||{history:[],future:[]};history=h.history;future=h.future;$('#project').value=state.name;
 renderCases();renderDocs();renderBoard();save();if(state.active)await openDoc(state.active,state.page);
}

async function showHome(){
 if(!libraryAvailable()||homeBusy)return;homeBusy=true;boardGlide.stop();flushBoardTransform();
 try{state.readerView={doc:state.active,page:state.page,top:$('#pdfArea').scrollTop,left:$('#pdfArea').scrollLeft,zoom:pdfReader.zoom};clearTimeout(saveTimer);if(!await flushSave())return;resetCaseView();$('#ink').replaceChildren();$('#cards').replaceChildren();$('#inkPins').replaceChildren();boardVisibility.entries=[];strokeIndex.reset([]);homeUI.show()}finally{homeBusy=false}
}
async function enterCase(id){
 if(!ready||homeBusy||operationBusy)return;homeBusy=true;
 try{clearTimeout(saveTimer);if(!await flushSave())return;homeUI.hide();await new Promise(requestAnimationFrame);await switchCase(id);const view=state.readerView;if(view&&view.doc===state.active&&pdf){if(view.zoom!==pdfReader.zoom)await pdfReader.setZoom(view.zoom);$('#pdfArea').scrollTop=view.top;$('#pdfArea').scrollLeft=view.left}state.lastOpened=Date.now();renderCases();save()}catch(e){toast('Could not open case: '+e.message);homeUI.show()}finally{homeBusy=false}
}

// All destructive library operations persist atomically before changing the UI.
function confirmAction(title,message,label){
 return new Promise(resolve=>{
  dialog(`<h2>${escape(title)}</h2><p>${escape(message)}</p><div class="dialogActions"><button id="cancelAction">Cancel</button><button id="confirmAction" class="primary">${escape(label)}</button></div>`);
  const modal=$('#dialog');let accepted=false;modal.addEventListener('close',()=>resolve(accepted),{once:true});
  $('#cancelAction').onclick=()=>modal.close();$('#confirmAction').onclick=()=>{accepted=true;modal.close()};
 });
}
function showOperation(title){
 dialog(`<h2>${escape(title)}</h2><p id="operationStatus" role="status">Preparing…</p><progress id="operationProgress" max="100" value="0"></progress><p>Keep Margin open until this finishes. Your existing cases stay in place until the new data is saved.</p>`);
 $('#closeDialog').hidden=true;$('#dialog').oncancel=e=>e.preventDefault();
}
function endOperation(){operationBusy=false;$('#closeDialog').hidden=false;$('#dialog').oncancel=null;$('#dialog').close();}
function libraryAvailable(){if(!ready||operationBusy||importing||isWriting()||erasePointer!==null||pointers.size||dualReader?.touching||pdfAnnotations?.touches.size){toast('Finish the current operation first.');return false}return true;}
async function persistReplacement(next,removeIds=[]){
 const tx=db.transaction(['projects','documents'],'readwrite');
 tx.objectStore('projects').put(caseMetadata(next),'current');
 for(const id of removeIds)tx.objectStore('documents').delete(id);
 await transactionDone(tx);
}
async function displayLibrary(next){
 incrementalStore?.invalidate();resetCaseView();library=next;state=activeCase(library);caseHistories.clear();history=[];future=[];
 savedDocuments.clear();for(const d of allDocuments(library))savedDocuments.add(d.id);
 $('#project').value=state.name;renderDocs();$('#saved').textContent='✓ Saved on device';
 if(homeUI?.visible){homeUI.render();return}renderBoard();if(state.active)await openDoc(state.active,state.page);
}
async function deleteDocument(id){
 if(!libraryAvailable())return;const owner=state,d=owner.docs.find(d=>d.id===id);if(!d)return;
 if(!await confirmAction('Delete PDF?',`Delete “${d.name}”, its page/margin annotations and links to this PDF? Shared notes, handwriting and excerpt text will stay. This cannot be undone. Export a backup first if needed.`,'Delete PDF'))return;
 if(!libraryAvailable()||state!==owner)return;
 clearTimeout(saveTimer);if(!await flushSave())return;operationBusy=true;showOperation('Deleting PDF');
 try{const next={...library,cases:library.cases.map(c=>c===owner?withoutDocument(c,id):c)};await persistReplacement(next,[id]);await displayLibrary(next);toast('PDF deleted. Shared notes kept.');}catch(e){toast('Could not delete PDF: '+e.message)}finally{endOperation();save()}
}

async function deleteCase(target=state){
 if(!libraryAvailable())return;const owner=target;
 if(!await confirmAction('Delete case?',`Delete “${owner.name}” and all ${owner.docs.length} PDFs, annotations, shared notes and links in it? This cannot be undone. Export a backup first if needed.`,'Delete case'))return;
 if(!libraryAvailable()||!library.cases.includes(owner))return;
 clearTimeout(saveTimer);if(!await flushSave())return;operationBusy=true;showOperation('Deleting case');
 try{const next=withoutCase(library,owner.id);await persistReplacement(next,owner.docs.map(d=>d.id));await displayLibrary(next);toast('Case deleted.');}catch(e){toast('Could not delete case: '+e.message)}finally{endOperation();save()}
}

async function restoreBackup(event){
 const input=event.target,file=input.files[0];if(!file)return;
 let committed=false,started=false;const staged=[];
 try{
  if(!libraryAvailable())return;
  if(!await confirmAction('Restore all cases?',`Replace all current cases with “${file.name}”? Export your current cases first if you want to keep them.`,'Restore backup'))return;
  if(!libraryAvailable())return;clearTimeout(saveTimer);if(!await flushSave())return;
  operationBusy=true;started=true;showOperation('Restoring backup');
  const ids=new Map();let count=0;
  const parsed=await readBackup(file,{
   onProgress:f=>{$('#operationProgress').value=Math.min(95,Math.round(f*95));$('#operationStatus').textContent=`Reading backup: ${Math.round(f*100)}% · ${count} PDFs saved`;},
   onDocument:async d=>{
    if(typeof d.id!=='string'||ids.has(d.id)||!(d.data instanceof Blob)||!d.data.size)throw Error('Invalid or duplicate PDF record');
    const header=await d.data.slice(0,1024).text();if(!header.includes('%PDF-'))throw Error('A document in this backup is not a PDF');
    const id=uid();ids.set(d.id,id);staged.push(id);
    const tx=db.transaction('documents','readwrite');tx.objectStore('documents').put(d.data,id);await transactionDone(tx);
    // Reload as a storage-backed Blob before proceeding to the next PDF.
    d.data=await request(db.transaction('documents').objectStore('documents').get(id));count++;return d;
   }
  });
  const next=migrateCases(parsed);
  // Fresh storage IDs keep the current library intact even if the backup uses
  // the same document IDs and validation/storage fails halfway through.
  for(const c of next.cases){
   remapReview(c.review,ids);
   for(const d of c.docs)d.id=ids.get(d.id);
   c.active=ids.get(c.active)||null;
   for(const a of [...c.anchors,...c.marks,...c.pdfAnnotations])if(a.doc&&ids.has(a.doc))a.doc=ids.get(a.doc);
  }
  $('#operationStatus').textContent='Saving restored cases…';$('#operationProgress').value=98;
  await persistReplacement(next,allDocuments(library).map(d=>d.id));committed=true;
  await displayLibrary(next);$('#operationProgress').value=100;toast(`Restored ${next.cases.length} cases and ${count} PDFs.`);
 }catch(e){
  if(!committed&&staged.length){try{const tx=db.transaction('documents','readwrite');for(const id of staged)tx.objectStore('documents').delete(id);await transactionDone(tx)}catch{}}
  toast(e.name==='QuotaExceededError'?'Not enough device storage to restore safely. Current cases were kept.':'Restore failed: '+e.message);
 }finally{input.value='';if(started){endOperation();save()}}
}

// Notebook sections retain a single case-wide content store so link IDs never change.
function installNotebook(){
 const bar=document.createElement('div');bar.id='notebookBar';bar.innerHTML='<label for="notebookSection">Notebook</label><select id="notebookSection" aria-label="Notebook section"></select><button id="addNotebookSection" title="Add notebook section">＋ Section</button><button id="renameNotebookSection" title="Rename notebook section">Rename</button><select id="notebookBackground" aria-label="Notebook background" title="Notebook background"><option value="dotted">Dotted</option><option value="ruled">Ruled</option><option value="plain">Plain</option></select><select id="notebookPaperColor" aria-label="Notebook background colour" title="Paper colour"><option value="theme">App theme</option><option value="yellow">Light yellow</option><option value="white">White</option></select>';
 $('#notes').insertBefore(bar,$('#notes .tools'));
 $('#notebookPaperColor').onchange=e=>{if(!libraryAvailable()){paintNotebookBackground();return}const n=ensureNotebook(state);n.sections.find(s=>s.id===n.active).paperColor=e.target.value;paintNotebookBackground();save()};
 $('#notebookBackground').onchange=e=>{if(!libraryAvailable()){paintNotebookBackground();return}const n=ensureNotebook(state);n.sections.find(s=>s.id===n.active).background=e.target.value;paintNotebookBackground();save()};
 $('#notebookSection').onchange=e=>{if(!switchNotebookSection(e.target.value))renderNotebook()};
 $('#addNotebookSection').onclick=()=>editNotebookSection(false);$('#renameNotebookSection').onclick=()=>editNotebookSection(true);
}
function renderNotebook(){const select=$('#notebookSection');if(!select)return;const n=ensureNotebook(state);select.replaceChildren(...n.sections.map(s=>{const o=document.createElement('option');o.value=s.id;o.textContent=s.name;return o}));select.value=n.active;paintNotebookBackground();}
function switchNotebookSection(id){
 if(!ready||isWriting()||erasePointer!==null||pointers.size){toast('Finish the current stroke or gesture first.');return false}
 clearBoardGestures();closeLinkPopover();if(tool==='text')chooseBoardTool('pan');if(!activateSection(state,id))return false;selected=null;renderBoard();save();return true;
}
function editNotebookSection(rename){
 if(!libraryAvailable())return;const owner=state,n=ensureNotebook(owner),section=n.sections.find(s=>s.id===n.active);
 dialog(`<h2>${rename?'Rename section':'New notebook section'}</h2><label for="notebookName">Section name</label><input id="notebookName" maxlength="100" placeholder="Evidence, Arguments, Hearing Notes…" value="${rename?escape(section.name):''}"><button id="saveNotebookName">${rename?'Rename':'Create section'}</button><p>Each section has its own canvas, expanding freely in every direction.</p>`);
 $('#notebookName').focus();$('#saveNotebookName').onclick=()=>{if(owner!==state||!libraryAvailable())return;const name=$('#notebookName').value.trim();if(!name){toast('Enter a section name.');return}if(rename){section.name=name;renderNotebook();save()}else{const next=addSection(state,name);switchNotebookSection(next.id)}$('#dialog').close()};$('#notebookName').onkeydown=e=>{if(e.key==='Enter')$('#saveNotebookName').click()};
}

function paintNotebookBackground(){
 const n=state.notebook,section=n?.sections.find(s=>s.id===n.active),background=['dotted','ruled','plain'].includes(section?.background)?section.background:'dotted';
 const board=$('#board'),v=state.viewport;board.dataset.background=background;board.dataset.paperColor=['theme','yellow','white'].includes(section?.paperColor)?section.paperColor:'theme';const colour=$('#notebookPaperColor');if(colour)colour.value=board.dataset.paperColor;
 board.style.setProperty('--paper-x',v.x+'px');board.style.setProperty('--paper-y',v.y+'px');board.style.setProperty('--dot-step',22*v.z+'px');board.style.setProperty('--rule-step',32*v.z+'px');
 const select=$('#notebookBackground');if(select)select.value=background;
}
