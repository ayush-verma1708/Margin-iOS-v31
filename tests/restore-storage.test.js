import {emptyReview,addEntry} from '../client/features/cases/case-review-model.js';
import test from 'node:test';import assert from 'node:assert/strict';import {indexedDB,IDBObjectStore} from 'fake-indexeddb';
import {backupBlob} from '../client/features/documents/pdf-files.js';import {migrateCases,caseMetadata} from '../client/features/cases/cases.js';import {uid} from '../client/shared/model.js';
import {createCaseLifecycle} from '../client/features/cases/case-lifecycle.js';
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
const done=tx=>new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error||Error('Aborted'))});
async function setup(){
 const q=indexedDB.open(uid());q.onupgradeneeded=()=>{q.result.createObjectStore('projects');q.result.createObjectStore('documents')};const db=await request(q);
 const library=migrateCases(),c=library.cases[0];c.docs=[{id:'same-id',data:new Blob(['%PDF-1.7\noriginal'])}];
 const tx=db.transaction(['projects','documents'],'readwrite');tx.objectStore('projects').put(caseMetadata(library),'current');tx.objectStore('documents').put(c.docs[0].data,'same-id');await done(tx);
 const messages=[],elements=new Map(),ctx={
  library,state:c,db,Blob,uid,request,transactionDone:done,operationBusy:false,ready:true,importing:0,
  erasePointer:null,pointers:new Map(),dualReader:null,pdfAnnotations:null,savedDocuments:new Set(),
  workspaceHistory:{clear(){}},confirmAction:async()=>true,isWriting:()=>false,
  cancelPendingSave(){},flushSave:async()=>true,save(){},toast:m=>messages.push(m),
  dialog(){},escape:String,resetCaseView(){},renderDocs(){},renderBoard(){},openDoc(){},
  $:selector=>{if(!elements.has(selector))elements.set(selector,{hidden:false,value:'',textContent:'',close(){},addEventListener(){}});return elements.get(selector)},
 };
 const operations=createCaseLifecycle(ctx);
 return {ctx,operations,db,messages,read:()=>request(db.transaction('projects').objectStore('projects').get('current')),keys:()=>request(db.transaction('documents').objectStore('documents').getAllKeys())};
}
async function incoming(){const lib=migrateCases();lib.cases[0].docs=[{id:'same-id',data:new Blob(['%PDF-1.7\nreplacement'])}];lib.cases[0].active='same-id';lib.cases[0].review=emptyReview();addEntry(lib.cases[0].review,'orders',{id:'same-id',name:'Order'});lib.cases[0].anchors=[{id:'anchor',doc:'same-id'}];return backupBlob(lib)}
test('successful restore stages fresh document IDs then commits metadata and removes old bytes',async()=>{
 const f=await setup(),file=await incoming();await f.operations.restoreBackup({target:{files:[file],value:'selected'}});const saved=await f.read(),id=saved.cases[0].docs[0].id;
 assert.notEqual(id,'same-id');assert.equal(saved.cases[0].active,id);assert.equal(saved.cases[0].anchors[0].doc,id);assert.equal(saved.cases[0].review.entries.orders[0].doc,id);assert.deepEqual(await f.keys(),[id]);assert.equal(f.ctx.operationBusy,false);assert.match(f.messages.at(-1),/Restored/);f.db.close();
});
test('malformed backup after a valid staged PDF keeps old library and cleans staged bytes',async()=>{
 const f=await setup(),blob=await incoming(),file=new Blob([(await blob.text()).slice(0,-2)]);const before=await f.read();await f.operations.restoreBackup({target:{files:[file]}});
 assert.deepEqual(await f.read(),before);assert.deepEqual(await f.keys(),['same-id']);assert.match(f.messages.at(-1),/Restore failed/);f.db.close();
});
test('storage failure during final commit keeps old library and removes staged PDFs',async()=>{
 const f=await setup(),before=await f.read(),original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){if(this.name==='projects')throw new DOMException('Full','QuotaExceededError');return original.apply(this,args)};
 try{await f.operations.restoreBackup({target:{files:[await incoming()]}})}finally{IDBObjectStore.prototype.put=original}
 assert.deepEqual(await f.read(),before);assert.deepEqual(await f.keys(),['same-id']);assert.match(f.messages.at(-1),/storage/);f.db.close();
});
test('PDF deletion persists metadata and removes bytes while retaining shared notes',async()=>{
 const f=await setup();f.ctx.state.cards=[{id:'note',text:'Keep'}];await f.operations.deleteDocument('same-id');const saved=await f.read();assert.deepEqual(saved.cases[0].docs,[]);assert.equal(saved.cases[0].cards[0].text,'Keep');assert.deepEqual(await f.keys(),[]);f.db.close();
});
test('cancelled case deletion changes nothing; confirmed last-case deletion persists an empty case',async()=>{
 const f=await setup(),before=await f.read();f.ctx.confirmAction=async()=>false;await f.operations.deleteCase();assert.deepEqual(await f.read(),before);assert.deepEqual(await f.keys(),['same-id']);
 f.ctx.confirmAction=async()=>true;await f.operations.deleteCase();const saved=await f.read();assert.equal(saved.cases.length,1);assert.deepEqual(saved.cases[0].docs,[]);assert.notEqual(saved.cases[0].id,before.cases[0].id);assert.deepEqual(await f.keys(),[]);f.db.close();
});
