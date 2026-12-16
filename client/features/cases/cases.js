import {validateNotebook} from './notebook.js';
import {validateReview,sections} from './case-review-model.js';
import {fresh,validate} from '../../shared/model.js?v=large-pdfs-17';
export function newCase(name){const item=fresh();item.name=name.trim()||'Untitled case';return item;}
export function migrateCases(value){
 if(value?.format==='margin-cases')return validateCases(value);
 const item=value?validate(value):newCase('Default case');
 if(value){item.originalName=item.name;item.name='Default case';}
 item.pdfAnnotations??=[];
 return validateCases({format:'margin-cases',version:2,activeCase:item.id,cases:[item]});
}
export function validateCases(value){
 if(value?.format!=='margin-cases'||value.version!==2||!Array.isArray(value.cases)||!value.cases.length)throw Error('Not a supported Margin cases backup');
 const caseIds=new Set(),docIds=new Set(),owners=new Map();
 for(const c of value.cases){validate(c);validateReview(c.review);validateNotebook(c);if(typeof c.id!=='string'||caseIds.has(c.id)||typeof c.name!=='string')throw Error('Invalid or duplicate case');caseIds.add(c.id);c.pdfAnnotations??=[];
  if(!Array.isArray(c.pdfAnnotations)||!c.viewport||!['x','y','z'].every(k=>Number.isFinite(c.viewport[k]))||c.viewport.z<=0)throw Error('Invalid case workspace');
  for(const d of c.docs){if(docIds.has(d.id))throw Error('A PDF cannot belong to more than one case');docIds.add(d.id);owners.set(d.id,c.id)}
  for(const a of c.anchors){if(owners.has('anchor:'+a.id))throw Error('Duplicate link anchor');owners.set('anchor:'+a.id,c.id)}
  if(c.active&&!c.docs.some(d=>d.id===c.active))c.active=c.docs[0]?.id||null;
 }
 for(const c of value.cases){if(c.review)for(const [key] of sections)for(const e of c.review.entries[key])if(e.doc&&owners.has(e.doc)&&owners.get(e.doc)!==c.id)throw Error('Review reference crosses case folders');for(const a of [...c.anchors,...c.marks,...c.pdfAnnotations])if(a.doc&&owners.has(a.doc)&&owners.get(a.doc)!==c.id)throw Error('Reference crosses case folders');for(const l of c.links)for(const id of [l.a,l.b])if(owners.has('anchor:'+id)&&owners.get('anchor:'+id)!==c.id)throw Error('Link crosses case folders');}
 if(!caseIds.has(value.activeCase))throw Error('Active case is missing');return value;
}
export const activeCase=library=>library.cases.find(c=>c.id===library.activeCase);
export const allDocuments=library=>library.cases.flatMap(c=>c.docs);
// PDF bytes live in the documents store. Backups use the full library instead.
export const caseMetadata=library=>({...library,cases:library.cases.map(c=>({...c,docs:c.docs.map(({data,...metadata})=>metadata)}))});
export async function hydrateCases(saved,readDocument){
 for(const c of saved?.format==='margin-cases'?saved.cases:[saved])for(const d of c?.docs||[])if(typeof d.data!=='string')d.data=await readDocument(d.id);
 return migrateCases(saved);
}
