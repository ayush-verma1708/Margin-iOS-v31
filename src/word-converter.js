import {renderAsync} from 'docx-preview';
import html2canvas from 'html2canvas';
import {PDFDocument} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import JSZip from 'jszip';
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
export function pdfName(name){return name.replace(/\.docx$/i,'')+'.pdf'}
// No server, document upload or runtime CDN. Only imported DOCX bytes are parsed.
export async function convertWord(file,progress=()=>{}) {
 if(!/\.docx$/i.test(file.name))throw Error('Choose a .docx file. Save older .doc files as .docx or PDF first.');
 if(file.size>40*1024*1024)throw Error('This Word file exceeds the 40 MB conversion limit. Export it as PDF in Word first.');
 const bytes=await file.arrayBuffer();progress('Checking Word document…');await pause();
 const zip=await JSZip.loadAsync(bytes);let expanded=0;
 for(const item of Object.values(zip.files)){expanded+=item._data?.uncompressedSize||0;if(expanded>120*1024*1024)throw Error('This Word document is too large to convert safely. Export it as PDF in Word first.');}
 if(!zip.file('word/document.xml'))throw Error('This is not a supported Word document.');
 const frame=document.createElement('iframe');frame.className='wordConversionFrame';frame.setAttribute('sandbox','allow-same-origin');frame.setAttribute('aria-hidden','true');frame.style.cssText='position:fixed;left:-20000px;top:0;width:1200px;height:1800px;border:0;pointer-events:none';document.body.append(frame);
 const doc=frame.contentDocument;
 doc.open();doc.write('<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; font-src data: blob:; style-src \'unsafe-inline\'"></head><body style="margin:0;background:white"></body></html>');doc.close();
 const body=doc.createElement('div'),styles=doc.createElement('div');doc.body.append(styles,body);
 try{
  progress('Laying out Word pages…');await pause();
  await renderAsync(bytes,body,styles,{inWrapper:false,ignoreLastRenderedPageBreak:false,breakPages:true,renderAltChunks:false,renderComments:false,useBase64URL:true});
  const rule=doc.createElement('style');rule.textContent='section.docx{box-shadow:none!important;margin:0!important;position:relative;overflow:visible!important}a{pointer-events:none}';doc.head.append(rule);
  await doc.fonts.ready;await Promise.all([...body.querySelectorAll('img')].map(img=>img.decode?.().catch(()=>{})));await pause();
  const sections=[...body.querySelectorAll('section.docx')];if(!sections.length)throw Error('No readable pages were found.');
  const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
  const response=await fetch(new URL('./word-fonts/DejaVuSans.ttf',import.meta.url));if(!response.ok)throw Error('The offline conversion font is missing.');
  const font=await pdf.embedFont(await response.arrayBuffer(),{subset:true}),supported=new Set(font.getCharacterSet());
  let count=0;
  for(const section of sections){
   const rect=section.getBoundingClientRect(),width=rect.width;
   if(!width)throw Error('Could not lay out Word pages.');
   // docx-preview preserves explicit/saved page breaks. Overflow is paginated,
   // preferably between text lines so long sections are never cropped away.
   const pageHeight=parseFloat(doc.defaultView.getComputedStyle(section).minHeight)||1122.52;
   const height=Math.max(rect.height,section.scrollHeight),words=[];
   const walker=doc.createTreeWalker(section,NodeFilter.SHOW_TEXT);
   for(let node;node=walker.nextNode();){for(const match of node.data.matchAll(/\S+/gu)){
    const range=doc.createRange();range.setStart(node,match.index);range.setEnd(node,match.index+match[0].length);
    const r=range.getBoundingClientRect();if(r.width&&r.height)words.push({text:match[0],x:r.left-rect.left,y:r.top-rect.top,w:r.width,h:r.height});
   }}
   let y=0;
   while(y<height-1){
    if(++count>300)throw Error('Word conversion is limited to 300 pages. Export this document as PDF in Word first.');
    let end=Math.min(height,y+pageHeight);
    if(end<height){const crossing=words.filter(w=>w.y<end&&w.y+w.h>end);if(crossing.length){const safe=Math.min(...crossing.map(w=>w.y));if(safe>y+pageHeight*.7)end=safe;}}
    const crop=end-y;progress('Converting page '+count+'…');await pause();
    // One bounded page canvas at a time, released as soon as encoded.
    const scale=Math.min(1.6,Math.sqrt(2200000/(width*crop)));
    const canvas=await html2canvas(section,{backgroundColor:'#ffffff',logging:false,scale,width,height:crop,y,windowWidth:1200,windowHeight:1800,scrollX:0,scrollY:0,allowTaint:false,useCORS:false});
    const jpeg=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not render Word page.')),'image/jpeg',.9));canvas.width=canvas.height=0;
    const page=pdf.addPage([width*.75,pageHeight*.75]);const image=await pdf.embedJpg(await jpeg.arrayBuffer());page.drawImage(image,{x:0,y:(pageHeight-crop)*.75,width:width*.75,height:crop*.75});
    // Invisible text preserves PDF selection/search/link anchors; visuals come
    // from the rendered page, so unsupported glyphs still remain visible.
    for(const word of words){if(word.y<y-.5||word.y>=end)continue;const text=[...word.text].filter(c=>supported.has(c.codePointAt(0))).join('');if(!text)continue;
     const natural=font.widthOfTextAtSize(text,1);const size=Math.min(word.h*.8,word.w/Math.max(natural,.01))*.75;
     page.drawText(text,{font,size,x:word.x*.75,y:(pageHeight-(word.y-y)-word.h*.82)*.75,opacity:0});
    }
    y=end;
   }
  }
  progress('Saving converted PDF…');await pause();const output=await pdf.save();return new File([output],pdfName(file.name),{type:'application/pdf'});
 }finally{frame.remove()}
}
