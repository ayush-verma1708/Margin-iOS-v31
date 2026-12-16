import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {boardTextNote,updateBoardText} from '../client/features/board/board-text.js';
import {fresh,remapRange} from '../client/shared/model.js';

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
test('switching away from Text synchronously makes notes read-only and blurs Scribble',()=>{
 const source=readFileSync(new URL('../client/app.js',import.meta.url),'utf8');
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
