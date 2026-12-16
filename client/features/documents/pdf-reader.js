import {RenderQueue} from './render-queue.js';
import { pdfjs } from './pdf-engine.js';
import { wordBounds, textRects } from './text-selection.js';
import { normalizeRect } from '../../shared/model.js';

/** Continuous PDF surface. Page shells remain in flow; only nearby pages own canvases. */
export class ContinuousReader {
  constructor(area, stack, { onPage, onSelection, onLink, getAnchors, getMarks, getLinks, notify }) {
    Object.assign(this, { area, stack, onPage, onSelection, onLink, getAnchors, getMarks, getLinks, notify });
    this.queue=new RenderQueue(()=>this.isBusy?.()||false,2);this.pages = new Map(); this.generation = 0; this.scale = 1; this.zoom = 'fit'; this.activePage = 1;
    this.area.addEventListener('scroll', () => {
      if (!this.scrollFrame) this.scrollFrame = requestAnimationFrame(() => { this.scrollFrame = null; this.updatePage(); });
    }, { passive: true });
    document.addEventListener('selectionchange', () => {
      cancelAnimationFrame(this.selectionFrame);
      this.selectionFrame = requestAnimationFrame(() => this.captureSelection());
    });
    this.area.addEventListener('pointerup', e => {if(e.pointerType!=='pen')setTimeout(() => this.captureSelection(), 100)});
    this.area.addEventListener('touchend', e => {if(![...e.changedTouches].some(t=>t.touchType==='stylus'))setTimeout(() => this.captureSelection(), 150)}, { passive: true });
    this.area.addEventListener('pointerdown', e => { if(e.pointerType==='pen')return;this.down = { x: e.clientX, y: e.clientY }; });
    this.area.addEventListener('pointerup', e => {
      if (e.pointerType!=='pen' && this.tapMode && this.down && Math.hypot(e.clientX-this.down.x,e.clientY-this.down.y)<10 && !e.target.closest('button')) this.tapWord(e);
      this.down = null;
    });
    let width = this.area.clientWidth;
    this.resizeObserver = new ResizeObserver(() => {
      const next = this.area.clientWidth;
      if (next > 0 && Math.abs(next-width)>2) {
        width=next; clearTimeout(this.resizeTimer);
        this.resizeTimer=setTimeout(() => { if (['fit','space'].includes(this.zoom) && this.pages.size) this.setZoom(this.zoom); },150);
      }
    });
    this.resizeObserver.observe(this.area);
  }
  reset() {
    this.queue.clear();this.generation++; this.observer?.disconnect();
    for (const p of this.pages.values()) this.release(p,true);
    this.pages.clear(); this.stack.replaceChildren(); this.wordStart=null; this.selectedPage=null; this.currentSelection=null;
  }
  async mount(pdf, docId, page=1) {
    this.reset(); const generation=this.generation;
    this.pdf=pdf; this.docId=docId; this.activePage=page;
    // Metadata is cheap compared with page rasterization and gives exact scroll geometry.
    this.samplePage=await pdf.getPage(1);if(generation!==this.generation)return;
    for (let i=1;i<=pdf.numPages;i++) {
      const proxy=i===1?this.samplePage:null;
      if (generation!==this.generation) return;
      const base=this.samplePage.getViewport({scale:1});
      const shell=document.createElement('section'); shell.className='pdfPage'; shell.dataset.page=String(i);
      shell.setAttribute('aria-label',`PDF page ${i}`);
      const number=document.createElement('div'); number.className='pageLabel'; number.textContent=`Page ${i}`;
      const paper=document.createElement('div'); paper.className='paper'; paper.dataset.page=String(i);
      const space=document.createElement('div');space.className='pageSpace';space.dataset.page=String(i);space.innerHTML='<span class=spaceHint>PAGE NOTES · Write here with Pen, or add a Comment</span><svg class="pdfInk" aria-hidden="true"></svg><div class=pdfCommentPins></div>';space.append(paper);shell.append(number,space); this.stack.append(shell);
      this.pages.set(i,{number:i,base,proxy,shell,paper,space,status:'empty',near:false});if(i%24===0){await new Promise(requestAnimationFrame);if(generation!==this.generation)return;}
    }
    this.layout(); this.observe(); await this.go(page);this.area.scrollLeft=120*(this.pages.get(page)?.scale||1);
  }
  layout(only=null) {
    const available=Math.max(180,this.area.clientWidth-48);
    for(const p of only?[only]:this.pages.values()) {
      p.scale=this.zoom==='fit'?Math.min(2,available/p.base.width):this.zoom==='space'?Math.min(2,available/(p.base.width+680)):Number(this.zoom);
      p.view=(p.proxy||this.samplePage).getViewport({scale:p.scale});
      p.paper.style.width=p.view.width+'px';p.paper.style.height=p.view.height+'px';
      const left=120*p.scale,right=560*p.scale,bottom=0;p.space.style.width=(p.view.width+left+right)+'px';p.space.style.height=(p.view.height+bottom)+'px';p.paper.style.marginLeft=left+'px';p.shell.style.width=p.space.style.width;this.onSpaceRendered?.(p.space);
    }
  }
  observe() {
    this.observer?.disconnect();
    this.observer=new IntersectionObserver(entries=>{
      for(const entry of entries){const p=this.pages.get(Number(entry.target.dataset.page));if(!p)continue;p.near=entry.isIntersecting;if(p.near)this.ensure(p.number);else this.release(p);}
    },{root:this.area,rootMargin:'300px 0px'});
    for(const p of this.pages.values())this.observer.observe(p.shell);
  }
  release(p, force=false) {
    const selection=getSelection();
    if(!force&&(this.inkPage===p.number||this.selectedPage===p.number||p.paper.contains(selection?.anchorNode)||p.paper.contains(selection?.focusNode)))return;
    p.token=(p.token||0)+1;p.render?.cancel();p.text?.cancel();
    p.paper.querySelectorAll('canvas').forEach(c=>{c.width=0;c.height=0});
    p.paper.replaceChildren();p.status='empty';p.promise=null;p.render=null;p.text=null;p.proxy?.cleanup();
  }
  ensure(number) {
    const p=this.pages.get(number);if(!p||p.status==='ready')return Promise.resolve();if(p.queued)return p.queued;const generation=this.generation;
    const task=this.queue.add(()=>generation===this.generation&&this.pages.get(number)===p&&(p.near||this.activePage===number)?this.renderPage(number):undefined,Math.abs(number-this.activePage));p.queued=task;task.finally(()=>{if(p.queued===task)p.queued=null}).catch(()=>{});return task;
  }
  async renderPage(number) {
    const p=this.pages.get(number);if(!p)return;
    if(p.status==='ready')return;
    if(p.promise)return p.promise;
    const token=p.token=(p.token||0)+1, generation=this.generation;
    p.status='loading';
    p.promise=(async()=>{
      try {
        if(!p.proxy){const proxy=await this.pdf.getPage(number);if(token!==p.token||generation!==this.generation)return;p.proxy=proxy;p.base=proxy.getViewport({scale:1});this.layout(p);}
        const canvas=document.createElement('canvas');canvas.className='pageCanvas';canvas.setAttribute('aria-hidden','true');
        const layer=document.createElement('div');layer.className='textLayer';
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('pageMarks');svg.setAttribute('aria-hidden','true');
        const pins=document.createElement('div');pins.className='pdfPins';
        const ink=document.createElementNS('http://www.w3.org/2000/svg','svg');ink.classList.add('pdfInk');ink.setAttribute('viewBox','0 0 1 1');ink.setAttribute('preserveAspectRatio','none');ink.setAttribute('aria-hidden','true');const comments=document.createElement('div');comments.className='pdfCommentPins';
        p.paper.replaceChildren(canvas,layer,svg,pins,ink,comments);p.paper.dataset.textState='loading';
        // Cap each raster as well as pixel ratio for large pages on tablet GPUs.
        const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(3500000/(p.view.width*p.view.height)));
        canvas.width=Math.round(p.view.width*ratio);canvas.height=Math.round(p.view.height*ratio);
        canvas.style.width=p.view.width+'px';canvas.style.height=p.view.height+'px';
        p.render=p.proxy.render({canvasContext:canvas.getContext('2d'),viewport:p.view,transform:[ratio,0,0,ratio,0,0]});
        await p.render.promise;
        if(token!==p.token||generation!==this.generation)return;
        const content=await p.proxy.getTextContent();
        if(token!==p.token||generation!==this.generation)return;
        layer.style.setProperty('--scale-factor',p.scale);layer.style.setProperty('--total-scale-factor',p.scale);
        p.text=new pdfjs.TextLayer({textContentSource:content,container:layer,viewport:p.view});
        await p.text.render();
        p.paper.dataset.textState=content.items.some(item=>item.str?.trim())?'ready':'empty';
        if(token!==p.token||generation!==this.generation)return;
        p.status='ready';this.drawPage(p);this.onPageRendered?.(p.paper);
      } catch(e) {
        if(!/cancel/i.test(e.message)&&token===p.token&&generation===this.generation){p.status='empty';p.paper.dataset.textState='error';console.error('PDF page '+number+' failed:',e);this.notify('Page '+number+' could not load its text. '+e.message);}
      } finally { if(token===p.token)p.promise=null; }
    })();
    return p.promise;
  }
  async setZoom(zoom) {
    const p=this.pages.get(this.activePage);
    const fraction=p?(this.area.scrollTop-p.shell.offsetTop)/p.view.height:0;
    this.zoom=zoom;
    for(const item of this.pages.values())this.release(item,true);
    this.layout();this.observe();
    if(p){this.area.scrollTop=p.shell.offsetTop+fraction*p.view.height;await this.ensure(p.number);}
  }
  async go(number, rect=null) {
    const p=this.pages.get(Math.max(1,Math.min(this.pdf?.numPages||1,Number(number)||1)));if(!p)return;
    this.activePage=p.number;this.onPage(p.number);
    this.area.scrollTop=Math.max(0,p.shell.offsetTop+(rect?rect.y*p.view.height:0)-(rect?70:10));
    if(rect)this.area.scrollLeft=Math.max(0,(rect.spot?p.paper.offsetLeft:0)+rect.x*p.view.width-40);
    await this.ensure(p.number);
  }
  updatePage(){
    if(!this.pages.size||!this.area.clientHeight)return;
    const top=this.area.scrollTop+Math.min(100,this.area.clientHeight*.25);
    let active=1;
    for(const p of this.pages.values()){if(p.shell.offsetTop>top)break;active=p.number;}
    if(active!==this.activePage){this.activePage=active;this.onPage(active);}
  }
  draw(focus){if(focus!==undefined)this.focus=focus;for(const p of this.pages.values())if(p.status==='ready')this.drawPage(p);}
  drawPage(p){
    const svg=p.paper.querySelector('.pageMarks'),pins=p.paper.querySelector('.pdfPins');if(!svg)return;
    svg.replaceChildren();pins.replaceChildren();
    svg.setAttribute('viewBox',`0 0 ${p.view.width} ${p.view.height}`);
    for(const m of this.getMarks().filter(m=>m.doc===this.docId&&m.page===p.number)){
      const group=document.createElementNS(svg.namespaceURI,'g');group.setAttribute('opacity',String(m.opacity??.16));
      const color=m.id===this.focus?'#80b8ff':(m.color||'#f4cf63');
      for(const r of m.rects){const rect=document.createElementNS(svg.namespaceURI,'rect');const y=m.style==='underline'?(r.y+r.h*.9)*p.view.height:m.style==='strike'?(r.y+r.h*.5)*p.view.height:r.y*p.view.height;const height=m.style&&m.style!=='highlight'?Math.max(2,r.h*p.view.height*.12):r.h*p.view.height;
        for(const [k,v]of Object.entries({x:r.x*p.view.width,y,width:r.w*p.view.width,height,fill:color}))rect.setAttribute(k,String(v));group.append(rect);
      }svg.append(group);
    }
    if(this.currentSelection?.doc===this.docId&&this.currentSelection?.page===p.number){
      const group=document.createElementNS(svg.namespaceURI,'g');group.setAttribute('opacity','.10');
      for(const r of this.currentSelection.rects){const rect=document.createElementNS(svg.namespaceURI,'rect');for(const [k,v]of Object.entries({x:r.x*p.view.width,y:r.y*p.view.height,width:r.w*p.view.width,height:r.h*p.view.height,fill:'#72a9f7'}))rect.setAttribute(k,String(v));group.append(rect)}svg.append(group);
    }
    const spot=this.pendingSpot;if(spot?.doc===this.docId&&spot.page===p.number){const r=spot.rects[0],dot=document.createElementNS(svg.namespaceURI,'circle');dot.setAttribute('cx',r.x*p.view.width);dot.setAttribute('cy',r.y*p.view.height);dot.setAttribute('r',7);dot.setAttribute('fill','#255f92');dot.setAttribute('stroke','white');dot.setAttribute('stroke-width',2);svg.append(dot);}
    const slots=[];
    for(const a of this.getAnchors().filter(a=>a.type==='pdf'&&a.doc===this.docId&&a.page===p.number&&!a.orphaned)){
      const links=this.getLinks().filter(l=>l.a===a.id||l.b===a.id);if(!links.length)continue;
      const r=a.rects[0];if(!r)continue;
      let x=Math.max(0,Math.min(p.view.width-30,r.x*p.view.width-30));const y=r.y*p.view.height;
      if(slots.some(s=>Math.abs(s.x-x)<28&&Math.abs(s.y-y)<27)){x=p.view.width-28;while(x>28&&slots.some(s=>Math.abs(s.x-x)<28&&Math.abs(s.y-y)<27))x-=30;}
      slots.push({x,y});const pin=document.createElement('button');pin.className='linkPin';pin.textContent='⌁';pin.dataset.anchor=a.id;
      if(a.kind==='spot'){pin.classList.add('spotPin');pin.textContent='⌖';}pin.style.left=(a.kind==='spot'?Math.max(0,Math.min(p.view.width-28,r.x*p.view.width-14)):x)+'px';pin.style.top=(a.kind==='spot'?Math.max(0,Math.min(p.view.height-28,y-14)):y)+'px';pin.title=`Open ${links.length} linked ${links.length===1?'reference':'references'}`;
      pin.setAttribute('aria-label',`Linked ${a.kind==='spot'?'spot':'passage'} on page ${p.number}: ${a.text?.slice(0,60)||'reference'}`);
      pin.onclick=e=>{e.stopPropagation();this.onLink(a.id,pin)};pins.append(pin);
    }
  }
  captureSelection(){
    if(this.tapMode||(this.annotationTool&&this.annotationTool!=='read'))return;
    const s=getSelection();if(!s?.rangeCount||s.isCollapsed||!s.toString().trim())return;
    const element=node=>node?.nodeType===1?node:node?.parentElement;
    const first=element(s.anchorNode)?.closest('.paper'),last=element(s.focusNode)?.closest('.paper');
    if(first&&last&&first!==last&&this.stack.contains(first)&&this.stack.contains(last)){this.clearSelection();this.onSelection(null);if(!this.crossPageNotice){this.notify('Select a passage within one page at a time.');this.crossPageNotice=true}return;}
    this.crossPageNotice=false;
    if(!first||first!==last||!this.stack.contains(first))return;
    const layer=first.querySelector('.textLayer');if(!layer?.contains(s.anchorNode)||!layer.contains(s.focusNode))return;
    const b=first.getBoundingClientRect();if(!b.width||!b.height)return;
    const rects=textRects(s.getRangeAt(0).getClientRects(),b).map(r=>normalizeRect(r,b));
    if(!rects.length)return;
    this.selectedPage=Number(first.dataset.page);
    this.currentSelection={type:'pdf',doc:this.docId,page:this.selectedPage,text:s.toString(),rects};
    this.onSelection(structuredClone(this.currentSelection));this.draw();
    for(const p of this.pages.values())if(!p.near&&p.number!==this.selectedPage)this.release(p);
  }
  setTapMode(enabled){this.tapMode=enabled;this.wordStart=null;this.area.classList.toggle('tapSelect',enabled);if(enabled)getSelection()?.removeAllRanges();}
  clearSelection(){this.currentSelection=null;this.selectedPage=null;this.wordStart=null;this.draw();}
  tapWord(e){
    if(e.pointerType==='pen')return;
    const paper=e.target.closest('.paper'),layer=paper?.querySelector('.textLayer');if(!layer)return;
    if(paper.dataset.textState!=='ready'){this.notify(paper.dataset.textState==='empty'?'This page has no selectable text. Scanned pages need OCR.':paper.dataset.textState==='error'?'The text layer failed to load. Reopen the document to retry.':'Text is still loading. Try again in a moment.');return;}
    let node,offset;
    const position=document.caretPositionFromPoint?.(e.clientX,e.clientY);
    if(position){node=position.offsetNode;offset=position.offset;}
    else {const range=document.caretRangeFromPoint?.(e.clientX,e.clientY);node=range?.startContainer;offset=range?.startOffset;}
    if(node?.nodeType!==3||!layer.contains(node)){
      // Safari can report the transparent layer rather than its text node.
      const span=[...layer.querySelectorAll('span')].find(span=>{const r=span.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom});
      node=span?.firstChild;if(node?.nodeType!==3)return;
      let nearest=Infinity;offset=0;
      for(let i=0;i<node.length;i++){const r=document.createRange();r.setStart(node,i);r.setEnd(node,i+1);const b=r.getBoundingClientRect(),distance=Math.abs(e.clientX-(b.left+b.right)/2);if(distance<nearest){nearest=distance;offset=i;}}
    }
    const bounds=wordBounds(node.textContent,offset);if(!bounds)return;const {start,end}=bounds;
    const current={node,start,end,paper};let range=document.createRange();
    if(this.wordStart?.paper===paper){
      const a=this.wordStart,b=current;
      const before=a.node===b.node?a.start<=b.start:!!(a.node.compareDocumentPosition(b.node)&Node.DOCUMENT_POSITION_FOLLOWING);
      range.setStart(before?a.node:b.node,before?a.start:b.start);range.setEnd(before?b.node:a.node,before?b.end:a.end);
      this.wordStart=null;this.notify('Passage selected. Choose Highlight, Send to notes, or Link.');
    }else{this.wordStart=current;range.setStart(node,start);range.setEnd(node,end);this.notify('Now tap the last word of your passage.');}
    // Only measure a DOM Range. Do NOT install a native selection: WebKit may
    // expand it to the canvas and replace it with image-selection handles.
    const pageBounds=paper.getBoundingClientRect();
    const rects=textRects(range.getClientRects(),pageBounds).map(r=>normalizeRect(r,pageBounds));
    if(!rects.length)return;
    this.selectedPage=Number(paper.dataset.page);
    this.currentSelection={type:'pdf',doc:this.docId,page:this.selectedPage,text:range.toString(),rects};
    this.onSelection(structuredClone(this.currentSelection));this.draw();
  }
}
