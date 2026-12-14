import test from 'node:test';
import assert from 'node:assert/strict';
import {installRangeDrag} from '../apps/web/src/shared/range-drag.js';
import {visibleStroke,BoardVisibility} from '../apps/web/src/features/board/board-visibility.js';
import {LiveInk} from '../apps/web/src/features/board/live-ink.js';
test('range captures finger and Pencil drags, clamps, ignores palms, releases and immediately restarts',()=>{
 for(const pointerType of ['touch','pen']){
  const handlers={},captures=new Set(),events=[],input={style:{},min:'5',max:'60',step:'1',value:'16',addEventListener:(t,f)=>handlers[t]=f,getBoundingClientRect:()=>({left:0,width:116}),setPointerCapture:id=>captures.add(id),hasPointerCapture:id=>captures.has(id),releasePointerCapture:id=>captures.delete(id),dispatchEvent:e=>events.push(e.type)};
  installRangeDrag(input);const e=(x,id=1,type='pointermove')=>({pointerId:id,pointerType,button:pointerType==='pen'?-1:0,clientX:x,type,preventDefault(){},stopPropagation(){}});
  handlers.pointerdown(e(8));handlers.pointermove(e(58));assert.equal(input.value,'33');assert.ok(captures.has(1));
  handlers.pointermove(e(108,2));assert.equal(input.value,'33');handlers.pointermove(e(500));assert.equal(input.value,'60');
  handlers.pointerup(e(500,1,'pointerup'));assert.equal(captures.size,0);assert.equal(events.at(-1),'change');
  handlers.pointerdown(e(8));assert.equal(input.value,'5');handlers.pointercancel(e(8,1,'pointercancel'));assert.equal(captures.size,0);
  handlers.pointerdown(e(108));handlers.lostpointercapture(e(108,1,'lostpointercapture'));assert.equal(captures.size,0);
 }
});
test('offscreen ink is hidden, returns on pan/zoom, and lasso geometry invalidates cached bounds',()=>{
 const stroke={id:'a',width:4,points:[{x:2000,y:2000},{x:2100,y:2100}]},v={x:0,y:0,z:1};
 assert.equal(visibleStroke(stroke,v,600,800),false);
 assert.equal(visibleStroke(stroke,{x:-1900,y:-1900,z:1},600,800),true);
 stroke.points=stroke.points.map(p=>({x:p.x-2000,y:p.y-2000}));assert.equal(visibleStroke(stroke,v,600,800),true);
 let state={viewport:v,strokes:[stroke]};
 const ink={children:[],querySelectorAll(){return this.children},get firstChild(){return this.children[0]},insertBefore(el,before){const at=this.children.indexOf(el);if(at>=0)this.children.splice(at,1);const i=this.children.indexOf(before);this.children.splice(i<0?this.children.length:i,0,el);el.parent=this}};
 globalThis.document={createElementNS:()=>({dataset:{},style:{},classList:{toggle(){}},setAttribute(){},get nextSibling(){return this.parent?.children[this.parent.children.indexOf(this)+1]},remove(){const i=ink.children.indexOf(this);if(i>=0)ink.children.splice(i,1)}})};
 const renderer=new BoardVisibility({clientWidth:600,clientHeight:800},ink,()=>state);renderer.reset();assert.equal(ink.children.length,1);
 state.viewport={x:-3000,y:-3000,z:2};renderer.update();assert.equal(ink.children.length,0);
 state.viewport=v;renderer.update();assert.equal(ink.children[0].dataset.stroke,'a');state.strokes=[];renderer.update();assert.equal(renderer.entries.length,0);

});
test('live canvas is reused after retirement without sharing an active stroke surface',async()=>{
 let creates=0,clears=0;globalThis.document={createElement:()=>{creates++;return {style:{},remove(){},getContext:()=>({setTransform(){},clearRect(){clears++},beginPath(){},arc(){},fill(){},moveTo(){},lineTo(){},stroke(){}})}}};
 globalThis.requestAnimationFrame=f=>setTimeout(f,0);globalThis.cancelAnimationFrame=clearTimeout;
 const host={append(){},getBoundingClientRect:()=>({width:600,height:800})};
 const a=new LiveInk(host,'black',2),b=new LiveInk(host,'black',2);assert.notEqual(a.canvas,b.canvas);a.retire(()=>{});b.retire(()=>{});
 await new Promise(r=>setTimeout(r,15));const c=new LiveInk(host,'red',3);assert.equal(creates,2);assert.equal(clears,3);c.retire(()=>{});
});
