import {ScrollGlide} from './scroll-glide.js';
import {tracePointer} from '../../shared/pen-trace.js';
import {LiveInk} from '../board/live-ink.js';
import {uid} from '../../shared/model.js';
import {StrokeSession,samples,pathData,hitsStroke} from '../board/ink-input.js';
const NS='http://www.w3.org/2000/svg';
/** Stable capture target and normalized page coordinates for document ink. */
export class PdfAnnotations {
 constructor(reader,options){Object.assign(this,options);this.reader=reader;this.area=reader.area;this.tool='read';this.session=new StrokeSession();this.touches=new Map();this.glide=new ScrollGlide(this.area,()=>reader.docId);
  this.area.addEventListener('pointerdown',e=>this.down(e),true);
  this.area.addEventListener('pointermove',e=>this.move(e),true);
  for(const kind of ['pointerup','pointercancel'])window.addEventListener(kind,e=>this.up(e),true);
  this.area.addEventListener('lostpointercapture',e=>{if(!this.area.hasPointerCapture(e.pointerId))this.up(e)},true);
  this.area.addEventListener('contextmenu',e=>{if(this.tool!=='read')e.preventDefault()});
 }
 setTool(tool){this.glide.stop();if(this.session.active)return;this.tool=tool;this.area.classList.toggle('annotating',tool!=='read');this.area.classList.toggle('pdfDrawing',['pen','marker','erase'].includes(tool));this.reader.annotationTool=tool;this.reader.wordStart=null;getSelection()?.removeAllRanges();}
 point(e,paper){const b=paper.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),y:Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))};}
 down(e){this.glide.stop();tracePointer('pdf-down-enter',e,{tool:this.tool,active:this.session.active?.pointerId??null});if((this.tool==='read'&&e.pointerType!=='touch')||e.target.closest('button')){tracePointer('pdf-down-rejected',e,{reason:'read-mode-or-button'});return;}if(this.tool!=='read')getSelection()?.removeAllRanges();const paper=e.target.closest('.paper,.pageSpace');if(!paper){tracePointer('pdf-down-rejected',e,{reason:'outside-page'});return;}
  e.stopImmediatePropagation();
  if(e.pointerType==='touch'){this.startTouch(e,paper);return;}
  if(e.button!==0&&e.pointerType!=='pen')return;
  if(this.session.active){const old=this.session.active;this.up({pointerId:old.pointerId,type:'recover',stopImmediatePropagation(){}});}
  e.preventDefault();const touchIds=[...this.touches.keys()];this.touches.clear();this.pinch=null;for(const id of touchIds)if(this.area.hasPointerCapture(id))this.area.releasePointerCapture(id);if(this.reader.stack)this.reader.stack.style.transform='';this.area.setPointerCapture(e.pointerId);const point=this.point(e,paper),page=Number(paper.dataset.page);
  if(this.tool==='spot'){this.pickSpot(paper,point);return;}
  if(this.tool==='comment'){this.editComment(null,{doc:this.reader.docId,page,surface:paper.classList.contains('pageSpace')?'margin':'pdf',...point});return;}
  if(this.tool==='edit'){const m=this.getMarks().filter(m=>m.doc===this.reader.docId&&m.page===page).reverse().find(m=>m.rects.some(r=>point.x>=r.x-.008&&point.x<=r.x+r.w+.008&&point.y>=r.y-.01&&point.y<=r.y+r.h+.01));if(m)this.editMark(m);else this.notify('Tap a highlighted, underlined, or struck-through passage.');return;}
  const settings=this.settings();const a={id:uid(),type:'ink',doc:this.reader.docId,page,surface:paper.classList.contains('pageSpace')?'margin':'pdf',color:paper.classList.contains('pageSpace')&&settings.color==='#2856a8'?'#91b9ff':settings.color,opacity:this.tool==='marker'?settings.opacity:1,width:settings.width*(this.tool==='marker'?5:1)/paper.offsetWidth,points:[point]};
  const active={annotation:a,paper,erase:this.tool==='erase',changed:false,path:null,tail:`M${point.x*paper.offsetWidth},${point.y*paper.offsetHeight}`};
  if(active.erase){this.beforeChange();this.eraseAt(point,active);}
  else{const svg=paper.querySelector('.pdfInk');if(!svg)return;svg.setAttribute('viewBox',`0 0 ${paper.offsetWidth} ${paper.offsetHeight}`);const path=document.createElementNS(NS,'path');active.path=path;path.setAttribute('fill','none');path.setAttribute('stroke',a.color);path.setAttribute('stroke-width',a.width*paper.offsetWidth);path.setAttribute('opacity',a.opacity);path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');path.setAttribute('d',active.tail);active.live=new LiveInk(paper,a.color,a.width*paper.offsetWidth,a.opacity);active.live.add({x:point.x*paper.offsetWidth,y:point.y*paper.offsetHeight});}
  tracePointer('pdf-start-accepted',e);this.session.start(e.pointerId,active);this.reader.inkPage=page;this.area.setPointerCapture(e.pointerId);
 }
 pickSpot(paper,point){if(paper.classList.contains('pageSpace')){this.notify('Tap inside the PDF page.');return}this.onSpot({doc:this.reader.docId,page:Number(paper.dataset.page),...point});}
 eraseAt(point,active){const p=active.paper,px={x:point.x*p.offsetWidth,y:point.y*p.offsetHeight};const removed=this.getAnnotations().filter(a=>a.type==='ink'&&a.doc===this.reader.docId&&a.page===Number(p.dataset.page)&&(a.surface||'pdf')===(active.annotation.surface||'pdf')&&hitsStroke(px,{points:a.points.map(q=>({x:q.x*p.offsetWidth,y:q.y*p.offsetHeight}))},Math.max(9,a.width*p.offsetWidth/2+5)));if(removed.length){this.remove(removed.map(a=>a.id));active.changed=true;for(const a of removed)p.querySelector(`[data-annotation="${a.id}"]`)?.remove();}}
 move(e){if(e.pointerType==='pen'&&(e.buttons&1)&&!this.session.active&&['pen','marker','erase'].includes(this.tool))this.down(e);if(this.session.owns(e.pointerId)){e.preventDefault();e.stopImmediatePropagation();const a=this.session.active.data;for(const ev of samples(e)){const pt=this.point(ev,a.paper);if(a.erase)this.eraseAt(pt,a);else{a.annotation.points.push(pt);a.live.add({x:pt.x*a.paper.offsetWidth,y:pt.y*a.paper.offsetHeight})}}return;}
  this.moveTouch(e);
 }
 up(e){tracePointer('pdf-end-enter',e,{active:this.session.active?.pointerId??null});if(this.endTouch(e))return;if(!this.session.owns(e.pointerId))return;e.stopImmediatePropagation();const a=this.session.finish(e.pointerId);this.reader.inkPage=null;this.touches.delete(e.pointerId);if(this.area.hasPointerCapture(e.pointerId))this.area.releasePointerCapture(e.pointerId);
  if(!a.erase){if(e.type==='pointerup'){const pt=this.point(e,a.paper);a.annotation.points.push(pt);a.live.add({x:pt.x*a.paper.offsetWidth,y:pt.y*a.paper.offsetHeight});}this.commit(a.annotation);a.live.retire(()=>{const svg=a.paper.querySelector('.pdfInk');if(svg&&this.getAnnotations().includes(a.annotation)){if(a.annotation.points.length===1)a.annotation.points.push({...a.annotation.points[0],x:a.annotation.points[0].x+.00001});a.path.setAttribute('d',pathData(a.annotation.points.map(p=>({x:p.x*a.paper.offsetWidth,y:p.y*a.paper.offsetHeight}))));a.path.dataset.annotation=a.annotation.id;svg.append(a.path)}});}
  else if(a.changed)setTimeout(()=>this.changed(),0);
  if(this.area.hasPointerCapture(e.pointerId))this.area.releasePointerCapture(e.pointerId);
 }
 startTouch(e,paper){
  e.preventDefault();if(this.session.active)return;
  this.touches.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,target:e.target,paper,tool:this.tool,moved:false,vx:0,vy:0,time:e.timeStamp});
  this.area.setPointerCapture(e.pointerId);
  if(this.touches.size===2){
   const [a,b]=[...this.touches.values()];for(const t of this.touches.values()){t.moved=true;t.pinched=true;}
   this.pinch={distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:(a.x+b.x)/2-this.area.getBoundingClientRect().left,y:(a.y+b.y)/2-this.area.getBoundingClientRect().top,left:this.area.scrollLeft,top:this.area.scrollTop,scale:this.reader.pages.get(this.reader.activePage)?.scale||1};
  }
 }
 moveTouch(e){
  const touch=this.touches.get(e.pointerId);if(!touch||this.session.active)return;
  e.preventDefault();e.stopImmediatePropagation();
  const dx=e.clientX-touch.x,dy=e.clientY-touch.y,dt=e.timeStamp-touch.time;
  if(dt>0){touch.vx=-dx/dt;touch.vy=-dy/dt;}touch.time=e.timeStamp;touch.x=e.clientX;touch.y=e.clientY;
  if(Math.hypot(touch.x-touch.startX,touch.y-touch.startY)>=9)touch.moved=true;
  if(this.pinch&&this.touches.size>=2){
   const [a,b]=[...this.touches.values()],g=this.pinch;
   g.next=Math.max(.25,Math.min(3,g.scale*Math.hypot(a.x-b.x,a.y-b.y)/g.distance));
   this.reader.stack.style.transformOrigin=(g.left+g.x)+'px '+(g.top+g.y)+'px';
   this.reader.stack.style.transform='scale('+g.next/g.scale+')';
  }else{this.area.scrollTop-=dy;this.area.scrollLeft-=dx;}
 }
 endTouch(e){
  const t=this.touches.get(e.pointerId);if(!t)return false;
  // Remove the owner before releasing capture, which may synchronously re-enter.
  this.touches.delete(e.pointerId);
  const g=this.pinch;this.pinch=null;
  if(g){
   if(this.reader.stack)this.reader.stack.style.transform='';
   if(e.type==='pointerup'&&g.next){this.reader.setZoom(g.next);const ratio=g.next/g.scale;this.area.scrollLeft=(g.left+g.x)*ratio-g.x;this.area.scrollTop=(g.top+g.y)*ratio-g.y;}
   for(const remaining of this.touches.values())remaining.moved=true;
  }
  if(this.area.hasPointerCapture(e.pointerId))this.area.releasePointerCapture(e.pointerId);
  if(!g&&!t.pinched&&t.moved&&e.type==='pointerup'&&!this.session.active&&!this.touches.size&&e.timeStamp-t.time<80)this.glide.start(t.vx,t.vy);
  if(g||t.moved||e.type!=='pointerup'||this.session.active||Math.hypot(e.clientX-t.startX,e.clientY-t.startY)>=9)return true;
  if(t.tool==='read'&&this.reader.tapMode)this.reader.tapWord({clientX:e.clientX,clientY:e.clientY,target:t.target});
  const point=this.point(e,t.paper),page=Number(t.paper.dataset.page);
  if(t.tool==='spot')this.pickSpot(t.paper,point);
  if(t.tool==='comment')this.editComment(null,{doc:this.reader.docId,page,surface:t.paper.classList.contains('pageSpace')?'margin':'pdf',...point});
  if(t.tool==='edit'){const m=this.getMarks().filter(m=>m.doc===this.reader.docId&&m.page===page).reverse().find(m=>m.rects.some(r=>point.x>=r.x-.008&&point.x<=r.x+r.w+.008&&point.y>=r.y-.01&&point.y<=r.y+r.h+.01));if(m)this.editMark(m);else this.notify('Tap an existing highlighted passage.');}
  return true;
 }
 draw(paper){const ink=paper.querySelector('.pdfInk'),pins=paper.querySelector('.pdfCommentPins');if(!ink||!pins||this.session.active?.data.paper===paper)return;ink.replaceChildren();pins.replaceChildren();ink.setAttribute('viewBox',`0 0 ${paper.offsetWidth} ${paper.offsetHeight}`);
  for(const a of this.getAnnotations().filter(a=>a.doc===this.reader.docId&&a.page===Number(paper.dataset.page)&&(a.surface||'pdf')===(paper.classList.contains('pageSpace')?'margin':'pdf'))){if(a.type==='ink'){const p=document.createElementNS(NS,'path');for(const [k,v]of Object.entries({d:pathData(a.points.map(p=>({x:p.x*paper.offsetWidth,y:p.y*paper.offsetHeight}))),fill:'none',stroke:a.color,'stroke-width':a.width*paper.offsetWidth,'stroke-linecap':'round','stroke-linejoin':'round',opacity:a.opacity??1}))p.setAttribute(k,String(v));p.dataset.annotation=a.id;ink.append(p)}else if(a.type==='comment'){const b=document.createElement('button');b.className='commentPin';b.textContent=a.surface==='margin'?a.text:'✎';if(a.surface==='margin'){b.classList.add('marginText');b.style.width=Math.min(220,paper.offsetWidth*.25)+'px';}b.style.left=(a.x*100)+'%';b.style.top=(a.y*100)+'%';b.title=a.text;b.setAttribute('aria-label','PDF comment: '+a.text);b.onclick=e=>{e.stopPropagation();this.editComment(a)};pins.append(b)}}
 }
 redraw(){for(const p of this.reader.pages.values()){if(p.status==='ready')this.draw(p.paper);this.draw(p.space)}}
}
