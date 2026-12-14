import {uid,worldPoint} from '../../shared/model.js';

// A native text field is present before the Pencil touches down: iPad Scribble
// receives the first stroke directly, with no canvas capture or delayed handoff.
export function boardTextNote(state, selected, size) {
  let card=state.cards.find(c=>c.id===selected&&c.type==='note') ||
    state.cards.findLast(c=>c.type==='note'&&c.handwritingText) ||
    state.cards.findLast(c=>c.type==='note');
  if(!card){
    card={id:uid(),type:'note',text:'',...worldPoint({x:20,y:20},state.viewport)};
    // Put a new writing region below existing excerpts/ink instead of covering them.
    for(const other of state.cards)card.y=Math.max(card.y,other.y+(Number(other.textHeight)||400)+80);
    for(const stroke of state.strokes)for(const point of stroke.points||[])card.y=Math.max(card.y,point.y+80);
    state.cards.push(card);
  }
  card.handwritingText=true;
  card.textWidth ||= Math.max(220,Math.min(900,(size.width-40)/state.viewport.z));
  card.textHeight ||= Math.max(220,Math.min(1100,(size.height-100)/state.viewport.z));
  return card;
}

export function updateBoardText(owner,card,text,remap){
  if(!owner.cards.includes(card))return false;
  for(const anchor of owner.anchors.filter(a=>a.object===card.id&&a.type==='text'))
    Object.assign(anchor,remap(anchor,card.text,text));
  card.text=text;
  return true;
}
