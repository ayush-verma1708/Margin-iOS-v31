import test from 'node:test';import assert from 'node:assert/strict';
import {indexedDB,IDBObjectStore} from 'fake-indexeddb';
import {IncrementalStore,expandStored} from '../apps/web/src/features/documents/incremental-store.js';
import {migrateCases,newCase,caseMetadata,hydrateCases} from '../apps/web/src/features/cases/cases.js';
import {StrokeIndex} from '../apps/web/src/features/board/stroke-index.js';
import {undoState} from '../apps/web/src/features/board/undo-state.js';
import {applyTransform} from '../apps/web/src/features/board/board-lasso.js';
import {RenderQueue} from '../apps/web/src/features/documents/render-queue.js';
import {orderedCases} from '../apps/web/src/features/cases/home.js';
const read=r=>new Promise((a,b)=>{r.onsuccess=()=>a(r.result);r.onerror=()=>b(r.error)});
const done=tx=>new Promise((a,b)=>{tx.oncomplete=a;tx.onerror=tx.onabort=()=>b(tx.error)});
async function database(){const r=indexedDB.open('test-'+Math.random(),3);r.onupgradeneeded=()=>{for(const name of ['projects','documents','records'])r.result.createObjectStore(name)};return read(r)}
async function fixture(){const db=await database(),library=migrateCases(),c=library.cases[0];c.docs=[{id:'pdf',name:'sample.pdf',pages:1,data:new Blob(['%PDF-1.7'])}];c.active='pdf';c.strokes=[{id:'ink',width:2,color:'#fff',points:[{x:1,y:2},{x:3,y:4}]}];c.anchors=[{id:'a',type:'ink',stroke:'ink'},{id:'b',type:'pdf',doc:'pdf',page:1,rects:[{x:0,y:0,w:.1,h:.1}]}];c.links=[{id:'l',a:'a',b:'b'}];return {db,library,c,saver:new IncrementalStore(db),saved:new Set()}}
const current=db=>read(db.transaction('projects').objectStore('projects').get('current'));
test('legacy data migrates atomically; unchanged ink is not rewritten, changed metadata and points survive reopen',async()=>{
 const f=await fixture();const tx=f.db.transaction(['projects','documents'],'readwrite');tx.objectStore('projects').put(caseMetadata(f.library),'current');tx.objectStore('documents').put(f.c.docs[0].data,'pdf');await done(tx);
 const legacy=await current(f.db);assert.equal((await expandStored(f.db,legacy)).format,'margin-cases');
 const first=await f.saver.save(f.library,f.saved);assert.equal(first.changedRecords,4);
 const idle=await f.saver.save(f.library,f.saved);assert.equal(idle.changedRecords,0);
 f.c.viewport.x=42;assert.equal((await f.saver.save(f.library,f.saved)).changedRecords,0);
 applyTransform(f.c.strokes,{k:2,x:10,y:10});assert.equal((await f.saver.save(f.library,f.saved)).changedRecords,1);
 const expanded=await expandStored(f.db,await current(f.db)),restored=await hydrateCases(expanded,id=>read(f.db.transaction('documents').objectStore('documents').get(id)));
 assert.deepEqual(restored.cases[0].strokes,f.c.strokes);assert.deepEqual(restored.cases[0].links,f.c.links);assert.equal(restored.cases[0].viewport.x,42);assert.equal(await restored.cases[0].docs[0].data.text(),'%PDF-1.7');f.db.close();
});
test('failed record transaction preserves the complete old manifest and records, then retry succeeds',async()=>{
 const f=await fixture();await f.saver.save(f.library,f.saved);const before=await current(f.db),old=await expandStored(f.db,before);f.c.strokes.push({id:'next',width:2,points:[{x:8,y:9}]});
 const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){if(this.name==='projects')throw new DOMException('Full','QuotaExceededError');return put.apply(this,args)};
 try{await assert.rejects(f.saver.save(f.library,f.saved),/Full/)}finally{IDBObjectStore.prototype.put=put}
 assert.deepEqual(await current(f.db),before);assert.deepEqual(await expandStored(f.db,before),old);
 assert.equal((await f.saver.save(f.library,f.saved)).changedRecords,1);f.db.close();
});
test('record deletion and legacy restore invalidate old data; cases keep independent records',async()=>{
 const f=await fixture();const other=newCase('Second');other.strokes=[{id:'other',width:2,points:[{x:20,y:30}]}];f.library.cases.push(other);await f.saver.save(f.library,f.saved);
 f.c.strokes=[];f.c.anchors=[];f.c.links=[];await f.saver.save(f.library,f.saved);assert.equal((await expandStored(f.db,await current(f.db))).cases[1].strokes[0].id,'other');
 const replacement=migrateCases();const tx=f.db.transaction('projects','readwrite');tx.objectStore('projects').put(caseMetadata(replacement),'current');await done(tx);f.saver.invalidate();await f.saver.save(replacement,f.saved);assert.equal((await read(f.db.transaction('records').objectStore('records').getAll())).length,0);f.db.close();
});
test('spatial search includes thick/long strokes, updates after lasso, and removes erased ink',()=>{
 const idx=new StrokeIndex(),a={id:'a',width:20,points:[{x:0,y:0},{x:100,y:0}]},b={id:'b',width:2,points:[{x:-100000,y:100},{x:100000,y:100}]};idx.reset([a,b]);assert.ok(idx.around({x:50,y:9},1).includes(a));assert.ok(idx.around({x:90000,y:100},3).includes(b));applyTransform([a],{k:1,x:1000,y:0});idx.add(a);assert.equal(idx.around({x:50,y:0},1).includes(a),false);assert.ok(idx.around({x:1050,y:0},1).includes(a));idx.remove('a');assert.equal(idx.around({x:1050,y:0},1).length,0);
});
test('undo shares immutable samples but preserves pre-transform ink, note edits and links',()=>{
 const state={cards:[{id:'n',text:'old'}],anchors:[],links:[],marks:[],strokes:[{id:'i',width:2,points:[{x:1,y:2}]}],pdfAnnotations:[]};const before=undoState(state);assert.equal(before.strokes[0].points,state.strokes[0].points);applyTransform(state.strokes,{k:2,x:10,y:20});state.cards[0].text='new';assert.equal(before.cards[0].text,'old');assert.deepEqual(before.strokes[0].points,[{x:1,y:2}]);const restored=undoState(before);restored.strokes[0].width=8;assert.equal(before.strokes[0].width,2);
});
test('PDF render queue bounds concurrency, defers during interaction and clears pending work',async()=>{
 let busy=true,active=0,peak=0;const q=new RenderQueue(()=>busy,2),run=()=>new Promise(r=>{active++;peak=Math.max(peak,active);setTimeout(()=>{active--;r()},5)});
 const tasks=[q.add(run),q.add(run),q.add(run)];assert.equal(active,0);busy=false;q.pump();await Promise.all(tasks);assert.equal(peak,2);
 busy=true;const cancelled=q.add(()=>{throw Error('Cancelled work ran')});q.clear();await cancelled;
});
test('Home search and recent/name sorting never mutate case order',()=>{
 const cases=[{name:'Zeta v State',lastOpened:20},{name:'Alpha appeal',lastOpened:30},{name:'New case'}];assert.equal(orderedCases(cases)[0].name,'Alpha appeal');assert.equal(orderedCases(cases,'STATE')[0].name,'Zeta v State');assert.equal(orderedCases(cases,'','name')[1].name,'New case');assert.equal(cases[0].name,'Zeta v State');assert.equal(orderedCases(cases,'no match').length,0);
});
