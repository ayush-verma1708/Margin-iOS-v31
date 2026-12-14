export class RenderQueue {
 constructor(busy=()=>false,limit=2){Object.assign(this,{busy,limit});this.active=0;this.pending=[];this.timer=0;}
 add(run,priority=0){return new Promise((resolve,reject)=>{this.pending.push({run,priority,resolve,reject});this.pending.sort((a,b)=>a.priority-b.priority);this.pump()})}
 pump(){clearTimeout(this.timer);if(!this.pending.length)return;if(this.busy()){this.timer=setTimeout(()=>this.pump(),80);return}while(this.active<this.limit&&this.pending.length){const task=this.pending.shift();this.active++;Promise.resolve().then(task.run).then(task.resolve,task.reject).finally(()=>{this.active--;this.pump()})}}
 clear(){clearTimeout(this.timer);for(const task of this.pending.splice(0))task.resolve();}
}
