// Shared geometry for catalog, selection sheets and proposals. Never changes source pixels.
(function(root){
 const cache=new Map();
 function scan(data,w,h,nw=w,nh=h){
  let alpha=false,x0=w,y0=h,x1=-1,y1=-1;
  for(let i=3;i<data.length;i+=4)if(data[i]<10){alpha=true;break;}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=(y*w+x)*4;
   if(data[i+3]>10&&(alpha||!(data[i]>245&&data[i+1]>245&&data[i+2]>245))){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
  }
  if(x1<0)return null;
  const x=Math.floor(x0*nw/w),y=Math.floor(y0*nh/h);
  return {x,y,width:Math.min(nw,Math.ceil((x1+1)*nw/w))-x,height:Math.min(nh,Math.ceil((y1+1)*nh/h))-y};
 }
 function bounds(img){
  const key=img.currentSrc||img.src;
  if(key&&cache.has(key))return cache.get(key);
  let b=null;
  try{
   const nw=img.naturalWidth,nh=img.naturalHeight;if(!nw||!nh)return null;
   const k=Math.min(1,1200/Math.max(nw,nh)),c=document.createElement('canvas');
   c.width=Math.max(1,Math.round(nw*k));c.height=Math.max(1,Math.round(nh*k));
   const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,c.width,c.height);
   b=scan(x.getImageData(0,0,c.width,c.height).data,c.width,c.height,nw,nh);
  }catch{/* Unreadable external images keep the full canvas. */}
  if(key)cache.set(key,b);return b;
 }
 function fit(b,w,h,maxW=w,maxH=h){
  const scale=Math.min(Math.max(0,maxW)/b.width,Math.max(0,maxH)/b.height);
  const width=b.width*scale,height=b.height*scale,x=(w-width)/2,y=(h-height)/2;
  return {scale,width,height,x,y,left:x-b.x*scale,top:y-b.y*scale};
 }
 root.yuhihaProductImage=Object.freeze({scan,bounds,fit});
})(globalThis);
