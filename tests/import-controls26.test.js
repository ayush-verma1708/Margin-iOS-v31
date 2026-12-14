import test from 'node:test';
import assert from 'node:assert/strict';
import {scrollGeometry} from '../apps/web/src/shared/panel-controls.js';
import {prepareDocument} from '../apps/web/src/features/documents/word-import.js';
test('PDF scrollbar maps long documents and clamps overscroll',()=>{const g=scrollGeometry(800,80000,780,39600);assert.equal(g.size,36);assert.equal(g.top,g.travel/2);assert.equal(scrollGeometry(800,80000,780,-20).top,0);assert.equal(scrollGeometry(800,80000,780,90000).top,g.travel)});
test('PDF scrollbar handles empty and short documents without division by zero',()=>{assert.deepEqual(scrollGeometry(800,400,780,0),{max:0,size:780,travel:0,top:0});assert.equal(scrollGeometry(0,0,0,0).top,0)});
test('existing PDF import passes original bytes without loading conversion',async()=>{const file=new File(['test'],'original.pdf',{type:'application/pdf'});assert.equal(await prepareDocument(file),file)});
test('legacy Word is rejected explicitly instead of misread as a PDF',async()=>{await assert.rejects(prepareDocument(new File(['test'],'legacy.doc')),/Older .doc/)});
test('divider releases capture and accepts the next drag immediately',async()=>{
 const {installDivider}=await import('../apps/web/src/shared/panel-controls.js');const originals={document:globalThis.document,innerWidth:globalThis.innerWidth};globalThis.innerWidth=1200;globalThis.document={createElement:()=>({setAttribute(){}})};
 const handlers={},captured=new Set(),el={append(){},setAttribute(){},addEventListener:(type,fn)=>handlers[type]=fn,setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id)},reader={style:{}},panes={getBoundingClientRect:()=>({left:0,top:0,width:1000,height:600})};
 try{installDivider(el,panes,reader);const event=(id,x)=>({pointerId:id,clientX:x,button:0,preventDefault(){}});handlers.pointerdown(event(1,500));handlers.pointermove(event(1,650));assert.equal(reader.style.width,'65%');handlers.pointercancel(event(1,650));assert.equal(captured.size,0);handlers.pointerdown(event(2,650));handlers.pointermove(event(2,400));assert.equal(reader.style.width,'40%');handlers.lostpointercapture(event(2,400));handlers.pointerdown(event(3,400));assert.equal(captured.has(3),true);handlers.pointerup(event(3,400));assert.equal(captured.size,0)}finally{globalThis.document=originals.document;globalThis.innerWidth=originals.innerWidth}
});
test('Word converter rejects oversized and malformed input before creating a canvas',async()=>{const {convertWord}=await import('../apps/web/src/vendor/word-converter.js');await assert.rejects(convertWord({name:'large.docx',size:41*1024*1024}),/40 MB/);await assert.rejects(convertWord(new File(['not a zip'],'bad.docx')));});
