import test from 'node:test';import assert from 'node:assert/strict';import {exportOnIOS} from '../apps/web/src/shared/ios-backup.js';
test('ordinary browser uses the existing download path',async()=>assert.equal(await exportOnIOS(new Blob(['{}']),'backup.json'),false));
test('iOS backup chunks round-trip exactly; share and cleanup use the same file',async()=>{
 const bytes=Buffer.alloc(430001,194),parts=[];let path,shared=false,cleaned=false;
 const fs={mkdir:async()=>{},writeFile:async a=>{path=a.path;parts.push(Buffer.from(a.data,'base64'))},appendFile:async a=>{assert.equal(a.path,path);parts.push(Buffer.from(a.data,'base64'))},getUri:async()=>({uri:'file:///tmp/'+path}),rmdir:async()=>{assert.ok(shared);cleaned=true}};
 globalThis.Capacitor={getPlatform:()=>'ios',Plugins:{Filesystem:fs,Share:{share:async({files})=>{assert.equal(files[0],'file:///tmp/'+path);shared=true}}}};
 try{assert.ok(await exportOnIOS(new Blob([bytes]),'case.json'));assert.deepEqual(Buffer.concat(parts),bytes);assert.ok(cleaned)}finally{delete globalThis.Capacitor}
});
