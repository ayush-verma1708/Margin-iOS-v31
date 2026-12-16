import {trace} from '../../shared/pen-trace.js';
const canvasPool=[]; // At most two reusable surfaces across the entire app.
/** A per-stroke raster overlay. No complete-path rebuild during pointer events. */
export class LiveInk {
 constructor(host,color,width,opacity=1){this.canvas=canvasPool.pop()||document.createElement('canvas');this.canvas.className='liveInk';const r=host.getBoundingClientRect(),d=Math.min(globalThis.devicePixelRatio||1,2);const widthPx=Math.max(1,Math.ceil(r.width*d)),heightPx=Math.max(1,Math.ceil(r.height*d));if(this.canvas.width!==widthPx)this.canvas.width=widthPx;if(this.canvas.height!==heightPx)this.canvas.height=heightPx;this.canvas.style.opacity=opacity;host.append(this.canvas);this.ctx=this.canvas.getContext('2d');this.ctx.setTransform(1,0,0,1,0,0);this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);this.ctx.setTransform(d,0,0,d,0,0);Object.assign(this.ctx,{strokeStyle:color,fillStyle:color,lineWidth:width,lineCap:'round',lineJoin:'round'});this.points=[];this.cursor=0;this.width=width;}
 add(p){this.points.push(p);if(!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=0;this.flush()})}
 flush(){trace('live-canvas-flush',{newPoints:this.points.length-this.cursor});const c=this.ctx,ps=this.points;if(!ps.length)return;if(!this.cursor){c.beginPath();c.arc(ps[0].x,ps[0].y,this.width/2,0,Math.PI*2);c.fill();this.cursor=1;}if(this.cursor<ps.length){c.beginPath();c.moveTo(ps[this.cursor-1].x,ps[this.cursor-1].y);for(;this.cursor<ps.length;this.cursor++)c.lineTo(ps[this.cursor].x,ps[this.cursor].y);c.stroke();}}
 retire(commit){setTimeout(()=>{try{this.flush();commit()}finally{cancelAnimationFrame(this.frame);this.canvas.remove();if(canvasPool.length<2)canvasPool.push(this.canvas)}},0)}
}
