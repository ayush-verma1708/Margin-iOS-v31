/** Momentum for our custom finger scroll; Pencil is never a gesture pointer. */
export class ScrollGlide {
 constructor(area,context=()=>null){this.area=area;this.context=context;this.frame=0;}
 stop(){if(this.frame)cancelAnimationFrame(this.frame);this.frame=0;}
 start(vx=0,vy=0){
  this.stop();if(!Number.isFinite(vx)||!Number.isFinite(vy))return;
  vx=Math.max(-3,Math.min(3,vx));vy=Math.max(-3,Math.min(3,vy));
  if(Math.hypot(vx,vy)<.05)return;
  let last=null;const context=this.context();
  const step=now=>{
   this.frame=0;if(context!==this.context())return;
   const dt=last===null?16:Math.min(32,Math.max(0,now-last));last=now;
   const decay=Math.exp(-dt/240),distance=240*(1-decay),x=this.area.scrollLeft,y=this.area.scrollTop;
   this.area.scrollLeft+=vx*distance;this.area.scrollTop+=vy*distance;
   vx=this.area.scrollLeft===x?0:vx*decay;vy=this.area.scrollTop===y?0:vy*decay;
   if(Math.hypot(vx,vy)>.02)this.frame=requestAnimationFrame(step);
  };
  this.frame=requestAnimationFrame(step);
 }
}
