// Parse the existing JSON backup incrementally. PDF Base64 is never materialised
// as one huge JS string; decode small aligned blocks and stage each PDF in storage.
export async function readBackup(file,{onProgress=()=>{},onDocument=async d=>d,chunkSize=262144}={}){
 let buffer='',at=0,offset=0;
 const decoder=new TextDecoder('utf-8',{fatal:true});
 async function refill(){
  if(at<buffer.length)return true;
  if(offset>=file.size){buffer=decoder.decode();at=0;return !!buffer.length;}
  const end=Math.min(file.size,offset+chunkSize);
  buffer=decoder.decode(await file.slice(offset,end).arrayBuffer(),{stream:end<file.size});at=0;offset=end;
  onProgress(offset/file.size);await new Promise(resolve=>setTimeout(resolve,0));return true;
 }
 async function peek(){while(at>=buffer.length)if(!await refill())return '';return buffer[at];}
 async function space(){while(/\s/.test(await peek())&&await peek())at++;}
 async function expect(char){await space();if(await peek()!==char)throw Error('Invalid backup JSON: expected '+char);at++;}
 async function string(){
  await expect('"');let raw='"',escaped=false;
  for(;;){if(!await refill())throw Error('Incomplete backup string');const start=at;
   while(at<buffer.length){const ch=buffer[at++];if(ch==='"'&&!escaped){raw+=buffer.slice(start,at);return JSON.parse(raw)}if(ch==='\\'&&!escaped)escaped=true;else escaped=false;}
   raw+=buffer.slice(start,at);if(raw.length>16*1024*1024)throw Error('A backup text field is too large');
  }
 }
 async function pdf(){
  await expect('"');const parts=[];let carry='',padded=false;
  function decode(text,final=false){
   const value=carry+text,n=final?value.length:Math.floor(value.length/4)*4;
   const block=value.slice(0,n);carry=value.slice(n);
   if(!block)return;
   if(padded||!/^[A-Za-z0-9+/]*={0,2}$/.test(block)||block.length%4)throw Error('Invalid PDF encoding in backup');
   if(block.includes('='))padded=true;
   let binary;try{binary=atob(block)}catch{throw Error('Invalid PDF encoding in backup')}
   const bytes=new Uint8Array(binary.length);for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);parts.push(new Blob([bytes]));
  }
  for(;;){if(!await refill())throw Error('Incomplete PDF in backup');const end=buffer.indexOf('"',at);
   if(end<0){decode(buffer.slice(at));at=buffer.length;}else{decode(buffer.slice(at,end),true);at=end+1;if(carry)throw Error('Invalid PDF encoding in backup');return new Blob(parts,{type:'application/pdf'});}
  }
 }
 const documentPath=p=>p.length>=2&&p.at(-2)==='docs'&&typeof p.at(-1)==='number';
 async function value(path=[],depth=0){
  if(depth>64)throw Error('Backup nesting is too deep');await space();const ch=await peek();
  if(ch==='"')return path.at(-1)==='data'&&documentPath(path.slice(0,-1))?pdf():string();
  if(ch==='{'){
   at++;const out={};await space();if(await peek()==='}'){at++;return out;}
   for(;;){const key=await string();if(Object.hasOwn(out,key))throw Error('Duplicate backup field: '+key);await expect(':');const item=await value([...path,key],depth+1);Object.defineProperty(out,key,{value:item,writable:true,enumerable:true,configurable:true});await space();const next=await peek();at++;if(next==='}')break;if(next!==',')throw Error('Invalid backup object');}
   return documentPath(path)?onDocument(out):out;
  }
  if(ch==='['){at++;const out=[];await space();if(await peek()===']'){at++;return out;}for(;;){out.push(await value([...path,out.length],depth+1));await space();const next=await peek();at++;if(next===']')return out;if(next!==',')throw Error('Invalid backup array');}}
  let token='';while(await peek()&&!/[\s,\]}]/.test(await peek())){token+=buffer[at++];if(token.length>128)throw Error('Invalid backup value');}
  if(!token)throw Error('Incomplete backup');try{return JSON.parse(token)}catch{throw Error('Invalid backup value')}
 }
 const result=await value();await space();if(await peek())throw Error('Unexpected content after backup');return result;
}
