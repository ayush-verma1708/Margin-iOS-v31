// Finished ink point arrays are immutable: transforms replace them. Snapshot
// mutable metadata while sharing those large arrays instead of JSON copying them.
export function undoState(state){
 const result=structuredClone({cards:state.cards,anchors:state.anchors,links:state.links,marks:state.marks});
 for(const name of ['strokes','pdfAnnotations'])result[name]=(state[name]||[]).map(item=>({...item,points:item.points}));
 return result;
}
