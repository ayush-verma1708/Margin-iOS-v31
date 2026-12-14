// Keep originals file-backed. PDF.js requests byte ranges as it needs them.
export function loadFile(pdfjs,file){
 if(typeof file==='string'){
  const n=atob(file),data=new Uint8Array(n.length);
  for(let i=0;i<n.length;i++)data[i]=n.charCodeAt(i);
  return pdfjs.getDocument({data}).promise;
 }
 const chunk=1024*1024;let task,rejectRead;const failure=new Promise((_,reject)=>{rejectRead=reject});
 class Ranges extends pdfjs.PDFDataRangeTransport{
  requestDataRange(start,end){file.slice(start,end).arrayBuffer().then(buffer=>{if(!this.closed)this.onDataRange(start,new Uint8Array(buffer))}).catch(err=>{if(!this.closed){rejectRead(err);task?.destroy()}})}
  abort(){this.closed=true}
 }
 task=pdfjs.getDocument({range:new Ranges(file.size,null),rangeChunkSize:chunk,disableAutoFetch:true,disableStream:true});return Promise.race([task.promise,failure]);
}
// Same JSON backup format as earlier versions. Encode bounded, 3-byte-aligned
// chunks so no full-document binary string or Base64 string is needed.
export async function backupBlob(library){
 const parts=['{"format":',JSON.stringify(library.format),',"version":',String(library.version),',"activeCase":',JSON.stringify(library.activeCase),',"cases":['];
 for(const [ci,c] of library.cases.entries()){
  if(ci)parts.push(',');const {docs,...meta}=c;parts.push(JSON.stringify(meta).slice(0,-1),',"docs":[');
  for(const [di,d] of docs.entries()){
   if(di)parts.push(',');const {data,...record}=d;parts.push(JSON.stringify(record).slice(0,-1),',"data":"');
   if(typeof data==='string')parts.push(data);else for(let i=0;i<data.size;i+=196608){
    const arr=new Uint8Array(await data.slice(i,i+196608).arrayBuffer());let s='';for(let j=0;j<arr.length;j+=8192)s+=String.fromCharCode(...arr.subarray(j,j+8192));parts.push(new Blob([btoa(s)]));
   }
   parts.push('"}');
  }parts.push(']}');
 }parts.push(']}');return new Blob(parts,{type:'application/json'});
}
