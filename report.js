/* Tabellino editor: local data only. Inspired by the published Mogliano club report format. */
const REPORT_REF='https://www.rugbymogliano.it/soladria-serie-a-elite-7-giornata-mogliano-veneto-rugby-vs-sitav-rugby-lyons-29-13/';
const REPORT_BLANK='[da completare]';
const REPORT_PEOPLE=['homeCoach','awayCoach','referee','aa1','aa2','fourth','tmo','potm'];
function personFields(k,label){return [[k,label,'person']]}
function reportPerson(meta,key,warn=null){
 let name=reportClean(meta[key+'Name']),surname=reportClean(meta[key+'Surname']),legacy=reportClean(meta[key]);
 if(!name&&!surname&&legacy){if(warn&&legacy.split(/\s+/).length<2&&!/da (?:verificare|confermare)/i.test(legacy))warn('Verifica nome e cognome: '+key+'.');return legacy;}
 if(/^(?:da confermare|da verificare)$/i.test(name)&&!surname)return name;
 if(/^(?:da confermare|da verificare)$/i.test(surname)&&!name)return surname;
 if(!name&&!surname)return REPORT_BLANK;
 if(!name||!surname){if(warn)warn('Nome/cognome incompleto: '+key+'.');return (name||'[nome da completare]')+' '+(surname||'[cognome da completare]')}
 return name+' '+surname
}

function reportClean(v,multiline=false){let s=String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim();return multiline?s:s.replace(/\s+/g,' ')}
function reportClub(i,a){return club(i,a)[1]==='MOG'?'Mogliano Veneto Rugby':club(i,a)[0]}
function reportDefaults(a,overrides={}){
 let d=typeof a.date==='string'&&/^\d{4}-\d{2}-\d{2}/.test(a.date)?a.date.slice(0,10):'';
 let result={city:'',stadium:'',date:d,competition:a.league==='elite'?'Serie A Elite':'Serie B',round:'',homeName:reportClub(0,a),awayName:reportClub(1,a),homeCoach:'',awayCoach:'',homeCaptain:'',awayCaptain:'',referee:'',aa1:'',aa2:'',fourth:'',tmo:'',notes:'',homePoints:'',awayPoints:'',potm:'',potmTeam:'',footer:'Ufficio Stampa Mogliano Veneto Rugby',kicksComplete:false,...Object.fromEntries(REPORT_PEOPLE.flatMap(k=>[[k+'Name',''],[k+'Surname','']])),...(a.reportMeta||{}),...overrides};
 let code=club(0,a)[1],venue=window.RMC_REPORT_CATALOG?.venues?.[code];
 if(result.venueHome&&result.venueHome!==code){result.city=venue?.city||'';result.stadium=venue?.stadium||'';result.venueHome=code;result.venueSource='auto'}
 else if(result.venueSource!=='manual'&&!reportClean(result.city)&&!reportClean(result.stadium)&&venue){result.city=venue.city;result.stadium=venue.stadium;result.venueSource='auto';result.venueHome=code}
 return result;
}
function reportValue(v){return reportClean(v)||REPORT_BLANK}
function reportDate(v){
 let d=reportClean(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return REPORT_BLANK;
 let date=new Date(d+'T12:00:00');if(Number.isNaN(date.valueOf()))return REPORT_BLANK;
 // Explicit Italian names avoid runtime locale differences and make output predictable.
 let days=['domenica','lunedì','martedì','mercoledì','giovedì','venerdì','sabato'],months=['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];
 return days[date.getDay()]+' '+date.getDate()+' '+months[date.getMonth()]+' '+date.getFullYear()
}
function reportRound(v){
 let x=reportClean(v);if(!x)return REPORT_BLANK+' GIORNATA';
 if(/^\d{1,2}$/.test(x)&&+x>0&&+x<=50){let n=+x,out='';for(let [n0,s] of [[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']])while(n>=n0){out+=s;n-=n0}return out+' GIORNATA'}
 return /giornata/i.test(x)?x.toUpperCase():x.toUpperCase()+' GIORNATA'
}
function reportMinute(e,warn){
 if(!e||!Number.isFinite(e.t)||e.t<0||![1,2].includes(e.half)||e.half===2&&e.t<2400){warn('Tempo/periodo da verificare per un evento.');return '[minuto da verificare]'}
 // Match clock is cumulative: second half already starts from 40:00.
 // The rugby press minute is the ordinal minute (00:00–00:59 = 1′).
 return (Math.floor(e.t/60)+1)+'′'
}
function reportPlayer(a,i,n,warn,context='evento'){
 if(n==null){warn('Giocatore non attribuito: '+context+'.');return '[giocatore da completare]'}
 let name=reportClean(player(i,n,a));
 if(!name){warn(reportClub(i,a)+' n. '+n+': nome da completare.');return '#'+n+' [nome da completare]'}
 return name
}
function reportFormation(a,i,meta,warn){
 let r=a.sides[i].roster,explicit=r.filter(p=>p.starter===true).map(p=>p.n),nums=explicit.length?explicit.slice().sort((x,y)=>y-x):Array.from({length:15},(_,j)=>15-j);
 if(explicit.length&&explicit.length!==15)warn(reportClub(i,a)+': titolari non completi, verifica la formazione iniziale.');
 let captain=+(i===0?meta.homeCaptain:meta.awayCaptain),capSet=reportClean(i===0?meta.homeCaptain:meta.awayCaptain)!=='';
 if(capSet&&!nums.includes(captain))warn(reportClub(i,a)+': numero capitano non presente tra i titolari.');
 let slots=nums.map(n=>({starter:n,current:n,name:reportPlayer(a,i,n,warn,'formazione iniziale')+(capSet&&n===captain?' (Cap.)':''),changes:[]}));
 let unresolved=[];
 for(let e of ordered(a).filter(e=>e.team===i&&e.type==='SUBSTITUTION')){
  let min=reportMinute(e,warn),out=slots.find(x=>x.current===e.n);
  if(!out||!e.enter||slots.some(x=>x.current===e.enter)){
   unresolved.push(min+' #'+(e.n??'?')+' → #'+(e.enter??'?'));warn(reportClub(i,a)+': cambio non associato alla formazione iniziale, verifica '+min+'.');continue
  }
  out.changes.push(min+' '+reportPlayer(a,i,e.enter,warn,'entrante '+min));out.current=e.enter;
 }
 let names=slots.map(x=>x.name+(x.changes.length?' ('+x.changes.join(', ')+')':''));
 let groups=[],start=0;for(let n of [1,4,2,3,2,3]){if(start<names.length)groups.push(names.slice(start,start+n).join(', '));start+=n}
 if(start<names.length)groups.push(names.slice(start).join(', '));
 return {line:groups.join('; '),unresolved}
}
function buildMatchReport(a,overrides={}){
 const meta={...reportDefaults(a),...overrides},warnings=new Set(),warn=x=>warnings.add(x),home=reportValue(meta.homeName),away=reportValue(meta.awayName),teamName=i=>i===0?home:away;
 let totals=[0,0],ht=[0,0],rows=[],lastScoring=null,es=ordered(a);
 const scoreTypes={TRY:{pts:5,code:'m.'},CONVERSION:{pts:2,code:'tr.'},PENALTY:{pts:3,code:'cp.'},DROP:{pts:3,code:'drop.'},'PENALTY TRY':{pts:7,code:'meta tecnica'}};
 for(let e of es){
  if(e.reviewSubstitution&&Number.isFinite(e.n)&&!lineupAt(e.team,e.t,e.half,a).f.includes(e.n))warn(teamName(e.team)+' #'+e.n+': presenza in campo/cambio da verificare.');
  let def=scoreTypes[e.type];if(!def||![0,1].includes(e.team))continue;
  totals[e.team]+=def.pts;if(e.half===1)ht[e.team]+=def.pts;
  let min=reportMinute(e,warn),scorer=e.type==='PENALTY TRY'?'':reportPlayer(a,e.team,e.n,warn,'marcatore '+min);
  let name=def.code+(scorer?' '+scorer:'');
  // Pair a logged conversion only with the immediately preceding scoring event if it is
  // a try by the same team, same half and within three minutes of the match clock.
  if(e.type==='CONVERSION'&&lastScoring?.type==='TRY'&&lastScoring.team===e.team&&lastScoring.half===e.half&&Number.isFinite(e.t)&&e.t>=lastScoring.t&&e.t-lastScoring.t<=180){
    let prev=rows.at(-1);prev.label+=' tr. '+scorer;prev.score=totals.join('-')
  }else{
    if(e.type==='CONVERSION')warn('Trasformazione senza una meta precedente associabile: mantenuta separata.');
    rows.push({half:e.half,min,label:name,score:totals.join('-')})
  }
  lastScoring=e
 }
 if(!rows.length)warn('Nessuna segnatura registrata: verifica il risultato prima di usare il tabellino.');
 if(rows.some(r=>![1,2].includes(r.half)))warn('Alcune segnature non hanno un periodo valido.');
 let markers=h=>rows.filter(r=>r.half===h).map(r=>r.min+' '+r.label+' ('+r.score+')').join('; ')||'nessuna segnatura registrata';
 let other=rows.filter(r=>![1,2].includes(r.half)).map(r=>r.min+' '+r.label+' ('+r.score+')').join('; ');
 let lines=[
  reportValue(meta.city)+' - '+(/^(?:stadio|campo|impianti|rugby arena)\b/i.test(reportClean(meta.stadium))?reportValue(meta.stadium):'Stadio "'+reportValue(meta.stadium)+'"')+' – '+reportDate(meta.date),
  reportValue(meta.competition).toUpperCase()+', '+reportRound(meta.round),
  home+' vs '+away+' '+totals.join('-')+' ('+ht.join('-')+')',
  'Marcatori: p.t. '+markers(1)+'\ns.t. '+markers(2)+(other?'\nPeriodo da verificare: '+other:'')
 ];
 for(let i=0;i<2;i++){
  let f=reportFormation(a,i,meta,warn);lines.push(teamName(i)+': '+f.line+(f.unresolved.length?'\nCambi da verificare: '+f.unresolved.join('; '):''));
  lines.push('all.: '+reportPerson(meta,i===0?'homeCoach':'awayCoach',warn))
 }
 lines.push('Arb.: '+reportPerson(meta,'referee',warn),'AA1: '+reportPerson(meta,'aa1',warn)+' AA2: '+reportPerson(meta,'aa2',warn),'quarto uomo: '+reportPerson(meta,'fourth',warn),'TMO: '+reportPerson(meta,'tmo',warn));
 let cardCodes={'YELLOW CARD':'giallo','RED CARD':'rosso','RED 20':'rosso 20 minuti'},cards=es.filter(e=>Object.hasOwn(cardCodes,e.type)).map(e=>reportMinute(e,warn)+' '+cardCodes[e.type]+' a '+reportPlayer(a,e.team,e.n,warn,'cartellino')+' ('+teamName(e.team)+')');
 lines.push('Cartellini: '+(cards.length?cards.join('; '):'nessuno registrato [da verificare]'));
 let kicks=new Map();for(let e of es.filter(e=>['CONVERSION','PENALTY','MISSED KICK'].includes(e.type))){
   let k=e.team+':'+(e.n??'?');if(!kicks.has(k))kicks.set(k,{team:e.team,n:e.n,good:0,miss:0,tr:0,cp:0});let x=kicks.get(k);
   if(e.type==='MISSED KICK')x.miss++;else{x.good++;if(e.type==='CONVERSION')x.tr++;else x.cp++}
 }
 let kickRows=[...kicks.values()].map(x=>reportPlayer(a,x.team,x.n,warn,'calciatore')+' ('+teamName(x.team)+') '+(meta.kicksComplete?x.good+'/'+(x.good+x.miss):x.good+' '+(x.good===1?'riuscito':'riusciti')+(x.miss?', '+x.miss+' '+(x.miss===1?'errore registrato':'errori registrati'):'')+' [tentativi da verificare]'));
 if(!meta.kicksComplete){warn('Tentativi dei calciatori non certificati: conferma che siano registrati tutti i piazzati riusciti e sbagliati.')}
 lines.push('Calciatori: '+(kickRows.length?kickRows.join('; '):meta.kicksComplete?'nessun calcio piazzato registrato':REPORT_BLANK));
 lines.push('Note: '+(reportClean(meta.notes,true)||REPORT_BLANK),'Punti conquistati in classifica: '+home+' '+reportValue(meta.homePoints)+'; '+away+' '+reportValue(meta.awayPoints),'Player of the Match: '+reportPerson(meta,'potm',warn)+(reportClean(meta.potmTeam)?' ('+reportClean(meta.potmTeam)+')':''));
 if(reportClean(meta.footer))lines.push(reportClean(meta.footer));
 for(let k of ['city','stadium','date','round','homePoints','awayPoints'])if(!reportClean(meta[k]))warn('Uno o più dati gara/staff/premi da completare (campi evidenziati nel tabellino).');for(let k of ['homeCoach','awayCoach','referee','aa1','aa2','potm'])if(reportPerson(meta,k)===REPORT_BLANK)warn('Uno o più nominativi dello staff/premi da completare.');
 return {text:lines.join('\n\n'),warnings:[...warnings],score:totals,halfTime:ht}
}
const reportFieldConfig=[
 ['Dati gara',[['venue','Località · stadio','venue'],['date','Data effettiva','date'],['competition','Campionato'],['round','Giornata (es. 7)'],['homeName','Squadra casa'],['awayName','Squadra ospite']]],
 ['Formazioni e direzione gara',[...personFields('homeCoach','Allenatore casa'),...personFields('awayCoach','Allenatore ospite'),['homeCaptain','Capitano casa (numero)','number'],['awayCaptain','Capitano ospite (numero)','number'],...personFields('referee','Arbitro effettivo'),...personFields('aa1','AA1 effettivo'),...personFields('aa2','AA2 effettivo'),...personFields('fourth','Quarto uomo'),...personFields('tmo','TMO')]],
 ['Note, classifica e premi',[['notes','Meteo, terreno, spettatori / note','textarea'],['homePoints','Punti classifica casa'],['awayPoints','Punti classifica ospite'],...personFields('potm','Player of the Match'),['potmTeam','Squadra del POTM'],['footer','Firma / ufficio stampa']]]
];
function reportSearchKey(s){return reportClean(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,' ').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim()}
function reportPersonInput(meta,key){let parts=[reportClean(meta[key+'Name']),reportClean(meta[key+'Surname'])].filter(Boolean).join(' ');return parts||reportClean(meta[key])}
const REPORT_RECENT_KEY='rmc-report-recent-v1';
function reportRecent(){try{let v=JSON.parse(localStorage.getItem(REPORT_RECENT_KEY)||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}catch(_){return {}}}
function reportRemember(key,n){n=reportClean(n);if(n.length>100||n.split(/\s+/).length<2||/da (?:verificare|confermare|completare)/i.test(n))return;let recent=reportRecent(),arr=Array.isArray(recent[key])?recent[key]:[];recent[key]=[n,...arr.filter(x=>typeof x==='string'&&reportSearchKey(x)!==reportSearchKey(n))].slice(0,20);try{localStorage.setItem(REPORT_RECENT_KEY,JSON.stringify(recent))}catch(_){}}
function reportPersonRole(key){return key==='aa1'||key==='aa2'?'assistant':key}
function reportOfficials(key,a){let role=reportPersonRole(key),cat=window.RMC_REPORT_CATALOG?.officials||{},league=cat[a.league]||{},recent=reportRecent(),r=Array.isArray(recent[role])?recent[role]:[];let names=league[role]||[];
 // Reserve an open search list for roles not given in match programs. The names are
 // suggestions, never an assignment: especially fourth official and Serie B assistants/TMO.
 if(role==='fourth'||(!names.length&&['assistant','tmo'].includes(role)))names=[...Object.values(cat).flatMap(x=>[...(x.referee||[]),...(x.assistant||[]),...(x.tmo||[])])];
 let out=[],seen=new Set();for(let x of [...r,...names])if(typeof x==='string'&&x.trim()&&!seen.has(reportSearchKey(x))){seen.add(reportSearchKey(x));out.push(x)}return out}
function reportAutocomplete(label,value,pool,change,options={}){
 let wrap=D(null,'report-field report-autocomplete'+(options.full?' report-full':'')),lab=E('label',label,'report-label'),row=D(null,'report-search-row'),input=E('input'),drop=B('⌄',()=>{if(!menu.hidden){menu.hidden=true;return}show(true)},'report-search-toggle');input.type='text';input.value=value||'';input.placeholder=options.placeholder||'Cerca o scrivi';input.setAttribute('aria-label',label);input.autocomplete='off';input.autocapitalize='words';drop.setAttribute('aria-label','Mostra suggerimenti per '+label);let menu=D(null,'report-suggestions');menu.hidden=true;wrap.append(lab,row);row.append(input,drop);wrap.append(menu);
 function show(all=false){let q=all?'':reportSearchKey(input.value),tokens=q.split(' ').filter(Boolean),optionsList=pool().filter(x=>tokens.every(t=>reportSearchKey(x.text).includes(t)));menu.replaceChildren();if(!optionsList.length){menu.append(D('Nessuna corrispondenza. Puoi digitare liberamente.','report-no-match'));menu.hidden=false;return}
  for(let entry of optionsList.slice(0,12)){let b=B('',()=>{input.value=entry.text;change(entry.text,entry);options.remember?.(entry.text);menu.hidden=true;input.blur()},'report-suggestion');b.append(E('strong',entry.text));if(entry.sub)b.append(E('small',entry.sub));menu.append(b)}if(optionsList.length>12)menu.append(D('Digita altre lettere per restringere l’elenco.','report-no-match'));menu.hidden=false
 }
 input.oninput=()=>{change(input.value,null);show()};input.onfocus=()=>show(!input.value);input.onchange=()=>options.remember?.(input.value);wrap.addEventListener('focusout',()=>{setTimeout(()=>{if(!wrap.contains(document.activeElement))menu.hidden=true},0)});
 return {wrap,input,show};
}
function reportPersonControl(key,label,meta,a,change){let role=reportPersonRole(key);let c=reportAutocomplete(label,reportPersonInput(meta,key),()=>reportOfficials(key,a).map(text=>({text,sub:role==='fourth'||a.league==='cad'&&['assistant','tmo'].includes(role)?'Rubrica generale · verifica ruolo effettivo':''})),(value)=>{change(key,value);change(key+'Name','');change(key+'Surname','')},{placeholder:'Nome e cognome',full:true,remember:v=>reportRemember(role,v)});return c.wrap}
function reportVenueLabel(v){return [reportClean(v?.city),reportClean(v?.stadium)].filter(Boolean).join(' · ')}
function reportHomeVenue(a){let code=club(0,a)[1];return window.RMC_REPORT_CATALOG?.venues?.[code]||null}
function reportVenueControl(meta,a,change){let home=reportHomeVenue(a),homeCode=club(0,a)[1],all=window.RMC_REPORT_CATALOG?.venues||{},list=()=>{let entries=Object.entries(all).map(([code,v])=>({text:reportVenueLabel(v),code,v,sub:code===homeCode?'Campo abituale della squadra di casa':code}));return entries.sort((x,y)=>Number(y.code===homeCode)-Number(x.code===homeCode)||x.text.localeCompare(y.text,'it'))};
 function applyVenue(text,entry){let city='',stadium='',source='manual';if(entry){city=entry.v.city;stadium=entry.v.stadium;source=entry.code===homeCode?'auto':'manual'}else{let p=String(text).split(/\s+[·–—-]\s+/);city=reportClean(p.shift());stadium=reportClean(p.join(' – '));}change('city',city);change('stadium',stadium);change('venueSource',source);change('venueHome',homeCode)}
 let c=reportAutocomplete('Località · stadio',[meta.city,meta.stadium].some(Boolean)?`${meta.city||''} · ${meta.stadium||''}`:'',list,applyVenue,{placeholder:'Località · Stadio',full:true});let info=D(home?'Campo abituale proposto; puoi correggerlo o scegliere un altro impianto.':'Inserisci località e stadio separati da « · ».','report-venue-hint');c.wrap.append(info);if(home){let b=B('Usa campo di casa',()=>{let entry={code:homeCode,v:home,text:reportVenueLabel(home)};c.input.value=entry.text;applyVenue(entry.text,entry);},'report-venue-reset');c.wrap.append(b)}return c.wrap
}

function reportControl(key,label,type,value,change,meta,a){
 if(type==='person')return reportPersonControl(key,label,meta,a,change);if(type==='venue')return reportVenueControl(meta,a,change);
 let wrap=E('label');wrap.className='report-field';let l=E('span',label),input=type==='textarea'?E('textarea'):E('input');
 if(type&&type!=='textarea')input.type=type;if(type==='number'){input.min=1;input.max=99;input.step=1}if(type==='textarea')input.rows=3;
 input.value=value??'';input.setAttribute('aria-label',label);input.oninput=()=>change(key,input.value);wrap.append(l,input);return wrap
}
function appendPrematchReportFields(host,d){
 let details=E('details');details.className='report-prematch';details.append(E('summary','Dati effettivi tabellino · facoltativi'),D('Campo di casa suggerito automaticamente. Cerca o digita gli ufficiali effettivi: nessuna designazione viene attribuita automaticamente.','muted'));
 let defaults=reportDefaults(d,d.reportMetaUpdates||{}),grid=D(null,'report-grid report-prematch-grid');let change=(k,v)=>{(d.reportMetaUpdates??={})[k]=v;defaults[k]=v};
 for(let [key,label,type] of [['venue','Località · stadio','venue'],['round','Giornata'],...personFields('referee','Arbitro effettivo'),...personFields('aa1','AA1 effettivo'),...personFields('aa2','AA2 effettivo'),...personFields('fourth','Quarto uomo'),...personFields('tmo','TMO')])grid.append(reportControl(key,label,type,defaults[key],change,defaults,d));
 details.append(grid);host.append(details)
}
function openMatchReport(a,host){
 if(!host.hidden){host.hidden=true;return}
 let meta=reportDefaults(a),warnings=D(null,'report-warnings'),preview=E('textarea'),feedback=D(null,'feedback'),scoreLine=D(null,'report-score'),dirty=false,metaDirty=false,lastGenerated='';
 preview.className='report-text';preview.rows=15;preview.setAttribute('aria-label','Bozza tabellino modificabile');preview.spellcheck=false;preview.oninput=()=>{dirty=true};
 function store(){
  a.reportMeta={...meta};a.reportDraft=preview.value;a.reportGenerated=lastGenerated;save()
 }
 function paint(result){
  scoreLine.textContent='RISULTATO DA REGISTRO · '+result.score.join(' – ')+'  |  INTERVALLO '+result.halfTime.join(' – ');
  warnings.replaceChildren();if(result.warnings.length){warnings.append(E('strong','Controlli prima della pubblicazione'),...result.warnings.slice(0,25).map(x=>D('• '+x)));if(result.warnings.length>25)warnings.append(D('… altri '+(result.warnings.length-25)+' controlli.'));warnings.hidden=false}else warnings.hidden=true
 }
 function allowExport(){if(metaDirty&&!confirm('I dati o gli eventi sono cambiati dopo la bozza. Condividere comunque il testo attualmente visibile?'))return false;return true}
 function generate(force=false){
  if(!force&&preview.value!==lastGenerated&&preview.value.trim()&&!confirm('Rigenerare dagli eventi? Le modifiche manuali al testo saranno sostituite.'))return;
  let result=buildMatchReport(a,meta);preview.value=result.text;lastGenerated=result.text;dirty=false;metaDirty=false;paint(result);store();feedback.textContent='Bozza aggiornata; verifica i dati prima di condividerla.'
 }
 let title=D(null,'sectionheading');let tx=D();tx.append(E('p','REPORT · TABELLINO','eyebrow'),E('h2','Tabellino gara'));title.append(tx,B('Chiudi',()=>{store();host.hidden=true}));
 host.replaceChildren(title,D('Bozza basata sul formato pubblicato dal club. Non è un modello ufficiale Lega/FIR verificato; dati mancanti e conteggi incompleti restano da confermare.','muted'),scoreLine);
 for(let [section,fields] of reportFieldConfig){
  let group=E('details');group.className='report-group';group.open=section==='Dati gara';group.append(E('summary',section));
  let grid=D(null,'report-grid');
  for(let [key,label,type] of fields)grid.append(reportControl(key,label,type,meta[key],(k,v)=>{meta[k]=v;dirty=true;metaDirty=true;feedback.textContent='Dati modificati: rigenera il testo per includerli.'},meta,a));
  if(section==='Note, classifica e premi'){
   let label=E('label');label.className='report-check';let input=E('input');input.type='checkbox';input.checked=!!meta.kicksComplete;input.onchange=()=>{meta.kicksComplete=input.checked;dirty=true;metaDirty=true;feedback.textContent='Verifica calciatori aggiornata: rigenera il testo.'};label.append(input,E('span','Confermo che tutti i calci piazzati riusciti e sbagliati sono stati registrati (gli errori sono piazzati).'));grid.append(label)
  }
  group.append(grid);host.append(group)
 }
 let regenerate=B('Rigenera dagli eventi',()=>generate(),'active'),saveButton=B('Salva bozza',()=>{store();feedback.textContent='Bozza salvata in locale.'});
 let tools=D(null,'two');tools.append(regenerate,saveButton);host.append(tools,warnings,preview);
 let copy=B('Copia testo',async()=>{if(!allowExport())return;store();try{if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(preview.value);feedback.textContent='Testo copiato.';return}}catch(_){}
  try{preview.focus();preview.select();if(document.execCommand&&document.execCommand('copy')){feedback.textContent='Testo copiato.';return}}catch(_){}
  feedback.textContent='Copia automatica non disponibile: seleziona e copia il testo dalla bozza.'
 });
 let share=B('Condividi…',async()=>{if(!allowExport())return;store();if(!navigator.share){feedback.textContent='Condivisione non disponibile: usa Copia testo o Scarica TXT.';return}
  try{await navigator.share({title:'Tabellino gara',text:preview.value});feedback.textContent='Condivisione aperta.'}catch(e){if(e?.name!=='AbortError')feedback.textContent='Condivisione non riuscita: usa Copia testo o Scarica TXT.'}
 });
 let txt=B('↓ Scarica TXT',()=>{if(!allowExport())return;store();let date=/^\d{4}-\d{2}-\d{2}$/.test(meta.date)?meta.date:'data';download('tabellino-'+club(0,a)[1]+'-'+club(1,a)[1]+'-'+date+'.txt','\ufeff'+preview.value,'text/plain;charset=utf-8');feedback.textContent='File TXT preparato.'},'active');
 let outbound=D(null,'report-outbound');outbound.append(copy,share,txt);host.append(outbound,feedback);
 let result=buildMatchReport(a,meta);lastGenerated=a.reportGenerated||result.text;preview.value=a.reportDraft||result.text;paint(result);if(a.reportDraft&&lastGenerated!==result.text){metaDirty=true;feedback.textContent='Eventi o dati aggiornati rispetto alla bozza salvata: rigenera o verifica il testo.'}else if(a.reportDraft&&a.reportDraft!==result.text)feedback.textContent='Bozza manuale salvata.';
 host.hidden=false;host.scrollIntoView({block:'start',behavior:'smooth'})
}
