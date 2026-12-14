import test from 'node:test';
import assert from 'node:assert/strict';
import {enclosed,resize,applyTransform,bounds} from '../apps/web/src/features/board/board-lasso.js';
test('freehand lasso selects whole strokes, excluding ink in the notch of a concave loop',()=>{
 const poly=[[0,0],[10,0],[10,4],[4,4],[4,10],[0,10]].map(([x,y])=>({x,y}));
 const s=(x,y)=>({points:[{x,y},{x:x+.5,y:y+.5}],width:1});
 const inside=s(2,7),outside=s(7,7),crossing={points:[{x:2,y:2},{x:11,y:2}]};
 assert.deepEqual(enclosed([inside,outside,crossing],poly),[inside]);
});
test('resize fixes opposite corner, scales ink proportionally and preserves linked stroke identity',()=>{
 const s={id:'linked',width:2,points:[{x:10,y:10},{x:30,y:20}]};
 const m=resize({x:10,y:10},{x:30,y:20},{x:50,y:30});applyTransform([s],m);
 assert.deepEqual(s.points,[{x:10,y:10},{x:50,y:30}]);assert.equal(s.width,4);assert.equal(s.id,'linked');
 applyTransform([s],{k:1,x:-5,y:3});assert.deepEqual(bounds([s]),{x:3,y:11,r:47,b:35});
});
import {installLasso} from '../apps/web/src/features/board/board-lasso.js';
function lassoFixture(){
 const captures=new Set();
 const el=()=>({attrs:{},children:[],classList:{add(){}},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]??null},append(n){this.children.push(n)},replaceChildren(){this.children=[]},getBoundingClientRect(){return {left:0,top:0}},setPointerCapture(id){captures.add(id)},hasPointerCapture(id){return captures.has(id)},releasePointerCapture(id){captures.delete(id)}});
 globalThis.document={createElementNS:el};globalThis.requestAnimationFrame=f=>setTimeout(f,0);globalThis.cancelAnimationFrame=clearTimeout;
 const board=el();board.querySelectorAll=()=>[];let starts=0;
 const state={viewport:{x:0,y:0,z:1},strokes:[{id:'ink',width:2,points:[{x:10,y:10},{x:20,y:20}]}]};
 const lasso=installLasso(board,()=>state,()=>{},()=>{},()=>{},()=>starts++),svg=board.children[0];
 const event=(id,type,x=0,y=0)=>({pointerId:id,pointerType:type,button:type==='pen'?-1:0,clientX:x,clientY:y,target:svg,stopped:false,preventDefault(){},stopPropagation(){this.stopped=true}});
 return {state,lasso,svg,event,captures,get starts(){return starts}};
}
test('finger lasso contacts bubble for pan/zoom, while Pencil accepts immediate successive gestures',()=>{
 const f=lassoFixture(),touch=f.event(1,'touch');f.svg.onpointerdown(touch);assert.equal(f.lasso.active,false);assert.equal(touch.stopped,false);assert.equal(f.starts,0);
 f.svg.onpointerdown(f.event(2,'pen'));assert.equal(f.lasso.active,true);assert.equal(f.captures.has(2),true);
 const palm=f.event(3,'touch');f.svg.onpointerdown(palm);f.svg.onpointermove(palm);f.svg.onpointerup({...palm,type:'pointerup'});assert.equal(f.lasso.active,true);assert.equal(palm.stopped,false);
 f.svg.onpointercancel({...f.event(2,'pen'),type:'pointercancel'});assert.equal(f.lasso.active,false);assert.equal(f.captures.size,0);
 f.svg.onpointerdown(f.event(2,'pen'));assert.equal(f.starts,2);assert.equal(f.lasso.active,true);f.lasso.clear();
});
test('lost capture releases lasso owner synchronously and stale events cannot end the next gesture',()=>{
 const f=lassoFixture();f.svg.onpointerdown(f.event(1,'pen'));f.svg.onlostpointercapture({...f.event(1,'pen'),type:'lostpointercapture'});
 f.svg.onpointerdown(f.event(2,'pen'));f.svg.onpointercancel({...f.event(1,'pen'),type:'pointercancel'});assert.equal(f.lasso.active,true);assert.equal(f.captures.has(2),true);f.lasso.clear();
});

test('all four corners resize at zoom, centre moves, and capture loss cancels transform',()=>{
 for(let corner=0;corner<4;corner++){
  const f=lassoFixture();f.state.viewport={x:50,y:70,z:2};
  f.state.strokes[0].points=[{x:100,y:100},{x:200,y:200}];
  const ev=(x,y,type='pointermove')=>({...f.event(1,'pen',x*2+50,y*2+70),type});
  f.svg.onpointerdown(ev(80,80,'pointerdown'));
  for(const [x,y] of [[220,80],[220,220],[80,220],[80,80]])f.svg.onpointermove(ev(x,y));
  f.svg.onpointerup(ev(80,80,'pointerup'));
  const corners=[[99,99],[201,99],[201,201],[99,201]],start=corners[corner],anchor=corners[(corner+2)%4];
  f.svg.onpointerdown(ev(...start,'pointerdown'));
  f.svg.onpointerup(ev(anchor[0]+2*(start[0]-anchor[0]),anchor[1]+2*(start[1]-anchor[1]),'pointerup'));
  assert.equal(f.state.strokes[0].width,4);assert.equal(f.state.strokes[0].id,'ink');
  const b=bounds(f.state.strokes),cx=(b.x+b.r)/2,cy=(b.y+b.b)/2,previous=f.state.strokes[0].points[0];
  f.svg.onpointerdown(ev(cx,cy,'pointerdown'));f.svg.onpointerup(ev(cx+30,cy+40,'pointerup'));
  assert.deepEqual(f.state.strokes[0].points[0],{x:previous.x+30,y:previous.y+40});
  const before=JSON.stringify(f.state.strokes);
  f.svg.onpointerdown(ev(cx+30,cy+40,'pointerdown'));f.svg.onpointermove(ev(cx+80,cy+90));
  f.svg.onlostpointercapture(ev(cx+80,cy+90,'lostpointercapture'));
  assert.equal(JSON.stringify(f.state.strokes),before);assert.equal(f.lasso.active,false);f.lasso.clear();
 }
});
