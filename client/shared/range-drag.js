// Keep range drags out of scrollable toolbars. Keyboard input stays native.
export function installRangeDrag(input){
 let owner=null;
 const update=e=>{const r=input.getBoundingClientRect(),min=Number(input.min)||0,max=Number(input.max)||100,step=Number(input.step)||1;
  const ratio=Math.max(0,Math.min(1,(e.clientX-r.left-8)/Math.max(1,r.width-16)));
  input.value=String(Math.max(min,Math.min(max,min+Math.round(ratio*(max-min)/step)*step)));input.dispatchEvent(new Event('input',{bubbles:true}));};
 input.style.touchAction='none';
 input.addEventListener('pointerdown',e=>{if(owner!==null||(e.pointerType!=='pen'&&e.button!==0))return;e.preventDefault();e.stopPropagation();owner=e.pointerId;input.setPointerCapture(owner);update(e)});
 input.addEventListener('pointermove',e=>{if(owner!==e.pointerId)return;e.preventDefault();e.stopPropagation();update(e)});
 const end=e=>{if(owner!==e.pointerId)return;const id=owner;owner=null;if(e.type==='pointerup')update(e);if(input.hasPointerCapture(id))input.releasePointerCapture(id);input.dispatchEvent(new Event('change',{bubbles:true}));};
 for(const type of ['pointerup','pointercancel','lostpointercapture'])input.addEventListener(type,end);
}
