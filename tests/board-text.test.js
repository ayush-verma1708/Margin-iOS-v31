import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {boardTextNote,updateBoardText} from '../apps/web/src/features/board/board-text.js';
import {fresh,remapRange} from '../apps/web/src/shared/model.js';

test('inline writing reuses a note identity and preserves text links and ink',()=>{
 const state=fresh();state.cards.push({id:'note',type:'note',text:'appeal',x:5,y:8});
 state.anchors.push({object:'note',type:'text',start:0,end:6});
 state.strokes.push({id:'ink'});state.links.push({id:'link'});
 const card=boardTextNote(state,'note',{width:600,height:700});
 assert.equal(card.id,'note');assert.equal(state.cards.length,1);
 updateBoardText(state,card,'The appeal',remapRange);
 assert.equal(state.anchors[0].start,4);assert.equal(state.anchors[0].end,10);
 assert.deepEqual(state.strokes,[{id:'ink'}]);assert.deepEqual(state.links,[{id:'link'}]);
 assert.equal(boardTextNote(state,null,{width:600,height:700}),card);
});
test('case notes stay separate and stale input cannot write into an undone card',()=>{
 const a=fresh(),b=fresh(),size={width:500,height:700};
 const ca=boardTextNote(a,null,size),cb=boardTextNote(b,ca.id,size);
 assert.notEqual(ca.id,cb.id);updateBoardText(a,ca,'Case A',remapRange);
 assert.equal(cb.text,'');a.cards=[];
 assert.equal(updateBoardText(a,ca,'Late input',remapRange),false);
 assert.equal(ca.text,'Case A');
});
test('text mode never captures Pencil input or recovers it as an ink stroke',()=>{
 const source=readFileSync(new URL('../apps/web/src/app.js',import.meta.url),'utf8');
 const board={setPointerCapture(){throw Error('Text input captured')}};
 const ctx={boardGlide:{stop(){},start(){}},flushBoardTransform(){},scheduleBoardTransform(){},strokeIndex:{around:()=>[]},$:()=>board,tracePointer(){},lasso:{active:false},pending:null,linkPointers:new Set(),tool:'text',boardStroke:{active:null},erasePointer:null};
 vm.runInNewContext(source.slice(source.indexOf("$('#board').onpointerdown=e=>{"),source.indexOf('function end(e)')),ctx);
 const event={pointerId:1,pointerType:'pen',button:0,buttons:1,target:{closest:()=>null},preventDefault(){throw Error('Text default prevented')}};
 board.onpointerdown(event);board.onpointermove(event);
});

test('switching away from Text synchronously makes notes read-only and blurs Scribble',()=>{
 const source=readFileSync(new URL('../apps/web/src/app.js',import.meta.url),'utf8');
 const field={readOnly:false,blur(){this.blurred=true}};
 const ctx={boardGlide:{stop(){},start(){}},flushBoardTransform(){},scheduleBoardTransform(){},strokeIndex:{around:()=>[]},tool:'pen',$:()=>({classList:{toggle(){}}}),$$:()=>[field],document:{activeElement:field}};
 vm.runInNewContext(source.slice(source.indexOf('function syncBoardTextMode('),source.indexOf('function chooseBoardTool(')),ctx);
 ctx.syncBoardTextMode();assert.equal(field.readOnly,true);assert.equal(field.blurred,true);
 ctx.tool='text';ctx.syncBoardTextMode();assert.equal(field.readOnly,false);
 ctx.tool='pan';ctx.syncBoardTextMode();assert.equal(field.readOnly,true);
});

test('re-entering Text at another zoom preserves note dimensions and text wrapping',()=>{
 const state=fresh(),size={width:600,height:700},card=boardTextNote(state,null,size);
 const dimensions=[card.textWidth,card.textHeight];state.viewport.z=2;
 boardTextNote(state,card.id,size);assert.deepEqual([card.textWidth,card.textHeight],dimensions);
});

test('two fingers over a text field zoom the board around their midpoint and cancel cleanly',()=>{
 const source=readFileSync(new URL('../apps/web/src/app.js',import.meta.url),'utf8');
 const captured=new Set(),board={setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id)};
 const ctx={boardGlide:{stop(){},start(){}},flushBoardTransform(){},scheduleBoardTransform(){},strokeIndex:{around:()=>[]},$:()=>board,document:{activeElement:null},tracePointer(){},lasso:{active:false},pending:null,linkPointers:new Set(),tool:'text',boardStroke:{active:null,owns:()=>false},erasePointer:null,pointers:new Map(),gesture:null,pan:null,state:{viewport:{x:0,y:0,z:1}},local:e=>({x:e.clientX,y:e.clientY}),worldPoint:(p,v)=>({x:(p.x-v.x)/v.z,y:(p.y-v.y)/v.z}),transform(){},save(){}};
 vm.runInNewContext(source.slice(source.indexOf("$('#board').onpointerdown=e=>{"),source.indexOf("window.addEventListener('pointerup',end,true)")),ctx);
 const event=(id,x,type='pointerdown')=>({pointerId:id,pointerType:'touch',button:0,clientX:x,clientY:0,type,target:{closest:s=>s==='.card'||s==='textarea,input'?{}:null},preventDefault(){}});
 board.onpointerdown(event(1,0));board.onpointerdown(event(2,100));board.onpointermove(event(2,200,'pointermove'));
 assert.equal(ctx.state.viewport.z,2);assert.equal(ctx.state.viewport.x,0);
 ctx.end(event(2,200,'pointercancel'));assert.equal(ctx.pointers.size,1);assert.equal(ctx.gesture,null);
 ctx.end(event(1,0,'pointerup'));assert.equal(ctx.pointers.size,0);assert.equal(captured.size,0);
});
