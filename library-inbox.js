(()=>{
const esc=v=>String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let cfg,items=[],dialog;
function shell(){if(dialog)return;dialog=document.createElement('dialog');dialog.className='library-inbox-dialog';dialog.setAttribute('aria-label','라이브러리 후보함');document.body.append(dialog);dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});}
function header(title){return `<header><div><span class="eyebrow">MATERIAL LIBRARY</span><h2>${title}</h2></div><button type="button" data-close aria-label="닫기">×</button></header>`;}
function close(){dialog.querySelector('[data-close]').onclick=()=>dialog.close();}
function list(){
 dialog.innerHTML=header('라이브러리 후보함')+`<div class="inbox-toolbar"><input type="search" placeholder="브랜드 · 제품명 · 품번 검색" aria-label="후보 검색"><button type="button" class="dark" data-new>＋ 라이브러리 후보 추가</button></div><p>후보를 상담에 담아 셀렉표와 제안서에 사용할 수 있습니다.</p><div class="library-inbox-list"></div><p role="status"></p>`;close();
 const render=()=>{const q=dialog.querySelector('input').value.trim().toLowerCase();const rows=items.filter(x=>(x.status||'new')!=='hidden'&&[x.brand,x.name,x.model,x.label].join(' ').toLowerCase().includes(q));dialog.querySelector('.library-inbox-list').innerHTML=rows.map(x=>`<article><img src="${esc(x.url)}" alt="${esc(x.name)}"><div><small>${esc(x.label)}</small><strong>${esc(x.brand)} ${esc(x.name)}</strong><span>${esc(x.model)}</span><small>${esc(x.spec)}</small></div><button type="button" data-use="${esc(x.id)}">상담에 담기</button></article>`).join('')||'<p>등록된 후보가 없습니다.</p>';};
 dialog.querySelector('input').oninput=render;dialog.querySelector('[data-new]').onclick=form;
 dialog.querySelector('.library-inbox-list').onclick=async e=>{const b=e.target.closest('[data-use]');if(!b)return;b.disabled=true;try{await cfg.use(items.find(x=>x.id===b.dataset.use));dialog.querySelector('[role=status]').textContent='현재 상담에 담았습니다.';b.textContent='담김';}catch(err){dialog.querySelector('[role=status]').textContent=err.message;b.disabled=false;}};render();
}
function form(){
 dialog.innerHTML=`<form><header><b>${cfg.directRegistration?'라이브러리 자재 추가':'라이브러리 후보 추가'}</b><button type="button" data-close aria-label="닫기">×</button></header>${globalThis.yuhihaRegistration.candidateFormFields(cfg.groups)}<p role="alert" data-error></p><footer><button type="button" data-back>취소</button><button type="submit" class="dark">${cfg.directRegistration?'라이브러리에 저장':'후보함에 저장'}</button></footer></form>`;close();dialog.querySelector('[data-back]').onclick=()=>dialog.close();
 const f=dialog.querySelector('form');globalThis.yuhihaRegistration.bindCandidateFields(f,cfg.groups,cfg.materials||[]);
 let chosenFile=null,previewUrl='';const zone=f.querySelector('.pz-candidate-photo'),preview=zone.querySelector('img');
 const choose=file=>{chosenFile=file;if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=file?URL.createObjectURL(file):'';preview.hidden=!file;if(file)preview.src=previewUrl;zone.querySelector('[data-photo-hint]').hidden=!!file;zone.querySelector('[data-photo-remove]').hidden=!file;};
 zone.querySelector('[data-photo-pick]').onclick=()=>f.elements.photo.click();f.elements.photo.onchange=()=>choose(f.elements.photo.files[0]||null);zone.querySelector('[data-photo-remove]').onclick=()=>{choose(null);f.elements.photo.value='';};
 f.onpaste=e=>{const file=[...(e.clipboardData?.files||[])].find(x=>x.type.startsWith('image/'));if(file){e.preventDefault();choose(file);}};zone.ondragover=e=>e.preventDefault();zone.ondrop=e=>{e.preventDefault();choose(e.dataTransfer.files[0]||null);};dialog.addEventListener('close',()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);},{once:true});
 f.onsubmit=async e=>{e.preventDefault();const m=Object.fromEntries(new FormData(f));const file=chosenFile,error=f.querySelector('[data-error]'),submit=f.querySelector('[type=submit]');submit.disabled=true;try{
 await globalThis.yuhihaRegistration.validate(m,cfg.groups,file);
 const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});
 m.note=[f.querySelector('[data-same-code]')?.checked?'제품명과 품번 동일':'',m.note||''].filter(Boolean).join('\n');
 if(cfg.saveEntry){await cfg.saveEntry(m,data);dialog.close();return;}
 const id='candidate-'+crypto.randomUUID(),photo=await cfg.api('/api/image',{method:'POST',body:JSON.stringify({id,image:data})});
 const entry={id,label:m.cat,kind:globalThis.yuhihaRegistration.texture(m.cat,cfg.groups)?'material':'product',brand:m.brand.trim(),name:m.name.trim(),model:m.model.trim(),spec:m.spec.trim(),link:m.link.trim(),note:m.note,url:photo.url};
 await cfg.api('/api/custom-inbox',{method:'POST',body:JSON.stringify({entry})});if(cfg.onSaved){dialog.close();await cfg.onSaved();}else{items=(await cfg.api('/api/custom-inbox')).items||[];list();dialog.querySelector('[role=status]').textContent='후보함에 등록했습니다.';}
 }catch(err){error.textContent=err.message;}finally{submit.disabled=false;}};
}
globalThis.yuhihaLibraryInbox={async open(options){cfg={...options,groups:globalThis.yuhihaRegistration.catalogGroups(options.groups)};shell();dialog.innerHTML=header('라이브러리 후보함')+'<p role="status">불러오는 중…</p>';close();if(!dialog.open)dialog.showModal();if(options.newEntry){form();return;}try{items=(await cfg.api('/api/custom-inbox')).items||[];list();}catch(e){dialog.querySelector('[role=status]').textContent=e.message;}}};
})();
