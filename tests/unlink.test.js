import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../apps/web/src/app.js',import.meta.url),'utf8');
test('edit a spot with two references: unlink only the selected edge and checkpoint it for undo',()=>{
 const links=[{a:'spot',b:'ink'},{a:'text',b:'spot'}],state={links,anchors:[{id:'ink',type:'ink'},{id:'text',type:'text',text:'note'}],cards:[],marks:[]};let snapshot,buttons=[];
 const ctx={state,document:{createElement:tag=>{const el={append(){}};if(tag==='button')buttons.push(el);return el}},dialog(){},$:()=>({append(){},close(){}}),checkpoint:()=>snapshot=[...state.links],renderBoard(){},save(){},toast(){}};
 vm.runInNewContext(source.slice(source.indexOf('function editLinkedAnchor('),source.indexOf('function editMark(')),ctx);ctx.editLinkedAnchor('spot');assert.equal(buttons.length,2);buttons[1].onclick();assert.deepEqual(state.links,[links[0]]);assert.deepEqual(snapshot,links);assert.equal(state.anchors.length,2);
});
