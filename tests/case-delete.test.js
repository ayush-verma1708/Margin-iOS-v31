import test from 'node:test';import assert from 'node:assert/strict';
import {withoutDocument,withoutCase} from '../apps/web/src/features/cases/case-delete.js';import {migrateCases,newCase} from '../apps/web/src/features/cases/cases.js';
test('deleting a PDF drops source links and annotations but preserves shared ink, notes and other PDF links',()=>{
 const c=newCase('Case');c.docs=[{id:'a'},{id:'b'}];c.active='a';c.page=8;c.strokes=[{id:'ink'}];c.cards=[{id:'excerpt',text:'Keep this',source:'pa'},{id:'note',text:'Shared'}];
 c.anchors=[{id:'pa',doc:'a'},{id:'pb',doc:'b'},{id:'n',object:'note'}];c.links=[{a:'pa',b:'n'},{a:'pa',b:'pb'},{a:'pb',b:'n'}];c.marks=[{doc:'a'},{doc:'b'}];c.pdfAnnotations=[{doc:'a',surface:'margin'},{doc:'b'}];
 const next=withoutDocument(c,'a');assert.equal(c.docs.length,2);assert.deepEqual(next.docs,[{id:'b'}]);assert.equal(next.active,'b');assert.equal(next.page,1);assert.equal(next.cards[0].text,'Keep this');assert.equal(next.cards[0].source,null);assert.deepEqual(next.strokes,c.strokes);assert.deepEqual(next.links,[{a:'pb',b:'n'}]);assert.equal(next.anchors.length,2);assert.deepEqual(next.pdfAnnotations,[{doc:'b'}]);assert.deepEqual(next.marks,[{doc:'b'}]);
});
test('last case deletion creates an empty usable case and never removes other cases',()=>{
 const lib=migrateCases(),first=lib.cases[0],second=newCase('Other');lib.cases.push(second);
 const next=withoutCase(lib,first.id);assert.equal(next.cases[0],second);assert.equal(next.activeCase,second.id);assert.equal(lib.cases.length,2);
 const empty=withoutCase(next,second.id);assert.equal(empty.cases.length,1);assert.equal(empty.activeCase,empty.cases[0].id);assert.deepEqual(empty.cases[0].docs,[]);
});
