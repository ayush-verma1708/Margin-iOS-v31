import {uid} from '../../shared/model.js';
export function ensureNotebook(c){
 if(!c.notebook){const original={id:uid(),name:c.cards.length||c.strokes.length?'Original Notes':'Case Notes',viewport:{...c.viewport}};c.notebook={version:1,original:original.id,active:original.id,sections:[original]}}
 return c.notebook;
}
export function sectionOf(c,item){return item.section||ensureNotebook(c).original}
export function visibleItems(c,key){const n=ensureNotebook(c);return c[key].filter(item=>sectionOf(c,item)===n.active)}
export function addSection(c,name){const n=ensureNotebook(c),s={id:uid(),name:name.trim().slice(0,100)||'Untitled section',viewport:{x:30,y:30,z:1}};n.sections.push(s);return s}
export function activateSection(c,id){const n=ensureNotebook(c);const next=n.sections.find(s=>s.id===id);if(!next)return false;if(n.active===id)return true;const current=n.sections.find(s=>s.id===n.active);current.viewport={...c.viewport};n.active=id;c.viewport={...next.viewport};return true}
export function validateNotebook(c){const n=c.notebook;if(n===undefined)return;const validViewport=v=>v&&['x','y','z'].every(k=>Number.isFinite(v[k]))&&v.z>0;
 if(!n||n.version!==1||!Array.isArray(n.sections)||!n.sections.length)throw Error('Invalid notebook');const ids=new Set();for(const s of n.sections){if(!s||typeof s.id!=='string'||ids.has(s.id)||typeof s.name!=='string'||!validViewport(s.viewport)||(s.background!==undefined&&!['dotted','ruled','plain'].includes(s.background)))throw Error('Invalid notebook section');if(s.paperColor!==undefined&&!['theme','yellow','white'].includes(s.paperColor))throw Error('Invalid notebook paper colour');ids.add(s.id)}if(!ids.has(n.active)||!ids.has(n.original))throw Error('Missing notebook section');for(const item of [...c.cards,...c.strokes])if(item.section!==undefined&&!ids.has(item.section))throw Error('Note refers to a missing section');
}
export const penSizes=[.5,.75,1,1.5,2,2.5,3,4,5,6,8,10,12];
