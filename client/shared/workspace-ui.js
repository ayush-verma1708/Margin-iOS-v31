// Layout only: existing controls keep their handlers and drawing surfaces stay intact.
export function initWorkspaceUI(isWriting=()=>false){
 const $=s=>document.querySelector(s),header=$('header');
 const tabs=$('.tabs');tabs.setAttribute('aria-label','Workspace layout');
 tabs.querySelector('[data-mode="split"]').textContent='Split';
 header.append(tabs);
 const focus=document.createElement('button');focus.id='focusWorkspace';focus.textContent='⛶ Focus';focus.title='Hide toolbars for more writing space';focus.setAttribute('aria-pressed','false');
 const menu=document.createElement('details');menu.id='workspaceMenu';menu.innerHTML='<summary aria-label="Workspace menu" title="Project, backups and settings">•••</summary><div class="workspaceMenuBody"><label for="project">PROJECT</label></div>';
 const body=menu.querySelector('div');
 for(const selector of ['#project','#saved','#backup','#restore','#theme','#help','#penDiagnostics']){const node=$(selector);if(node)body.append(node)}
 body.querySelector('#theme').textContent='◐ Change theme';
 header.append(focus,menu);$('.workspace>nav').remove();
 $('#notes .tools').append($('#newNote'));
 const backdrop=document.createElement('button');backdrop.id='libraryBackdrop';backdrop.setAttribute('aria-label','Close library');document.body.append(backdrop);
 const close=document.createElement('button');close.className='closeLibrary';close.textContent='×';close.setAttribute('aria-label','Close library');$('#library .section').append(close);
 backdrop.onclick=close.onclick=()=>$('#libraryToggle').click();
 focus.onclick=()=>{if(isWriting())return;const active=document.body.classList.toggle('focusWorkspace');focus.textContent=active?'⛶ Show tools':'⛶ Focus';focus.setAttribute('aria-pressed',String(active));focus.title=active?'Restore document and drawing tools':'Hide toolbars for more writing space';menu.open=false;};
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.open=false;if(document.body.classList.contains('library-open'))$('#libraryToggle').click();if(document.body.classList.contains('focusWorkspace'))focus.click();}});
 document.addEventListener('pointerdown',e=>{if(menu.open&&!menu.contains(e.target))menu.open=false;},{passive:true});
}
