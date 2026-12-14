export function scrollGeometry(view, content, track, position) {
 const max=Math.max(0,content-view),size=max?Math.min(track,Math.max(36,track*view/content)):track;
 return {max,size,travel:Math.max(0,track-size),top:max?Math.max(0,Math.min(max,position))/max*(track-size):0};
}
export function installDivider(el,panes,reader){
 const grip=document.createElement('span');grip.className='dividerGrip';grip.setAttribute('aria-hidden','true');el.append(grip);
 let id=null;
 el.tabIndex=0;el.setAttribute('role','separator');el.setAttribute('aria-label','Resize document and notes panels');
 const vertical=()=>innerWidth>760;
 function set(value){value=Math.max(25,Math.min(75,value));reader.style[vertical()?'width':'height']=value+'%';el.setAttribute('aria-valuenow',String(Math.round(value)));}
 function reset(e){if(e.pointerId!==id)return;const old=id;id=null;if(el.hasPointerCapture(old))el.releasePointerCapture(old);}
 el.addEventListener('pointerdown',e=>{if(id!==null||e.button>0)return;e.preventDefault();id=e.pointerId;el.setPointerCapture(id);});
 el.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;const r=panes.getBoundingClientRect();set(vertical()?(e.clientX-r.left)/r.width*100:(e.clientY-r.top)/r.height*100)});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(type,reset);
 el.addEventListener('keydown',e=>{const direction=['ArrowLeft','ArrowUp'].includes(e.key)?-1:['ArrowRight','ArrowDown'].includes(e.key)?1:0;if(!direction)return;e.preventDefault();const r=reader.getBoundingClientRect(),p=panes.getBoundingClientRect();set((vertical()?r.width/p.width:r.height/p.height)*100+direction*2)});
 el.setAttribute('aria-valuemin','25');el.setAttribute('aria-valuemax','75');el.setAttribute('aria-valuenow','54');
}
export function installPdfScrollbar(area,stack,stopGlide=()=>{}){
 const host=document.createElement('div');host.className='pdfViewport';area.before(host);host.append(area);
 const rail=document.createElement('div'),thumb=document.createElement('div');rail.className='pdfScrollRail';thumb.className='pdfScrollThumb';rail.append(thumb);host.append(rail);
 rail.tabIndex=0;rail.setAttribute('role','scrollbar');rail.setAttribute('aria-controls',area.id);rail.setAttribute('aria-label','Scroll PDF');rail.setAttribute('aria-orientation','vertical');rail.setAttribute('aria-valuemin','0');
 let frame=0,id=null,offset=0;
 const geometry=()=>scrollGeometry(area.clientHeight,area.scrollHeight,rail.clientHeight,area.scrollTop);
 function update(){frame=0;const g=geometry();rail.hidden=!g.max||stack.hidden;thumb.style.height=g.size+'px';thumb.style.transform=`translateY(${g.top}px)`;rail.setAttribute('aria-valuemax',String(Math.round(g.max)));rail.setAttribute('aria-valuenow',String(Math.round(area.scrollTop)));}
 function schedule(){if(!frame)frame=requestAnimationFrame(update)}
 function move(e){const g=geometry(),top=e.clientY-rail.getBoundingClientRect().top-offset;area.scrollTop=g.travel?Math.max(0,Math.min(1,top/g.travel))*g.max:0;schedule()}
 rail.addEventListener('pointerdown',e=>{if(id!==null||e.button>0)return;e.preventDefault();stopGlide();id=e.pointerId;const g=geometry();offset=e.target===thumb?e.clientY-thumb.getBoundingClientRect().top:g.size/2;rail.setPointerCapture(id);move(e)});
 rail.addEventListener('pointermove',e=>{if(e.pointerId===id)move(e)});
 function end(e){if(e.pointerId!==id)return;const old=id;id=null;if(rail.hasPointerCapture(old))rail.releasePointerCapture(old)}
 for(const type of ['pointerup','pointercancel','lostpointercapture'])rail.addEventListener(type,end);
 rail.addEventListener('keydown',e=>{let value=area.scrollTop;switch(e.key){case 'ArrowDown':value+=48;break;case 'ArrowUp':value-=48;break;case 'PageDown':value+=area.clientHeight*.9;break;case 'PageUp':value-=area.clientHeight*.9;break;case 'Home':value=0;break;case 'End':value=area.scrollHeight;break;default:return}e.preventDefault();stopGlide();area.scrollTop=value;schedule()});
 area.addEventListener('scroll',schedule,{passive:true});const observer=new ResizeObserver(schedule);observer.observe(area);observer.observe(stack);new MutationObserver(schedule).observe(stack,{attributes:true,attributeFilter:['hidden'],childList:true});schedule();
}
