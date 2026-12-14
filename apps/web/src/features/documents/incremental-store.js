// Versioned on-device representation only. Exported backups keep their format.
export const collections=['cards','strokes','anchors','links','marks','pdfAnnotations'];
const wait=tx=>new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error||Error('Storage transaction failed'))});
const read=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
export async function expandStored(db,value){
 if(value?.storageFormat!=='margin-records')return value;
 if(value.version!==1)throw Error('Unsupported on-device storage version');
 const records=new Map((await read(db.transaction('records').objectStore('records').getAll())).map(r=>[r.key,r.data]));
 return {...value.library,cases:value.library.cases.map(c=>{const result={...c};delete result.recordIds;for(const name of collections)result[name]=(c.recordIds[name]||[]).map(key=>{if(!records.has(key))throw Error('Missing saved case record');return records.get(key)});return result})};
}
function signature(item){const {points,...rest}=item;return {points,length:points?.length,json:JSON.stringify(rest)}}
const same=(a,b)=>a&&a.points===b.points&&a.length===b.length&&a.json===b.json;
export class IncrementalStore {
 constructor(db){this.db=db;this.baseline=new Map();this.initialized=false;this.chain=Promise.resolve()}
 invalidate(){this.initialized=false;this.baseline.clear()}
 save(library,savedDocuments){const run=()=>this.write(library,savedDocuments);const task=this.chain.then(run,run);this.chain=task.catch(()=>{});return task;}
 async write(library,savedDocuments){
  const started=performance.now(),next=new Map(),changes=[],cases=[];
  for(const c of library.cases){const result={...c,docs:c.docs.map(({data,...metadata})=>metadata),recordIds:{}};
   for(const name of collections){delete result[name];result.recordIds[name]=[];for(const item of c[name]||[]){const key=JSON.stringify([c.id,name,item.id]),sig=signature(item);result.recordIds[name].push(key);next.set(key,sig);if(!this.initialized||!same(this.baseline.get(key),sig))changes.push({key,data:item});}}
   cases.push(result);
  }
  const tx=this.db.transaction(['projects','documents','records'],'readwrite'),done=wait(tx),records=tx.objectStore('records'),newDocs=[];
  try{if(!this.initialized)records.clear();else for(const key of this.baseline.keys())if(!next.has(key))records.delete(key);
  for(const item of changes)records.put(item,item.key);
  for(const c of library.cases)for(const d of c.docs)if(!savedDocuments.has(d.id)){tx.objectStore('documents').put(d.data,d.id);newDocs.push(d.id)}
  tx.objectStore('projects').put({storageFormat:'margin-records',version:1,library:{...library,cases}},'current');
  }catch(e){try{tx.abort()}catch{}await done.catch(()=>{});throw e}
  await done;this.baseline=next;this.initialized=true;newDocs.forEach(id=>savedDocuments.add(id));
  return {changedRecords:changes.length,totalRecords:next.size,ms:Math.round(performance.now()-started)};
 }
}
