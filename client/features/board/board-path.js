import {distanceToSegment,pathData} from './ink-input.js';
const cache=new WeakMap();
// Render-only simplification. Original samples remain intact for backup, links,
// erasing and transforms. Error <= .15 world units (<= .6px at maximum zoom).
export function simplify(points,tolerance=.15){
 if(points.length<3)return points;
 const keep=new Set([0,points.length-1]),stack=[[0,points.length-1]];
 while(stack.length){const [a,b]=stack.pop();let max=tolerance,index=-1;
  for(let i=a+1;i<b;i++){const d=distanceToSegment(points[i],points[a],points[b]);if(d>max){max=d;index=i}}
  if(index>=0){keep.add(index);stack.push([a,index],[index,b])}
 }
 return [...keep].sort((a,b)=>a-b).map(i=>points[i]);
}
export function boardPath(stroke){
 const old=cache.get(stroke);
 if(old?.points===stroke.points&&old.length===stroke.points.length)return old.path;
 const path=pathData(simplify(stroke.points).map(p=>({x:Math.round(p.x*1000)/1000,y:Math.round(p.y*1000)/1000})));
 cache.set(stroke,{points:stroke.points,length:stroke.points.length,path});return path;
}
