import test from 'node:test';
import assert from 'node:assert/strict';
import {boardPath,simplify} from '../apps/web/src/features/board/board-path.js';
import {ScrollGlide} from '../apps/web/src/features/documents/scroll-glide.js';
test('dense ink display is compact while retaining corners, endpoints and source samples',()=>{
 const points=Array.from({length:10000},(_,i)=>({x:i/100,y:0}));points.push({x:100,y:50});
 const stroke={points},before=JSON.stringify(points),path=boardPath(stroke);
 assert.equal(simplify(points).length,3);assert.ok(path.length<60);assert.equal(JSON.stringify(points),before);
 assert.equal(boardPath(stroke),path);stroke.points=points.map(p=>({x:p.x+20,y:p.y}));assert.notEqual(boardPath(stroke),path);
});
test('glide decelerates, stops on new contact/context change and respects boundaries',()=>{
 let id=0,queue=new Map(),context='doc1';
 globalThis.requestAnimationFrame=fn=>{queue.set(++id,fn);return id};globalThis.cancelAnimationFrame=id=>queue.delete(id);
 const area={scrollTop:0,scrollLeft:0},g=new ScrollGlide(area,()=>context);
 const tick=t=>{const calls=[...queue.values()];queue.clear();calls.forEach(fn=>fn(t))};
 g.start(0,1);tick(0);const first=area.scrollTop;tick(16);assert.ok(area.scrollTop>first);assert.ok(area.scrollTop-first<first);
 g.stop();const stopped=area.scrollTop;tick(32);assert.equal(area.scrollTop,stopped);
 g.start(0,2);context='doc2';tick(48);assert.equal(area.scrollTop,stopped);assert.equal(queue.size,0);
 Object.defineProperty(area,'scrollTop',{get:()=>0,set(){}});g.start(0,-1);tick(64);assert.equal(queue.size,0);
});
