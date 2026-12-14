// Cancel native stylus tap gestures without consuming the Pointer Events used
// for ink, finger scrolling/pinch, controls, or editable text.
export function shouldGuardStylusTouch(event, enabled) {
 return enabled && event.cancelable && event.touches.length < 2 &&
  Array.from(event.changedTouches).some(t=>t.touchType==='stylus');
}
export function installStylusTouchGuard(surface, enabled, report=()=>{}) {
 const handle=e=>{
  if(e.target.closest('button,input,textarea,select,a,[contenteditable="true"]'))return;
  if(shouldGuardStylusTouch(e,enabled())){e.preventDefault();report(e.type);}
 };
 for(const type of ['touchstart','touchend'])surface.addEventListener(type,handle,{passive:false,capture:true});
}
