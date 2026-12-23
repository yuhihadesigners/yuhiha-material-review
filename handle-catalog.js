(function(){
const DOMUS_MODELS={
 "511": {
  "NI": "41626",
  "BK": "41607",
  "PVD": "41640"
 },
 "704": {
  "NI": "41703",
  "BN": "41686",
  "SB": "41719"
 },
 "705": {
  "NI": "41752",
  "BN": "41735",
  "SB": "41768"
 },
 "714": {
  "NI": "31973"
 },
 "781": {
  "NI": "42280",
  "BN": "42281"
 },
 "782": {
  "NI": "42278",
  "BN": "42279"
 },
 "905": {
  "SS": "32213",
  "PVD": "32202",
  "SB": "40801",
  "WT": "40811"
 },
 "907": {
  "SS": "32234"
 }
};
const DOMUS_FINISHES={
 NI:['니켈','#b7afa1'],BN:['다크 니켈','#706b65'],BK:['블랙','#353434'],
 PVD:['티타늄 골드','#bd934e'],SB:['무광 골드','#c4aa7b'],
 SS:['스텐 헤어라인','#b9b9b5'],WT:['화이트','#ecebe7']
};
function domusHandleOwner(m){
 if(m.brand!=='도무스'||m.cat!=='손잡이')return null;
 const model=String(m.model||m.name).match(/(?:^|[^0-9])([0-9]{3})(?![0-9])/)?.[1];
 if(!DOMUS_MODELS[model])return null;
 const options=Object.entries(DOMUS_MODELS[model]).map(([finish,goods],index)=>{
  const [color,swatch]=DOMUS_FINISHES[finish];
  return {key:model+finish,name:model+' 방문 손잡이',model:model+finish,spec:m.spec,
   color,swatch,image:'assets/domus-current/'+model+finish+'.webp',
   url:'https://domusmetal.co.kr/?module=Goods&action=SiteGoodsList&sMode=VIEW_FORM&iGoodsCd='+goods};
 });
 return {...m,_domusHandle:true,catalogFamily:{title:'도무스_'+model+' 방문 손잡이'},catalogSheets:[{options}]};
}
globalThis.yuhihaHandleCatalog={owner:domusHandleOwner,choice(m,color,option){const o=domusHandleOwner(m);if(!o)return null;const all=o.catalogSheets[0].options;return all.find(x=>color&&x.color===color)||all.find(x=>x.key===option?.index||x.model===option?.model)||all.find(x=>String(m.model||m.name).includes(x.model))||all.find(x=>/니켈/.test(x.color))||all[0];}};
})();
