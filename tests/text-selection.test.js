import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wordBounds,textRects} from '../apps/web/src/features/documents/text-selection.js';
test('select only the tapped word, including final character',()=>{assert.deepEqual(wordBounds('Judicial review applies.',12),{start:9,end:15});assert.deepEqual(wordBounds('Judicial review applies.',24),{start:16,end:24});});
test('empty and whitespace-only text have no word',()=>{assert.equal(wordBounds('',0),null);assert.equal(wordBounds('   ',1),null);});
test('selection excludes page-sized rectangles but retains passage boxes',()=>{const page={left:0,top:0,right:600,bottom:800,width:600,height:800};const line={left:30,top:90,right:400,bottom:108,width:370,height:18};assert.deepEqual(textRects([page,line],page),[line]);});
