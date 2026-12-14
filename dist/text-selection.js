/** Expand a text-node offset to one word, without browser-native selection. */
export function wordBounds(text, offset) {
  if(!text.length)return null;
  let at=Math.max(0,Math.min(text.length-1,offset));
  if(/\s/.test(text[at])){if(at>0&&!/\s/.test(text[at-1]))at--;else{while(at<text.length&&/\s/.test(text[at]))at++;if(at===text.length)return null;}}
  let start=at,end=at+1;
  while(start>0&&!/\s/.test(text[start-1]))start--;
  while(end<text.length&&!/\s/.test(text[end]))end++;
  return {start,end};
}
/** Text rectangles must be actual text-sized boxes, never the whole PDF surface. */
export function textRects(rects, page) {
  if(!page.width||!page.height)return [];
  return Array.from(rects).filter(r=>r.width>1&&r.height>1&&r.height<page.height*.25&&r.left>=page.left-2&&r.right<=page.right+2&&r.top>=page.top-2&&r.bottom<=page.bottom+2);
}
