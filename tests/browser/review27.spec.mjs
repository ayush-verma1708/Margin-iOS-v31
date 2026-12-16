import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
let server,url;
test.beforeAll(async()=>{server=createServer(async(req,res)=>{try{const name=decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/,'')||'index.html';if(name.includes('..'))throw Error();let file;for(const directory of ['www','client']){try{file=await readFile(path.join(process.cwd(),directory,name));break}catch{}}if(!file)throw Error();const extension=path.extname(name);res.setHeader('Content-Type',({'.js':'application/javascript','.jsx':'application/javascript','.mjs':'application/javascript','.css':'text/css','.ttf':'font/ttf','.html':'text/html'})[extension]||'application/octet-stream');res.end(file)}catch{res.statusCode=404;res.end()}});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));url='http://127.0.0.1:'+server.address().port;});
test.afterAll(async()=>{await new Promise(resolve=>server.close(resolve))});

test('case review edits persist, cases stay independent and report exports',async({page})=>{
 await page.goto(url);await page.waitForFunction(()=>document.querySelector('#homeScreen'));
 await page.evaluate(async()=>{
 const {migrateCases,newCase}=await import('/features/cases/cases.js?v=large-pdfs-17');
 const lib=migrateCases();lib.cases[0].name='Review fixture';lib.cases.push(newCase('Independent'));
 const request=indexedDB.open('margin-workspace',3);const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=reject});
 const tx=db.transaction(['projects','records'],'readwrite');tx.objectStore('records').clear();tx.objectStore('projects').put(lib,'current');await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});db.close();
 });
 await page.reload();await page.locator('.caseOpen').filter({hasText:'Review fixture'}).click();await page.locator('#caseReviewButton').click();
 const docs=page.locator('.reviewSection').filter({has:page.locator('summary', {hasText:'Document Register'})}).first();
 await docs.locator('summary').first().click();await docs.locator('[data-add]').click();
 await docs.getByLabel('Document name',{exact:true}).fill('Missing annexure');await docs.locator('[data-complete]').check();await expect(page.locator('[data-stats]')).toContainText('1 reviewed');
 await page.waitForTimeout(3200);await page.reload();await page.locator('.caseOpen').filter({hasText:'Review fixture'}).click();await page.locator('#caseReviewButton').click();
 await expect(page.locator('[data-stats]')).toContainText('1 reviewed');await expect(page.locator('[data-ready]')).toContainText('Not ready');
 const audit=page.locator('.reviewSection').filter({has:page.locator('summary',{hasText:'Final Audit'})}).first();await audit.locator('summary').click();await audit.locator('[data-override]').check();await expect(page.locator('[data-ready]')).toContainText('manual override');
 for(const checkbox of await audit.locator('.reviewAudit>label input').all())await checkbox.check();await expect(page.locator('[data-ready]')).toHaveText('✓ Ready for Senior Review');
 const download=page.waitForEvent('download');await page.locator('[data-export]').click();expect((await download).suggestedFilename()).toBe('Margin-Case-Review.pdf');
 await page.locator('#caseBadge').click();await page.locator('.caseOpen').filter({hasText:'Independent'}).click();await page.locator('#caseReviewButton').click();await expect(page.locator('[data-stats]')).toContainText('0 reviewed');
 await page.locator('#caseReview [data-close]').click();await expect(page.locator('#board')).toBeVisible();await expect(page.locator('#panes')).toBeVisible();
});
