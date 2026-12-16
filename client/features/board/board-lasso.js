import {samples,pathData} from './ink-input.js';
import {worldPoint} from '../../shared/model.js';

export function bounds(strokes){
 let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
 for(const s of strokes)for(const p of s.points){const h=(s.width||1)/2;x=Math.min(x,p.x-h);y=Math.min(y,p.y-h);r=Math.max(r,p.x+h);b=Math.max(b,p.y+h)}
 return Number.isFinite(x)?{x,y,r,b}:null;
}

function inside(p,poly){
 let hit=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[i],b=poly[j];
  if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;
 }
 return hit;
}

export function enclosed(strokes,poly){
 if(poly.length<3)return [];
 const box=bounds([{points:poly,width:1}]);
 return strokes.filter(s=>s.points.length&&s.points.every(p=>p.x>=box.x&&p.x<=box.r&&p.y>=box.y&&p.y<=box.b&&inside(p,poly)));
}

export function resize(anchor,start,end){
 const dx=start.x-anchor.x,dy=start.y-anchor.y;
 const k=Math.min(100,Math.max(.04,1+((end.x-start.x)*dx+(end.y-start.y)*dy)/(dx*dx+dy*dy||1)));
 return {k,x:anchor.x*(1-k),y:anchor.y*(1-k)};
}

const identity=()=>({k:1,x:0,y:0});
const map=(p,m)=>({...p,x:p.x*m.k+m.x,y:p.y*m.k+m.y});
export function applyTransform(strokes,m){
 for(const s of strokes){s.points=s.points.map(p=>map(p,m));s.width*=m.k}
}

const ns='http://www.w3.org/2000/svg';
export function installLasso(board,getState,checkpoint,commit,notify,beforeStart=()=>{},candidates=null){
 const svg=document.createElementNS(ns,'svg');svg.classList.add('lassoLayer');svg.setAttribute('aria-hidden','true');board.append(svg);
 let selected=[],box=null,gesture=null,frame=0;
 const node=(tag,attrs)=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);svg.append(el);return el};
 function paint(){
  svg.replaceChildren();const v=getState().viewport,screen=p=>({x:p.x*v.z+v.x,y:p.y*v.z+v.y});
  if(gesture?.type==='loop'){node('path',{d:pathData(gesture.points.map(screen))+'Z',class:'lassoLoop'});return}
  if(!box)return;
  const m=gesture?.matrix||identity(),a=screen(map(box,m)),b=screen(map({x:box.r,y:box.b},m));
  node('rect',{x:a.x,y:a.y,width:b.x-a.x,height:b.y-a.y,class:'lassoFrame','pointer-events':'none'});
  for(const [i,[x,y]] of [[a.x,a.y],[b.x,a.y],[b.x,b.y],[a.x,b.y]].entries()){
   node('circle',{cx:x,cy:y,r:5,class:'lassoHandle'});
   node('circle',{cx:x,cy:y,r:22,fill:'transparent','data-corner':i});
  }
  const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
  node('circle',{cx,cy,r:10,class:'lassoHandle'});
  node('path',{d:`M${cx-6},${cy}h12 M${cx},${cy-6}v12`,stroke:'#2856a8','pointer-events':'none'});
  node('circle',{cx,cy,r:22,fill:'transparent','data-action':'move'});
 }
 function draw(){
  frame=0;
  if(gesture?.paths){const {k,x,y}=gesture.matrix;for(const path of gesture.paths)path.setAttribute('transform','matrix('+[k,0,0,k,x,y].join(' ')+')')}
  paint();
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(draw)}
 const pos=e=>{const r=svg.getBoundingClientRect();return worldPoint({x:e.clientX-r.left,y:e.clientY-r.top},getState().viewport)};
 function clear(){if(frame)cancelAnimationFrame(frame);frame=0;const g=gesture;gesture=null;for(const p of g?.paths||[])p.removeAttribute('transform');if(g&&svg.hasPointerCapture(g.id))svg.releasePointerCapture(g.id);selected=[];box=null;paint()}
 svg.onpointerdown=e=>{
  // Fingers always bubble to the board pan/pinch handlers, never select ink.
  if(e.pointerType==='touch')return;
  e.stopPropagation();if(e.pointerType!=='pen'&&e.button!==0)return;
  if(gesture)end({pointerId:gesture.id,type:'pointercancel',stopPropagation(){}});
  beforeStart();e.preventDefault();const p=pos(e);
  // Hit-test in board coordinates: SVG children are replaced during painting.
  let corner=null,type='loop';
  if(box){const v=getState().viewport,corners=[box,{x:box.r,y:box.y},{x:box.r,y:box.b},{x:box.x,y:box.b}];
   const distances=corners.map(q=>Math.hypot(p.x-q.x,p.y-q.y)*v.z),nearest=distances.indexOf(Math.min(...distances));
   const centre=Math.hypot(p.x-(box.x+box.r)/2,p.y-(box.y+box.b)/2)*v.z;
   if(centre<=22&&centre<distances[nearest])type='move';
   else if(distances[nearest]<=22){corner=nearest;type='scale'}
  }
  gesture={id:e.pointerId,type,start:p,matrix:identity(),points:[p]};
  if(type==='loop'){selected=[];box=null}else{
   const ids=new Set(selected.map(s=>s.id));gesture.paths=[...board.querySelectorAll('#ink [data-stroke]')].filter(el=>ids.has(el.dataset.stroke));
   if(type==='scale'){const corners=[box,{x:box.r,y:box.y},{x:box.r,y:box.b},{x:box.x,y:box.b}];gesture.anchor=corners[(Number(corner)+2)%4]}
  }
  svg.setPointerCapture(e.pointerId);schedule();
 };
 function update(e){
  const g=gesture,p=pos(e);
  if(g.type==='loop'){for(const ev of samples(e)){const q=pos(ev),last=g.points.at(-1);if(Math.hypot(q.x-last.x,q.y-last.y)*getState().viewport.z>=2)g.points.push(q)}}
  else g.matrix=g.type==='move'?{k:1,x:p.x-g.start.x,y:p.y-g.start.y}:resize(g.anchor,g.start,p);
 }
 svg.onpointermove=e=>{if(gesture?.id!==e.pointerId)return;e.stopPropagation();e.preventDefault();update(e);schedule()};
 function end(e){
  if(gesture?.id!==e.pointerId)return;e.stopPropagation();const g=gesture;
  if(e.type==='pointerup')update(e);gesture=null;
  if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);
  if(frame)cancelAnimationFrame(frame);frame=0;
  for(const p of g.paths||[])p.removeAttribute('transform');
  if(e.type==='pointerup'){
   if(g.type==='loop'){selected=enclosed(candidates?candidates(g.points):getState().strokes,g.points);box=bounds(selected);if(g.points.length>3&&!selected.length)notify('Circle the whole stroke to select it.')}
   else if(g.matrix.k!==1||g.matrix.x!==0||g.matrix.y!==0){checkpoint();applyTransform(selected,g.matrix);box=bounds(selected);commit(selected)}
  }
  paint();
 }
 svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=end;
 return {clear,paint,get active(){return !!gesture}};
}
