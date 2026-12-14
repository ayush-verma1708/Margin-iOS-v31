import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {hitsStroke} from '../apps/web/src/features/board/ink-input.js';
const source=readFileSync(new URL('../apps/web/src/app.js',import.meta.url),'utf8');
test('pending ink link accepts near misses and consumes movement without drawing',()=>{
 const board={},links=[],stroke={id:'ink1',width:2,points:[{x:0,y:0},{x:100,y:0}]};
 const ctx={boardGlide:{stop(){},start(){}},flushBoardTransform(){},scheduleBoardTransform(){},strokeIndex:{around:()=>[stroke]},$:()=>board,tracePointer(){},pending:{id:'pdf1'},linkPointers:new Set(),worldPoint:p=>p,local:e=>({x:e.clientX,y:e.clientY}),state:{strokes:[stroke],viewport:{z:2}},hitsStroke,uid:()=> 'anchor1',connect:a=>links.push(a),toast(){},tool:'pen',boardStroke:{active:null},erasePointer:null};
 vm.runInNewContext(source.slice(source.indexOf("$('#board').onpointerdown=e=>{"),source.indexOf('function end(e)')),ctx);
 const e={pointerId:9,pointerType:'pen',button:0,buttons:1,clientX:50,clientY:6,target:{closest:()=>null},preventDefault(){}};
 board.onpointerdown(e);assert.equal(links.length,1);assert.equal(links[0].stroke,'ink1');
 ctx.pending=null;board.onpointermove(e);assert.equal(links.length,1);assert.ok(ctx.linkPointers.has(9));
});
test('text link waits for explicit confirmation and rejects a collapsed selection',()=>{
 const links=[],confirm={},ta={selectionStart:2,selectionEnd:2,value:'A linked passage'},ctx={el:{querySelector:()=>confirm},ta,pending:{id:'pdf1'},toast(){},connect:a=>links.push(a),uid:()=> 'anchor',c:{id:'note1'}};
 const start=source.indexOf("const confirm=el.querySelector('.confirmTextLink')"),end=source.indexOf("}el.querySelector('.cardTop')",start);
 vm.runInNewContext(source.slice(start,end),ctx);
 confirm.onclick();assert.equal(links.length,0);ta.selectionEnd=8;confirm.onclick();assert.equal(links.length,1);assert.equal(links[0].text,'linked');assert.equal(links[0].type,'text');
});
