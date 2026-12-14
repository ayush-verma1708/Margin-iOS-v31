/** One pen/mouse pointer owns a stroke. Palm and stale pointer events cannot end it. */
export class StrokeSession {
  active=null;
  start(pointerId, data) { if(this.active)return false;this.active={pointerId,data};return true; }
  owns(pointerId) { return this.active?.pointerId===pointerId; }
  finish(pointerId) { if(!this.owns(pointerId))return null;const data=this.active.data;this.active=null;return data; }
}
export function samples(event) { const list=event.getCoalescedEvents?.();return list?.length?list:[event]; }
export function pathData(points){return points.map((p,i)=>(i?'L':'M')+p.x+','+p.y).join(' ');}
export function distanceToSegment(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/den)):0;return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);}
export function hitsStroke(point,stroke,radius=8){const ps=stroke.points;if(!ps.length)return false;if(ps.length===1)return Math.hypot(point.x-ps[0].x,point.y-ps[0].y)<=radius;return ps.some((p,i)=>i&&distanceToSegment(point,ps[i-1],p)<=radius);}
