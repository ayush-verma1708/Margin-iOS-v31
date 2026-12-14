import {test} from 'node:test';import assert from 'node:assert/strict';import {worldPoint,normalizeRect,remapRange,fresh,validate} from '../apps/web/src/shared/model.js';
test('canvas coordinates survive pan and zoom',()=>{const v={x:150,y:-70,z:2.5};const p=worldPoint({x:200,y:30},v);assert.deepEqual(p,{x:20,y:40});assert.equal(p.x*v.z+v.x,200)});
test('PDF anchor is independent of display scale',()=>{const r=normalizeRect({left:150,top:100,width:200,height:40},{left:50,top:20,width:1000,height:800});assert.deepEqual(r,{x:.1,y:.1,w:.2,h:.05})});
test('text insertion before an anchor preserves the selection',()=>{assert.deepEqual(remapRange({start:6,end:11},'hello world','new hello world'),{start:10,end:15})});
test('overlapping text edits flag orphan rather than silently linking wrong text',()=>{assert.equal(remapRange({start:6,end:11},'hello world','hello there').orphaned,true)});
test('backup retains IDs and endpoints',()=>{const s=fresh();s.anchors.push({id:'a',type:'pdf',page:7,rects:[{x:.2,y:.4,w:.1,h:.2}]},{id:'b',type:'text',object:'c',start:2,end:8});s.links.push({id:'l',a:'a',b:'b'});const restored=validate(JSON.parse(JSON.stringify(s)));assert.deepEqual(restored,s)});
