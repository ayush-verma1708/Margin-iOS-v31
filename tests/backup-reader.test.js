import test from 'node:test';import assert from 'node:assert/strict';
import {readBackup} from '../apps/web/src/features/documents/backup-reader.js';import {backupBlob} from '../apps/web/src/features/documents/pdf-files.js';import {migrateCases,newCase} from '../apps/web/src/features/cases/cases.js';
test('website backup round-trips binary PDFs, Unicode notes and links without reading whole file',async()=>{
 const lib=migrateCases(),c=lib.cases[0],bytes=Buffer.alloc(1048577,65);bytes.write('%PDF-1.7\n');
 c.docs=[{id:'a',data:new Blob([bytes])},{id:'b',data:btoa('%PDF-1.4\nshort')}];c.active='a';
 c.cards=[{id:'note',text:'हिन्दी — न्याय "quote" \\ 🎉'}];c.anchors=[{id:'source',doc:'a'},{id:'noteAnchor',object:'note'}];c.links=[{a:'source',b:'noteAnchor'}];lib.cases.push(newCase('Second'));
 const blob=await backupBlob(lib);let max=0,progress=0,staged=0;
 const input={size:blob.size,text(){throw Error('Whole-file read')},slice(a,b){max=Math.max(max,b-a);return blob.slice(a,b)}};
 const restored=migrateCases(await readBackup(input,{chunkSize:4097,onProgress:n=>progress=n,onDocument:async d=>{staged++;return d}}));
 assert.equal(max,4097);assert.equal(progress,1);assert.equal(staged,2);
 assert.deepEqual(Buffer.from(await restored.cases[0].docs[0].data.arrayBuffer()),bytes);
 assert.equal(await restored.cases[0].docs[1].data.text(),'%PDF-1.4\nshort');
 for(const key of ['cards','anchors','links'])assert.deepEqual(restored.cases[0][key],c[key]);
});
test('legacy backup and tiny chunks preserve UTF-8 and escaped strings',async()=>{
 const c=newCase('पुराना'),raw=JSON.stringify({...c,docs:[{id:'a',data:btoa('%PDF-1.4\nabc')}],cards:[{text:'é\\"文'}]});
 for(const chunkSize of [1,3,13]){const result=await readBackup(new Blob([raw]),{chunkSize});assert.equal(result.name,c.name);assert.equal(result.cards[0].text,'é\\"文');assert.equal(await result.docs[0].data.text(),'%PDF-1.4\nabc');}
});
test('malformed or truncated data fails instead of silently restoring corrupt PDFs',async()=>{
 for(const raw of ['{"docs":[{"data":"%%%="}]}','{"docs":[{"data":"YQ==AAAA"}]}','{"docs":[{"data":"YWJj','{}garbage','{"version":1,"version":2}'])await assert.rejects(()=>readBackup(new Blob([raw]),{chunkSize:5}));
});
