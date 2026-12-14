import {PDFDocument} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
export async function createReviewPDF(lines){
 const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
 const response=await fetch(new URL('./word-fonts/DejaVuSans.ttf',import.meta.url));if(!response.ok)throw Error('Bundled report font unavailable');
 const font=await pdf.embedFont(await response.arrayBuffer(),{subset:true}),supported=new Set(font.getCharacterSet());
 let page,y;const next=()=>{page=pdf.addPage([595,842]);y=790};next();
 for(const text of lines){for(const paragraph of String(text).split('\n')){let line='';for(const char of paragraph){if(!supported.has(char.codePointAt(0)))throw Error('PDF font does not support some text. Use Print report to preserve it.');if(font.widthOfTextAtSize(line+char,11)>491&&line){if(y<50)next();page.drawText(line,{x:52,y,size:11,font});y-=17;line=''}line+=char}if(y<50)next();page.drawText(line,{x:52,y,size:11,font});y-=17}y-=6}
 pdf.getPages().forEach((p,i)=>p.drawText(`${i+1} / ${pdf.getPageCount()}`,{x:52,y:25,size:9,font}));return new Blob([await pdf.save()],{type:'application/pdf'});
}
