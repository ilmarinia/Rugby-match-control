/* Local roster import. Only explicit row-level number, name, optional role retained.
   No roster content is sent to network or placed in URLs; no inference by row order. */
(function(G){
'use strict';
const ROLE=/^(?:E|AS|AD|CS|CD|MA|MM|3S|3C|3D|2S|2D|PS|PD|T|RI)$/i;
const normalize=s=>String(s??'').normalize('NFKC').trim();
const fold=s=>normalize(s).toLowerCase().replace(/\s+/g,' ').replace(/[.°º]/g,'');
const cleanName=s=>{
 let v=normalize(s).replace(/\s*\(\s*(?:C|V|VC|1L|IL|L|1)\s*\).*$/i,'').replace(/[,;]+/g,' ').trim().replace(/\s+/g,' ');
 if(!v||v.length>120||!/[\p{L}]/u.test(v)||!/^[-'’ .\p{L}\p{M}]+$/u.test(v))return '';
 return v
};
const nValue=s=>{let v=normalize(s);if(/^[#]?\s*(?:[1-9]|[1-9]\d)$/.test(v))return +v.replace('#','').trim();return null};
const unknown=s=>/^(?:|\?|—|–|-|\.\.\.|da verificare|n\/a)$/i.test(normalize(s));
const noData=s=>/^(?:sostituzion[ie]|staff|dirigent[ie]|allenator[ei]|accompagnator[ei]|firma|medico|massaggiatore)\b/i.test(normalize(s));
function csvLine(line,delimiter){let cells=[],v='',quoted=false;
 for(let i=0;i<line.length;i++){let c=line[i];if(c==='"'){if(quoted&&line[i+1]==='"'){v+='"';i++}else quoted=!quoted}else if(c===delimiter&&!quoted){cells.push(v.trim());v=''}else v+=c}
 if(quoted)return null;cells.push(v.trim());return cells
}
function getDelimiter(line){if(line.includes('\t'))return '\t';if(line.includes('|'))return '|';if(line.includes(';'))return ';';if(line.includes(','))return ',';return null}
function headerInfo(cells){
 let out={};cells.forEach((v,i)=>{let f=fold(v);
  if(/^(?:n(?:um(?:ero)?)?\s*(?:maglia)?|maglia|jersey(?: number)?|numero di maglia|numero)$/.test(f))out.n=i;
  else if(/^(?:ruolo|role|posizione)$/.test(f))out.role=i;
  else if(/^(?:cognome e nome|nome e cognome|nominativo|nome completo|name|player|giocatore)$/.test(f))out.name=i;
  else if(/^(?:cognome|surname)$/.test(f))out.surname=i;
  else if(/^(?:nome|first name|given name)$/.test(f))out.given=i;
 });
 // An actual header must name both number and name columns, in the same row.
 return Number.isInteger(out.n)&&(Number.isInteger(out.name)||Number.isInteger(out.surname)&&Number.isInteger(out.given))?out:null
}
function explicitRole(role,bench){let r=normalize(role).toUpperCase();return ROLE.test(r)?{role:r,starter:r!=='RI'}:bench?{role:'RI',starter:false}:{}}
function row(n0,name0,role,bench,review=false){
 let name=cleanName(name0),n=nValue(n0);if(!name)return null;
 let explicit=explicitRole(role,bench);
 return {n,name,...explicit,review:review||n===null||name.split(' ').length<2}
}
function jsonRows(raw){
 let obj=JSON.parse(raw),list=Array.isArray(obj)?obj:obj&&obj.version===1&&Array.isArray(obj.players)?obj.players:null;
 if(!list||list.length>99)throw Error('Formato JSON formazione non riconosciuto');
 let rows=[],warnings=0;
 for(let p of list){if(!p||typeof p!=='object'||Array.isArray(p)){warnings++;continue}
  let name=p.name??(typeof p.cognome==='string'&&typeof p.nome==='string'?p.cognome+' '+p.nome:'');
  let number=p.n??p.number??p.numero??null,r=row(number,name,p.role??p.ruolo,false,p.review===true);
  if(!r){warnings++;continue}
  if(typeof p.starter==='boolean')r.starter=p.starter;
  rows.push(r)
 }return {rows,warnings}
}
function tableRows(raw){
 let rows=[],warnings=0,header=null,delimiter=null,bench=false;
 for(let original of raw.split(/\r?\n/)){
  let line=normalize(original);if(!line)continue;
  if(noData(line.replace(/^[|\s]+/,'')))break;
  if(/giocatori\s+in\s+panchina|riserve/i.test(line)){bench=true;continue}
  if(/^[|\s:\-]+$/.test(line))continue;
  let d=getDelimiter(line),cells=d?csvLine(line,d):null;
  if(cells&&d==='|'){if(line.startsWith('|'))cells.shift();if(line.endsWith('|'))cells.pop()}
  if(cells){let detected=headerInfo(cells);if(detected){header=detected;delimiter=d;continue}}
  let candidate=null;
  if(header&&d===delimiter&&cells){
   let number=cells[header.n]??'',name=Number.isInteger(header.name)?cells[header.name]??'':(cells[header.surname]??'')+' '+(cells[header.given]??'');
   // Header-mapped data has an explicit number field, including an explicit blank.
   candidate=row(number,name,Number.isInteger(header.role)?cells[header.role]:'',bench,!unknown(number)&&nValue(number)===null);
  }else if(cells&&cells.length>=2&&(nValue(cells[0])!==null||unknown(cells[0]))){
   let number=cells[0],start=1,role='';if(ROLE.test(normalize(cells[1]))){role=cells[1];start=2}
   // In CSV unquoted FIR names often contain a comma. Keep letter-only fields until
   // the first numeric/ID/date/metadata field; never copy those fields.
   let parts=[];for(let i=start;i<cells.length;i++){let c=normalize(cells[i]);if(!c||/\d/.test(c.replace(/\(\s*(?:1L|IL)\s*\)/gi,''))||/^(?:tessera|nato|data|documento|codice)\b/i.test(c))break;parts.push(c);if(d!==','&&i===start)break}
   candidate=row(number,parts.join(' '),role,bench)
  }else{
   // Plain OCR or pasted explicit rows. No pairing by position across multiple lines.
   let m=line.match(/^\s*(#?\d{1,2}|\?)\s+(?:(E|AS|AD|CS|CD|MA|MM|3S|3C|3D|2S|2D|PS|PD|T|RI)\s+)?(.+)$/i);
   if(m){let text=m[3].split(/\s+(?=\d{2,}|\d{1,2}[\/.\-]\d|[|│¦])/)[0];candidate=row(m[1],text,m[2],bench)}
  }
  if(candidate)rows.push(candidate);else warnings++;
  if(rows.length>99)throw Error('Troppi giocatori nel file');
 }
 return {rows,warnings}
}
function parse(input){
 if(typeof input!=='string'||input.length>300000)throw Error('File troppo grande o non valido');
 let raw=input.replace(/^\uFEFF/,'').trim();if(!raw)return {rows:[],warnings:0};
 let out=raw.startsWith('{')||raw.startsWith('[')?jsonRows(raw):tableRows(raw),counts=Object.create(null);
 for(let r of out.rows)if(r.n!==null)counts[r.n]=(counts[r.n]||0)+1;
 for(let r of out.rows)if(r.n!==null&&counts[r.n]>1)r.review=true;
 return out
}
G.RosterImport=Object.freeze({parse});
})(window);
