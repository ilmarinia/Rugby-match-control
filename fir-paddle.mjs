// RMC automatic FIR roster scan. Runs wholly in the browser, no photo uploads.
let enginePromise,scanQueue=Promise.resolve();
const newCanvas=(w,h)=>{let c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
function crop(img,x,y,w,h,scale=1){x=Math.max(0,Math.floor(x));y=Math.max(0,Math.floor(y));w=Math.min(Math.ceil(w),img.width-x);h=Math.min(Math.ceil(h),img.height-y);if(w<5||h<5)throw Error('Ritaglio non valido');let c=newCanvas(w*scale,h*scale);c.getContext('2d').drawImage(img,x,y,w,h,0,0,c.width,c.height);return {c,x,y,w,h,scale}}
const med=a=>{let b=a.filter(Number.isFinite).sort((a,b)=>a-b);return b.length?b[Math.floor(b.length/2)]:0};
const roleRx=/^(?:E|A[DS]|C[DS]|M[AM]|[23][CSDG5]|P[DS]|T|RI|R[I1L])$/i;
const benchRx=/giocatori\s*(?:in)?\s*panchina|riserve/i;
const stopRx=/sostituzion|parte da compilare/i;
const toBox=(o,tr)=>{let xs=o.poly.map(p=>p[0]/tr.scale+tr.x),ys=o.poly.map(p=>p[1]/tr.scale+tr.y);let l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);return {text:o.text.trim(),conf:o.score,l,r,t,b,x:(l+r)/2,y:(t+b)/2,w:r-l,h:b-t}};
function digit(s){let t=String(s).trim();return /^\d{1,2}$/.test(t)&&+t>=1&&+t<=99?+t:null}
function cleanName(s){let n=String(s).normalize('NFKC').split('(')[0].replace(/[,;:]+/g,' ').replace(/\s+/g,' ').trim();if(n.length<4||!/^[-'’ .\p{L}\p{M}]+$/u.test(n)||/cognome|panchina|sostituzion|federazione|campionato|allenatore|documento|tessera|numero|maglia/i.test(n))return '';return n}
const nearest=(a,y)=>a.length?a.reduce((p,c)=>Math.abs(c.y-y)<Math.abs(p.y-y)?c:p):null;
async function engine(){if(!enginePromise)enginePromise=(async()=>{let {PaddleOCR}=await import('./paddle-fir.mjs');return await PaddleOCR.create({textDetectionModelName:'PP-OCRv5_mobile_det',textRecognitionModelName:'latin_PP-OCRv5_mobile_rec',textDetectionModelAsset:{url:new URL('./PP-OCRv5_mobile_det.tar',import.meta.url).href},textRecognitionModelAsset:{url:new URL('./latin_PP-OCRv5_mobile_rec.tar',import.meta.url).href},textRecognitionBatchSize:6,ortOptions:{backend:'wasm',wasmPaths:new URL('./',import.meta.url).href,numThreads:1,simd:true}})})().catch(e=>{enginePromise=null;throw e});return enginePromise}
async function detect(ocr,tr,limit=1600){let [r]=await ocr.predict(tr.c,{textDetLimitSideLen:limit,textDetLimitType:'max',textRecScoreThresh:0.25});return r.items.map(o=>toBox(o,tr))}
function headerOf(a,h){let role=a.find(o=>/\bruolo\b/i.test(o.text));if(!role)return null;let names=a.filter(o=>/cognome.*nome|nome.*cognome/i.test(o.text)),n=nearest(names,role.y),jersey=nearest(a.filter(o=>/\bmaglia\b/i.test(o.text)),role.y);if(!n||!jersey||n.x<=role.x||role.x<=jersey.x||Math.abs(n.y-role.y)>h*.035||Math.abs(jersey.y-role.y)>h*.035)return null;return {role,n,jersey}}
function parse(boxes,header,rect,img){let {role,n:nameHead,jersey}=header,w=img.width,h=img.height,roleW=role.w,nameStart=role.r+Math.max(1,roleW*.05),t=role.y+role.h*.65;
 let bench=boxes.find(o=>o.y>t&&benchRx.test(o.text)),end=boxes.find(o=>o.y>t&&stopRx.test(o.text));let stop=end?.y??Math.min(rect.y+rect.h,(bench?.y??role.y+h*.42)+h*.23);
 let roles=boxes.filter(o=>o.y>t&&o.y<stop&&Math.abs(o.x-role.x)<Math.max(32,roleW*1.12)&&roleRx.test(o.text)).sort((a,b)=>a.y-b.y);
 let ds=roles.slice(1).map((o,i)=>o.y-roles[i].y).filter(d=>d>role.h*.6&&d<role.h*3.5),step=Math.max(role.h*.8,med(ds)||role.h*1.3);
 let names=boxes.filter(o=>o.y>t&&o.y<stop&&o.l>nameStart-roleW*.23&&o.l<nameStart+Math.max(roleW*2.7,w*.12)&&cleanName(o.text)).sort((a,b)=>a.y-b.y);
 // Name starts near the left rule; discard other content on the same row.
 names=names.filter((o,i)=>!names.some((p,j)=>j!==i&&p.l+roleW*.25<o.l&&Math.abs(p.y-o.y)<step*.35));
 let numbers=boxes.filter(o=>o.y>t&&o.y<stop&&o.x<role.x-roleW*.40&&o.x>rect.x&&digit(o.text)!==null).sort((a,b)=>a.y-b.y);
 let roleOff=med(roles.map(r=>{let o=nearest(names,r.y);return o&&Math.abs(o.y-r.y)<step*.58?r.y-o.y:NaN}));
 let numOff=med(roles.map(r=>{let o=nearest(numbers,r.y);return o&&Math.abs(o.y-r.y)<step*.48?o.y-r.y:NaN}));
 let rows=[];
 for(let o of names){let ny=o.y+roleOff,rr=nearest(roles,ny),rmatch=rr&&Math.abs(rr.y-ny)<step*.45, isBench=!!bench&&o.y>bench.y;
  if(!rmatch&&!(isBench||rr&&Math.abs(rr.y-ny)<step*1.7))continue;
  let cy=(rmatch?rr.y:ny)+numOff,near=numbers.filter(z=>Math.abs(z.y-cy)<step*.42);let num=near.length===1?digit(near[0].text):null;
  let cleaned=cleanName(o.text);if(!cleaned)continue;
  rows.push({n:num,name:cleaned,uncertain:num===null||near[0]?.conf<.88||o.conf<.90||!cleaned.includes(' ')||!rmatch,role:rmatch?rr.text:null,starter:bench?!isBench:(rmatch?!/^R[I1L]$/i.test(rr.text):undefined),box:o,numberBox:near[0]??null,cy});
 }
 // A printed role plus a readable jersey with no name is a visible missing row,
 // not an invitation to guess. A blank form must still yield zero.
 if(rows.length>=5)for(let rr of roles){let cy=rr.y+numOff;if(rows.some(r=>Math.abs(r.cy-cy)<step*.43))continue;let near=numbers.filter(z=>Math.abs(z.y-cy)<step*.42);if(near.length!==1||near[0].conf<.7)continue;let ny=rr.y-roleOff;rows.push({n:digit(near[0].text),name:'',uncertain:true,role:rr.text,starter:bench?rr.y<bench.y:!/^R[I1L]$/i.test(rr.text),box:{l:nameStart,r:Math.min(rect.x+rect.w,nameStart+roleW*8),t:ny-step*.38,b:ny+step*.38,w:Math.min(rect.x+rect.w-nameStart,roleW*8),h:step*.76,y:ny},numberBox:near[0],cy});}
 rows.sort((a,b)=>a.cy-b.cy);return {rows,step,stop,bench};
}
function rowSnippet(img,row,header,step,rect){let left=rect.x,right=Math.min(rect.x+rect.w,img.width),origHeight=Math.max(22,Math.round(step*1.1)),top=Math.max(0,Math.round(Math.min(row.box.y,row.cy)-origHeight*.47));let full=crop(img,left,top,right-left,origHeight);return full.c}
async function scanInternal(image,progress=()=>{}){let started=performance.now();let img=image;let w=img.width||img.naturalWidth,h=img.height||img.naturalHeight;if(!w||!h)throw Error('Foto non leggibile');if(Math.max(w,h)>2400||Math.max(w,h)<1500){let f=(Math.max(w,h)>2400?2400:1500)/Math.max(w,h),c=newCanvas(w*f,h*f),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,c.width,c.height);img=c;w=c.width;h=c.height;}
 progress('Caricamento motore OCR locale (prima volta circa 34 MB)…');let ocr=await engine();progress('Rilevo automaticamente il modello FIR…');
 let initial=crop(img,0,0,w,h*.4),first=await detect(ocr,initial),header=headerOf(first,h);
 if(!header){let retry=crop(img,0,0,w,h*.66);first=await detect(ocr,retry);header=headerOf(first,h)}
 if(!header)throw Error('Non riconosco le intestazioni Numero maglia, Ruolo e Cognome e Nome. Prova a ruotare la foto o usare il ritaglio di emergenza.');
 let {role,n,jersey}=header,left=Math.max(0,jersey.l-role.w*.35),nameStart=role.r+Math.max(1,role.w*.05),right=Math.min(w,2*n.x-nameStart),top=Math.max(0,Math.min(role.t,n.t,jersey.t)-6);
 let r0=first.filter(o=>o.y>role.y+role.h*.6&&Math.abs(o.x-role.x)<role.w*1.2&&roleRx.test(o.text)).sort((a,b)=>a.y-b.y),steps=r0.slice(1).map((v,i)=>v.y-r0[i].y).filter(d=>d>role.h*.6&&d<role.h*3.5),rowStep=med(steps)||role.h*1.3;
 let bottom=Math.min(h,role.y+rowStep*29);if(right-left<role.w*3)throw Error('Le colonne del modello sono troppo poco visibili.');
 progress('Leggo soltanto numero, ruolo e nominativo…');let rect=crop(img,left,top,right-left,bottom-top),boxes=await detect(ocr,rect),parsed=parse(boxes,header,rect,img);
 // Re-try only names whose separator is missing. Read a magnified, tight cell.
 for(let row of parsed.rows.filter(r=>r.name&&!r.name.includes(' '))){let o=row.box;try{let c=crop(img,o.l-5,o.t-5,o.w+10,o.h+10,1.8),hits=await detect(ocr,c,960),names=hits.map(a=>cleanName(a.text)).filter(Boolean);let joined=names.join(' ');if(joined.includes(' ')&&joined.replace(/\s/g,'').toUpperCase()===row.name.toUpperCase()){row.name=joined;row.uncertain=true}}catch(_){} }
 let counts={};for(let row of parsed.rows)if(row.n!==null)counts[row.n]=(counts[row.n]||0)+1;for(let row of parsed.rows)if(row.n!==null&&counts[row.n]>1)row.uncertain=true;
 // Never silently infer a number from the printed ordering. Provide review snippets.
 return {rows:parsed.rows.map(r=>({n:r.n,name:r.name,uncertain:r.uncertain,starter:r.starter,snippet:rowSnippet(img,r,header,parsed.step,rect)})),ms:performance.now()-started,recognizedTemplate:true};
}

export function scanFIR(image,progress=()=>{}){let job=scanQueue.then(()=>scanInternal(image,progress));scanQueue=job.catch(()=>{});return job}
const offlineAssets=['paddle-fir.mjs','PP-OCRv5_mobile_det.tar','latin_PP-OCRv5_mobile_rec.tar','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm'];
export async function prepareFIR(progress=()=>{}){progress('Caricamento motore OCR locale…');await engine();if(!('caches' in window))return false;let cache=await caches.open('rmc-shell-v4.4-public');for(let f of offlineAssets){let url=new URL(f,import.meta.url).href;if(!await cache.match(url)){progress('Preparazione per uso senza rete…');let r=await fetch(url);if(!r.ok)throw Error('Scaricamento incompleto');await cache.put(url,r)}}return true}
