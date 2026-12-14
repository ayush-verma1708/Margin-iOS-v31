import {strokeBounds} from './board-visibility.js';
// Uniform grid with a bounded fallback for strokes spanning very large areas.
export class StrokeIndex {
 constructor(){this.cells=new Map();this.large=new Set();this.items=new Map();this.size=256}
 keys(b){const x=Math.floor(b.x/this.size),y=Math.floor(b.y/this.size),r=Math.floor(b.r/this.size),bottom=Math.floor(b.b/this.size);if((r-x+1)*(bottom-y+1)>256)return null;const keys=[];for(let i=x;i<=r;i++)for(let j=y;j<=bottom;j++)keys.push(i+','+j);return keys;}
 add(s){this.remove(s.id);const keys=this.keys(strokeBounds(s));this.items.set(s.id,{s,keys});if(!keys){this.large.add(s);return}for(const key of keys){if(!this.cells.has(key))this.cells.set(key,new Set());this.cells.get(key).add(s)}}
 remove(id){const old=this.items.get(id);if(!old)return;this.large.delete(old.s);for(const key of old.keys||[]){const cell=this.cells.get(key);cell.delete(old.s);if(!cell.size)this.cells.delete(key)}this.items.delete(id)}
 reset(strokes){this.cells.clear();this.large.clear();this.items.clear();for(const s of strokes)this.add(s)}
 query(b){const keys=this.keys(b),found=new Set(this.large);if(!keys)return [...this.items.values()].map(e=>e.s);for(const key of keys)for(const s of this.cells.get(key)||[])found.add(s);return [...found].filter(s=>{const a=strokeBounds(s);return a.r>=b.x&&a.b>=b.y&&a.x<=b.r&&a.y<=b.b})}
 around(p,r){return this.query({x:p.x-r,y:p.y-r,r:p.x+r,b:p.y+r})}
}
