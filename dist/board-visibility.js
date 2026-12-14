import {boardPath} from './board-path.js';
const cache=new WeakMap();
export function strokeBounds(s){
 const old=cache.get(s);if(old?.points===s.points&&old.length===s.points.length&&old.width===s.width)return old;
 let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;for(const p of s.points){x=Math.min(x,p.x);y=Math.min(y,p.y);r=Math.max(r,p.x);b=Math.max(b,p.y)}
 const h=(s.width||1)/2,result={x:x-h,y:y-h,r:r+h,b:b+h,points:s.points,length:s.points.length,width:s.width};cache.set(s,result);return result;
}
export function visibleStroke(s,v,width,height){const b=strokeBounds(s),pad=80/v.z,left=(-v.x)/v.z-pad,top=(-v.y)/v.z-pad;return b.r>=left&&b.b>=top&&b.x<=(width-v.x)/v.z+pad&&b.y<=(height-v.y)/v.z+pad;}
// Only visible paths are mounted. Original strokes live in the case, not the DOM.
export class BoardVisibility {
 constructor(board,ink,getState){Object.assign(this,{board,ink,getState});this.entries=[];this.frame=0;this.linked=new Set();}
 reset(){this.entries=[];this.update();}
 add(s,el){this.entries.push({s,el});this.schedule();}
 schedule(){if(!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=0;this.update()});}
 update(){
  const state=this.getState(),v=state.viewport,w=this.board.clientWidth,h=this.board.clientHeight;
  if(!w||!h)return;
  const pad=80/v.z,b={x:-v.x/v.z-pad,y:-v.y/v.z-pad,r:(w-v.x)/v.z+pad,b:(h-v.y)/v.z+pad};
  const candidates=this.candidates?this.candidates(b):state.strokes,visible=candidates.filter(s=>visibleStroke(s,v,w,h)),ids=new Set(visible.map(s=>s.id));
  const current=new Map([...this.ink.querySelectorAll('[data-stroke]')].map(el=>[el.dataset.stroke,el]));
  for(const [id,el]of current)if(!ids.has(id)){el.remove();current.delete(id)}
  // Keep original stacking order even after re-entering the viewport.
  const order=this.order||new Map(state.strokes.map((s,i)=>[s.id,i]));visible.sort((a,b)=>order.get(a.id)-order.get(b.id));
  this.entries=[];let previous=null;
  for(const s of visible){let el=current.get(s.id);if(!el){el=document.createElementNS('http://www.w3.org/2000/svg','path');el.dataset.stroke=s.id;for(const [k,value]of Object.entries({d:boardPath(s),fill:'none',stroke:s.color,'stroke-width':s.width,'stroke-linecap':'round','stroke-linejoin':'round',opacity:s.opacity??(s.marker?.16:1)}))el.setAttribute(k,String(value));el.classList.toggle('linkedInk',this.linked.has(s.id));}
   const expected=previous?previous.nextSibling:this.ink.firstChild;if(expected!==el)this.ink.insertBefore(el,expected||null);previous=el;this.entries.push({s,el});
  }
 }
}
