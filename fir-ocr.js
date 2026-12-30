/* FIR table-aware OCR. Local canvas and local Tesseract; no network upload. */
(function(G){
'use strict';
const C=(w,h)=>{let c=document.createElement('canvas');c.width=w;c.height=h;return c};
function warp(img,points){
 const [tl,tr,br,bl]=points,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const width=Math.max(300,Math.round((dist(tl,tr)+dist(bl,br))/2)),height=Math.max(300,Math.round((dist(tl,bl)+dist(tr,br))/2)),scale=Math.min(1.7,2100/Math.max(width,height));
 const w=Math.round(width*scale),h=Math.round(height*scale),iw=img.width||img.naturalWidth,ih=img.height||img.naturalHeight;
 const source=C(iw,ih),sc=source.getContext('2d',{willReadFrequently:true});sc.drawImage(img,0,0);let src=sc.getImageData(0,0,iw,ih).data,out=C(w,h),ctx=out.getContext('2d',{willReadFrequently:true}),pixels=ctx.createImageData(w,h),p=pixels.data;
 // Bilinear quadrilateral flattening tolerates common handheld perspective. Corners are user-selected.
 for(let y=0;y<h;y++){let v=y/(h-1),lx=tl.x+(bl.x-tl.x)*v,ly=tl.y+(bl.y-tl.y)*v,rx=tr.x+(br.x-tr.x)*v,ry=tr.y+(br.y-tr.y)*v;for(let x=0;x<w;x++){let u=x/(w-1),fx=Math.max(0,Math.min(iw-1,lx+(rx-lx)*u)),fy=Math.max(0,Math.min(ih-1,ly+(ry-ly)*u)),ix=Math.floor(fx),iy=Math.floor(fy),dx=fx-ix,dy=fy-iy,i=(y*w+x)*4;
 let a=(iy*iw+ix)*4,b=(iy*iw+Math.min(iw-1,ix+1))*4,c=(Math.min(ih-1,iy+1)*iw+ix)*4,d=(Math.min(ih-1,iy+1)*iw+Math.min(iw-1,ix+1))*4;
 for(let k=0;k<3;k++)p[i+k]=src[a+k]*(1-dx)*(1-dy)+src[b+k]*dx*(1-dy)+src[c+k]*(1-dx)*dy+src[d+k]*dx*dy;p[i+3]=255}}
 ctx.putImageData(pixels,0,0);source.width=source.height=1;return out
}
function getGray(canvas){let d=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,canvas.width,canvas.height).data,g=new Uint8Array(d.length/4);for(let i=0;i<g.length;i++)g[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];return g}
function peaks(values,min,sep){let out=[];for(let i=1;i<values.length-1;i++){if(values[i]<min||values[i]<values[i-1]||values[i]<values[i+1])continue;if(out.length&&i-out.at(-1)<sep){if(values[i]>values[out.at(-1)])out[out.length-1]=i}else out.push(i)}return out}
function grid(canvas,bounds={}){
 const w=canvas.width,h=canvas.height,g=getGray(canvas),vertical=new Float32Array(w);
 // Vertical rules are darker than adjacent paper along much of the table.
 for(let x=Math.round(w*.04);x<w*.45;x++){let sum=0;for(let y=Math.round(h*.03);y<h*.96;y+=3){let i=y*w+x,near=(g[i-5]+g[i+5])/2;sum+=Math.max(0,near-g[i]-18)}vertical[x]=sum/(h/3)}
 let cols=peaks(vertical,2,w*.025), jersey=bounds.jersey??cols.filter(x=>x>w*.07&&x<w*.185).sort((a,b)=>vertical[b]-vertical[a])[0]??Math.round(w*.135);
 let name=bounds.name??cols.filter(x=>x>Math.max(jersey+w*.035,w*.17)&&x<w*.32).sort((a,b)=>vertical[b]-vertical[a])[0]??Math.round(w*.23);
 if(name<jersey+w*.035)name=Math.round(w*.23);
 // A strip in the middle of the name cell avoids handwriting and tightly spaced jersey digits.
 // Find horizontal rules in several small windows so page curvature doesn't erase them.
 const centers=[jersey*.45,(jersey+name)/2,name+(w-name)*.06,name+(w-name)*.28],profiles=[];
 for(let cx of centers){let a=Math.max(4,Math.round(cx-w*.035)),b=Math.min(w-4,Math.round(cx+w*.035)),profile=new Float32Array(h);
 for(let y=4;y<h-4;y++){let count=0;for(let x=a;x<b;x++){let i=y*w+x,above=g[i-3*w],below=g[i+3*w];if(Math.min(above,below)-g[i]>25)count++}profile[y]=count/Math.max(1,b-a)}profiles.push(profile)}
 let nominal=h/26,sets=profiles.map(v=>peaks(v,.42,nominal*.45));
 // choose strip closest to sensible number of FIR rows, with strong regularity.
 const quality=rows=>{if(rows.length<13)return -100;let gaps=rows.slice(1).map((y,i)=>y-rows[i]),sorted=gaps.slice().sort((a,b)=>a-b),med=sorted[Math.floor(sorted.length/2)];return rows.length-Math.abs(rows.length-26)*1.5-gaps.filter(x=>x<med*.55||x>med*1.65).length*2};
 let best=sets.reduce((a,b)=>quality(b)>quality(a)?b:a,[]);
 if(best.length<12)throw Error('Non trovo le righe. Seleziona esattamente i quattro angoli della tabella, oppure incolla la formazione.');
 let gaps=best.slice(1).map((y,i)=>y-best[i]).sort((a,b)=>a-b),step=gaps[Math.floor(gaps.length/2)];
 if(best[0]>step*.6)best.unshift(1);if(h-best.at(-1)>step*.6)best.push(h-2);
 let rows=[];
 for(let i=0;i<best.length-1;i++){let top=best[i],bottom=best[i+1];if(bottom-top<step*.42)continue;let center=(top+bottom)/2;
  const near=(set,y)=>set.reduce((a,b)=>Math.abs(b-y)<Math.abs(a-y)?b:a,y+step*4);
  // Locate local top/bottom rule in jersey and name columns, preserving page curvature.
  let boundsAt=[];for(let j of [0,2]){let t=near(sets[j],top),b=near(sets[j],bottom);if(Math.abs(t-top)>step*.65)t=top;if(Math.abs(b-bottom)>step*.65)b=bottom;if(b-t<step*.38){t=top;b=bottom}boundsAt.push([t,b])}
  rows.push({center,number:boundsAt[0],name:boundsAt[1]})
 }
 return {jersey,name,rows,step}
}
function normalizeCell(canvas,x0,x1,y0,y1,out,w,h,y){
 const ctx=out.getContext('2d',{willReadFrequently:true}),cw=canvas.width,ch=canvas.height;
 x0=Math.max(0,Math.round(x0));x1=Math.min(cw,Math.round(x1));y0=Math.max(0,Math.round(y0));y1=Math.min(ch,Math.round(y1));if(x1-x0<4||y1-y0<4)return;
 let scale=Math.min(w/(x1-x0),(h-14)/(y1-y0)),dw=Math.round((x1-x0)*scale),dh=Math.round((y1-y0)*scale);
 ctx.drawImage(canvas,x0,y0,x1-x0,y1-y0,8,y+(h-dh)/2,dw,dh);
 // Adaptive local threshold: do not normalize against the white padding. This
 // removes both the dark paper shadow and the pale paper, leaving printed ink.
 let im=ctx.getImageData(0,y,w+16,h),d=im.data,W=w+16,gray=new Uint8Array(W*h),integ=new Float32Array((W+1)*(h+1));
 for(let yy=0;yy<h;yy++){let run=0;for(let xx=0;xx<W;xx++){let i=yy*W+xx,v=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];gray[i]=v;run+=v;integ[(yy+1)*(W+1)+xx+1]=integ[yy*(W+1)+xx+1]+run}}
 let black=new Uint8Array(W*h);
 for(let yy=0;yy<h;yy++)for(let xx=0;xx<W;xx++){let x0=Math.max(0,xx-17),x1=Math.min(W,xx+18),y0=Math.max(0,yy-14),y1=Math.min(h,yy+15),avg=(integ[y1*(W+1)+x1]-integ[y0*(W+1)+x1]-integ[y1*(W+1)+x0]+integ[y0*(W+1)+x0])/((x1-x0)*(y1-y0)),v=gray[yy*W+xx];black[yy*W+xx]=xx>=12&&xx<8+dw-4&&yy>=Math.round((h-dh)/2)+3&&yy<Math.round((h+dh)/2)-3&&v<avg-23&&v<205?1:0}
 // Remove long table rule runs, not short letter strokes. Preserve handwriting for review.
 for(let yy=0;yy<h;yy++){let start=-1;for(let xx=0;xx<=W;xx++){if(xx<W&&black[yy*W+xx]){if(start<0)start=xx}else if(start>=0){if(xx-start>48)black.fill(0,yy*W+start,yy*W+xx);start=-1}}}
 for(let xx=0;xx<W;xx++){let start=-1;for(let yy=0;yy<=h;yy++){if(yy<h&&black[yy*W+xx]){if(start<0)start=yy}else if(start>=0){if(yy-start>dh*.69&&(xx<35||xx>8+dw-25))for(let j=start;j<yy;j++)black[j*W+xx]=0;start=-1}}}
 // Connected component cleanup: reject border and paper-shadow remnants, not glyphs.
 let seen=new Uint8Array(black.length),queue=new Int32Array(black.length),topDraw=Math.round((h-dh)/2),bottomDraw=Math.round((h+dh)/2);
 for(let i=0;i<black.length;i++){if(!black[i]||seen[i])continue;let head=0,tail=1;queue[0]=i;seen[i]=1;let minX=W,maxX=0,minY=h,maxY=0;
 while(head<tail){let n=queue[head++],x=n%W,yy=Math.floor(n/W);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,yy);maxY=Math.max(maxY,yy);
 for(let [nx,ny] of [[x-1,yy],[x+1,yy],[x,yy-1],[x,yy+1]])if(nx>=0&&nx<W&&ny>=0&&ny<h){let j=ny*W+nx;if(black[j]&&!seen[j]){seen[j]=1;queue[tail++]=j}}}
 let bw=maxX-minX+1,bh=maxY-minY+1,edge=minX<=12||maxX>=8+dw-5||minY<=topDraw+3||maxY>=bottomDraw-4;
 if(tail<8||(bw>30&&bh<5)||(edge&&(bw>32||bh>dh*.6||tail>dw*dh*.075)))for(let q=0;q<tail;q++)black[queue[q]]=0
 }
 for(let i=0;i<black.length;i++){let v=black[i]?0:255;d[i*4]=d[i*4+1]=d[i*4+2]=v}

 ctx.putImageData(im,0,y)
}
function buildColumns(canvas,layout){let {jersey,name,rows}=layout,w=canvas.width,slot=68,n=C(176,rows.length*slot),names=C(1000,rows.length*slot);
 for(let c of [n,names]){let ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height)}
 rows.forEach((r,i)=>{
  let [a,b]=r.number,[c,d]=r.name,pad=Math.max(2,Math.round((b-a)*.10));
  normalizeCell(canvas,Math.max(4,jersey*.05),jersey*.96,a+pad,b-pad,n,160,slot,i*slot);
  pad=Math.max(2,Math.round((d-c)*.12));
  normalizeCell(canvas,Math.max(jersey+6,name-9),name+(w-name)*.74,c+pad,d-pad,names,984,slot,i*slot)
 });
 return {n,names,slot}
}
function parseTSV(tsv,count,slot){let result=Array.from({length:count},()=>[]);for(let line of (tsv||'').split('\n').slice(1)){let a=line.split('\t');if(a[0]!=='5'||a.length<12)continue;let x=+a[6],y=+a[7],h=+a[9],conf=+a[10],word=a.slice(11).join('\t').trim(),i=Math.floor((y+h/2)/slot);if(i>=0&&i<count&&word)result[i].push({x,conf,word})}return result.map(row=>({text:row.sort((a,b)=>a.x-b.x).map(x=>x.word).join(' '),conf:row.length?Math.min(...row.map(x=>x.conf)):0}))}
function cleanName(value){let text=String(value||'').normalize('NFKC').replace(/\s*\(.*$/,'').split(/\s+\(?\d|\s+\b(?:PS|PD|RI|VC)\b/)[0].replace(/[,.]+/g,' ').replace(/[^\p{L}\p{M}'’\-\s]/gu,' ').replace(/\s+/g,' ').trim().replace(/^(?:[Iil]\s+|['’]\s+)/,'').replace(/(?:\s+[a-z]{1,3})+$/,'');if(/^(?:COGNOME|GIOCATORI|SOSTITUZION|NOME|MAGLIA|RUOLO|PANChINA)\b/i.test(text)||/cognome.*nome|giocatori.*panchina/i.test(text))return '';return text}
function parseRows(numbers,names){let out=[];for(let i=0;i<names.length;i++){let raw=names[i]?.text||'',name=cleanName(raw),num=numbers[i]?.text?.trim()||'',n=/^\d{1,2}$/.test(num)&&+num>0&&+num<=99?+num:null,evidence=names[i]?.evidence===true;
 if(!evidence&&(!name||name.length<5||(!n&&names[i].conf<65)||name.split(' ').length<2))continue;
 if(/cognome.*nome|giocatori.*panchina|sostituzioni/i.test(raw))continue;
 // If the printed row has content, retain it as an editable candidate even when OCR failed.
 if(name.length<3||(!n&&names[i].conf<18))name='';
 let uncertain=!name||name.split(' ').length<2||n===null||numbers[i].conf<80||names[i].conf<75||/\d/.test(raw.replace(/\(1L\)/gi,''));
 out.push({rowIndex:i,n,name,uncertain,numberRaw:num,nameRaw:raw,confidence:Math.min(numbers[i].conf,names[i].conf)})
 }if(out.length<4&&!out.some(r=>r.n!==null&&r.name))return [];let counts={};for(let r of out)if(r.n!==null)counts[r.n]=(counts[r.n]||0)+1;for(let r of out)if(counts[r.n]>1)r.uncertain=true;return out}
function textEvidence(c,i,slot){
 let ctx=c.getContext('2d'),d=ctx.getImageData(0,i*slot,c.width,slot).data,W=c.width,H=slot,seen=new Uint8Array(W*H),q=new Int32Array(W*H),parts=[];
 for(let j=0;j<W*H;j++){if(seen[j]||d[j*4]>100)continue;let head=0,tail=1;q[0]=j;seen[j]=1;let l=W,r=0,t=H,b=0;
 while(head<tail){let n=q[head++],x=n%W,y=Math.floor(n/W);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);for(let [nx,ny] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]])if(nx>=0&&nx<W&&ny>=0&&ny<H){let k=ny*W+nx;if(!seen[k]&&d[k*4]<100){seen[k]=1;q[tail++]=k}}}
 if(b-t+1>=8&&b-t+1<=43&&r-l+1>=2&&r-l+1<=90&&tail>=18)parts.push({l,r})
 }
 // Most names contain several separate printed letters; blank table/short header remnants do not.
 return parts.length>=5&&Math.max(...parts.map(p=>p.r))-Math.min(...parts.map(p=>p.l))>60
}
function rowPreview(canvas,layout,i){let row=layout.rows[i],out=C(780,62),ctx=out.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,out.width,out.height);
 let [a,b]=row.number,[c,d]=row.name;ctx.drawImage(canvas,0,a,layout.jersey,b-a,0,0,110,62);ctx.drawImage(canvas,layout.name,c,canvas.width-layout.name,d-c,118,0,662,62);return out
}

async function runtime(){if(!G.Tesseract)await new Promise((ok,no)=>{let s=document.createElement('script');s.src='./ocr-tesseract-6.0.1.min.js';s.onload=ok;s.onerror=()=>no(Error('OCR non disponibile'));document.head.append(s)});return G.Tesseract}
async function recognize(canvas,progress=()=>{},boundaries={}){
 let layout=grid(canvas,boundaries),cols=buildColumns(canvas,layout),T=await runtime(),worker=await T.createWorker('ita',1,{workerPath:new URL('./ocr-worker-6.0.1.min.js',document.baseURI).href,corePath:new URL('./ocr-core-lstm-6.0.0.wasm.js',document.baseURI).href,langPath:new URL('./',document.baseURI).href,workerBlobURL:false,cacheMethod:'none',logger:m=>progress(m.status+' '+Math.round((m.progress||0)*100)+'%')});
 try{
  // Read every detected cell independently (single line). This prevents the OCR
  // engine from merging printed table entries or silently skipping rows.
  let count=layout.rows.length,slot=cols.slot,numbers=Array.from({length:count},()=>({text:'',conf:0})),names=Array.from({length:count},()=>({text:'',conf:0}));
  function cell(from,i){let c=C(from.width,slot);c.getContext('2d').drawImage(from,0,i*slot,from.width,slot,0,0,from.width,slot);return c}
  async function readCell(from,i,isNumber=false){
   let c=cell(from,i),ctx=c.getContext('2d'),im=ctx.getImageData(0,0,c.width,c.height),d=im.data,W=c.width,H=c.height,seen=new Uint8Array(W*H),q=new Int32Array(W*H),parts=[];
   for(let j=0;j<W*H;j++){if(seen[j]||d[j*4]>100)continue;let head=0,tail=1;q[0]=j;seen[j]=1;let l=W,r=0,t=H,b=0;
    while(head<tail){let n=q[head++],x=n%W,y=Math.floor(n/W);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);for(let [nx,ny] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]])if(nx>=0&&nx<W&&ny>=0&&ny<H){let k=ny*W+nx;if(!seen[k]&&d[k*4]<100){seen[k]=1;q[tail++]=k}}}
    let h=b-t+1,w=r-l+1;if(h>=8&&h<49&&w>=2&&w<85&&tail>=18)parts.push({l,r,t,b,h,w,area:tail})
   }
   if(!parts.length)return {text:'',conf:0};
   parts.sort((a,b)=>a.l-b.l);
   if(isNumber){parts=parts.filter(p=>p.l>W*.16&&p.r<W*.99);if(!parts.length)return {text:'',conf:0}}
   else{let first=parts.findIndex(p=>p.l<W*.3);if(first<0)return {text:'',conf:0};parts=parts.slice(first);let last=parts[0].r;for(let k=1;k<parts.length;k++){if(parts[k].l-last>55){parts=parts.slice(0,k);break}last=Math.max(last,parts[k].r)}}
   let l=Math.min(...parts.map(p=>p.l)),r=Math.max(...parts.map(p=>p.r)),t=Math.min(...parts.map(p=>p.t)),b=Math.max(...parts.map(p=>p.b));
   l=Math.max(0,l-3);r=Math.min(W-1,r+3);t=Math.max(0,t-3);b=Math.min(H-1,b+3);
   let w=r-l+1,h=b-t+1,k=Math.max(1,Math.min(3,52/h)),out=C(Math.round(w*k)+24,Math.round(h*k)+24),o=out.getContext('2d');o.fillStyle='#fff';o.fillRect(0,0,out.width,out.height);o.drawImage(c,l,t,w,h,12,12,Math.round(w*k),Math.round(h*k));
   let res=await worker.recognize(out);return {text:(res.data.text||'').trim(),conf:res.data.confidence||0}
  }

  async function rawCell(i,isNumber){
   let row=layout.rows[i],y0=(isNumber?row.number:row.name)[0],y1=(isNumber?row.number:row.name)[1],pad=Math.max(2,(y1-y0)*.09);
   let x0=isNumber?layout.jersey*.12:layout.name+1,x1=isNumber?layout.jersey*.98:layout.name+(canvas.width-layout.name)*.68;
   let sw=x1-x0,sh=y1-y0-2*pad;if(sh<4)return {text:'',conf:0};
   let scale=Math.min(3,43/sh),w=Math.round(sw*scale)+24,h=Math.round(sh*scale)+24,c=C(w,h),ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(canvas,x0,y0+pad,sw,sh,12,12,w-24,h-24);
   let im=ctx.getImageData(0,0,w,h),d=im.data,hist=new Uint32Array(256);for(let y=12;y<h-12;y++)for(let x=12;x<w-12;x++){let q=(y*w+x)*4,v=Math.round(.299*d[q]+.587*d[q+1]+.114*d[q+2]);hist[v]++;d[q]=d[q+1]=d[q+2]=v}
   let bg=225,sum=0,total=(w-24)*(h-24);for(let v=0;v<256;v++){sum+=hist[v];if(sum>total*.72){bg=v;break}}
   for(let y=12;y<h-12;y++)for(let x=12;x<w-12;x++){let q=(y*w+x)*4,v=d[q],vv=Math.max(0,Math.min(255,255-(bg-v)*1.8));d[q]=d[q+1]=d[q+2]=vv}
   ctx.putImageData(im,0,0);let r=await worker.recognize(c);return {text:(r.data.text||'').trim(),conf:r.data.confidence||0}
  }
  await worker.setParameters({tessedit_pageseg_mode:7,tessedit_char_whitelist:'',preserve_interword_spaces:'1'});
  for(let i=1;i<count;i++){progress('Cognome e nome '+i+'/'+(count-1));let evidence=textEvidence(cols.names,i,slot);names[i]=await rawCell(i,false);if(names[i].conf<80){let alternate=await readCell(cols.names,i);if(alternate.conf>names[i].conf+3)names[i]=alternate}names[i].evidence=evidence;}
  await worker.setParameters({tessedit_pageseg_mode:8,tessedit_char_whitelist:'0123456789',preserve_interword_spaces:'1'});
  for(let i=1;i<count;i++){if(!names[i].evidence&&cleanName(names[i].text).length<5)continue;progress('Numero maglia '+i+'/'+(count-1));numbers[i]=await rawCell(i,true);if(numbers[i].conf<85||!/^\d{1,2}$/.test(numbers[i].text)){let alternate=await readCell(cols.n,i,true);if(alternate.conf>numbers[i].conf+3)numbers[i]=alternate}}
  return {rows:parseRows(numbers,names),layout,numbers,names,columns:cols}

 }finally{await worker.terminate()}
}
G.FIR=Object.freeze({warp,grid,buildColumns,parseRows,parseTSV,recognize,rowPreview});
})(window);
