import {newCase} from './cases.js';
// Shared board content survives PDF removal; only deleted-source references go.
export function withoutDocument(item,id){
 const removed=new Set(item.anchors.filter(a=>a.doc===id).map(a=>a.id));
 return {...item,docs:item.docs.filter(d=>d.id!==id),
  anchors:item.anchors.filter(a=>!removed.has(a.id)),
  links:item.links.filter(l=>!removed.has(l.a)&&!removed.has(l.b)),
  marks:item.marks.filter(m=>m.doc!==id),pdfAnnotations:(item.pdfAnnotations||[]).filter(a=>a.doc!==id),
  cards:item.cards.map(c=>removed.has(c.source)?{...c,source:null}:c),
  active:item.active===id?(item.docs.find(d=>d.id!==id)?.id||null):item.active,
  page:item.active===id?1:item.page};
}
export function withoutCase(library,id){
 let cases=library.cases.filter(c=>c.id!==id);if(!cases.length)cases=[newCase('Default case')];
 return {...library,cases,activeCase:library.activeCase===id?cases[0].id:library.activeCase};
}
