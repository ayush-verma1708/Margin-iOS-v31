export async function prepareDocument(file){
 if(/\.pdf$/i.test(file.name)||file.type==='application/pdf')return file;
 if(!/\.docx$/i.test(file.name))throw Error('Import PDF or .docx files. Older .doc files must first be saved as .docx or PDF.');
 if(!confirm('Convert this Word document to PDF on this device?\n\nFormatting and page numbers may differ from Word. Review the converted PDF before relying on it. Comments and tracked-change history are not preserved. Some scripts may not support text selection. The original Word file will not be changed.'))throw Error('Word conversion cancelled.');
 const dialog=document.createElement('dialog');dialog.className='wordImportProgress';dialog.innerHTML='<h3>Importing Word document</h3><p role="status" aria-live="polite">Loading offline converter…</p><small>Keep Margin open until conversion finishes.</small>';document.body.append(dialog);dialog.addEventListener('cancel',e=>e.preventDefault());dialog.showModal();
 try{await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));const {convertWord}=await import('../../vendor/word-converter.js');return await convertWord(file,text=>dialog.querySelector('p').textContent=text);}finally{dialog.close();dialog.remove()}
}
