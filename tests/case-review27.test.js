import test from 'node:test';import assert from 'node:assert/strict';
import {indexedDB} from 'fake-indexeddb';
import {emptyReview,addEntry,registerDocuments,reorder,reviewStats,referenceTarget,reportHTML,validateReview} from '../apps/web/src/features/cases/case-review-model.js';
import {migrateCases,newCase,hydrateCases,validateCases} from '../apps/web/src/features/cases/cases.js';
import {IncrementalStore,expandStored} from '../apps/web/src/features/documents/incremental-store.js';
import {backupBlob} from '../apps/web/src/features/documents/pdf-files.js';
import {readBackup} from '../apps/web/src/features/documents/backup-reader.js';
import {withoutDocument} from '../apps/web/src/features/cases/case-delete.js';
import {undoState} from '../apps/web/src/features/board/undo-state.js';
const read=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
test('empty optional workflows, registration is idempotent, entries reorder and readiness revokes',()=>{
 const c=newCase('Case'),r=emptyReview(),other=emptyReview();assert.equal(c.review,undefined);const docs=[{id:'d',name:'Test',pages:3}];registerDocuments(r,docs);registerDocuments(r,docs);assert.equal(r.entries.documents.length,1);assert.equal(other.entries.documents.length,0);const entry=addEntry(r,'documents');reorder(r,'documents',entry.id,-1);assert.equal(r.entries.documents[0],entry);assert.equal(reviewStats(r,docs).pending,2);r.entries.documents[0].complete=true;assert.equal(reviewStats(r,docs).reviewed,1);assert.equal(reviewStats(r).ready,false);r.override=true;assert.equal(reviewStats(r).overridden,true);r.audit.fill(true);assert.equal(reviewStats(r).ready,true);r.audit[0]=false;assert.equal(reviewStats(r).ready,false);assert.equal(reviewStats(r).overridden,true);
});
test('persistent roundtrip retains review, ink and links with no repeated ink writes',async()=>{
 const req=indexedDB.open('review-'+Math.random(),3);req.onupgradeneeded=()=>{for(const s of ['projects','documents','records'])req.result.createObjectStore(s)};const db=await read(req),lib=migrateCases(),c=lib.cases[0];lib.cases.push(newCase('Other'));c.review=emptyReview();c.docs=[{id:'pdf',name:'File.pdf',pages:2,data:new Blob(['%PDF-1.7'])}];const e=addEntry(c.review,'evidence',c.docs[0]);e.page=2;e.fields.Statement='Evidence';c.strokes=[{id:'ink',points:[{x:1,y:1}],width:2}];c.links=[{id:'link',a:'a',b:'b'}];const store=new IncrementalStore(db),saved=new Set();await store.save(lib,saved);e.fields.Statement='Edited evidence';assert.equal((await store.save(lib,saved)).changedRecords,0);
 const loaded=await hydrateCases(await expandStored(db,await read(db.transaction('projects').objectStore('projects').get('current'))),id=>read(db.transaction('documents').objectStore('documents').get(id)));assert.deepEqual(loaded.cases[0].review,c.review);assert.deepEqual(loaded.cases[0].strokes,c.strokes);assert.equal(loaded.cases[1].review,undefined);assert.equal(undoState(c).review,undefined);
 const restored=migrateCases(await readBackup(await backupBlob(loaded)));assert.deepEqual(restored.cases[0].review,c.review);assert.deepEqual(referenceTarget(restored.cases[0],e),{doc:'pdf',page:2});db.close();
});
test('deleted, invalid and cross-case PDF references are handled without modifying notes',()=>{
 const lib=migrateCases(),c=lib.cases[0];c.docs=[{id:'d',name:'Doc',pages:2,data:'JVBERi0='}];c.review=emptyReview();const e=addEntry(c.review,'orders',c.docs[0]);assert.equal(referenceTarget(c,e).page,1);e.page=3;assert.throws(()=>referenceTarget(c,e),/outside/);const deleted=withoutDocument(c,'d');assert.equal(deleted.review.entries.orders.length,1);assert.throws(()=>referenceTarget(deleted,e),/missing/);const other=newCase('Other');other.docs=[{id:'foreign',data:'JVBERi0='}];lib.cases.push(other);e.doc='foreign';assert.throws(()=>validateCases(lib),/crosses case/);
});
test('malformed reviews reject restore and printable exports escape untrusted HTML',()=>{const c=newCase('<script>alert(1)</script>');c.review=emptyReview();const e=addEntry(c.review,'brief');e.fields['Case overview']='<img src=x onerror=alert(1)>';const html=reportHTML(c);assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'));assert.match(html,/&lt;img/);assert.match(html,/\[ \] Every indexed document/);c.review.audit[0]='yes';assert.throws(()=>validateReview(c.review),/Invalid/)});
