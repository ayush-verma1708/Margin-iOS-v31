// Use the native share sheet for WKWebView downloads. Filesystem calls carry
// bounded chunks rather than sending a large case library over the bridge at once.
export async function exportOnIOS(blob,name){
 const cap=globalThis.Capacitor;if(cap?.getPlatform?.()!=='ios')return false;
 const fs=cap.Plugins.Filesystem,share=cap.Plugins.Share;
 const path='margin-exports/'+crypto.randomUUID()+'/'+name,dir=path.slice(0,path.lastIndexOf('/'));
 const target={path,directory:'CACHE'};
 try{
  await fs.mkdir({path:dir,directory:'CACHE',recursive:true});
  for(let offset=0;offset<blob.size;offset+=196608){
   const bytes=new Uint8Array(await blob.slice(offset,offset+196608).arrayBuffer());let raw='';
   for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
   await fs[offset?'appendFile':'writeFile']({...target,data:btoa(raw)});
  }
  const {uri}=await fs.getUri(target);
  await share.share({files:[uri],title:'Export Margin backup'});
 }finally{
  await fs.rmdir({path:dir,directory:'CACHE',recursive:true}).catch(()=>{});
 }
 return true;
}
