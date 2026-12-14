import {test} from 'node:test';
import assert from 'node:assert/strict';
import {StrokeSession,samples,hitsStroke} from '../apps/web/src/features/board/ink-input.js';
test('rapid lift and restart registers every stroke, including reused pointer IDs',()=>{const session=new StrokeSession(),completed=[];for(let i=0;i<100;i++){assert.equal(session.start(7,{number:i}),true);completed.push(session.finish(7));}assert.equal(completed.length,100);assert.equal(completed[99].number,99);assert.equal(session.active,null)});
test('palm and stale pointer-up cannot terminate the Pencil stroke',()=>{const s=new StrokeSession();s.start(42,{pen:true});assert.equal(s.start(99,{}),false);assert.equal(s.finish(99),null);assert.equal(s.owns(42),true);assert.deepEqual(s.finish(42),{pen:true});assert.equal(s.finish(42),null);assert.equal(s.start(43,{}),true);assert.equal(s.finish(42),null);assert.equal(s.owns(43),true)});
test('empty coalesced event arrays use the actual pointer event',()=>{const e={clientX:1,getCoalescedEvents:()=>[]};assert.deepEqual(samples(e),[e]);const x={};assert.deepEqual(samples({getCoalescedEvents:()=>[x]}),[x])});
test('eraser hits the line between samples, not just recorded points',()=>{const stroke={points:[{x:0,y:0},{x:100,y:0}]};assert.equal(hitsStroke({x:50,y:4},stroke,5),true);assert.equal(hitsStroke({x:50,y:9},stroke,5),false)});
