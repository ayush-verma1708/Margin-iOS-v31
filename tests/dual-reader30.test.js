import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
// Small DOM harness for controller lifecycle tests; actual layout/gestures require an iPad.
class Element {
 constructor(tag='div'){this.tag=tag;this.children=[];this.style={};this.dataset={};this.attrs={};this.events={};this.value='';this.classes=new Set();this.classList={toggle:(k,on)=>{if(on??!this.classes.has(k))this.classes.add(k);else this.classes.delete(k)},contains:k=>this.classes.has(k)};}
 set className(v){this.classes=new Set(v.split(' '))}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='id')this.id=v;if(k==='class')this.className=v;if(k==='value')this.value=String(v);if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v}
 append(...nodes){for(const node of nodes){if(node.parent)node.parent.children=node.parent.children.filter(n=>n!==node);node.parent=this;this.children.push(node);if(this.tag==='select'&&this.children.length===1)this.value=node.value}}
 prepend(...nodes){this.append(...nodes);this.children=[...nodes,...this.children.filter(n=>!nodes.includes(n))]}
 insertBefore(node,ref){this.append(node);this.children=this.children.filter(n=>n!==node);this.children.splice(this.children.indexOf(ref),0,node)}
 replaceChildren(...nodes){this.children=[];this.append(...nodes)}
 set innerHTML(html){this.children=[];const stack=[this];for(const token of html.matchAll(/<\/?[^>]+>/g)){const str=token[0];if(str.startsWith('</')){stack.pop();continue}const tag=str.match(/^<([\w-]+)/)?.[1];if(!tag)continue;const el=new Element(tag);for(const a of str.matchAll(/([\w-]+)(?:="([^"]*)")?/g)){if(a.index===1)continue;el.setAttribute(a[1],a[2]||'')}stack.at(-1).append(el);if(!['input','br'].includes(tag))stack.push(el)}}
 matches(s){return s[0]==='#'?this.id===s.slice(1):s[0]==='.'?this.classes.has(s.slice(1)):s[0]==='['?Object.hasOwn(this.attrs,s.slice(1,-1)):this.tag===s}
 querySelectorAll(s){return this.children.flatMap(n=>[...(n.matches(s)?[n]:[]),...n.querySelectorAll(s)])}
 querySelector(s){return this.querySelectorAll(s)[0]||null}
 addEventListener(t,f){this.events[t]=f}
 setPointerCapture(id){this.capture=id}hasPointerCapture(id){return this.capture===id}releasePointerCapture(){this.capture=null}
 getBoundingClientRect(){return {left:0,top:0,width:1000,height:800}}focus(){}
}
function harness(load){
 const document=new Element();document.createElement=t=>new Element(t);const root=new Element();root.id='reader';document.append(root);for(const id of ['pdfArea','selectionBar','readerFoot']){const n=new Element();n.id=id;root.append(n)}
 let c={id:'case1',docs:[{id:'a',name:'A',data:'a'},{id:'b',name:'B',data:'b'}],active:'a',anchors:[],marks:[],links:[],pdfAnnotations:[]},writing=false;
 class Reader{constructor(area,stack,opts){Object.assign(this,opts,{area,stack,pages:new Map(),activePage:1})}setTapMode(v){this.tapMode=v}reset(){this.resets=(this.resets||0)+1}async mount(pdf,id,page){this.pdf=pdf;this.docId=id;this.activePage=page}async go(p){this.activePage=Number(p)}setZoom(v){this.zoom=v}clearSelection(){}}
 class Annotations{constructor(r,api){this.reader=r;this.api=api;this.session={};this.touches=new Set();this.glide={stop(){}}}setTool(t){this.tool=t}draw(){}}
 const api={getCase:()=>c,isWriting:()=>writing,canChange:()=>!writing,clearSelection(){},toast(){},commit:a=>c.pdfAnnotations.push(a),checkpoint(){},remove(){},changed(){},onSelection(v,r){api.selection=[v,r]},openAnchorLinks(){},editLinkedAnchor(){},editComment(){},editMark(){},onSpot(){},undo(){},redo(){}};
 const ctx={document,navigator:{maxTouchPoints:5},ContinuousReader:Reader,PdfAnnotations:Annotations,loadFile:load||((_,data)=>Promise.resolve({data,numPages:10,destroy(){this.destroyed=true}})),pdfjs:{},installPdfScrollbar(){},installStylusTouchGuard(){},penSizes:[1,3,6]};vm.createContext(ctx);const source=readFileSync(new URL('../apps/web/src/features/documents/dual-reader.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace('export function','function');vm.runInContext(source,ctx);const dual=ctx.installDualReader(api);return {dual,api,document,root,setCase:v=>c=v,setWriting:v=>writing=v,query:s=>document.querySelector(s)};
}
test('second reader uses shared case collections with independent page, zoom, tools and selection',async()=>{
 const h=harness();await h.dual.open('b',4);assert.equal(h.dual.reader.docId,'b');assert.equal(h.dual.reader.activePage,4);assert.equal(h.api.getCase().active,'a');h.query('[data-plus]').onclick();assert.equal(h.dual.reader.zoom,1.2);assert.equal(h.dual.reader.getMarks(),h.api.getCase().marks);const a={id:'ink',doc:'b',page:4};h.dual.annotations.api.commit(a);assert.equal(h.api.getCase().pdfAnnotations[0],a);assert.equal(h.dual.annotations.api.getAnnotations()[0],a);const value={doc:'b',page:4};h.dual.reader.onSelection(value);assert.equal(h.api.selection[1],h.dual.reader);assert.equal(h.api.selection[0],value);
 h.query('.secondaryTools').children.find(x=>x.dataset.tool2==='pen').onclick();assert.equal(h.dual.annotations.tool,'pen');h.dual.close();assert.equal(h.dual.visible,false);assert.equal(h.dual.reader.pdf,null);
});
test('closing or changing case while PDF loads destroys stale document without mounting it',async()=>{
 const waiting=[];const h=harness(()=>new Promise(resolve=>waiting.push(resolve)));const stale={numPages:5,destroy(){this.destroyed=true}};const pending=h.dual.open('b');h.dual.close();waiting.shift()(stale);await pending;assert.equal(stale.destroyed,true);assert.equal(h.dual.reader.docId,null);
 const loading=h.dual.open('a');h.setCase({id:'case2',docs:[]});const other={...stale,destroyed:false};waiting.shift()(other);await loading;assert.equal(other.destroyed,true);assert.equal(h.dual.reader.docId,null);
});
test('latest document wins concurrent opens and closing releases its PDF',async()=>{
 const waiting=[];const h=harness(()=>new Promise(resolve=>waiting.push(resolve)));const a=h.dual.open('a'),b=h.dual.open('b');const latest={numPages:3,destroy(){this.destroyed=true}},older={...latest};waiting[1](latest);await b;waiting[0](older);await a;assert.equal(h.dual.reader.docId,'b');assert.equal(older.destroyed,true);h.dual.close();assert.equal(latest.destroyed,true);
});
test('divider supports orientation, bounded drag, cancel cleanup and refuses changes during writing',async()=>{
 const h=harness();await h.dual.open('b');const layout=h.query('[data-layout]'),host=h.query('#dualPdfHost'),divider=h.query('#pdfPairDivider');layout.value='horizontal';layout.onchange({target:layout});assert.equal(host.classList.contains('horizontal'),true);assert.equal(divider.attrs['aria-orientation'],'vertical');divider.onpointerdown({pointerId:1,preventDefault(){}});divider.onpointermove({pointerId:1,clientX:990});assert.equal(divider.attrs['aria-valuenow'],'80');divider.events.pointercancel({pointerId:1});assert.equal(divider.capture,null);divider.onpointerdown({pointerId:2,preventDefault(){}});assert.equal(divider.capture,2);divider.events.lostpointercapture({pointerId:2});h.setWriting(true);layout.value='vertical';layout.onchange({target:layout});assert.equal(layout.value,'horizontal');h.query('[data-document]').value='a';await h.query('[data-document]').onchange({target:h.query('[data-document]')});assert.equal(h.dual.reader.docId,'b');assert.equal(h.query('[data-document]').value,'b');
});
