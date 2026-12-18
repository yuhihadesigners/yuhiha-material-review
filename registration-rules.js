/* Shared browser/server registration rules. Existing catalog records are not migrated. */
(()=>{
function catalogGroups(groups=[]){if(!groups.length)return [];const result=groups.map(g=>({...g,cats:[...(g.cats||[])]}));let other=result.find(g=>g.name==='기타');if(!other){other={name:'기타',cats:[]};result.push(other);}other.cats=other.cats.filter(c=>!['전자기기','가구'].includes(c));other.cats.push('전자기기','가구');return result;}
const texture=(cat,groups=[])=>/벽지|천장지|장판|마루|타일|포쉐린|필름|상판|가구 색상/.test(cat)||groups.some(g=>['벽지','바닥재','타일','필름','목공마감재','가구색상','상판'].includes(g.name)&&(g.cats||[]).includes(cat));
function fields(m,groups=[]){
 const cat=String(m.cat||m.label||'').trim(),brand=String(m.brand||'').trim(),name=String(m.productName||m.name||'').trim(),code=String(m.model||'').trim(),spec=String(m.spec||'').trim(),link=String(m.link||m.url||'').trim();
 const cats=groups.flatMap(g=>g.cats||[]);
 if(!cat||cats.length&&!cats.includes(cat))return '라이브러리에 있는 품목을 선택해 주세요.';
 if(!brand||!name||!code||!spec||!link)return '브랜드·제품명·품번·규격·공식 제품 링크를 모두 입력해 주세요.';
 if(/[\n\r<>]/.test(brand+name+code)||brand.length>40||name.length>80||code.length>60)return '이름과 품번은 줄바꿈 없이 정해진 길이로 입력해 주세요.';
 if(name.startsWith(brand+'_')||name.startsWith(brand+' '))return '제품명에는 브랜드를 반복하지 마세요. 브랜드는 별도 칸에 입력합니다.';
 if(/미확인|미정|확인 필요/.test(code))return '확인된 품번을 입력해 주세요. 품번이 없는 제품은 “품번 없음”으로 입력합니다.';
 const dimension='(?:[WDLHTØ] (?:[1-9]\\d*(?:\\.\\d+)?|0\\.\\d*[1-9]\\d*))';
 const pattern=new RegExp('^(?:'+dimension+'(?: × '+dimension+')* mm)(?: / '+dimension+'(?: × '+dimension+')* mm)*$');
 if(!(/^줄눈$/.test(cat)&&/^(?:[1-9]\d*(?:\.\d+)?|0\.\d*[1-9]\d*) kg$/.test(spec))&&!spec.split(' / ').every(part=>pattern.test(part.replace(/^(?:본체 폭 |헤드 |청소건 |호스 )/,'').replace(/^토수거리 /,'D '))))return '규격은 W 1060 × L 15600 mm 형식으로 입력해 주세요. 축·숫자 사이 공백과 ×, mm가 필요합니다.';
 if(spec.length>160||link.length>2000)return '규격은 160자, 제품 링크는 2000자 이내로 입력해 주세요.';
 let u;try{u=new URL(link)}catch{return '공식 개별 제품의 https:// 주소를 입력해 주세요.';}
 if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.')||u.pathname==='/'&&!u.search)return '공식 홈페이지의 개별 제품 주소를 입력해 주세요. 홈페이지 첫 화면 주소는 사용할 수 없습니다.';
 return '';
}
async function png(bytes,requireAlpha){
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),fail=m=>{throw Error(m)};
 if(b.length<33||[137,80,78,71,13,10,26,10].some((v,i)=>b[i]!==v))fail('실제 PNG 파일만 등록할 수 있습니다. 확장자만 바꾼 파일은 사용할 수 없습니다.');
 if(b.length>10000000)fail('PNG는 10MB 이하로 등록해 주세요.');
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength),w=v.getUint32(16),h=v.getUint32(20),depth=b[24],type=b[25];
 if(String.fromCharCode(...b.slice(12,16))!=='IHDR'||v.getUint32(8)!==13||b[26]!==0||b[27]!==0)fail('PNG 헤더가 올바르지 않습니다.');
 if(!w||!h||w*h>16000000)fail('이미지는 최대 1600만 화소까지 등록할 수 있습니다.');
 if(depth!==8||b[28]!==0||![0,2,3,4,6].includes(type))fail('8비트 비인터레이스 PNG로 저장해 주세요.');
 const crc32=a=>{let c=0xffffffff;for(const x of a){c^=x;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
 let idat=[],trns=null,ended=false;
 for(let p=8;p+12<=b.length;){const n=v.getUint32(p),name=String.fromCharCode(...b.slice(p+4,p+8));if(p+12+n>b.length)fail('PNG 파일이 손상되었습니다.');if(crc32(b.subarray(p+4,p+8+n))!==v.getUint32(p+8+n))fail('PNG 파일이 손상되었습니다.');const data=b.slice(p+8,p+8+n);if(name==='IDAT')idat.push(data);if(name==='tRNS')trns=data;if(name==='IEND'){ended=true;break;}p+=12+n;}
 if(!ended||!idat.length)fail('PNG 파일이 손상되었습니다.');
 const channels={0:1,2:3,3:1,4:2,6:4}[type],stride=w*channels,expected=(stride+1)*h;
 const stream=new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate')),reader=stream.getReader();let chunks=[],total=0;
 try{while(true){const r=await reader.read();if(r.done)break;total+=r.value.length;if(total>expected){await reader.cancel();fail('PNG 픽셀 정보가 올바르지 않습니다.');}chunks.push(r.value);}}catch(e){fail('PNG 파일을 읽을 수 없습니다. 다시 저장해 주세요.');}
 if(total!==expected)fail('PNG 픽셀 정보가 올바르지 않습니다.');
 const raw=new Uint8Array(total);let offset=0;for(const c of chunks){raw.set(c,offset);offset+=c.length;}
 let previous=new Uint8Array(stride),transparent=0,visible=0,borderClear=0;
 const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
 for(let y=0;y<h;y++){const start=y*(stride+1),filter=raw[start];if(filter>4)fail('PNG 필터가 올바르지 않습니다.');const row=new Uint8Array(stride);for(let x=0;x<stride;x++){const a=x>=channels?row[x-channels]:0,up=previous[x],c=x>=channels?previous[x-channels]:0;row[x]=(raw[start+1+x]+(filter===1?a:filter===2?up:filter===3?Math.floor((a+up)/2):filter===4?paeth(a,up,c):0))&255;}
 for(let x=0;x<w;x++){const i=x*channels;let alpha=type===6?row[i+3]:type===4?row[i+1]:type===3&&trns?(trns[row[i]]??255):255;if(type===0&&trns&&row[i]===((trns[0]<<8)|trns[1]))alpha=0;if(type===2&&trns&&row[i]===trns[1]&&row[i+1]===trns[3]&&row[i+2]===trns[5])alpha=0;if(alpha<250)transparent++;if(alpha>10)visible++;if(alpha<10&&(x===0||x===w-1||y===0||y===h-1))borderClear++;}previous=row;}
 if(!visible)fail('제품이나 질감이 보이지 않는 빈 PNG는 등록할 수 없습니다.');
 if(requireAlpha&&(!borderClear||transparent<Math.max(1,w*h*.01)))fail('제품 사진은 실제 배경이 투명한 PNG만 등록할 수 있습니다. 흰 배경 또는 투명 픽셀 하나만 있는 파일은 사용할 수 없습니다.');
 return {width:w,height:h,transparent:transparent>0};
}
async function validate(m,groups=[],input){const error=fields(m,groups);if(error)throw Error(error);let bytes;if(input instanceof Blob)bytes=await input.arrayBuffer();else{const src=input||m.image||m.url;if(!src)throw Error('PNG 이미지를 등록해 주세요.');const r=await fetch(src);if(!r.ok)throw Error('등록 이미지를 읽을 수 없습니다.');bytes=await r.arrayBuffer();}return png(bytes,!texture(m.cat||m.label,groups));}
// Each category owns its fields. There is deliberately no user-selectable format.
const axis=(key,label,required=false,unit='mm')=>({key,label,required,unit});
const W=()=>axis('W','가로폭',true),D=()=>axis('D','깊이'),H=()=>axis('H','높이');
function categoryDimensions(cat,groups=[]){
 const group=groups.find(g=>(g.cats||[]).includes(cat))?.name||'';
 const text=cat+' '+group;
 const result=(id,axes,note='',shape=false)=>({id,axes,note,shape});
 if(!cat)return result('empty',[]);
 if(/줄눈/.test(cat))return result('grout',[axis('weight','포장 중량',true,'kg')],'제품 포장에 적힌 중량을 입력하세요. 줄눈 폭이나 시공 면적이 아닙니다.');
 if(/샤워수전/.test(cat))return result('shower',[axis('W','본체 폭',true),axis('headW','레인헤드 가로'),axis('headD','레인헤드 세로'),axis('headDiameter','원형 레인헤드 지름')],'일반 샤워수전은 본체 폭만 입력하세요. 레인수전은 사각 헤드의 가로·세로 또는 원형 헤드 지름을 추가하세요.');
 if(/세면수전|싱크수전/.test(cat))return result('faucet',[axis('H','전체 높이',true),axis('reach','토수거리')],'토수높이를 전체 높이로 입력하지 마세요. 토수거리는 확인된 경우만 입력하세요.');
 if(/청소건/.test(cat))return result('spray',[axis('H','청소건 높이',true),axis('L','호스 길이')]);
 if(/벽지|천장지/.test(text))return result('wallpaper',[axis('W','폭',true),axis('L','롤 길이',true)]);
 if(/장판|마루/.test(cat))return result('floor',[axis('W','폭',true),axis('L',/장판/.test(cat)?'롤 길이':'길이',true),axis('T','두께',true)]);
 if(/상판/.test(cat)||group==='가구색상'&&/^한솔/.test(cat))return result('slab',[axis('W','폭',true),axis('L','길이',true),axis('T','두께',true)]);
 if(group==='타일'||/타일|포쉐린|^\d+\s*[×x]\s*\d+$/.test(cat))return result('tile',[axis('W','폭',true),axis('L','길이',true),axis('T','두께')]);
 if(/필름/.test(text))return result('film',[axis('W','폭',true),axis('L','롤 길이',true),axis('T','두께')]);
 if(/수건걸이|휴지걸이/.test(cat))return result('accessory',[W(),axis('D','벽에서 돌출 깊이'),H()],'가로폭은 필수입니다. 깊이·높이는 공식 외형 치수가 확인된 경우만 입력하세요.');
 if(/슬라이드바/.test(cat))return result('slidebar',[axis('H','전체 높이',true),axis('W','전체 폭'),axis('D','벽에서 돌출 깊이')]);
 if(/거울/.test(cat))return result('mirror',[axis('W','가로폭'),axis('H','높이'),axis('diameter','원형 지름')],'사각·비정형은 가로폭과 높이, 원형은 지름만 입력하세요.',true);
 if(/환풍기/.test(cat))return result('fan',[axis('W','전면 패널 가로'),axis('D','전면 패널 세로'),axis('diameter','원형 패널 지름')],'전면 패널 크기를 입력하세요. 본체·타공 치수가 아닙니다.',true);
 if(/실링팬/.test(cat))return result('ceilingfan',[axis('diameter','날개 전체 지름',true),H()]);
 if(/매입등|트림리스|방등|펜던트/.test(cat))return result('light',[axis('W','외형 가로'),axis('D','외형 세로'),axis('diameter','원형 외경'),H()],'사각은 외형 가로·세로, 원형은 외경을 입력하세요. 타공 지름은 입력하지 않습니다.',true);
 if(/라인조명|마그네틱 조명/.test(cat))return result('linear',[axis('L','제품 길이',true),axis('W','폭'),H()]);
 if(/욕조/.test(cat))return result('bathtub',[axis('L','길이',true),axis('W','폭',true),H()]);
 if(/변기|양변기|세면대|싱크볼|욕실장|후드/.test(cat))return result('fixture',[W(),D(),H()]);
 if(/배수구/.test(cat))return result('drain',[axis('W','본체 폭'),axis('L','본체 길이'),axis('diameter','원형 본체 지름'),H()],'본체 외형 치수만 입력하세요. 배수관 돌출·배관 지름은 제외합니다.',true);
 if(/중문|방문/.test(cat))return result('door',[W(),axis('H','높이',true),axis('T','두께')]);
 if(/스위치|콘센트|월패드|온도조절기|분전반/.test(cat))return result('panel',[axis('W','전면 가로'),axis('H','전면 높이'),axis('diameter','원형 전면 지름'),D()],'전면 크기를 입력하세요. 설치 박스·타공 치수는 제외합니다.',true);
 if(/손잡이|도어락/.test(cat))return result('hardware',[W(),D(),H()],'전체 외형 치수를 입력하세요. 문 두께·설치 간격은 제외합니다.');
 if(/유리|금속/.test(cat)||group==='목공마감재')return result('board',[axis('W','폭',true),axis('L','길이',true),axis('T','두께')]);
 // Broad categories (furniture, appliances and 기타) contain heterogeneous products.
 return result('other',[W(),D(),H()],'가로폭을 입력하고 확인된 깊이·높이를 추가하세요.');
}
function categorySpecification(cat,values,groups=[]){
 const schema=categoryDimensions(cat,groups),v={};
 if(!schema.axes.length)return {spec:'',error:'품목을 먼저 선택해 주세요.'};
 for(const a of schema.axes){const raw=String(values[a.key]??'').trim();if(!raw){if(a.required)return {spec:'',error:a.label+'을(를) 입력해 주세요.'};continue;}if(!/^\d+(?:\.\d+)?$/.test(raw)||!Number.isFinite(Number(raw))||Number(raw)<=0)return {spec:'',error:a.label+'은(는) 0보다 큰 숫자로 입력해 주세요.'};v[a.key]=String(Number(raw));}
 if(schema.shape){const pair=schema.axes.filter(a=>a.key!=='diameter').slice(0,2);if(v.diameter&&pair.some(a=>v[a.key]))return {spec:'',error:'원형 지름과 사각 치수는 함께 입력하지 마세요.'};if(!v.diameter&&!pair.every(a=>v[a.key]))return {spec:'',error:pair.map(a=>a.label).join('·')+' 또는 원형 지름을 입력해 주세요.'};}
 const dims=keys=>keys.filter(k=>v[k]).map(k=>(k==='diameter'?'Ø':k)+' '+v[k]).join(' × ')+' mm';
 if(schema.id==='grout')return {spec:v.weight+' kg',error:''};
 if(schema.id==='faucet')return {spec:dims(['H'])+(v.reach?' / 토수거리 '+v.reach+' mm':''),error:''};
 if(schema.id==='spray')return {spec:'청소건 '+dims(['H'])+(v.L?' / 호스 '+dims(['L']):''),error:''};
 if(schema.id==='shower'){
  if(v.headDiameter&&(v.headW||v.headD))return {spec:'',error:'레인헤드는 사각 치수 또는 원형 지름 중 하나만 입력해 주세요.'};
  if(!!v.headW!==!!v.headD)return {spec:'',error:'사각 레인헤드의 가로와 세로를 모두 입력해 주세요.'};
  return {spec:'본체 폭 '+dims(['W'])+(v.headDiameter?' / 헤드 Ø '+v.headDiameter+' mm':v.headW?' / 헤드 W '+v.headW+' × D '+v.headD+' mm':''),error:''};
 }
 return {spec:dims(schema.axes.map(a=>a.key)),error:''};
}
const formEscape=v=>String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function candidateFormFields(groups,selected='',categoryName='cat'){
 const options=groups.map(g=>`<optgroup label="${formEscape(g.name)}">${g.cats.map(c=>`<option value="${formEscape(c)}"${c===selected?' selected':''}>${formEscape(c)}</option>`).join('')}</optgroup>`).join('');
 return `<label>품목<select name="${categoryName}" required><option value="">라이브러리 품목 선택</option>${options}</select></label><div class="pz-candidate-photo" tabindex="0" aria-label="후보 사진 붙여넣기 또는 끌어놓기"><img hidden alt="선택한 후보 사진"><span data-photo-hint>사진을 붙여넣거나 여기로 끌어놓으세요</span><button type="button" data-photo-pick>사진 선택</button><input type="file" name="photo" accept="image/png" hidden><button type="button" data-photo-remove hidden>사진 빼기</button></div><small class="candidate-photo-note">질감 자재: 불투명 PNG 허용 · 제품: 투명 배경 정면 PNG</small><label data-brand-field>브랜드<input name="brand" required maxlength="40" placeholder="브랜드 직접 입력" aria-label="브랜드 직접 입력"></label><div class="candidate-identity"><label>제품명<input name="name" required maxlength="80" placeholder="제품명 입력"></label><label>품번<input name="model" required maxlength="60" placeholder="품번 입력"></label><label>규격<input name="spec" required maxlength="160"></label></div><label>공식 개별 제품 링크<input type="url" name="link" required maxlength="2000" placeholder="https://공식사이트/개별제품"></label>`;
}
function dimensionDefaults(cat,groups,materials=[],brand=''){
 const tile=cat.match(/^(\d+)\s*[×x]\s*(\d+)$/);if(tile)return {W:Number(tile[1]),L:Number(tile[2])};
 if(!['wallpaper','film'].includes(categoryDimensions(cat,groups).id))return {};
 const rows=materials.filter(m=>m.cat===cat&&(!brand||m.brand===brand));if(!rows.length)return {};
 const out={};for(const key of ['W','L','T']){const vals=rows.map(m=>{const match=String(m.spec||'').match(new RegExp('(?:^|[ ×/])'+key+'\\s+(\\d+(?:\\.\\d+)?)'));return match?Number(match[1]):null;});if(vals.every(v=>v!==null&&v>0&&v===vals[0]))out[key]=vals[0];}return out;
}
function categoryBrands(cat,materials=[]){
 const brands=[...new Set(materials.filter(m=>m.cat===cat).map(m=>String(m.brand||'').trim()).filter(b=>b&&!/미입력|미확인/.test(b)))].sort((a,b)=>a.localeCompare(b,'ko'));
 const known=[[/^KCC신한$/,'KCC신한'],[/^LX(?: |디아망)/,'LX Z:IN'],[/^개나리$/,'개나리'],[/^한솔 /,'한솔'],[/^베홈 /,'베홈'],[/^마루 구정$/,'구정마루'],[/^마루 노바$/,'노바'],[/^마루 동화$/,'동화'],[/^마루 LX /,'LX Z:IN'],[/^마루 디앤메종$/,'디앤메종']];
 const inferred=known.find(([re])=>re.test(cat))?.[1]||'';
 const automatic=inferred?(brands.find(b=>b.replace(/\s/g,'')===inferred.replace(/\s/g,''))||inferred):'';
 if(automatic&&!brands.includes(automatic))brands.push(automatic);brands.sort((a,b)=>a.localeCompare(b,'ko'));return {brands,automatic};
}
function candidateFormStyle(form){
 form.classList.add('shared-candidate-form');form.closest('dialog')?.classList.add('shared-candidate-dialog');
 const header=form.querySelector('header');if(header&&!header.querySelector('.candidate-eyebrow')){const title=header.querySelector('b'),wrap=document.createElement('div');title.before(wrap);wrap.innerHTML='<span class="candidate-eyebrow">MATERIAL LIBRARY</span>';wrap.append(title);}
 const photo=form.querySelector('.pz-candidate-photo'),category=form.querySelector('select[name=cat],select[name=label]')?.closest('label');if(photo&&category){category.before(photo);photo.append(form.querySelector('.candidate-photo-note'));}

 const brandField=form.querySelector('[data-brand-field]');if(category&&brandField){const row=document.createElement('div');row.className='candidate-category-row';category.before(row);row.append(category,brandField);}
 if(document.getElementById('shared-candidate-style'))return;
 const style=document.createElement('style');style.id='shared-candidate-style';style.textContent=`
 dialog.shared-candidate-dialog{width:720px!important;max-width:calc(100vw - 32px)!important}
 dialog.shared-candidate-dialog form.shared-candidate-form header{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:space-between!important;min-height:0!important;height:auto!important;background:none!important;text-align:left!important;gap:16px!important;padding:0 0 16px!important;margin:0!important}
 dialog.shared-candidate-dialog{width:min(720px,calc(100vw - 32px));max-height:90vh;box-sizing:border-box;padding:24px;background:#faf9f6;color:#282522;font-size:14px;overflow:auto}
 .shared-candidate-dialog .shared-candidate-form{display:grid;gap:16px;margin:0;padding:0;font-size:14px}
 .shared-candidate-dialog .shared-candidate-form label{display:flex;flex-direction:column;gap:7px;margin:0;padding:0;font-size:14px;font-weight:400;min-width:0}
 .shared-candidate-dialog .shared-candidate-form input:not([type=checkbox]):not([type=hidden]),.shared-candidate-dialog .shared-candidate-form select{width:100%;height:44px;min-height:44px;box-sizing:border-box;padding:10px 12px;border:1px solid #d9d3c8;background:white;font:inherit;color:#282522}
 .shared-candidate-form textarea{width:100%;min-height:80px;box-sizing:border-box;padding:10px 12px;border:1px solid #d9d3c8;font:inherit;resize:vertical}.shared-candidate-form input::placeholder{color:#a29b91}.shared-candidate-form .candidate-identity{display:grid;grid-template-columns:1fr 1fr;gap:16px}
 .shared-candidate-form .pz-candidate-photo{margin:0;padding:16px;min-height:130px;border:1px dashed #d9d3c8;display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;text-align:center}.shared-candidate-form .pz-candidate-photo span{width:100%}.shared-candidate-form .pz-candidate-photo img{width:100%;height:140px;object-fit:contain}.shared-candidate-form [hidden]{display:none!important}
 .shared-candidate-form .candidate-photo-note{font-size:12px;color:#736e64;margin-top:-8px}.shared-candidate-form .candidate-dimensions{margin:0;padding:16px;border:1px solid #d9d3c8;min-width:0}.shared-candidate-form [data-dimension-inputs]{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px}.shared-candidate-form .candidate-dimensions output{display:block;margin:12px 0;font-size:14px;font-weight:600}.shared-candidate-form .candidate-dimensions small{font-size:12px;color:#736e64}
 .shared-candidate-dialog .shared-candidate-form .candidate-same-code{flex-direction:row;align-items:center;gap:6px;font-size:13px;margin-top:8px}.shared-candidate-form .candidate-same-code input{width:16px;height:16px}.shared-candidate-form footer{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin:0;padding:16px 0 0;border-top:1px solid #d9d3c8;background:none}.shared-candidate-form button{min-height:40px;padding:8px 14px;font:inherit}.shared-candidate-form header{display:flex;align-items:center;justify-content:space-between;margin:0;padding:0 0 16px;border-bottom:1px solid #d9d3c8}.shared-candidate-form header b{font-size:20px}.shared-candidate-form [role=status]:empty,.shared-candidate-form [role=alert]:empty{display:none}@media(max-width:500px){.shared-candidate-form .candidate-identity{grid-template-columns:1fr}}

 dialog.shared-candidate-dialog{padding:32px;background:#faf9f6;border:1px solid #d9d3c8}
 dialog.shared-candidate-dialog form.shared-candidate-form header{border:0;padding-bottom:8px!important}
 .shared-candidate-form .candidate-eyebrow{display:block;font-size:12px;font-weight:600;letter-spacing:2px;margin-bottom:12px}
 .shared-candidate-form header b{display:block;font-size:26px;font-weight:600}
 .shared-candidate-form header button{border:0;background:transparent;font-size:28px;padding:0;width:36px;align-self:flex-start}
 .shared-candidate-dialog .shared-candidate-form{gap:24px}
 .shared-candidate-form .pz-candidate-photo{background:#f2efe7;border-color:#aab29b;min-height:160px;padding:24px;gap:10px}
 .shared-candidate-form .candidate-photo-note{width:100%;margin:0;color:#989181}
 .shared-candidate-form .candidate-model-group{position:relative;min-width:0}
 .shared-candidate-dialog .shared-candidate-form .candidate-same-code{position:absolute;right:0;top:0;margin:0!important;padding:0!important;height:20px;min-height:0;display:flex;align-items:center;font-size:12px;line-height:20px;gap:4px}
 .shared-candidate-dialog .shared-candidate-form .candidate-same-code input[type=checkbox]{margin:0!important;padding:0!important;width:16px;height:16px;min-height:0;flex:0 0 16px;align-self:center}
 .shared-candidate-form .candidate-dimensions{border:0;padding:0}
 .shared-candidate-form .candidate-dimensions legend{padding:0;margin-bottom:12px;font-size:14px}
 @media(max-width:500px){dialog.shared-candidate-dialog{padding:20px}.shared-candidate-form header b{font-size:22px}}

 dialog.shared-candidate-dialog{border-radius:12px}
 .shared-candidate-form .candidate-category-row{display:grid;grid-template-columns:1fr 1fr;gap:24px}
 .shared-candidate-dialog .shared-candidate-form{gap:20px}
 .shared-candidate-dialog .shared-candidate-form label{font-weight:500}
 .shared-candidate-form .candidate-eyebrow{letter-spacing:1px;margin-bottom:6px}
 .shared-candidate-form .pz-candidate-photo{position:relative;display:grid;grid-template-columns:1fr auto;grid-template-rows:auto auto;min-height:100px;box-sizing:border-box;padding:20px 24px;text-align:left;gap:8px 20px}
 .shared-candidate-form .pz-candidate-photo [data-photo-hint]{grid-column:1;grid-row:1;width:auto;font-weight:500;align-self:end}
 .shared-candidate-form .pz-candidate-photo .candidate-photo-note{grid-column:1;grid-row:2;align-self:start;font-size:11px}
 .shared-candidate-form .pz-candidate-photo [data-photo-pick]{grid-column:2;grid-row:1 / 3}
 .shared-candidate-form .pz-candidate-photo img{grid-column:1;grid-row:1 / 3;height:100px}
 .shared-candidate-dialog .shared-candidate-form .candidate-same-code{left:44px;right:auto;font-weight:400;white-space:nowrap}
 .shared-candidate-dialog .shared-candidate-form input:not([type=checkbox]):not([type=hidden]),.shared-candidate-dialog .shared-candidate-form select{border-radius:5px}
 @media(max-width:500px){.shared-candidate-form .candidate-category-row{grid-template-columns:1fr;gap:16px}.shared-candidate-form .pz-candidate-photo{padding:16px;gap:8px}.shared-candidate-form .pz-candidate-photo .candidate-photo-note{grid-column:1 / 3}}
 .shared-candidate-form .candidate-identity{gap:24px}
 .shared-candidate-form .candidate-model-heading{display:flex;align-items:center;gap:16px;height:20px;line-height:20px}
 .shared-candidate-dialog .shared-candidate-form .candidate-same-code{position:static;height:auto;line-height:inherit;font-size:inherit;display:inline-flex;align-items:center;gap:6px}

 .shared-candidate-dialog .shared-candidate-form .candidate-identity label{line-height:20px}
 .shared-candidate-dialog .shared-candidate-form .candidate-model-heading .candidate-same-code{height:20px;font-size:14px;line-height:20px;align-items:center}
 `;document.head.append(style);
}
function bindCandidateFields(form,groups=[],materials=[]){
 candidateFormStyle(form);
 const category=form.elements.cat||form.elements.label,spec=form.elements.spec,model=form.elements.model,name=form.elements.name;
 const brand=form.elements.brand,brandLabel=brand.closest('label'),brandSelect=document.createElement('select');brandSelect.required=true;brandSelect.setAttribute('aria-label','브랜드');brandLabel.insertBefore(brandSelect,brand);
 function chooseBrand(){const custom=brandSelect.value==='__custom';brand.hidden=!custom;brand.type=custom?'text':'hidden';brand.required=custom;if(!custom)brand.value=brandSelect.value;else brand.value='';brand.dispatchEvent(new Event('change'));if(custom)brand.focus();}
 function refreshBrands(){const options=categoryBrands(category.value,materials);brandSelect.innerHTML='<option value="">브랜드 선택</option>'+options.brands.map(b=>`<option value="${formEscape(b)}">${formEscape(b)}</option>`).join('')+'<option value="__custom">직접 입력</option>';brandSelect.value=options.automatic||'';brand.value=options.automatic;brand.hidden=true;brand.type='hidden';brand.required=false;}
 brandSelect.addEventListener('change',chooseBrand);
 const specLabel=spec.closest('label');specLabel.hidden=true;spec.type='hidden';
 const section=document.createElement('fieldset');section.className='candidate-dimensions';section.innerHTML='<legend>규격 <small data-dimension-unit>mm</small></legend><div data-dimension-inputs></div><output hidden aria-live="polite" data-dimension-preview></output>';specLabel.parentElement.insertAdjacentElement('afterend',section);
 const inputs=section.querySelector('[data-dimension-inputs]'),preview=section.querySelector('output');
 function update(){const values=Object.fromEntries([...inputs.querySelectorAll('input')].map(e=>[e.dataset.dimensionKey,e.value]));const result=categorySpecification(category.value,values,groups);spec.value=result.spec;preview.textContent=result.spec||result.error;const first=inputs.querySelector('input');if(first)first.setCustomValidity(result.error);}
 function categoryChanged(){refreshBrands();const def=categoryDimensions(category.value,groups);inputs.replaceChildren();section.querySelector('[data-dimension-unit]').textContent=def.axes[0]?.unit||'mm';def.axes.forEach(a=>{const l=document.createElement('label');l.textContent=a.label+' ('+(a.key==='weight'?'kg':a.key==='diameter'||a.key==='headDiameter'?'Ø':a.key==='reach'?'mm':a.key==='headW'?'W':a.key==='headD'?'D':a.key)+')'+(a.required?' *':'');const input=document.createElement('input');input.type='number';input.min='0';input.step='any';input.required=a.required;input.inputMode='decimal';input.placeholder='예: '+({W:600,L:1200,D:60,H:800,T:8,diameter:600,weight:1,reach:220,headW:250,headD:250,headDiameter:250}[a.key]||100);const preset=dimensionDefaults(category.value,groups,materials,form.elements.brand.value.trim())[a.key];if(preset!==undefined){input.value=preset;input.dataset.defaultValue=String(preset);}input.dataset.dimensionKey=a.key;l.append(input);inputs.append(l);});update();}
 form.elements.brand.addEventListener('change',()=>{const defaults=dimensionDefaults(category.value,groups,materials,form.elements.brand.value.trim());for(const input of inputs.querySelectorAll('input')){if(!input.value||input.value===input.dataset.defaultValue){input.value=defaults[input.dataset.dimensionKey]??'';input.dataset.defaultValue=input.value;}}update();});category.addEventListener('change',categoryChanged);inputs.addEventListener('input',update);categoryChanged();
 const same=document.createElement('label');same.className='candidate-same-code';same.innerHTML='<input type="checkbox" data-same-code> 제품명과 동일';const modelLabel=model.closest('label'),modelGroup=document.createElement('div');modelGroup.className='candidate-model-group';modelLabel.replaceWith(modelGroup);modelGroup.append(modelLabel);const heading=document.createElement('span');heading.className='candidate-model-heading';const caption=document.createElement('span');caption.textContent='품번';heading.append(caption,same);for(const node of [...modelLabel.childNodes])if(node.nodeType===3)node.remove();modelLabel.prepend(heading);const check=same.querySelector('input');let previous='';

 const sync=()=>{if(check.checked)model.value=name.value;};check.addEventListener('change',()=>{if(check.checked){previous=model.value;sync();}else model.value=previous;model.readOnly=check.checked;});name.addEventListener('input',sync);
}
// Display-only normalization. Numeric order and unknown axes stay intact.
function dimensionText(value){
 let s=String(value||'').trim();if(!s)return '';
 s=s.replace(/\s*\/\s*참고\s*이미지/g,'').replace(/\s*\((?:기존 등록값|판매처 표기)\)/g,'').replace(/\s*·?\s*상세 치수 도면 참조/g,'');
 s=s.replace(/(\d),(?=\d{3}(?:\D|$))/g,'$1').replace(/[㎜]/g,'mm').replace(/[㎝]/g,'cm');
 s=s.replace(/(\d+(?:\.\d+)?)\s*\(([WDHLT])\)/gi,'$2 $1').replace(/\b([WDHLT])\s*(?=\d)/gi,(_,a)=>a.toUpperCase()+' ');
 s=s.replace(/(\d+(?:\.\d+)?)\s*T\b/g,'T $1').replace(/[ØΦøφ]\s*/g,'Ø ');
 s=s.replace(/\s*[xX×*]\s*(?=\d|[WDHLTØ]\s*\d)/g,' × ');
 s=s.replace(/(\d+(?:\.\d+)?) × (\d+(?:\.\d+)?) × (\d+(?:\.\d+)?)\s*(?:mm)?\s*\(\s*폭\s*×\s*길이\s*×\s*두께\s*\)/g,'W $1 × L $2 × T $3 mm');
 const n='\\d+(?:\\.\\d+)?(?:[~–·-]\\d+(?:\\.\\d+)?)*';
 const token='(?:[WDHLTØ]\\s*)?'+n+'(?:\\s*(?:mm|cm|m)\\b)?';
 const chain=new RegExp('(?<![A-Za-z0-9.])'+token+'(?:\\s*×\\s*'+token+')+(?![A-Za-z0-9.])','g');
 const round=(v,factor=1)=>v.replace(/\d+(?:\.\d+)?/g,n=>String(Math.round(Number(n)*factor)));
 const scale=u=>({mm:1,cm:10,m:1000}[String(u||'mm').toLowerCase()]);
 s=s.replace(chain,x=>{
   const parts=x.split(/\s*×\s*/), units=parts.map(p=>p.match(/(mm|cm|m)$/i)?.[1]);
   // A sole trailing unit applies to the whole chain; mixed explicit units are per-axis.
   const shared=units.slice(0,-1).every(u=>!u)?units.at(-1):null;
   return parts.map((p,i)=>round(p.replace(/\s*(mm|cm|m)$/i,''),scale(units[i]||shared))).join(' × ')+' mm';
 });
 const single=new RegExp('(?<![A-Za-z0-9])([WDHLTØ]\\s+)('+n+')(?:\\s*(mm|cm|m)\\b)?(?![A-Za-z0-9.])','g');
 s=s.replace(single,(_,a,v,u)=>a+round(v,scale(u))+' mm');
 // Explicit standalone units, including cm/m, are converted before rounding.
 s=s.replace(new RegExp('(?<![A-Za-z0-9.])('+n+')\\s*(mm|cm|m)\\b','gi'),(_,v,u)=>round(v,scale(u))+' mm');
 // Preserve semantic faucet/body labels instead of guessing W/D/H.
 s=s.replace(new RegExp('(토수\\s*거리|토수\\s*높이|전체\\s*높이|본체\\s*폭|선반\\s*폭)\\s*('+n+')(?![\\d.])(?:\\s*mm)?','g'),(_,label,v)=>label+' '+round(v)+' mm');
 s=s.replace(/\s*mm\s*×\s*/g,' × ');
 s=s.replace(/(?<![A-Za-z0-9.])\d+\.\d+(?![A-Za-z0-9.])/g,n=>String(Math.round(Number(n))));
 return s.replace(/\s*\/\s*/g,' / ').replace(/[ \t]+/g,' ').replace(/\s+([;])/g,'$1').trim();
}

function requestPassword(){return new Promise((resolve,reject)=>{const d=document.createElement('dialog');d.className='library-password-dialog';d.innerHTML='<form><h2>라이브러리 등록 비밀번호</h2><label>비밀번호<input type="password" name="password" required autocomplete="off"></label><p>정식 라이브러리에 등록할 때만 확인합니다.</p><footer><button type="button">취소</button><button type="submit">확인</button></footer></form>';document.body.append(d);let settled=false;const cancel=()=>{if(!settled){settled=true;reject(Error('라이브러리 등록을 취소했습니다.'));}d.remove();};d.addEventListener('cancel',cancel);d.querySelector('[type=button]').onclick=cancel;d.querySelector('form').onsubmit=e=>{e.preventDefault();settled=true;const value=d.querySelector('input').value;d.remove();resolve(value);};d.showModal();d.querySelector('input').focus();});}
globalThis.yuhihaRegistration={dimensionText,categoryBrands,candidateFormFields,dimensionDefaults,catalogGroups,texture,fields,png,validate,requestPassword,categoryDimensions,categorySpecification,bindCandidateFields};
})();
