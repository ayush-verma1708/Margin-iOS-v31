import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';import {undoState} from '../apps/web/src/features/board/undo-state.js';
const source=readFileSync(new URL('../apps/web/src/app.js',import.meta.url),'utf8');
function fixture(saved=true){const calls=[],state={id:'case',active:'pdf',page:4},elements=new Map();const $=s=>{if(!elements.has(s))elements.set(s,{scrollTop:555,scrollLeft:90,replaceChildren(){calls.push('clear:'+s)}});return elements.get(s)};
 const ctx={state,homeBusy:false,ready:true,operationBusy:false,pdf:{},saveTimer:0,clearTimeout,Date,requestAnimationFrame:f=>f(),libraryAvailable:()=>true,boardGlide:{stop(){}},flushBoardTransform(){},pdfReader:{zoom:1.5,setZoom:async()=>{}},flushSave:async()=>{calls.push('save');return saved},resetCaseView(){calls.push('reset')},boardVisibility:{entries:['old']},strokeIndex:{reset(){}},homeUI:{show(){calls.push('home')},hide(){calls.push('workspace')}},$: $,switchCase:async id=>{calls.push('open:'+id)},renderCases(){},save(){},toast:m=>calls.push(m)};
 vm.runInNewContext(source.slice(source.indexOf('async function showHome(){'),source.indexOf('// All destructive library operations')),ctx);return {ctx,calls,state};}
test('Home waits for successful save before releasing workspace and remembers document view',async()=>{
 const f=fixture();await f.ctx.showHome();assert.equal(f.calls[0],'save');assert.ok(f.calls.indexOf('reset')>0);assert.equal(f.calls.at(-1),'home');assert.equal(f.state.readerView.top,555);assert.equal(f.state.readerView.zoom,1.5);assert.equal(f.ctx.homeBusy,false);
});
test('failed save keeps workspace in place; failed entry keeps Home available',async()=>{
 const f=fixture(false);await f.ctx.showHome();assert.deepEqual(f.calls,['save']);assert.equal(f.ctx.homeBusy,false);await f.ctx.enterCase('case');assert.deepEqual(f.calls,['save','save']);assert.equal(f.ctx.homeBusy,false);
});
test('case entry opens after save and restores view without recreating case data',async()=>{
 const f=fixture();f.state.readerView={doc:'pdf',zoom:1.5,top:900,left:44};await f.ctx.enterCase('case');assert.deepEqual(f.calls,['save','workspace','open:case']);assert.equal(f.ctx.$('#pdfArea').scrollTop,900);assert.equal(f.state.id,'case');assert.ok(f.state.lastOpened>0);
});
test('undoing transform then stroke and redoing stroke keeps the actual restored geometry',()=>{
 const original={id:'a',width:2,points:[{x:1,y:2}]},state={strokes:[original],cards:[],anchors:[],links:[],marks:[],pdfAnnotations:[]};const history=[{type:'remove',collection:'strokes',item:original}],future=[];
 history.push({type:'snapshot',value:undoState(state)});original.points=[{x:100,y:200}];
 const ctx={state,undoState,isWriting:()=>false,snapshot:()=>({type:'snapshot',value:undoState(state)}),renderBoard(){},drawMarks(){},pdfAnnotations:null,save(){}};
 vm.runInNewContext(source.slice(source.indexOf('function travel('),source.indexOf("$('#undo').onclick=")),ctx);
 ctx.travel(history,future);ctx.travel(history,future);assert.equal(state.strokes.length,0);ctx.travel(future,history);assert.deepEqual(state.strokes[0].points,[{x:1,y:2}]);ctx.travel(future,history);assert.deepEqual(state.strokes[0].points,[{x:100,y:200}]);
});
