import test from 'node:test';
import assert from 'node:assert/strict';
import {createTextLinkHandler} from '../client/features/board/board-renderer.js';
test('text link waits for explicit confirmation and rejects a collapsed selection',()=>{
 const links=[],ta={selectionStart:2,selectionEnd:2,value:'A linked passage'},ctx={pending:{id:'pdf1'},toast(){},connect:a=>links.push(a),uid:()=> 'anchor'},card={id:'note1'};
 const confirm=createTextLinkHandler(ctx,card,ta);
 confirm();assert.equal(links.length,0);ta.selectionEnd=8;confirm();assert.equal(links.length,1);assert.equal(links[0].text,'linked');assert.equal(links[0].type,'text');
});
