'use strict';
const UI_VERSION='1.8.0';
const worksheetId = new URLSearchParams(location.search).get('workspace');
const $=id=>document.getElementById(id);
const clone=x=>JSON.parse(JSON.stringify(x));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function parseNumber(value,optional=false){const s=String(value??'').trim().replace(/[\s\u00a0\u202f]/g,'').replace(/−/g,'-').replace(',','.');if(optional&&!s)return null;if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s))return NaN;return Number(s);}
function fmt(value,digits=null){if(digits==null)return numericText(value);if(value==null||!Number.isFinite(value))return '—';if(value===0)return '0';const a=Math.abs(value);if(a<1e-4||a>=1e7){const [m,e]=value.toExponential(digits-1).split('e');return Number(m).toString().replace('.',',')+'e'+Number(e);}return Number(value.toPrecision(digits)).toLocaleString('de-DE',{maximumSignificantDigits:digits}).replace(/\./g,' ').replace(/[\u00a0\u202f]/g,' ');}
const int=n=>Number(n).toLocaleString('de-DE',{maximumFractionDigits:0}).replace(/\./g,' ');
const rmsText=x=>x!=null&&x<1e-6?'< 0,000001':numericText(x,'angle');
function numericInput(id,value){const el=$(id);el.value=value==null?'':numericText(value,el.dataset.num||'n');el.title=value==null?'Keine Angabe':el.value;}
function prettyMessage(text){return String(text).replace(/(?<![\w.])[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?(?![\w.])/gi,s=>fmt(Number(s),6));}
const DEFAULT_SETTINGS={duplicate_policy:'repeat',angle_tolerance:.001,metric:'angular',uncertainty_mode:'none',bootstrap_samples:60,refine_all:false,quality:'balanced',equivalence_deg:.01,calibration:{angle_deg:null,wavelength_nm:null}};
const state={model:null,modelFile:null,modelBaseline:null,modelOrigin:'',parameters:[{path:'layers.0.thickness_nm',lower:.1,upper:1000,scale:'log',positive_min:1e-8},{path:'',lower:1,upper:4,scale:'linear',positive_min:1e-8}],settings:clone(DEFAULT_SETTINGS),rows:[],selected:new Set(),page:0,pageSize:100,table:{entries:[],indices:[],pages:1},jumpRow:null,collapsed:new Set(),groups:[],measurementStats:null,view:{logX:true,logY:true,comparisonLog:null,groupBy:'none',pageSize:100,reverse:false},history:[],future:[],trials:[],activeTrial:null,trialSequence:0,trialDraft:[],noticeJob:null,result:null,fittedInputKey:null,fittedSettings:null,fitCompletedAt:null,resultStale:false,comparison:null,active:0,activeAlias:0,job:null,resultJob:null,busy:false,importingMeasurements:false,material:null,materialFile:null,materialBaseline:null,materialOrigin:'',materials:[],provenance:''};
let toastTimer,statisticsTimer,statisticsTicket=0,comparisonTicket=0,lastRow=null,fitFocus=null;
async function api(url,options={}){const request={...options};if(request.body&&!(request.body instanceof FormData)){request.headers={'Content-Type':'application/json'};request.body=JSON.stringify(request.body);}const response=await fetch(url,request),data=await response.json();if(!response.ok){const d=data.detail??data,e=new Error(typeof d==='string'?d:Array.isArray(d)?d.map(x=>x.loc?.slice(1).join('.')+': '+x.msg).join('\n'):d.message||'Anfrage fehlgeschlagen.');e.status=response.status;e.detail=d;throw e;}return data;}
function toast(message,kind=notificationKind(message)){$('toast').textContent=prettyMessage(message);$('toast').dataset.kind=kind;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,6500);}
function status(message,percent=0,error=false){
 const text=prettyMessage(message);$('status').hidden=false;$('statusText').textContent=text;$('progress').value=percent;
 $('status').classList.toggle('error',error);$('status').dataset.kind=error?'critical':/abgeschlossen/.test(message)?'success':'info';
 $('busyText').textContent=text;$('busyProgress').value=percent;
 $('fitBusyTitle').textContent=state.fitPhase==='rendering'?'Ergebnisse werden dargestellt':'Fit läuft';
}
function worksheetHasWork(){
 return state.busy||state.importingMeasurements||state.rows.length>0||!!state.result||
  documentEdited('model')||documentEdited('material');
}
function stale(){selectionStats();renderResultContext(true);if(state.result)renderNotices();}
function busy(value){
 const changed=state.busy!==value;state.busy=value;
 if(value&&changed){clearTimeout(toastTimer);$('toast').hidden=true;cancelViewport();expandedFamilies.clear();fitFocus=document.activeElement;state.fitPhase='search';state.job=null;}
 for(const id of ['modelFields','fitFields','dataFields'])$(id).disabled=value;
 for(const id of ['runFit','openSession'])$(id).disabled=value;
 $('applySolution').disabled=value||!state.result;if($('addTrial'))$('addTrial').disabled=value;
 $('cancelFit').hidden=!value;$('cancelFit').disabled=value&&(!state.job||state.fitPhase==='rendering');
 document.body.classList.toggle('fit-busy',value);
 for(const el of [document.querySelector('header'),document.querySelector('.workspace')]){el.inert=value;el.setAttribute('aria-busy',String(value));}
 $('fitBusyPanel').hidden=!value;
 if(changed&&value)$('fitBusyPanel').focus({preventScroll:true});
 if(changed&&!value){state.fitPhase=null;updateFitButton();if(fitFocus?.isConnected&&!fitFocus.disabled)fitFocus.focus({preventScroll:true});fitFocus=null;}
 renderFileState('model');renderFileState('material');renderResultContext();updateViewportControls();
}
function snapshot(){return clone({model:state.model,parameters:state.parameters,settings:state.settings,axes:{logX:state.view.logX,logY:state.view.logY,comparisonLog:state.view.comparisonLog}});}
function mutate(fn){const before=snapshot();fn();if(documentFingerprint(before)!==documentFingerprint(snapshot())){state.history.push(before);if(state.history.length>80)state.history.shift();state.future=[];historyButtons();stale();}else historyButtons();}
function historyButtons(){$('undo').disabled=state.busy||!state.history.length;$('redo').disabled=state.busy||!state.future.length;renderFileState('model');}
function restoreSnapshot(s){const before=[state.view.logX,state.view.logY,state.view.comparisonLog];state.model=s.model;state.parameters=s.parameters;state.settings=s.settings;if(s.axes)Object.assign(state.view,s.axes);$('plotLogX').checked=state.view.logX;$('plotLogY').checked=state.view.logY;renderModel();renderSettings();dataTable();scheduleStatistics();stale();historyButtons();if(state.result&&JSON.stringify(before)!==JSON.stringify([state.view.logX,state.view.logY,state.view.comparisonLog])){errorPlot();comparisonPlot();if(state.result.identifiability?.profile)profilePlot();}}
function undo(){if(!state.history.length)return;state.future.push(snapshot());restoreSnapshot(state.history.pop());}
function redo(){if(!state.future.length)return;state.history.push(snapshot());restoreSnapshot(state.future.pop());}
function getPath(model,path){return path.split('.').reduce((a,k)=>a[k],model);}
function setPath(model,path,value){const keys=path.split('.');let obj=model;for(const k of keys.slice(0,-1))obj=obj[k];obj[keys.at(-1)]=value;}
function defaultBounds(path){return path.endsWith('thickness_nm')?{lower:.1,upper:1000,scale:'log',positive_min:1e-8}:path.endsWith('.k')?{lower:0,upper:10,scale:'log',positive_min:1e-8}:{lower:1,upper:4,scale:'linear',positive_min:1e-8};}
function mediumLabel(path,model=state.model){const keys=path.split('.');if(keys[0]==='layers')return `[${model.layers.length-Number(keys[1])}] ${model.layers[Number(keys[1])].name}`;return (keys[0]==='substrate'?'[0] ':'')+model[keys[0]].name+(keys[0]==='substrate'?' (Substrat)':' (Einfallsmedium)');}
function labelFor(path,model=state.model){
 const field=path.split('.').at(-1);
 return ({n:'Brechungsindex',k:'Extinktionskoeffizient',thickness_nm:'Schichtdicke'}[field]||field)+' '+mediumLabel(path,model)+(field==='thickness_nm'?' (nm)':'');
}
function parameterOptions(model=state.model){const out=[];model.layers.forEach((m,i)=>{for(const field of ['thickness_nm','n','k']){const path=`layers.${i}.${field}`;out.push([path,labelFor(path,model)]);}});for(const path of ['substrate.n','substrate.k','ambient.n'])out.push([path,labelFor(path,model)]);return out;}
function normalizeFitParameters(){
 const valid=new Set(parameterOptions().map(([path])=>path));
 state.parameters=state.parameters.map(p=>p.path&&!valid.has(p.path)?{...p,path:''}:p);
 if(state.parameters[0].path===state.parameters[1].path)state.parameters[1]={...state.parameters[1],path:''};
 if(!state.parameters[0].path&&state.parameters[1].path)state.parameters=[state.parameters[1],{...defaultBounds(''),path:''}];
}
function syncFitSelectors(){
 for(const select of $('layerEditor').querySelectorAll('[data-fit-path]')){
  const path=select.dataset.fitPath,slot=state.parameters.findIndex(p=>p.path===path),role=slot<0?'fix':String(slot);
  select.value=role;
  select.closest('.fit-field').dataset.fitRole=role;
  select.title=labelFor(path)+' · '+(slot<0?'fix: bleibt beim Fit unverändert':'Fitparameter '+(slot?'Y':'X'));
  select.setAttribute('aria-label',labelFor(path)+': fix, X oder Y');
  select.querySelector('option[value="1"]').disabled=!state.parameters[0].path||(slot===0&&!state.parameters[1].path);
 }
}
function setFitSelection(path,role){
 const previous=state.parameters.findIndex(p=>p.path===path);
 mutate(()=>{
  if(role==='fix'){
   if(previous>=0)state.parameters[previous]={...state.parameters[previous],path:''};
  }else{
   const slot=Number(role);
   if(!path)state.parameters[slot]={...state.parameters[slot],path:''};
   else if(previous>=0&&previous!==slot){
    [state.parameters[slot],state.parameters[previous]]=[state.parameters[previous],state.parameters[slot]];
   }else if(previous<0)state.parameters[slot]={path,...defaultBounds(path)};
  }
  normalizeFitParameters();
 });
 axesFromSearch();renderParameters();
}
function remapLayerParameters(mapIndex){
 for(const p of state.parameters){
  const match=/^layers\.(\d+)\.(.+)$/.exec(p.path);
  if(match){const index=mapIndex(Number(match[1]));p.path=index==null?'':`layers.${index}.${match[2]}`;}
 }
 normalizeFitParameters();
}
function renderParameters(){normalizeFitParameters();$('refineAllLabel').hidden=!state.parameters[1]?.path;renderLocalBounds();syncFitSelectors();updateLayerSummaries();renderThicknessInputs();decorateNumbers();}
function renderModel(){
 const m=state.model;$('modelName').value=m.name;numericInput('wavelength',m.wavelength_nm);$('convention').value=m.delta_convention;$('modelNotes').value=m.notes||'';
 function numericField(m,path,field,kind){
  const full=path+'.'+field;
  return `<div class="fit-field" data-fit-role="fix"><input data-path="${full}" data-num="${kind}" inputmode="decimal" value="${numericText(m[field],kind)}" title="${quantityValue(m[field],full)}" aria-label="${esc(labelFor(full))}"><span class="field-name">${field==='thickness_nm'?'d (nm)':field}</span><select data-fit-path="${full}"><option value="fix">fix</option><option value="0">X</option><option value="1">Y</option></select><div class="local-bounds" data-local-bounds="${full}" hidden></div></div>`;
 }
 function fixedField(value,label){return `<div class="fit-field" data-fit-role="fixed"><span class="field-name">${label}</span><span class="na">${value}</span><span class="fit-fixed">fix</span></div>`;}
 function row(m,path,i,role){
  return `<div class="layer-editor-row"><span class="layer-number" ${i==null&&role!=='substrate'?'aria-hidden="true"':''}>${i==null?(role==='substrate'?'[0]':''):`[${state.model.layers.length-i}]`}</span><div class="layer-item ${role}"><div class="layer-row"><div class="medium-name"><span class="medium-role">${role==='ambient'?'Einfallsmedium · halbunendlich':role==='substrate'?'Substrat · halbunendlich':'Endliche Schicht'}</span><input data-path="${path}.name" data-field="name" value="${esc(m.name)}" title="${esc(mediumLabel(path))}" aria-label="Name von ${esc(mediumLabel(path))}"><select class="quick-material" data-material-target="${path}" aria-label="Material für ${esc(mediumLabel(path))}">${quickMaterialOptions(path)}</select></div>${numericField(m,path,'n','n')}${role==='ambient'?fixedField('0','k'):numericField(m,path,'k','k')}${i==null?fixedField('∞','d (nm)'):numericField(m,path,'thickness_nm','d')}<div class="layer-tools">${i==null?'':`<button data-layer="up" data-index="${i}" title="Schicht nach oben" ${i===0?'disabled':''}>↑</button><button data-layer="down" data-index="${i}" title="Schicht nach unten" ${i===state.model.layers.length-1?'disabled':''}>↓</button><button data-layer="delete" data-index="${i}" title="Schicht entfernen">×</button>`}</div></div></div></div>`;
 }
 $('layerEditor').innerHTML=row(m.ambient,'ambient',null,'ambient')+m.layers.map((l,i)=>insertionGap(i)+row(l,`layers.${i}`,i,'film')).join('')+insertionGap(m.layers.length)+row(m.substrate,'substrate',null,'substrate');
 wrapLayers();renderParameters();$('modelList').value=state.modelFile||'';historyButtons();decorateNumbers();
}
function renderSettings(){const s=state.settings;$('refineAll').checked=!!s.refine_all;for(const [id,key]of [['quality','quality'],['metric','metric'],['duplicates','duplicate_policy'],['uncertaintyMode','uncertainty_mode'],['bootstrap','bootstrap_samples']])$(id).value=s[key];numericInput('angleTolerance',s.angle_tolerance);numericInput('sigmaAngle',s.calibration?.angle_deg);numericInput('sigmaLambda',s.calibration?.wavelength_nm);}
async function refreshModels(){const data=await api('/api/models');showLibraryDirectory('model',data.model_dir);$('modelList').innerHTML='<option value="">Gespeichertes Modell auswählen …</option>'+data.models.map(m=>`<option value="${esc(m.file)}">${esc(m.name)}</option>`).join('');$('modelList').value=state.modelFile||'';if(data.invalid.length)toast(`${int(data.invalid.length)} ungültige Modelldateien übersprungen.`);}
function setModel(m,record=true){const fn=()=>{state.model=clone(m);};record?mutate(fn):fn();renderModel();}
function selectedRows(){return state.rows.filter(r=>state.selected.has(r.id));}
function angleGroups(indices){const sorted=[...indices].sort((a,b)=>state.rows[a].angle-state.rows[b].angle),out=[];for(const i of sorted){const a=state.rows[i].angle;if(!out.length||a-out.at(-1).first>state.settings.angle_tolerance)out.push({first:a,indices:[i],key:'a:'+a.toPrecision(12)});else out.at(-1).indices.push(i);}for(const g of out){g.indices.sort((a,b)=>a-b);g.angle=g.indices.reduce((s,i)=>s+state.rows[i].angle,0)/g.indices.length;g.name='φ = '+numericText(g.angle,'angle')+'°';}return out;}
function selectionStats(){updateContextTarget();const idx=state.rows.flatMap((r,i)=>state.selected.has(r.id)?[i]:[]),gs=angleGroups(idx);refreshPreparation(idx.length,gs.length);$('statSelected').textContent=int(idx.length);$('statAngles').textContent=`${int(gs.length)} Winkel · ${gs.length>1?'Mehrwinkel':'Einwinkel'}fit`;$('rowCount').textContent=int(state.rows.length);$('selectAll').checked=state.rows.length>0&&state.selected.size===state.rows.length;$('selectAll').indeterminate=state.selected.size>0&&state.selected.size<state.rows.length;const repeated=contextAngleGroups(idx).filter(g=>g.indices.length>1);$('duplicateSummary').textContent=repeated.length?int(repeated.length)+' Winkel-/Messgruppen mit Wiederholungen':'Keine Wiederholungen derselben Messgruppe';$('selectionCount').textContent=`${int(idx.length)} Messungen an ${int(gs.length)} Winkeln für den nächsten Fit ausgewählt`;$('statSelectedLabel').textContent='Ausgewählte Messungen';datasetContext();renderResultContext();}
function filtered(){const term=$('filter').value.toLocaleLowerCase('de-DE'),angle=$('angleFilter').value,only=$('onlySelected').checked;const indices=state.rows.flatMap((r,i)=>(!term||(r.source+' '+r.comment+' '+contextLabel(r)+' '+(i+1)).toLocaleLowerCase('de-DE').includes(term))&&(!angle||r.angle.toFixed(3)===angle)&&(!only||state.selected.has(r.id))?[i]:[]);return state.view.reverse?indices.reverse():indices;}
function angleOptions(){const old=$('angleFilter').value,counts=new Map();for(const r of state.rows){const k=r.angle.toFixed(3);counts.set(k,(counts.get(k)||0)+1);}$('angleFilter').innerHTML='<option value="">Alle Winkel</option>'+[...counts].sort((a,b)=>Number(a[0])-Number(b[0])).map(([a,n])=>`<option value="${a}">${numericText(Number(a),'angle')}° (${int(n)})</option>`).join('');if(counts.has(old))$('angleFilter').value=old;}
function groupStatistics(g){return state.measurementStats?.groups?.find(s=>Math.abs(s.angle-g.angle)<=state.settings.angle_tolerance&&contextKey(s)===contextKey(g.context||{}));}
function dataGroups(indices){let mode=state.view.groupBy;if(mode==='auto')mode=angleGroups(indices).some(g=>g.indices.length>1)?'angle':'none';if(mode==='none')return [];let groups;if(mode==='angle')groups=contextAngleGroups(indices);else{const map=new Map();for(const i of indices){const name=mode==='context'?contextLabel(state.rows[i]):state.rows[i].source;if(!map.has(name))map.set(name,{name,key:'s:'+name,indices:[]});map.get(name).indices.push(i);}groups=[...map.values()];}const direction=state.view.reverse?-1:1;for(const g of groups)g.indices.sort((a,b)=>direction*(a-b));groups.sort((a,b)=>direction*(a.indices[0]-b.indices[0]));return groups;}
function dataTable(){
 const indices=filtered(),groups=dataGroups(indices);state.groups=groups;
 let entries=[];
 if(groups.length){for(const g of groups){entries.push({type:'group',group:g});if(!state.collapsed.has(g.key))for(const i of g.indices)entries.push({type:'row',index:i,group:g});}}
 else entries=indices.map(index=>({type:'row',index}));
 const pages=Math.max(1,Math.ceil(entries.length/state.pageSize));
 state.page=Math.max(0,Math.min(state.page,pages-1));state.table={entries,indices,pages};
 const visible=entries.slice(state.page*state.pageSize,(state.page+1)*state.pageSize);
 if(visible[0]?.type==='row'&&visible[0].group)visible.unshift({type:'group',group:visible[0].group});
 function groupRow(g){
  const checked=g.indices.filter(i=>state.selected.has(state.rows[i].id)).length,s=g.angle==null?null:groupStatistics(g),note=s?`Auswahl: ${int(s.count)} Werte · sΔ = ${fmt(s.std_delta,3)}° · sΨ = ${fmt(s.std_psi,3)}° · ${s.usable?'u der Mittelwerte verfügbar':s.status}`:'Streuungsangaben beziehen sich auf die aktuelle Auswahl.';
  return `<tr class="group-row"><td><input type="checkbox" data-group-select="${esc(g.key)}" aria-label="Gruppe ${esc(g.name)} auswählen" ${checked===g.indices.length?'checked':''}></td><td colspan="5"><div class="group-title"><button data-group-toggle="${esc(g.key)}" title="Gruppe ein- oder ausklappen">${state.collapsed.has(g.key)?'▸':'▾'}</button><strong>${esc(g.name)}</strong><span>· ${int(g.indices.length)} Zeilen, ${int(checked)} gewählt</span></div><small>${esc(note)}</small></td></tr>`;
 }
 $('measurementRows').innerHTML=visible.length?visible.map(e=>{
  if(e.type==='group')return groupRow(e.group);
  const i=e.index,r=state.rows[i];
  return `<tr data-row="${i}" class="data-row ${state.selected.has(r.id)?'selected':''} ${state.jumpRow===i?'jump-target':''}"><td><input type="checkbox" aria-label="Messung ${i+1} auswählen" ${state.selected.has(r.id)?'checked':''}></td><td>${int(i+1)}</td><td title="${fixedNumber(r.angle,3)}">${numericText(r.angle,'angle')}</td><td class="red" title="${fixedNumber(r.delta,3)}">${numericText(r.delta,'angle')}</td><td class="blue" title="${fixedNumber(r.psi,3)}">${numericText(r.psi,'angle')}</td><td class="source" title="${esc(r.source+' · '+r.comment)}">${r.comment?`<span class="measurement-comment">${esc(r.comment)}</span><small>${esc(r.source)}</small>`:esc(r.source)}<button class="row-context" data-row-context="${i}" title="Messart, Ort und Azimut für Messung ${int(i+1)} bearbeiten">${esc(contextLabel(r))} ✎</button></td></tr>`;
 }).join(''):'<tr><td colspan="6" style="text-align:center;padding:30px">Keine Messwerte in dieser Ansicht.</td></tr>';
 for(const box of $('measurementRows').querySelectorAll('[data-group-select]')){
  const g=groups.find(g=>g.key===box.dataset.groupSelect),n=g.indices.filter(i=>state.selected.has(state.rows[i].id)).length;
  box.indeterminate=n>0&&n<g.indices.length;
 }
 $('pageInfo').textContent=entries.length?`${int(state.page*state.pageSize+1)}–${int(Math.min((state.page+1)*state.pageSize,entries.length))} von ${int(entries.length)} Einträgen`:'0 Einträge';
 $('pageJump').value=int(state.page+1);$('pageCount').textContent='/ '+int(pages);
 $('firstPage').disabled=$('lastPage').disabled=!entries.length;
 $('prevPage').disabled=state.page===0;$('nextPage').disabled=state.page>=pages-1;
 $('pageJump').disabled=$('goPage').disabled=!entries.length;
 $('rowJump').disabled=$('goMeasurement').disabled=!state.rows.length;
 $('lastMeasurement').disabled=!indices.length;
 $('lastMeasurement').title=indices.length?'Letzte Messung in Dateireihenfolge: #'+int(indices.reduce((m,i)=>Math.max(m,i),-1)+1):'Keine Messungen in dieser Ansicht';
 selectionStats();
}
function goDataPage(page,edge='start'){
 state.page=Math.max(0,Math.min(page,state.table.pages-1));state.jumpRow=null;dataTable();
 requestAnimationFrame(()=>{const viewport=document.querySelector('.measurement-scroll');viewport.scrollTop=edge==='end'?viewport.scrollHeight:0;});
}
function goListEdge(end){
 const group=end?state.groups.at(-1):state.groups[0];
 if(group&&state.collapsed.has(group.key)){state.collapsed.delete(group.key);dataTable();}
 goDataPage(end?state.table.pages-1:0,end?'end':'start');
}
function jumpToPage(){
 const value=parseNumber($('pageJump').value);
 if(!Number.isInteger(value)||value<1||value>state.table.pages){$('pageJump').value=int(state.page+1);return toast(`Bitte eine Seite von 1 bis ${int(state.table.pages)} eingeben.`);}
 goDataPage(value-1);
}
function jumpToMeasurement(value=parseNumber($('rowJump').value)){
 if(!Number.isInteger(value)||value<1||value>state.rows.length)return toast(`Bitte eine Messungsnummer von 1 bis ${int(state.rows.length)} eingeben.`);
 const index=value-1;
 if(!state.table.indices.includes(index))return toast(`Messung ${int(value)} ist durch die aktuellen Filter ausgeblendet. Bitte den Filter anpassen.`);
 const group=state.groups.find(g=>g.indices.includes(index));
 if(group&&state.collapsed.has(group.key)){state.collapsed.delete(group.key);dataTable();}
 const position=state.table.entries.findIndex(e=>e.type==='row'&&e.index===index);
 if(position<0)return;
 state.page=Math.floor(position/state.pageSize);state.jumpRow=index;$('rowJump').value=int(value);dataTable();
 requestAnimationFrame(()=>{$('measurementRows').querySelector(`tr[data-row="${index}"]`)?.scrollIntoView({block:'center',behavior:'auto'});});
}
function setRows(rows,label,append=false){state.editContextId=null;state.rows=append?[...state.rows,...rows]:rows;state.selected=append?new Set([...state.selected,...rows.map(r=>r.id)]):new Set(rows.map(r=>r.id));state.provenance=label;state.page=0;state.jumpRow=null;$('rowJump').value='';lastRow=null;state.collapsed.clear();$('filter').value='';$('angleFilter').value='';$('onlySelected').checked=false;$('provenance').textContent=label;angleOptions();dataTable();scheduleStatistics();stale();}
function scheduleStatistics(){clearTimeout(statisticsTimer);const ticket=++statisticsTicket;statisticsTimer=setTimeout(async()=>{const measurements=selectedRows().map(({id,angle,delta,psi,measurement_kind,site,azimuth_deg,time_s,source})=>({id,angle,delta,psi,measurement_kind,site,azimuth_deg,time_s,source}));if(!measurements.length){state.measurementStats=null;measurementUncertainty();return;}try{const stats=await api('/api/observations',{method:'POST',body:{measurements,angle_tolerance:state.settings.angle_tolerance,duplicate_policy:state.settings.duplicate_policy}});if(ticket!==statisticsTicket)return;state.measurementStats=stats;measurementUncertainty();dataTable();}catch(e){toast(e.message,'critical');}},180);}
function updateFitButton(){
 $('runFit').disabled=state.busy||state.importingMeasurements||!state.selected.size||!state.parameters.some(p=>p.path);
}
function setMeasurementImportPending(pending){
 state.importingMeasurements=pending;
 for(const id of ['importData','importNextData','appendImport','appendNextImport','exampleReference','openSession'])$(id).disabled=pending;
 for(const id of ['dropZone','resultDropZone'])$(id).setAttribute('aria-busy',String(pending));
 updateFitButton();
 updateViewportControls();
}
async function importFiles(files){
 if(state.busy||state.importingMeasurements||!files.length)return;
 const append=$('appendImport').checked;
 setMeasurementImportPending(true);
 try{
  const rows=[],names=[];
  let skipped=0;
  for(const file of files){
   const data=await importMeasurementFile(file);
   if(!data)return;
   for(const row of data.rows)rows.push(row);
   names.push(data.filename+' · '+int(data.count)+' Messungen');
   skipped+=data.skipped.length;
  }
  if(!rows.length)return;
  setRows(rows,names.join(' | '),append);
  if(workArea!=='prepare'){
   changeArea('prepare');
   $('prepareTab').focus({preventScroll:true});
  }
  toast(int(rows.length)+' Messungen geladen.'+(skipped?' '+int(skipped)+' ungültige Zeilen übersprungen.' :''));
 }catch(e){toast(e.message,'critical');}
 finally{setMeasurementImportPending(false);}
}
function bindMeasurementImport(){
 const picker=$('dataInput');
 picker.onchange=()=>{
  const files=Array.from(picker.files);
  picker.value='';
  importFiles(files);
 };
 const append=$('appendImport'),appendNext=$('appendNextImport');
 append.onchange=()=>{appendNext.checked=append.checked;};
 appendNext.onchange=()=>{append.checked=appendNext.checked;};
 for(const [buttonId,zoneId] of [['importData','dropZone'],['importNextData','resultDropZone']]){
  $(buttonId).onclick=()=>picker.click();
  const zone=$(zoneId);
  zone.onclick=e=>{if(!state.importingMeasurements&&!e.target.closest('button,label,input'))picker.click();};
  zone.ondragenter=zone.ondragover=e=>{
   e.preventDefault();
   if(!state.busy&&!state.importingMeasurements&&e.dataTransfer.types.includes('Files')){
    e.dataTransfer.dropEffect='copy';
    zone.classList.add('drag');
   }
  };
  zone.ondragleave=e=>{if(!zone.contains(e.relatedTarget))zone.classList.remove('drag');};
  zone.ondrop=e=>{
   e.preventDefault();
   zone.classList.remove('drag');
   importFiles(Array.from(e.dataTransfer.files));
  };
 }
}
async function reference(initial=false){const r=await api('/api/reference');if(!initial&&!await confirmDocumentChange('model','die Referenz geladen wird'))return;beginModelDocument(r.model);setRows(r.rows,'Synthetische Referenz: d = 118 nm, n = 1,46 · Keine Originalmessungen');}
function settings(){return clone(state.settings);}
function migratedSettings(s={}){const v=clone(DEFAULT_SETTINGS);for(const key of Object.keys(v))if(s[key]!=null)v[key]=clone(s[key]);v.calibration={...DEFAULT_SETTINGS.calibration,...s.calibration};return v;}
function duplicateQuestion(groups){$('duplicateGroups').innerHTML=groups.map(g=>`${numericText(g.angle,'angle')}° · ${esc(contextLabel(g.context||{}))} · ${int(g.indices.length)} Messungen`).join('<br>');return new Promise(resolve=>{const dialog=$('duplicateDialog');dialog.returnValue='cancel';dialog.addEventListener('close',()=>resolve(dialog.returnValue),{once:true});dialog.showModal();});}
async function run(){
 if(state.busy||state.importingMeasurements||!flushFitInputs())return;
 let completed=false;
 try{
  const rows=selectedRows();if(!rows.length)throw new Error('Bitte mindestens eine Messung auswählen.');
  if(!state.parameters.some(p=>p.path))throw new Error('Bitte mindestens einen Fitparameter mit X oder Y auswählen.');
  const request=currentFitRequest(),inputKey=documentFingerprint(request);
  const gs=contextAngleGroups(state.rows.flatMap((r,i)=>state.selected.has(r.id)?[i]:[])).filter(g=>g.indices.length>1);
  if(gs.length&&request.duplicate_policy==='ask'){const policy=await duplicateQuestion(gs);if(!['repeat','average'].includes(policy))return;request.duplicate_policy=policy;}
  axesFromSearch();busy(true);historyButtons();status('Globale Suche wird vorbereitet …');await nextPaint();
  const params=new URLSearchParams();
  if(worksheetId){
   params.set('workspace',worksheetId);
   if(state.resultJob)params.set('shown_job',state.resultJob);
  }
  const job=await api(worksheetId?'/api/fit?'+params:'/api/fit',{method:'POST',body:request});state.job=job.job_id;$('cancelFit').disabled=false;
  while(true){
   await new Promise(r=>setTimeout(r,600));const s=await api('/api/jobs/'+state.job);
   if(s.status==='failed')throw new Error(s.message);
   if(s.status==='cancelled'){status(s.message,s.progress);break;}
   if(s.status==='completed'){
    state.fitPhase='rendering';$('cancelFit').disabled=true;status('Ergebnisse werden geladen und dargestellt …',100);await nextPaint();
    state.result=await api(`/api/jobs/${state.job}/result`);state.resultJob=state.job;state.fittedInputKey=inputKey;state.fittedDocument=state.modelDocument;state.shownFamilies=120;
    state.fittedSettings={uncertainty_mode:request.uncertainty_mode,metric:request.metric};state.fitCompletedAt=new Date().toISOString();state.resultStale=false;
    resetLocalFits();comparisonTicket++;state.active=0;state.view.errorQuantity='fit';$('errorQuantity').value='fit';state.trials=[];state.activeTrial=null;state.trialSequence=0;
    state.activeAlias=state.result.solutions[0].representative_alias;state.comparison=state.result.comparison;
    state.comparison.uncertainty=state.result.solutions[0].uncertainty;state.measurementStats=state.result.measurement_uncertainty;$('stale').hidden=true;
    state.fitDataKey=measurementSelectionKey(request.measurements);changeArea('evaluate',false);setupResultTools();await results();status('Fit abgeschlossen',100);$('status').hidden=true;completed=true;break;
   }
   status(s.message,s.progress);
  }
 }catch(e){status(e.message,0,true);toast(e.message,'critical');}
 finally{busy(false);historyButtons();}
 if(completed){await nextPaint();scrollToEvaluation();}
}
async function selectSolution(index,alias=null){if(!state.result)return;alias??=state.result.solutions[index].representative_alias;if(!state.activeTrial&&index===state.active&&alias===state.activeAlias)return;const ticket=++comparisonTicket;try{const c=index===0&&alias===state.result.solutions[0].representative_alias?state.result.comparison:await api(`/api/jobs/${state.resultJob}/comparison/${index}?alias=${alias}`);if(ticket!==comparisonTicket)return;state.activeTrial=null;state.active=index;state.activeAlias=alias;state.comparison=c;expandedFamilies.add(index);solutionTable();renderTrialTable();errorPlot(true);comparisonPlot();parameterUncertainty();identifiability();solutionRegions();renderNotices();datasetContext();}catch(e){toast(e.message,'critical');}}
// Colors describe physical angular RMS in degrees. Interpolate within decades.
const RMS_MAX=Math.sqrt((180**2+90**2)/2);
const RMS_ANCHORS=[[.001,'#159d4b'],[.1,'#70c66f'],[1,'#f1cf57'],[10,'#ed8b3d'],[100,'#de4148'],[RMS_MAX,'#e96aab']];
const RMS_LOG_MIN=Math.log10(RMS_ANCHORS[0][0]),RMS_LOG_MAX=Math.log10(RMS_MAX);
const RMS_LEGEND_LEVELS=[RMS_ANCHORS[0][0],.01,...RMS_ANCHORS.slice(1).map(([rms])=>rms)];
function assessFitRms(rms){
 if(!Number.isFinite(rms)||rms<=1)return null;
 const critical=rms>10;
 return {label:critical?'Fit sehr schlecht':'Fit relativ schlecht',threshold:critical?10:1,critical};
}
const logHeight=rms=>rms==null?null:Math.max(rms,1e-9);
const rmsLog=rms=>rms==null||!Number.isFinite(rms)?null:Math.log10(Math.max(rms,1e-12));
const rgbFromHex=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
function rmsColor(rms,alpha=1){
 let rgb;
 if(rms==null||!Number.isFinite(rms))rgb=[140,155,145];
 else if(rms<.001)rgb=rgbFromHex(RMS_ANCHORS[0][1]);
 else if(rms>=RMS_MAX)rgb=rgbFromHex(RMS_ANCHORS.at(-1)[1]);
 else{
  let a=RMS_ANCHORS[0],b=RMS_ANCHORS.at(-1);
  for(let i=1;i<RMS_ANCHORS.length;i++)if(rms<=RMS_ANCHORS[i][0]){a=RMS_ANCHORS[i-1];b=RMS_ANCHORS[i];break;}
  const f=(Math.log10(rms)-Math.log10(a[0]))/(Math.log10(b[0])-Math.log10(a[0])),x=rgbFromHex(a[1]),y=rgbFromHex(b[1]);
  rgb=x.map((v,i)=>Math.round(v+(y[i]-v)*f));
 }
 return `rgba(${rgb.join(',')},${alpha})`;
}
function rmsPlotColors(){
 const u=rms=>(Math.log10(rms)-RMS_LOG_MIN)/(RMS_LOG_MAX-RMS_LOG_MIN);
 return RMS_ANCHORS.map(([r,c])=>[u(r),c]);
}
function rmsScaleLabel(rms){
 return (rms===RMS_LEGEND_LEVELS[0]?'≤ ':'')+fmt(rms,rms===RMS_MAX?4:3);
}
function rmsColorbar(){
 return {title:{text:'RMS (°)'},thickness:12,len:.86,tickvals:RMS_LEGEND_LEVELS.slice(0,-1).map(Math.log10),
  ticktext:RMS_LEGEND_LEVELS.slice(0,-1).map(rmsScaleLabel)};
}
function renderRmsLegend(){
 $('rmsLegend').innerHTML=RMS_LEGEND_LEVELS.map(rms=>`<span><i style="background:${rmsColor(rms)}"></i>${rmsScaleLabel(rms)}°</span>`).join('');
}
function rmsBackground(axis){
 const [a,b]=axis.range,logarithmic=axis.type==='log',shapes=[];
 if(!Number.isFinite(a+b)||a===b)return shapes;
 const project=value=>{
  const coordinate=logarithmic?(value<=0?-Infinity:Math.log10(value)):value;
  return Math.max(0,Math.min(1,(coordinate-a)/(b-a)));
 };
 function rectangle(lo,hi,color){
  const first=project(lo),last=project(hi);
  if(Math.abs(last-first)<1e-10)return;
  shapes.push({type:'rect',xref:'paper',x0:0,x1:1,yref:'paper',y0:Math.min(first,last),y1:Math.max(first,last),fillcolor:color,line:{width:0},layer:'below'});
 }
 // All coordinates stay inside the viewport. Paper shapes cannot affect
 // Plotly's data autorange, even after zooming, panning or pressing Autoscale.
 rectangle(-Infinity,.001,rmsColor(0,.17));
 const steps=128,span=RMS_LOG_MAX+3;
 for(let i=0;i<steps;i++){
  const lo=10**(-3+span*i/steps),hi=i===steps-1?RMS_MAX:10**(-3+span*(i+1)/steps);
  rectangle(lo,hi,rmsColor(Math.sqrt(lo*hi),.17));
 }
 rectangle(RMS_MAX,Infinity,rmsColor(RMS_MAX,.17));
 return shapes;
}
function syncRmsBackground(el){
 if(!state.result||state.result.parameters.length!==1||useFitObjective())return;
 const axis=el._fullLayout?.yaxis;
 if(!axis?.range)return;
 const signature=axis.type+'|'+axis.range.join('|');
 if(el._rmsBackgroundSignature===signature)return;
 el._rmsBackgroundSignature=signature;
 return Plotly.relayout(el,{shapes:rmsBackground(axis)});
}
const plotOptions={responsive:true,displaylogo:false,scrollZoom:true,modeBarButtonsToRemove:['lasso2d','select2d'],toImageButtonOptions:{format:'svg',filename:'ElliFit',width:1200,height:800}};
function baseLayout(){return {font:{family:'Segoe UI, sans-serif',size:12,color:'#5d7d69'},separators:', ',margin:{l:70,r:24,t:15,b:75},paper_bgcolor:'rgba(0,0,0,0)',plot_bgcolor:'#fff',showlegend:false,hovermode:'closest',xaxis:{gridcolor:'#e7efe6',linecolor:'#cddfce',zeroline:false,ticks:'outside',automargin:true},yaxis:{gridcolor:'#e7efe6',linecolor:'#cddfce',zeroline:false,ticks:'outside',automargin:true}};}
function ticksLinear(lo,hi){if(!Number.isFinite(lo+hi))return [];if(lo===hi){lo-=Math.max(Math.abs(lo)*.1,1e-6);hi+=Math.max(Math.abs(hi)*.1,1e-6);}const rough=(hi-lo)/5,power=10**Math.floor(Math.log10(rough)),ratio=rough/power,step=([1,2,2.5,5,10].find(x=>x>=ratio)||10)*power,out=[];for(let x=Math.ceil(lo/step)*step;x<=hi+step*1e-8;x+=step)out.push(Math.abs(x)<step*1e-10?0:Number(x.toPrecision(12)));return out;}
function ticksLog(lo,hi){if(lo<=0||hi<=0)return [];const a=Math.floor(Math.log10(lo)),b=Math.ceil(Math.log10(hi)),out=[];if(b-a<2){for(const x of ticksLinear(lo,hi))if(x>0)out.push(x);}else{const stride=Math.max(1,Math.ceil((b-a)/9));for(let p=a;p<=b;p+=stride){const v=10**p;if(v>=lo*(1-1e-10)&&v<=hi*(1+1e-10))out.push(v);}}if(!out.length)out.push(lo,hi);return out;}
function axisSpec(values,label,log,zeroFloor=null){const finite=values.filter(x=>x!=null&&Number.isFinite(x)),lo=Math.min(...finite),hi=Math.max(...finite);let map=x=>x,unmap=x=>x,pivot=null,note='',type=log?'log':'linear',ticks;
 if(log&&lo<=0){pivot=zeroFloor||Math.max(1e-9,hi*1e-8);unmap=x=>pivot*(10**x-1);map=x=>x==null?null:Math.log10(1+Math.max(0,x)/pivot);type='linear';ticks=[0,...ticksLog(pivot,Math.max(pivot,hi))];note='Nahe null linear, positive Dekaden logarithmisch; null bleibt null.';}else ticks=log?ticksLog(lo,hi):ticksLinear(lo,hi);
 return {values:values.map(map),map,unmap,pivot,logarithmic:log,note,axis:{type,gridcolor:'#e7efe6',zeroline:false,ticks:'outside',automargin:true,title:{text:esc(label).replace(/ (?=\[\d+\])/,'<br>'),standoff:12},tickmode:'array',tickvals:ticks.map(map),ticktext:ticks.map(x=>fmt(x,4))}};}
function allMarkers(){
 return state.result.solutions.flatMap((s,i)=>visibleFamilyMembers(s,i).map(a=>({
  family:i,alias:a.index,values:a.values,rms:a.rmse_deg,q:a.q,rank:s.rank,name:solutionName(s,a.index),
 })));
}
function errorPlot(ensureSelected=false){
 if(!state.result)return;renderObjectiveContext();if(useFitObjective())return objectiveErrorPlot(ensureSelected);
 const r=state.result,s=displaySurface(),two=r.parameters.length===2,l=baseLayout(),markers=allMarkers();
 $('surfaceView').hidden=!two;
 if($('errorPlot').querySelector('.placeholder'))$('errorPlot').replaceChildren();
 const ax=surfaceAxis(0),color=markers.map(m=>rmsColor(m.rms)),custom=markers.map(m=>[m.family,m.alias,`${m.name} · ${parameterHover(m.values)}<br>Winkel-RMS ${angleValue(m.rms)}°`]);
 let traces,note=ax.note;
 if(!two){
  const display=v=>v==null?null:state.view.logY?Math.max(v,1e-9):v,y=s.rms.map(display),ym=markers.map(m=>display(m.rms)),ay=axisSpec(y,'Winkel-RMS (°)',state.view.logY),finite=[...y,...ym,...state.trials.map(t=>display(t.rmse_deg))].filter(v=>v!=null&&Number.isFinite(v)),lo=Math.min(...finite),hi=Math.max(...finite);
  l.xaxis=ax.axis;l.yaxis=ay.axis;
  l.yaxis.autorangeoptions={clipmax:RMS_MAX};
  if(state.view.logY){const a=Math.log10(Math.max(lo,1e-9)),b=Math.log10(Math.max(hi,1e-8)),span=Math.max(b-a,1);l.yaxis.range=[a-.16*span,Math.min(RMS_LOG_MAX,b+.1*span)];}
  else l.yaxis.range=[0,Math.min(RMS_MAX,Math.max(hi*1.12,.01))];
  if(!state.view.logY)l.yaxis.rangemode='nonnegative';
  l.shapes=rmsBackground(l.yaxis);
  traces=[
   {x:ax.values,y,mode:'lines',line:{color:'#294b55',width:2},customdata:s.rms.map((v,i)=>`${esc(parameterSymbol(r.parameters[0]))} = ${quantityValue(s.axes[0][i],r.parameters[0])}<br>Winkel-RMS ${angleValue(v)}°`),hovertemplate:'%{customdata}<extra>Suchraster</extra>'},
   {x:markers.map(m=>ax.map(m.values[0])),y:ym,mode:'markers',marker:{color,size:markers.map(m=>!state.activeTrial&&m.family===state.active&&m.alias===state.activeAlias?12:9),line:{color:'#fff',width:2}},customdata:custom,hovertemplate:'%{customdata[2]}<extra></extra>'}
  ];
  $('errorCaption').textContent=`${int(r.counts.grid)} globale Stützstellen und lokale Verfeinerungen. Kleinere Winkel-RMS sind besser. Hintergrund und nummerierte Minima verwenden dieselbe feste RMS-Farbskala wie die Liste. ${note}${state.view.logY?' Numerische Nullwerte werden nur zur Log-Darstellung begrenzt.':''}`;
 }else{
  const ay=surfaceAxis(1),surface=$('surfaceView').value==='surface',logRms=s.rms.map(row=>row.map(rmsLog)),hover=s.rms.map((row,j)=>row.map((v,i)=>parameterHover([s.axes[0][i],s.axes[1][j]])+'<br>Winkel-RMS '+angleValue(v)+'°'));
  note=[ax.note,ay.note].filter(Boolean).join(' ');
  if(surface){
   l.margin={l:0,r:0,t:0,b:0};
   l.scene={xaxis:ax.axis,yaxis:ay.axis,zaxis:{type:'log',title:{text:'Winkel-RMS (°)'},tickvals:[1e-9,1e-6,.001,.01,.1,1,10,RMS_MAX],ticktext:['1e-9','1e-6','0,001','0,01','0,1','1','10',fmt(RMS_MAX)]},camera:{eye:{x:1.7,y:1.5,z:1.2}}};
   traces=[
    {type:'mesh3d',x:s.mesh.values.map(v=>ax.map(v[0])),y:s.mesh.values.map(v=>ay.map(v[1])),z:s.mesh.rms.map(logHeight),i:s.mesh.triangles.map(t=>t[0]),j:s.mesh.triangles.map(t=>t[1]),k:s.mesh.triangles.map(t=>t[2]),intensity:s.mesh.rms.map(rmsLog),intensitymode:'vertex',colorscale:rmsPlotColors(),cmin:RMS_LOG_MIN,cmax:RMS_LOG_MAX,colorbar:rmsColorbar(),lighting:{ambient:1,diffuse:0,specular:0,roughness:1,fresnel:0},customdata:s.mesh.values.map((v,i)=>parameterHover(v)+'<br>Winkel-RMS '+angleValue(s.mesh.rms[i])+'°'),hovertemplate:'%{customdata}<extra>Berechneter Flächenstützpunkt</extra>'},
    {type:'scatter3d',x:markers.map(m=>ax.map(m.values[0])),y:markers.map(m=>ay.map(m.values[1])),z:markers.map(m=>logHeight(m.rms)),mode:'markers+text',text:markers.map(m=>String(m.rank)),textposition:'top center',marker:{size:5,color,line:{color:'#fff',width:1}},customdata:custom,hovertemplate:'%{customdata[2]}<extra></extra>'}
   ];
  }else{
   l.margin.r=90;l.xaxis=ax.axis;l.yaxis=ay.axis;
   traces=[
    {type:'contour',x:ax.values,y:ay.values,z:logRms,colorscale:rmsPlotColors(),zmin:RMS_LOG_MIN,zmax:RMS_LOG_MAX,autocontour:false,contours:{start:RMS_LOG_MIN,end:RMS_LOG_MAX,size:(RMS_LOG_MAX-RMS_LOG_MIN)/60,coloring:'heatmap',showlines:true},line:{width:.3,color:'#ffffff65'},colorbar:rmsColorbar(),customdata:hover,hovertemplate:'%{customdata}<extra>Raster</extra>'},
    {type:'scatter',x:markers.map(m=>ax.map(m.values[0])),y:markers.map(m=>ay.map(m.values[1])),mode:'markers',marker:{size:markers.map(m=>!state.activeTrial&&m.family===state.active&&m.alias===state.activeAlias?13:9),color,line:{color:'#fff',width:2}},customdata:custom,hovertemplate:'%{customdata[2]}<extra></extra>'}
   ];
  }
  const profile=r.identifiability?.profile;
  if(profile&&$('showValley').checked){
   const points=selectedProfileBranch()?.points||[];
   traces.push({type:surface?'scatter3d':'scatter',x:points.map(p=>ax.map(p.values[0])),y:points.map(p=>ay.map(p.values[1])),...(surface?{z:points.map(p=>logHeight(p.rmse_deg))}:{}),mode:'markers',marker:{size:surface?2.5:4,color:points.map(p=>rmsColor(p.rmse_deg)),line:{color:'#325d66',width:surface?.4:.7}},customdata:points.map(p=>`${parameterHover(p.values)}<br>RMS Einzelwerte ${angleValue(p.rmse_deg)}°<br>RMS Winkelmittelwerte ${angleValue(p.mean_rmse_deg)}°`),hovertemplate:'%{customdata}<extra>Talpunkt · kein Minimum</extra>'});
   if(!surface)traces[1].zorder=5;
  }
  if(!surface){traces.push(...refinedContour(ax,ay));plotMeasurementLines(traces,ax,ay);}
  traces.push(...regionTraces(ax,ay,surface));
  if(!surface)traces[1].zorder=8;
  $('errorCaption').textContent=`${int(r.counts.grid)} Rasterpunkte. Feste, über die Dekaden abgestufte Winkel-RMS-Farbskala; kleinere Werte sind besser.${surface?' Höhe: Winkel-RMS, logarithmisch; beste Fits liegen in den Tälern. Talpunkte und Minima sind Stützpunkte der adaptiv nachgerechneten Fläche. Numerische Nullwerte werden nur zur Darstellung begrenzt.':''}${$('showRegions').checked?' Türkise Umrandungen: gewählter Messverträglichkeitsbereich.':' 95-/99-%-Bereiche sind ausgeschaltet.'} Nummerierte Punkte sind bestätigte Minima.${profile&&$('showValley').checked?' Kleine umrandete Punkte zeigen das numerische Fehlertal; sie sind keine weiteren Minima.':''} ${note}`;
 }
 traces.push(...trialTraces(ax,two?surfaceAxis(1):null,two&&$('surfaceView').value==='surface'));
 const surface=two&&$('surfaceView').value==='surface',ay=two?surfaceAxis(1):axisSpec(s.rms.map(v=>state.view.logY?logHeight(v):v),'Winkel-RMS (°)',state.view.logY),chosen=activeTrial()||selectedMember(),chosenRms=chosen.rmse_deg;
 const axes=surface?{xaxis:ax,yaxis:ay,zaxis:axisSpec([1e-9,RMS_MAX],'Winkel-RMS (°)',true)}:{xaxis:ax,yaxis:ay};
 const displayY=m=>two?ay.map(m.values[1]):state.view.logY?logHeight(m.rms??m.rmse_deg):m.rms??m.rmse_deg;
 const labels=[...markers.map(m=>({x:ax.map(m.values[0]),y:displayY(m),label:String(m.rank),rank:m.rank,target:{family:m.family,alias:m.alias},active:!state.activeTrial&&m.family===state.active&&m.alias===state.activeAlias})),...state.trials.map(t=>({x:ax.map(t.values[0]),y:displayY(t),label:'T'+t.id,rank:10000+t.id,target:{trial:t.id},active:state.activeTrial===t.id}))];
 if(fitMetric().differs_from_angular_rms&&$('errorPlot')._elliPlotOptions?.mode?.startsWith('fit-'))keepParameterView(l,surface);
 return renderWorkspacePlot('errorPlot',traces,l,{mode:surface?'surface':two?'contour':'curve',scene:surface,axes,selected:ensureSelected===true?{xaxis:ax.map(chosen.values[0]),yaxis:two?ay.map(chosen.values[1]):state.view.logY?logHeight(chosenRms):chosenRms,...(surface?{zaxis:logHeight(chosenRms)}:{})}:{},labels:surface?null:labels}).then(async()=>{const el=$('errorPlot');if(!el._elliClick){el.on('plotly_click',e=>{if(selectNearbyMinimum(el,e))return;const point=e.points[0];if(point.data?.meta?.kind==='trial'){selectTrial(point.customdata[0]);return;}if(point.curveNumber===1&&Array.isArray(point.customdata))selectSolution(point.customdata[0],point.customdata[1]);});el._elliClick=true;}el._rmsBackgroundSignature=null;if(!two)await syncRmsBackground(el);});
}
function splitDelta(x,y){const xx=[],yy=[];for(let i=0;i<x.length;i++){if(i&&y[i]!=null&&y[i-1]!=null&&Math.abs(y[i]-y[i-1])>180){xx.push(null);yy.push(null);}xx.push(x[i]);yy.push(y[i]);}return [xx,yy];}
function drawComparison(id, curve, points, ax, {split = false, baseline = null} = {}) {
 const layout = baseLayout();
 layout.margin.r = 65;
 layout.xaxis = ax.axis;
 const red = '#cb3948', blue = '#2568c5';
 function angleAxis(label, color, ticks) {
  return {range:[0, ticks.at(-1)], tickmode:'array', tickvals:ticks, ticktext:ticks.map(String),
   title:{text:label+' (°)', font:{color}, standoff:8}, tickfont:{color}};
 }
 layout.yaxis = {...layout.yaxis, ...angleAxis('Δ', red, [0,60,120,180,240,300,360])};
 layout.yaxis2 = {...angleAxis('Ψ', blue, [0,15,30,45,60,75,90]), overlaying:'y', side:'right', showgrid:false, zeroline:false};
 if (split) {
  layout.yaxis.domain = [.55,1];
  delete layout.yaxis2.overlaying;
  layout.yaxis2.side = 'left';
  layout.yaxis2.domain = [0,.45];
 }
 const traces = [];
 function addCurves(data, dash) {
  const x = data === curve ? ax.values : data.x.map(ax.map), [xd, yd] = splitDelta(x, data.delta);
  traces.push({x:xd, y:yd, mode:'lines', line:{color:red, width:2, dash}, hoverinfo:'skip'},
   {x, y:data.psi, mode:'lines', line:{color:blue, width:2, dash}, yaxis:'y2', hoverinfo:'skip'});
 }
 if (baseline) addCurves(baseline, 'dash');
 addCurves(curve, 'solid');
 const stride = Math.max(1, Math.ceil(points.length / 3500));
 const visible = points.filter((_, i) => i % stride === 0);
 const param = state.result.parameters.find(p => p.path === curve.parameter_path);
 const xValue = p => curve.point_x ?? p.x;
 for (const [field, color, symbol, axis] of [['delta',red,'circle','y'], ['psi',blue,'diamond','y2']]) {
  const hover = visible.map(p => (param ? esc(parameterSymbol(param))+' = '+quantityValue(xValue(p),param) : 'φ = '+fixedNumber(p.x,3)+'°')+
   ' · '+(field === 'delta' ? 'Δ' : 'Ψ')+' = '+fixedNumber(p[field],3)+'°<br>'+esc(p.comment || p.source)+' · '+esc(contextLabel(p))+
   (p.comment ? '<br>'+esc(p.source) : ''));
  traces.push({x:visible.map(p => ax.map(xValue(p))), y:visible.map(p => p[field]), mode:'markers',
   marker:{color, size:7, symbol, line:{color:'#fff', width:1}}, yaxis:axis, customdata:hover, hovertemplate:'%{customdata}<extra>Messung</extra>'});
 }
 const axes = {xaxis:ax, yaxis:axisSpec([0,360],'Δ (°)',false), yaxis2:axisSpec([0,90],'Ψ (°)',false)};
 return renderWorkspacePlot(id, traces, layout, {mode:curve.mode+(split ? '-split' : ''), axes,
  selected:curve.mode === 'parameter' ? {xaxis:ax.map(curve.point_x ?? points[0]?.x)} : {}});
}
function comparisonPlot() {
 const c = state.comparison;
 if (!c) return;
 renderFitComparison();
 refreshOptics();
 renderResiduals();
 if ($('comparisonPlot').querySelector('.placeholder')) $('comparisonPlot').replaceChildren();
 const log = state.view.comparisonLog ?? (c.mode === 'parameter' && c.scale === 'log');
 const ax = axisSpec(c.x, c.xlabel, log, c.zero_floor);
 $('comparisonLogX').checked = log;
 $('comparisonTitle').textContent = 'Modellvergleich';
 $('comparisonCaption').textContent = (c.mode === 'angle' ? 'Linien zeigen die Theorie, Punkte die ausgewählten Messwerte.' : 'Messpunkte am gefitteten Parameterwert.')+
  (c.fixed_parameter_label ? ' '+c.fixed_parameter_label+' bleibt für diese Kurve auf dem Wert der gewählten Lösung fixiert.' : '')+
  (c.points.length > 3500 ? ' Die Punktdarstellung ist ausgedünnt. In den Fit gehen alle ausgewählten Messwerte ein.' : '')+
  ' '+ax.note;
 return drawComparison('comparisonPlot', c, c.points, ax, {split:$('splitComparison').checked});
}
function quantityLabel(p){return parameterSymbol(p)+(p.path.endsWith('thickness_nm')?' (nm)':'');}
function resultMedium(p){return p.medium_label||mediumLabel(p.path,state.result.model);}
function parameterHeading(p){return `<span class="quantity">${esc(quantityLabel(p))}</span><small>${esc(resultMedium(p))}</small>`;}
function solutionTable(){renderFamilies();renderLocalFitTools();}
function measurementUncertainty(){const stats=state.result?.measurement_uncertainty||state.measurementStats,configuration=state.result?state.fittedSettings:state.settings;if(!stats?.groups?.length){$('measurementUncertainty').innerHTML='<p class="empty-small">Keine ausgewählten Messungen.</p>';$('uncertaintySummary').textContent='Messunsicherheiten werden aus geeigneten Wiederholungen bestimmt. Fehlende Angaben sind nicht null.';return;}const n=stats.groups.filter(g=>g.usable).length;$('uncertaintySummary').textContent=`Für ${int(n)} von ${int(stats.groups.length)} Winkel-/Messgruppen liegen geeignete Kovarianzschätzungen vor. ${!stats.complete?'Ohne vollständige geeignete Kovarianzen erfolgt ein ungewichteter Fit.':configuration?.uncertainty_mode!=='auto'?'Automatische Gewichtung ist ausgeschaltet.':configuration?.metric!=='angular'?'Der Stokes-Fit verwendet keine automatische Winkelgewichtung.':'Automatische Gewichtung möglich.'} Die Annahme unabhängiger Wiederholungen derselben stabilen Probe muss erfüllt sein.`;$('measurementUncertainty').innerHTML=`<table><thead><tr><th>φ (°) · Messgruppe</th><th>m</th><th>sΔ (°)</th><th>sΨ (°)</th><th>ūΔ (°)</th><th>ūΨ (°)</th><th>ρ</th></tr></thead><tbody>${stats.groups.map(g=>`<tr title="${esc(g.status)}"><td>${numericText(g.angle,'angle')}<small>${esc(contextLabel(g))}</small></td><td>${int(g.count)}</td><td>${fmt(g.std_delta,3)}</td><td>${fmt(g.std_psi,3)}</td><td>${fmt(g.uncertainty_mean_delta,3)}</td><td>${fmt(g.uncertainty_mean_psi,3)}</td><td>${fmt(g.correlation,3)}</td></tr>`).join('')}</tbody></table><p class="uncertainty-note">s: Streuung der Einzelwerte · ū: Unsicherheit des Mittelwerts · ρ: Δ/Ψ-Korrelation. „—“ bedeutet nicht bestimmbar, keine pauschale Ersatzunsicherheit.</p>`;}
function parameterUncertainty(){if(!state.result||!state.comparison)return;if(activeTrial()){$('parameterUncertaintyTitle').textContent='Probelösung T'+state.activeTrial;$('parameterUncertainty').innerHTML='<p class="info-inline">Nicht optimiert: Für diese Probelösung werden keine Fitunsicherheiten angegeben.</p>';return;}const u=state.comparison.uncertainty||state.result.solutions[state.active].uncertainty,params=state.result.parameters;$('parameterUncertaintyTitle').textContent=`Parameter · ${solutionName(state.result.solutions[state.active],state.activeAlias)}`;$('parameterUncertainty').innerHTML=`<table><thead><tr><th>Parameter</th><th>u statistisch</th><th>u Kalibrierung</th><th>u kombiniert</th></tr></thead><tbody>${params.map((p,i)=>`<tr title="${esc(p.label)}"><td class="parameter-cell">${parameterHeading(p)}</td><td>${fmt(u.statistical?.[i],3)}</td><td>${fmt(u.calibration?.[i],3)}</td><td>${fmt(u.combined?.[i],3)}</td></tr>`).join('')}</tbody></table><p class="uncertainty-note">${esc(u.note)}${u.correlation!=null?' Parameterkorrelation: '+correlationText(u.correlation)+'.':''} Fehlende Kalibrierangaben sind kein Nachweis eines verschwindenden systematischen Fehlers.</p>${u.bootstrap95?`<p class="uncertainty-note">Lokaler bedingter 95-%-Bootstrap (${int(u.bootstrap_samples)} Wiederholungen): ${params.map((p,i)=>`${esc(quantityLabel(p)+' · '+resultMedium(p))}: ${fmt(u.bootstrap95[i][0])} bis ${fmt(u.bootstrap95[i][1])}`).join(' · ')}. Lokales Intervall um die gewählte Lösung.</p>`:''}${u.bootstrap_note?'<p class="uncertainty-note">'+esc(prettyMessage(u.bootstrap_note))+'</p>':''}${calibrationDetails(u,params)}`;}
function correlationText(value){
 if(value==null)return '—';
 if(Math.abs(value)>0.9999&&Math.abs(value)<1){const a=Math.abs(value);if(a>0.9999999995)return value<0?'< −0,999999999':'> 0,999999999';return (value<0?'−':'')+a.toFixed(9).replace('.',',');}
 return fmt(value,6);
}
const quantityFormatters=new Map();
function fixedNumber(value,places=3){if(value==null||!Number.isFinite(value))return '—';if(!quantityFormatters.has(places))quantityFormatters.set(places,new Intl.NumberFormat('de-DE',{minimumFractionDigits:places,maximumFractionDigits:places}));return quantityFormatters.get(places).format(value).replace(/\./g,' ').replace(/[\u00a0\u202f]/g,' ');}
function quantityValue(value,p){const field=(typeof p==='string'?p:p.path).split('.').at(-1);return numericText(value,field==='thickness_nm'?'d':field);}
function angleValue(value){return numericText(value,'angle');}
function parameterSymbol(p,model=state.result?.model||state.model){if(p.symbol)return p.symbol;const parts=p.path.split('.'),q=parts.at(-1)==='thickness_nm'?'d':parts.at(-1),index=parts[0]==='layers'?model.layers.length-Number(parts[1]):parts[0]==='substrate'?0:'Einfall';return `${q}[${index}]`;}
function parameterHover(values,params=state.result.parameters){return values.map((v,i)=>`${esc(parameterSymbol(params[i]))} = ${quantityValue(v,params[i])}${params[i].path.endsWith('thickness_nm')?' nm':''}`).join(' · ');}
function dataContext(rows){const map=new Map();for(const row of rows){const key=JSON.stringify([row.source,row.comment||'']);if(!map.has(key))map.set(key,{source:row.source,comment:row.comment||'',count:0});map.get(key).count++;}return {count:rows.length,label_count:map.size,labels:[...map.values()].slice(0,200),omitted_labels:Math.max(0,map.size-200)};}
function contextLabels(context){if(!context?.count)return '<span>Keine Messungen ausgewählt</span>';const label=x=>`<span class="dataset-chip">${esc(x.comment||x.source)}${x.comment?`<small>${esc(x.source)}</small>`:''}<b>× ${int(x.count)}</b></span>`,labels=context.labels||[];return `<div class="dataset-chips">${labels.slice(0,5).map(label).join('')}</div>${labels.length>5?`<details><summary>Alle ${int(context.label_count)} Bezeichnungen anzeigen</summary><div class="dataset-chips">${labels.slice(5).map(label).join('')}</div>${context.omitted_labels?`<p>${int(context.omitted_labels)} weitere Bezeichnungen; vollständige gewählte Zeilen im Residuenexport.</p>`:''}</details>`:''}`;}
function datasetContext(){const current=dataContext(selectedRows()),fitted=state.result?.measurement_context,context=fitted||current,same=fitted&&JSON.stringify(current)===JSON.stringify(fitted),labels=context.labels||[],first=labels[0],name=first?(first.comment||first.source):'Keine Messungen ausgewählt',title=fitted?'Daten des gezeigten Vergleichs':'Für den Fit ausgewählt';$('datasetContext').innerHTML=`<span>${title}</span><strong title="${esc(labels.slice(0,8).map(x=>x.comment||x.source).join(' · '))}">${esc(name)}${labels.length>1?' + '+int(context.label_count-1):''}</strong><small>${first?esc(first.source)+' · ':''}${int(context.count)} Messungen${fitted&&!same?' · Auswahl geändert':''}</small><details><summary>Bezeichnungen und Auswahl</summary>${contextLabels(context)}${fitted&&!same?`<div class="next-dataset"><b>Für den nächsten Fit · ${int(current.count)} Messungen</b>${contextLabels(current)}</div>`:''}</details>`;}
function axesFromSearch(){const pars=state.parameters.filter(p=>p.path);if(!pars.length)return;state.view.logX=pars[0].scale==='log';state.view.logY=pars.length===1||pars[1].scale==='log';state.view.comparisonLog=null;$('plotLogX').checked=state.view.logX;$('plotLogY').checked=state.view.logY;}
function regionLevel(){return state.result?.identifiability?.regions?.levels?.find(l=>Math.abs(l.confidence-Number($('regionConfidence').value))<1e-8);}
function solutionRegions(){
 const r=state.result,d=r?.identifiability,region=d?.regions,panel=$('solutionRegions');
 panel.hidden=!r||r.parameters.length!==2;if(panel.hidden)return;
 const available=region?.available,level=regionLevel(),confidence=Math.round(Number($('regionConfidence').value)*100),polygons=level?.polygons||[];
 $('regionControls').hidden=!available;$('regionExport').disabled=!available;
 $('regionConfidence').disabled=!$('showRegions').checked;
 if(!$('showRegions').checked){panel.dataset.kind='info';$('regionTitle').textContent='95-/99-%-Darstellung ausgeschaltet';$('regionExplanation').textContent='Optionale experimentelle Darstellung; die sichtbaren RMS-Farben und Talverläufe sind keine Konfidenzgrenzen.';$('regionRanges').innerHTML='';$('regionDetails').hidden=true;return;}
 const coupled=d.strongly_correlated||r.solutions.some(s=>s.uncertainty?.weak);
 $('regionTitle').textContent=available?(level?.broad?'Ausgedehnte Lösungsbereiche – einzelne Minima allein reichen nicht':polygons.length?'Messverträgliche Lösungsbereiche statt isolierter Punktangaben':'Kein messverträglicher Bereich im berechneten Netz'):(coupled?'Starke Parameterkopplung – statistischer Lösungsbereich unbekannt':'Statistischer Lösungsbereich nicht bestimmbar');
 panel.dataset.kind=available&&level?.broad||coupled?'warning':'info';
 $('regionExplanation').textContent=available?`${confidence}-%-Vergleich mit der Wiederholstreuung: Türkise Umrandungen zeigen die ermittelten messverträglichen Parameterpaare; Minima markieren Punktschätzungen. Mehrere Lösungen können mit diesen Daten gleich gut vereinbar sein. Berücksichtigt wird nur Messstreuung bei festen übrigen Modell- und Kalibrierwerten.`:region?.unavailable_reason||'Geeignete Wiederholungen sind nötig, um aus einem kleinen RMS einen statistischen Bereich abzuleiten. Ein schmales Fehlertal allein liefert keine Unsicherheitsgrenze.';
 $('regionDetails').hidden=!available;$('regionAssumptions').textContent=available?`${region.groups>1?'Der gemeinsame Vergleich mehrerer Winkel ist durch Bonferroni-Korrektur konservativ. ':''}${region.assumptions} ${region.note}`:'';
 const trial=activeTrial(),family=r.solutions[state.active].rank,chosen=trial?[]:polygons.filter(p=>p.members.some(m=>m.family===family&&m.alias===state.activeAlias));
 const ranges=chosen.map(p=>`<div class="region-range">${r.parameters.map((par,i)=>`<span>${esc(parameterSymbol(par))}: ${quantityValue(p.bounds[i][0],par)} bis ${quantityValue(p.bounds[i][1],par)}${par.path.endsWith('thickness_nm')?' nm':''}</span>`).join('')}${p.members.some(m=>m.family!==family)?'<b>Bereich verbindet mehrere Lösungseinträge.</b>':''}</div>`).join('');
 $('regionRanges').innerHTML=trial?`<p>Probelösung T${trial.id}: ${trial.compatibility_p==null?'Messverträglichkeit nicht bestimmbar':trial.compatibility_p>=1-Number($('regionConfidence').value)?'im gewählten Mittelwertvergleich vereinbar':'außerhalb der gewählten Messverträglichkeit'}. Nicht optimiert.</p>`:ranges;
 $('regionExplanation').hidden=true;
 $('regionAssumptions').textContent=available?`${int(polygons.length)} dargestellte Teilbereiche einschließlich periodischer Wiederholungen. Die Spannweiten sind keine frei kombinierbaren Werteintervalle. ${polygons.some(p=>p.clipped)?'Mindestens ein Bereich ist beschnitten. ':''}${region.assumptions} ${region.note}`:'';
 $('regionBrief').textContent=available?'Messstreuung; übrige Modellwerte fest. Minima sind Punktschätzungen.':region?.unavailable_reason||'Ohne geeignete Wiederholungen kein statistischer Bereich.';

}
function regionTraces(ax,ay,surface){
 if(!$('showRegions').checked)return [];
 const level=regionLevel();if(!level)return [];
 return level.polygons.map((polygon,index)=>{
  const x=[],y=[],z=[];for(const loop of polygon.loops){const values=[...loop.values,loop.values[0]],rms=[...loop.rmse_deg,loop.rmse_deg[0]];values.forEach((v,i)=>{x.push(ax.map(v[0]));y.push(ay.map(v[1]));z.push(Math.max(rms[i]??1e-9,1e-9));});x.push(null);y.push(null);z.push(null);}
  const label=`${Math.round(level.confidence*100)}-%-Messverträglichkeit · Teilbereich ${index+1}`;
  return surface?{type:'scatter3d',x,y,z,mode:'lines',line:{color:'#004f68',width:5},hoverinfo:'skip',name:label}:{type:'scatter',x,y,mode:'lines',fill:'toself',fillcolor:'rgba(0,101,128,.16)',line:{color:'#005f7b',width:2},hoverinfo:'skip',name:label,zorder:3};
 });
}


function identifiability(){
 const r=state.result,d=r?.identifiability,panel=$('identifiabilityPanel');renderBranchControl();
 panel.hidden=!d;if(!d)return;if(activeTrial()){$('identifiabilitySummary').innerHTML='<p>Der Modellvergleich zeigt die manuelle Probelösung T'+state.activeTrial+'. Das Talprofil und die gefundenen Lösungen gehören zur abgeschlossenen Suche.</p>';$('parameterRelations').innerHTML='';$('valleyDetails').hidden=!d.profile;return d.profile?profilePlot():undefined;}
 const solution=r.solutions[state.active],u=state.comparison?.uncertainty||solution.uncertainty,params=r.parameters;
 const mean=solution.mean_fit,correlation=u.correlation??u.coupling_correlation,rank=u.sensitivity_rank;
 const parts=[`<p class="profile-scope">${esc(profileScope())}</p><p><strong>${int(d.unique_angles)} Messwinkel · ${int(d.independent_mean_components)} skalare Winkelmittelwerte · ${int(d.free_parameters)} freie Parameter.</strong> ${d.saturated?'Keine verbleibenden Freiheitsgrade zur unabhängigen Modellprüfung. Zwei Messgrößen und zwei Parameter ergeben bei vollem Rang isolierte Lösungen; daraus folgt keine durchgehend exakte Lösungskurve.':`${int(d.lack_of_fit_dof)} verbleibende Freiheitsgrade auf Ebene der Winkelmittelwerte.`}</p>`];
 if(mean)parts.push(`<p>Gewählte Lösung · RMS der Winkelmittelwerte <strong>${rmsText(mean.rmse_deg)}°</strong>${mean.numerical_match?' · Mittelwerte numerisch getroffen (Toleranz 0,000001°)':''}. Die Streuung der Einzelmessungen bleibt bestehen; ihr RMS-Anteil bei exakt getroffenen Mittelwerten beträgt ${rmsText(d.repeated_rms_floor_deg)}°. Dieser Wert ist keine zusätzliche Unsicherheit.</p>`);
 if(params.length===2)parts.push(`<p>${u.weak?'Numerisch schwacher oder rangdefekter Zusammenhang: keine verlässliche lokale Trennung der Parameter.':u.strongly_correlated?'Sehr starke lokale Kopplung: eine Parameteränderung lässt sich weitgehend durch den anderen Parameter kompensieren.':'Die lokale Empfindlichkeit erlaubt eine Trennung der beiden Parameter.'} Rang ${int(rank??0)} von 2${correlation!=null?' · '+(u.correlation!=null?'Parameterkorrelation':'Kopplungsmaß')+' '+correlationText(correlation):''}. Lokaler Rang und Korrelation belegen keine globale Eindeutigkeit.</p>`);
 parts.push(`<p>${esc(d.note)}${r.minimum_checks?' Die ausgegebenen zweidimensionalen Minima wurden auf zulässige Stationarität und lokalen Abstieg geprüft.':''}</p>`);
 $('identifiabilitySummary').innerHTML=parts.join('');
 const relation=u.local_relation;
 const chosen=selectedMember()?.values||solution.values,relations=[];
 if(relation&&u.strongly_correlated){
  const i=relation.dependent_index,j=relation.independent_index,si=parameterSymbol(params[i]),sj=parameterSymbol(params[j]);
  relations.push(`<div><strong>Lokale lineare Talrichtung</strong><p class="formula">${esc(si)} ≈ ${fmt(chosen[i],7)} ${relation.slope<0?'−':'+'} ${fmt(Math.abs(relation.slope),7)} · (${esc(sj)} − ${fmt(chosen[j],7)})</p><p>${esc(params[i].label)} als Funktion von ${esc(params[j].label)}; Zahlenwerte in den angegebenen Einheiten. Nur nahe der gewählten Lösung, mit den aktuellen Fitgewichten. Keine globale exakte Lösungskurve.</p></div>`);
 }
 const phase=d.phase_relation;
 if(phase){const i=phase.thickness_index,j=phase.index_index,c=chosen[i]*Math.sqrt(chosen[j]**2-phase.tangent_squared);relations.push(`<div><strong>Näherung über die optische Phase</strong><p class="formula">${esc(parameterSymbol(params[i]))} · √(${esc(parameterSymbol(params[j]))}² − ${fmt(phase.tangent_squared,7)}) ≈ ${fmt(c,7)} nm</p><p>Für ${esc(resultMedium(params[i]))}; periodische Kopien addieren ${fmt(phase.period_optical_nm,7)} nm zur rechten Seite. ${esc(phase.note)}</p></div>`);}
 $('parameterRelations').innerHTML=relations.join('');
 const profile=d.profile;$('valleyDetails').hidden=!profile;$('profileExport').disabled=!profile;
 if(!profile)return;
 const rendering=profilePlot();
 if(!useFitObjective())$('profileCaption').textContent=`Für jeden vorgegebenen Wert von ${params[profile.fixed_index].label} wird ${params[profile.profiled_index].label} erneut minimiert. Gezeigt ist die Abweichung der beiden Winkelmittelwerte; der Einzelwert-RMS enthält zusätzlich deren Streuung. Nummerierte Punkte markieren die gefundenen Minima. Die Talpunkte in der Fehlerlandschaft verwenden den Einzelwert-RMS und dieselbe Farbskala wie die Liste. Grüne Farbe allein bedeutet keine statistische Gleichwertigkeit. ${profile.note}`;
 $('profileCompatibility').textContent=!$('showRegions').checked?'95-/99-%-Darstellung ausgeschaltet. Das gezeigte Tal ist keine Konfidenzgrenze.':profile.compatible95_threshold!=null?`Gemeinsamer 95-%-Mittelwertvergleich: ${profile.compatible95_method}; T² ≤ ${fmt(profile.compatible95_threshold,7)} bei ${int(profile.repetitions)} Wiederholungen. Zugehörige Profilpunkte sind kräftiger markiert und im CSV gekennzeichnet. ${profile.assumptions}`:'Ohne aktiv verwendete geeignete Wiederholkovarianz wird kein statistischer Verträglichkeitsbereich behauptet.';
 if(fitMetric().differs_from_angular_rms&&!useFitObjective())$('profileCaption').textContent=`Kontrollansicht: Höhe = RMS der Winkelmittelwerte. Fortgesetzt und minimiert wurde ${fitMetric().label}. Die nummerierten Fits müssen deshalb nicht in den Minima dieser RMS-Kurve liegen. ${profile.note}`;
 return rendering;
}
function profilePlot(){
 if(useFitObjective())return objectiveProfilePlot();
 const r=state.result,profile=r.identifiability.profile,col=profile.fixed_index,points=selectedProfileBranch()?.points||(profile.branches?[]:profile.points),params=r.parameters;
 const ax=axisSpec([...points.map(p=>p.values[col]),...state.trials.map(t=>t.values[col])],params[col].label,col===0?state.view.logX:state.view.logY,r.surface.zero_floors[col]),l=baseLayout();ax.values=points.map(p=>ax.map(p.values[col]));
 l.xaxis=ax.axis;l.yaxis={...l.yaxis,type:'log',title:{text:'RMS Winkelmittelwerte (°)'},tickformat:'.2~g'};
 const numerical=logHeight,minima=points.filter(p=>p.minimum_family!=null).map(p=>({x:p.values[col],y:p.mean_rmse_deg,rank:p.minimum_family,family:p.minimum_family-1,alias:p.minimum_alias,values:p.values}));
 const hover=points.map(p=>`${parameterHover(p.values,params)}<br>RMS Mittelwerte ${angleValue(p.mean_rmse_deg)}°<br>RMS Einzelwerte ${angleValue(p.rmse_deg)}°${$('showRegions').checked&&p.statistic!=null?'<br>T² '+fixedNumber(p.statistic,3)+(p.compatible95?' · mit Mittelwerten auf 95-%-Niveau vereinbar':' · außerhalb des 95-%-Vergleichsbereichs'):''}`);
 const traces=[{x:ax.values,y:points.map(p=>numerical(p.mean_rmse_deg)),mode:'lines+markers',connectgaps:false,line:{color:'#547e75',width:1.5},marker:{size:points.map(p=>$('showRegions').checked&&p.compatible95?5:3),color:points.map(p=>$('showRegions').checked&&p.compatible95?'#176c70':'#72988a')},customdata:hover,hovertemplate:'%{customdata}<extra>Numerisches Talprofil</extra>'},{x:minima.map(p=>ax.map(p.x)),y:minima.map(p=>numerical(p.y)),mode:'markers',text:minima.map(p=>String(p.rank)),marker:{color:minima.map(p=>rmsColor(r.solutions[p.family].rmse_deg)),size:10,line:{color:'#284d57',width:1}},customdata:minima.map(p=>[p.family,p.alias,solutionName(r.solutions[p.family],p.alias)+'<br>'+parameterHover(p.values)]),hovertemplate:'%{customdata[2]}<extra>Minimum auf diesem Talast</extra>'}];
 traces.push(...trialTraces(ax,null,false,true));
 return renderWorkspacePlot('profilePlot',traces,l,{mode:'profile',axes:{xaxis:ax,yaxis:axisSpec([1e-9,180],'RMS Winkelmittelwerte (°)',true)},labels:[...minima.map(p=>({x:ax.map(p.x),y:numerical(p.y),label:String(p.rank),rank:p.rank,target:{family:p.family,alias:p.alias},active:!state.activeTrial&&p.family===state.active&&p.alias===state.activeAlias})),...state.trials.map(t=>({x:ax.map(t.values[col]),y:numerical(t.mean_fit.rmse_deg),label:'T'+t.id,rank:10000+t.id,target:{trial:t.id},active:state.activeTrial===t.id}))]}).then(()=>{const el=$('profilePlot');if(!el._elliProfileClick){el.on('plotly_click',e=>{if(selectNearbyMinimum(el,e))return;const p=e.points[0];if(p.data?.meta?.kind==='trial')selectTrial(p.customdata[0]);else if(p.curveNumber===1)selectSolution(p.customdata[0],p.customdata[1]);});el._elliProfileClick=true;}});
}
function zeroTests(){const tests=state.result?.zero_tests||[];$('zeroTests').innerHTML=tests.map(t=>`<div class="zero-card"><strong>Nullvergleich für ${esc(state.result.parameters.find(p=>p.path===t.path)?.label||t.path)}</strong><p>${esc(prettyMessage(t.message))}</p>${t.upper_limit!=null?`<p><strong>k ≲ ${fmt(t.upper_limit,3)}</strong> · Näherungsweise einseitige 95-%-Profilgrenze</p>`:''}${t.influence?`<small>Nach erneuter Anpassung des anderen Parameters: Änderung gegenüber k = 0 maximal Δ ${fmt(t.influence.delta_max_deg,3)}°, Ψ ${fmt(t.influence.psi_max_deg,3)}°.</small>`:''}${t.note?`<small>${esc(prettyMessage(t.note))}</small>`:''}</div>`).join('');}
async function results(){
 renderResultContext(true);
 const r=state.result,best=r.solutions[0];$('statRms').textContent=best.rmse_deg==null?'Unbestimmt':rmsText(best.rmse_deg)+'°';$('statFamilies').textContent=int(r.solutions.length);$('statAliases').textContent=(r.counts.aliases===1?'1 Lösung im Suchbereich':`${int(r.counts.aliases)} Lösungen${r.counts.aliases>r.solutions.length?' einschließlich Periodenwiederholungen':''}`);$('statTime').textContent=fmt(r.elapsed_seconds,3)+' s';$('statCalls').textContent=int(r.counts.evaluations)+' Modellrechnungen';
 $('metricDescription').textContent=`Rangfolge nach der Fit-Zielfunktion: ${fitMetric().label}. ${fitMetric().differs_from_angular_rms?'Die Winkel-RMS-Spalte und ihre Farben zeigen zusätzlich die absolute, ungewichtete Winkelabweichung; deren kleinster Wert muss nicht der beste gewichtete Fit sein.':'Kleinere Winkel-RMS bedeuten bessere absolute Übereinstimmung.'} Farbe allein belegt keine physikalische Plausibilität.`;
 $('exportResults').disabled=false;$('copyResult').disabled=false;$('applySolution').disabled=state.busy;
 solutionTable();renderAngleSuggestion();renderTrialEditor(true);renderTrialTable();const plots=[errorPlot(),comparisonPlot()];measurementUncertainty();parameterUncertainty();zeroTests();plots.push(identifiability());solutionRegions();datasetContext();renderNotices();
 await Promise.all(plots);await nextPaint();
}
function download(name,content,type='application/json'){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function csv(rows){return '\ufeff'+rows.map(row=>row.map(v=>'"'+String(typeof v==='number'?String(v).replace('.',','):v??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');}
function exportResult(kind){if(!state.result||!kind)return;if(kind==='local')return exportLocalFits();const r=state.result;let rows;if(kind==='json')return download('ElliFit_Fitbericht.json',JSON.stringify({...r,fit_completed_at:state.fitCompletedAt,measurement_group_fits:[...groupResults.values()],displayed_family:state.activeTrial?null:state.active+1,displayed_alias:state.activeTrial?null:state.activeAlias+1,displayed_trial:state.activeTrial,local_refinements:localFits,manual_trials:state.trials.map(({comparison,...t})=>t),displayed_comparison:state.comparison,displayed_error_quantity:$('errorQuantity').value},null,2));if(kind==='csv')rows=[['Lösungsnr.',...r.parameters.map(p=>p.label),'Fit_Abweichung','Fit_Einheit','RMS_Grad','Periodische_Loesungen','Perioden_nm','Wiederholungen','Randminimum','Chi2_reduziert_diagnostisch','RMS_Winkelmittelwerte_Grad','Modellpruefung_Freiheitsgrade'],...r.solutions.map(s=>[s.rank,...s.values,fitValue(s.q),fitMetric().unit,s.rmse_deg,s.alias_count,s.periods.map(p=>fmt(p.period_nm,12)).join(' / '),s.aliases.map(a=>a.values.map(v=>fmt(v,12)).join(' / ')).join(' | '),s.at_boundary,s.reduced_chi2??'',s.mean_fit?.rmse_deg??'',r.identifiability?.lack_of_fit_dof??''])];if(kind==='residuals')rows=[['Quelle','Originalzeile','Winkel_Grad','Delta_Grad','Psi_Grad','Modellwinkel_Grad','Delta_Fit','Psi_Fit','Delta_Residuum_zyklisch','Psi_Residuum','Messart','Messort','Azimut_Grad'],...state.comparison.residuals.map(x=>[x.source,x.line,x.angle,x.delta,x.psi,x.model_angle,x.fit_delta,x.fit_psi,x.delta_residual,x.psi_residual,x.measurement_kind,x.site,x.azimuth_deg])];if(kind==='trials')rows=[['Probelösung','Name',...r.parameters.map(p=>p.label),'Fit_Abweichung','Fit_Einheit','RMS_Grad','Optimiert','Außerhalb_Suchbereich'],...state.trials.map(t=>['T'+t.id,t.name,...t.values,fitValue(t.q),fitMetric().unit,t.rmse_deg,false,t.outside_search])];if(kind==='regions'){const l=regionLevel();if(!l)return;rows=[['Vertrauensniveau','Teilbereich','Schleife',...r.parameters.map(p=>p.label),'RMS_Grad','Suchgrenze_beschnitten']];l.polygons.forEach((p,i)=>p.loops.forEach((loop,j)=>loop.values.forEach((v,k)=>rows.push([l.confidence,i+1,j+1,...v,loop.rmse_deg[k],p.clipped]))));}if(kind==='surface'){rows=[[...r.parameters.map(p=>p.label),'Fit_Abweichung','Fit_Einheit','RMS_Grad']];if(r.surface.mesh)r.surface.mesh.values.forEach((v,i)=>rows.push([...v,fitValue(r.surface.mesh.q[i]),fitMetric().unit,r.surface.mesh.rms[i]]));else if(r.parameters.length===1)r.surface.axes[0].forEach((x,i)=>rows.push([x,fitValue(r.surface.q[i]),fitMetric().unit,r.surface.rms[i]]));else r.surface.axes[1].forEach((y,j)=>r.surface.axes[0].forEach((x,i)=>rows.push([x,y,fitValue(r.surface.q[j][i]),fitMetric().unit,r.surface.rms[j][i]])));}if(kind==='profile'){const p=r.identifiability?.profile;if(!p){toast('Für diesen Fit liegt kein Talprofil vor.');return;}rows=[['Talast','Lösungsnr.','Wiederholung',...r.parameters.map(p=>p.label),'Fit_Abweichung','Fit_Einheit','RMS_Einzelwerte_Grad','RMS_Winkelmittelwerte_Grad','T2_Mittelwert','Mit_Mittelwert_95Prozent_vereinbar','T2_Grenze_95Prozent'],...p.points.map(x=>[x.branch||'',x.family??'',x.alias==null?'':x.alias+1,...x.values,fitValue(x.q),fitMetric().unit,x.rmse_deg,x.mean_rmse_deg,x.statistic,x.compatible95,p.compatible95_threshold])];}download('ElliFit_'+kind+'.csv',csv(rows),'text/csv;charset=utf-8');}
async function refreshMaterials(){const r=await api('/api/materials');state.materials=r.materials;showLibraryDirectory('material',r.material_dir);$('materialList').innerHTML='<option value="">Material auswählen …</option>'+r.materials.map(m=>`<option value="${esc(m.file)}">${esc(m.name)}</option>`).join('');$('materialList').value=state.materialFile||'';refreshQuickMaterialLists();}
function materialTargets(){
 const targets=['ambient',...state.model.layers.map((m,i)=>`layers.${i}`),'substrate'];
 $('materialTarget').innerHTML=targets.map(path=>`<option value="${path}">${esc(mediumLabel(path))}</option>`).join('');
 $('materialTarget').value=state.model.layers.length?'layers.0':'substrate';
}
function setMaterial(m,file=null,origin=''){state.material=clone(m);state.materialFile=file;state.materialOrigin=origin;$('materialName').value=m.name;for(const [id,key]of [['materialN','n'],['materialK','k'],['materialWavelength','wavelength_nm'],['materialUncertaintyN','uncertainty_n'],['materialUncertaintyK','uncertainty_k']])numericInput(id,m[key]);$('materialNotes').value=m.notes||'';$('materialList').value=file||'';$('materialMessage').textContent='Materialübernahme ändert das Schichtmodell; die Materialdatei wird dabei nicht gespeichert.';materialDocumentLoaded();}
async function materialsDialog(){materialTargets();await refreshMaterials();if(!state.material)setMaterial({schema_version:1,name:'Neues Material',n:1.5,k:0,wavelength_nm:state.model.wavelength_nm,notes:'',uncertainty_n:null,uncertainty_k:null});renderFileState('material');$('materialDialog').showModal();}

function numericText(value,kind='n'){
 if(value==null||!Number.isFinite(value))return '—';const places=['d','wavelength'].includes(kind)?1:kind==='int'?0:3,a=Math.abs(value);
 if(a>0&&a<10**(-places)){if(a<1e-6){const [m,e]=value.toExponential(2).split('e');return m.replace('.',',')+'e'+Number(e);}return fixedNumber(value,Math.min(12,Math.max(places,2-Math.floor(Math.log10(a)))));}
 return fixedNumber(value,places);
}
function decorateNumbers(root=document){
 for(const input of root.querySelectorAll('input[data-num]')){if(input.parentElement.classList.contains('number-field'))continue;const wrapper=document.createElement('span');wrapper.className='number-field';input.before(wrapper);wrapper.append(input);const buttons=document.createElement('span');buttons.className='number-buttons';for(const [step,text,label]of [[1,'▴','erhöhen'],[-1,'▾','verringern']]){const b=document.createElement('button');b.type='button';b.textContent=text;b.dataset.spin=step;b.setAttribute('aria-label',(input.getAttribute('aria-label')||input.id||'Wert')+' '+label);b.title=label;b.addEventListener('pointerdown',e=>e.preventDefault());buttons.append(b);}wrapper.append(buttons);}
}
function spinNumber(input,direction){
 const current=parseNumber(input.value,true)??0;if(!Number.isFinite(current))return toast('Bitte eine gültige Zahl eingeben.','warning');
 const kind=input.dataset.num;let value=Number((current+direction*numericStep(kind,current)).toPrecision(14));
 let min=kind==='n'?1e-12:0,max=kind==='n'||kind==='k'?100:kind==='d'?1e8:Infinity;
 if(input.id==='pageSize')min=1;if(input.id==='manualAngle'){min=.001;max=89.999;}if(input.id==='manualPsi')max=90;
 if(input.id==='angleTolerance'||input.dataset.prop==='positive_min')min=1e-12;
 if(['wavelength','materialWavelength'].includes(input.id))min=1e-12;
 if(input.id.startsWith('sigma')||input.id.includes('Uncertainty'))min=0;
 if(input.dataset.param!=null&&input.dataset.prop==='lower'&&state.parameters[Number(input.dataset.param)].scale==='log'&&kind!=='k')min=1e-12;
 value=Math.max(min,Math.min(max,value));input.value=numericText(value,kind);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
}
function bindNumberButtons(){decorateNumbers();document.addEventListener('click',e=>{const b=e.target.closest('[data-spin]');if(b&&!b.disabled){e.preventDefault();spinNumber(b.closest('.number-field').querySelector('input'),Number(b.dataset.spin));}});}
let hoverWheelZone=null,localWheelZone=null,wheelHoverSince=0,lastPageWheel=-Infinity,wheelTimer=null,wheelX=-1,wheelY=-1;
function wheelZone(target){if(!(target instanceof Element))return null;const explicit=target.closest('.plot,.scroll,textarea,select,.dataset-context details,.stat-dataset details,.group-list');if(explicit)return explicit;for(let n=target;n&&n!==document.body&&n!==document.documentElement;n=n.parentElement)if(n.scrollHeight>n.clientHeight+1&&/(auto|scroll)/.test(getComputedStyle(n).overflowY))return n;return null;}
function resetWheelZone(zone=null){clearTimeout(wheelTimer);if(localWheelZone)localWheelZone.classList.remove('wheel-local');localWheelZone=null;hoverWheelZone=zone;wheelHoverSince=performance.now();armWheelDwell();}
function armWheelDwell(){clearTimeout(wheelTimer);if(!hoverWheelZone||localWheelZone===hoverWheelZone)return;const now=performance.now(),delay=Math.max(0,500-(now-wheelHoverSince),500-(now-lastPageWheel));wheelTimer=setTimeout(()=>{if(!hoverWheelZone?.isConnected)return;const actual=wheelZone(document.elementFromPoint(wheelX,wheelY));if(actual!==hoverWheelZone){resetWheelZone(actual);return;}if(performance.now()-lastPageWheel<495){armWheelDwell();return;}localWheelZone=hoverWheelZone;localWheelZone.classList.add('wheel-local');},delay+5);}
function bindDwellWheel(){
 document.addEventListener('pointermove',e=>{const now=performance.now(),moved=Math.hypot(e.clientX-wheelX,e.clientY-wheelY)>4;wheelX=e.clientX;wheelY=e.clientY;const zone=wheelZone(e.target);if(zone!==hoverWheelZone)resetWheelZone(zone);else if(moved&&!localWheelZone){wheelHoverSince=now;armWheelDwell();}},{passive:true});
 document.addEventListener('pointerleave',()=>resetWheelZone());window.addEventListener('blur',()=>resetWheelZone());
 window.addEventListener('scroll',()=>{lastPageWheel=performance.now();resetWheelZone(wheelZone(document.elementFromPoint(wheelX,wheelY)));},{passive:true});
 document.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.stopImmediatePropagation();return;}if(e.shiftKey)return;wheelX=e.clientX;wheelY=e.clientY;const zone=wheelZone(e.target);if(!zone)return;if(zone!==hoverWheelZone)resetWheelZone(zone);const now=performance.now();if(e.altKey||localWheelZone===zone||now-wheelHoverSince>=500&&now-lastPageWheel>=500){localWheelZone=zone;zone.classList.add('wheel-local');return;}e.preventDefault();e.stopImmediatePropagation();lastPageWheel=now;wheelHoverSince=now;armWheelDwell();const factor=e.deltaMode===1?18:e.deltaMode===2?innerHeight*.85:1,dialog=zone.closest('dialog[open]');if(dialog)dialog.scrollBy({top:e.deltaY*factor,behavior:'auto'});else window.scrollBy({top:e.deltaY*factor,behavior:'auto'});},{capture:true,passive:false});
}
function notificationKind(text){const t=String(text).toLowerCase();return /fehlgeschlagen|fehler|nicht definiert|nicht vorhanden/.test(t)?'critical':/bitte|ungültig|übersprungen|muss |müssen|nicht erreichbar|keine mess/.test(t)?'warning':/gespeichert|geladen|übernommen|abgeschlossen|berechnet|gewechselt/.test(t)?'success':'info';}
function renderNotices(){
 renderFitCautions();updateViewportControls();
 if(!state.result){$('notices').hidden=true;return;}$('notices').hidden=false;
 const notices=state.result.notices||[{kind:'success',title:'Fit abgeschlossen',text:'Lösungen berechnet.'},...(state.result.warnings||[]).map(text=>({kind:'warning',title:'Auswertung',text}))];
 const scoped=notices.map(n=>state.resultStale&&n.title==='Fit abgeschlossen'?{...n,kind:'info',title:'Früherer Fit abgeschlossen',text:'Diese Berechnung gehört zum oben genannten früheren Eingabestand. Für die aktuellen Eingaben wurde noch kein neuer Fit abgeschlossen.'}:n);const trial=activeTrial();const items=[...scoped,...(trial?.notices||[])],groups=[['critical','Prüfung erforderlich'],['warning','Einschränkungen'],['info','Informationen'],['success','Erledigt']];
 $('noticeCounts').innerHTML=groups.filter(([kind])=>items.some(n=>n.kind===kind)).map(([kind,label])=>`<span class="notice-count" data-kind="${kind}">${esc(label)}: ${int(items.filter(n=>n.kind===kind).length)}</span>`).join('');
 $('noticeCards').innerHTML=groups.filter(([kind])=>items.some(n=>n.kind===kind)).map(([kind,label])=>`<section class="notice-card" data-kind="${kind}"><h3>${esc(label)}</h3><ul>${items.filter(n=>n.kind===kind).map(n=>`<li><strong>${esc(n.title)}</strong><span>${esc(prettyMessage(n.text))}</span></li>`).join('')}</ul></section>`).join('');
 const critical=items.filter(n=>n.kind==='critical');$('criticalNotice').hidden=!critical.length;$('criticalNotice').textContent=(state.resultStale&&critical.length?'Zum früheren Fit: ':'')+critical.map(n=>n.text).join(' ');
 if(state.noticeJob!==state.resultJob){$('noticesDetails').open=critical.length>0;state.noticeJob=state.resultJob;}
}
function activeTrial(){return state.trials.find(t=>t.id===state.activeTrial)||null;}
function surfaceAxis(col){const r=state.result,grid=displaySurface().axes[col],axis=axisSpec([...grid,...state.trials.map(t=>t.values[col])],r.parameters[col].label,col?state.view.logY:state.view.logX,r.surface.zero_floors[col]);axis.values=grid.map(axis.map);return axis;}
function renderTrialEditor(reset=false){
 const r=state.result;if(!r)return;if(!reset&&$('trialEditor').dataset.job===state.resultJob)return;
 state.trialDraft=[...r.solutions[0].values];$('trialEditor').dataset.job=state.resultJob;
 $('trialEditor').innerHTML=`<form id="trialForm"><div class="trial-heading"><h3>Eigene Probelösung</h3><button type="button" id="trialFromSelection" title="Werte des gezeigten Vergleichs übernehmen">Werte der Auswahl</button></div><div class="trial-fields">${r.parameters.map((p,i)=>`<label>${esc(parameterSymbol(p))}${p.path.endsWith('thickness_nm')?' (nm)':''}<input data-trial-param="${i}" data-num="${p.path.endsWith('thickness_nm')?'d':p.path.split('.').at(-1)}" inputmode="decimal" value="${quantityValue(state.trialDraft[i],p)}" aria-label="Probelösung ${esc(p.label)}"></label>`).join('')}<label>Name, optional<input id="trialName" maxlength="120" placeholder="z. B. Literaturwert"></label><button type="submit" id="addTrial">Ausprobieren</button></div><p>Direkte Modellrechnung zum angezeigten Fit, ohne Optimierung. Physikalisch gültige Werte außerhalb der Suchgrenzen sind möglich.</p></form>`;
 decorateNumbers($('trialEditor'));
}
function renderTrialTable(){
 const r=state.result;if(!r)return;$('trialTable').innerHTML=state.trials.length?`<h3>Probelösungen · nicht optimiert</h3><table><thead><tr><th>Name</th>${r.parameters.map(p=>`<th>${esc(quantityLabel(p))}</th>`).join('')}<th>RMS (°)</th><th></th></tr></thead><tbody>${state.trials.map(t=>`<tr class="trial-row ${state.activeTrial===t.id?'active':''}" data-trial="${t.id}" style="background:${rmsColor(t.rmse_deg,.13)}"><td><b>T${t.id}</b>${t.name?' · '+esc(t.name):''}${t.outside_search?'<small class="trial-outside">Außerhalb des Suchbereichs</small>':''}</td>${t.values.map((v,i)=>`<td>${quantityValue(v,r.parameters[i])}</td>`).join('')}<td>${rmsText(t.rmse_deg)}</td><td><button data-remove-trial="${t.id}" title="Probelösung entfernen" aria-label="Probelösung T${t.id} entfernen">×</button></td></tr>`).join('')}</tbody></table>`:'';
}
async function addTrial(){
 if(!state.result||state.busy)return;const values=state.trialDraft;if(values.length!==state.result.parameters.length||!values.every(Number.isFinite))return toast('Für jeden Parameter einen gültigen Zahlenwert eingeben.','warning');
 $('addTrial').disabled=true;try{const t=await api(`/api/jobs/${state.resultJob}/trial`,{method:'POST',body:{values,name:$('trialName').value}});t.id=++state.trialSequence;state.trials.push(t);selectTrial(t.id);toast(`Probelösung T${t.id} berechnet.`,'success');}catch(e){toast(e.message,'critical');}finally{if($('addTrial'))$('addTrial').disabled=false;}
}
function selectTrial(id){const t=state.trials.find(t=>t.id===id);if(!t)return;++comparisonTicket;state.activeTrial=id;state.comparison=t.comparison;solutionTable();renderTrialTable();errorPlot();comparisonPlot();parameterUncertainty();identifiability();solutionRegions();renderNotices();datasetContext();}
function trialTraces(ax,ay,surface=false,profile=false){
 if(!state.trials.length)return [];const r=state.result,col=profile?r.identifiability.profile.fixed_index:0;
 return [{type:surface?'scatter3d':'scatter',x:state.trials.map(t=>ax.map(t.values[col])),y:state.trials.map(t=>profile?Math.max(t.mean_fit.rmse_deg??1e-9,1e-9):ay?ay.map(t.values[1]):state.view.logY?Math.max(t.rmse_deg,1e-9):t.rmse_deg),...(surface?{z:state.trials.map(t=>Math.max(t.rmse_deg,1e-9))}:{}),mode:surface?'markers+text':'markers',text:state.trials.map(t=>'T'+t.id),textposition:'top center',marker:{symbol:'diamond',size:state.trials.map(t=>surface?(state.activeTrial===t.id?7:5):(state.activeTrial===t.id?12:9)),color:'#295b9b',line:{color:'white',width:1.5}},customdata:state.trials.map(t=>[t.id,parameterHover(t.values)+'<br>Winkel-RMS '+angleValue(t.rmse_deg)+'°<br>Probelösung · nicht optimiert']),meta:{kind:'trial'},hovertemplate:'%{customdata[1]}<extra>%{text}</extra>',...(!surface?{zorder:10}:{})}];
}
function numericStep(kind,value){const base=['d','wavelength'].includes(kind)?.1:kind==='int'?1:.001,a=Math.abs(value);return a>0&&a<base?10**(Math.floor(Math.log10(a))-2):base;}
function bind(){
 renderRmsLegend();bindNumberButtons();bindDwellWheel();

 $('trialEditor').addEventListener('input',e=>{if(e.target.dataset.trialParam!=null)state.trialDraft[Number(e.target.dataset.trialParam)]=parseNumber(e.target.value);});
 $('trialEditor').addEventListener('change',e=>{if(e.target.dataset.trialParam!=null){const i=Number(e.target.dataset.trialParam),v=parseNumber(e.target.value);state.trialDraft[i]=v;if(Number.isFinite(v))e.target.value=quantityValue(v,state.result.parameters[i]);}});
 $('trialEditor').addEventListener('submit',e=>{e.preventDefault();addTrial();});
 $('trialEditor').addEventListener('click',e=>{if(e.target.closest('#trialFromSelection')){const values=activeTrial()?.values||selectedMember().values;state.trialDraft=[...values];for(const input of $('trialEditor').querySelectorAll('[data-trial-param]'))input.value=quantityValue(values[Number(input.dataset.trialParam)],state.result.parameters[Number(input.dataset.trialParam)]);}});
 $('trialTable').onclick=e=>{const remove=e.target.closest('[data-remove-trial]');if(remove){const id=Number(remove.dataset.removeTrial);state.trials=state.trials.filter(t=>t.id!==id);if(state.activeTrial===id)selectSolution(0,state.result.solutions[0].representative_alias);else{renderTrialTable();errorPlot();if(state.result.identifiability.profile)profilePlot();}return;}const row=e.target.closest('[data-trial]');if(row)selectTrial(Number(row.dataset.trial));};
 $('analysisDetails').addEventListener('toggle',()=>{if($('analysisDetails').open&&$('profilePlot').data)requestAnimationFrame(()=>Plotly.Plots.resize('profilePlot'));});
 $('showRegions').onchange=()=>{solutionRegions();errorPlot();if(state.result?.identifiability?.profile)profilePlot();};$('regionConfidence').onchange=()=>{solutionRegions();errorPlot();};
 $('showValley').onchange=()=>errorPlot();
 document.addEventListener('keydown',e=>{const t=e.target;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!t.matches('input,textarea')){e.preventDefault();e.shiftKey?redo():undo();}});
 $('undo').onclick=undo;$('redo').onclick=redo;
 $('layerEditor').addEventListener('change',e=>{const t=e.target;if(t.dataset.prop){changeFitBound(t);return;}if(t.dataset.fitPath){setFitSelection(t.dataset.fitPath,t.value);return;}if(!t.dataset.path)return;const value=t.dataset.field==='name'?t.value:parseNumber(t.value);if(typeof value==='number'&&!Number.isFinite(value))return toast('Bitte eine gültige Zahl eingeben.');mutate(()=>setPath(state.model,t.dataset.path,value));if(t.dataset.field==='name'){renderModel();}else{t.value=quantityValue(value,t.dataset.path);t.title=t.value;}});
 $('layerEditor').addEventListener('click',e=>{const insert=e.target.closest('[data-insert-layer]');if(insert){insertLayerAt(Number(insert.dataset.insertLayer));return;}const b=e.target.closest('[data-layer]');if(!b)return;const i=Number(b.dataset.index),action=b.dataset.layer;mutate(()=>{const ls=state.model.layers;if(action==='delete'){ls.splice(i,1);remapLayerParameters(index=>index===i?null:index>i?index-1:index);}else{const j=i+(action==='up'?-1:1);[ls[i],ls[j]]=[ls[j],ls[i]];remapLayerParameters(index=>index===i?j:index===j?i:index);}});renderModel();});
 for(const [id,key]of [['modelName','name'],['wavelength','wavelength_nm'],['convention','delta_convention'],['modelNotes','notes']])$(id).onchange=()=>{const value=id==='wavelength'?parseNumber($(id).value):$(id).value;if(typeof value==='number'&&!Number.isFinite(value))return toast('Bitte eine gültige Zahl eingeben.');mutate(()=>state.model[key]=value);if(id==='wavelength')numericInput(id,value);};
 $('newModel').onclick=async()=>{try{const m=(await api('/api/info')).default_model;if(await confirmDocumentChange('model','ein neues Schichtmodell angelegt wird'))beginModelDocument(m);}catch(e){toast(e.message,'critical');}};
 $('modelList').onchange=()=>chooseLibraryModel($('modelList').value);
 $('saveModel').onclick=()=>saveDocument('model');
 $('exportModel').onclick=()=>download('ElliFit_Modell.json',JSON.stringify(state.model,null,2));$('openModel').onclick=()=>$('modelInput').click();$('modelInput').onchange=async e=>{try{const file=e.target.files[0];if(file){const m=await api('/api/validate-model',{method:'POST',body:JSON.parse(await file.text())});if(await confirmDocumentChange('model','die JSON-Datei geöffnet wird'))beginModelDocument(m,null,file.name);}}catch(err){toast(err.message,'critical');}e.target.value='';};
 $('changeFolder').onclick=async()=>{try{await api('/api/model-folder',{method:'POST',body:{path:$('modelFolder').value}});try{localStorage.setItem('ellifit-model-folder',$('modelFolder').value);}catch(_){}state.modelFile=null;state.modelOrigin='';await refreshModels();renderFileState('model');toast('Modellordner gewechselt.');}catch(e){toast(e.message,'critical');}};
 for(const [id,key]of [['quality','quality'],['metric','metric'],['duplicates','duplicate_policy'],['uncertaintyMode','uncertainty_mode'],['bootstrap','bootstrap_samples'],['angleTolerance','angle_tolerance']])$(id).onchange=()=>{const value=id==='angleTolerance'?parseNumber($(id).value):id==='bootstrap'?Number($(id).value):$(id).value;if(typeof value==='number'&&!Number.isFinite(value))return toast('Bitte eine gültige Zahl eingeben.');mutate(()=>state.settings[key]=value);renderSettings();state.page=0;dataTable();scheduleStatistics();};
 for(const [id,key]of [['sigmaAngle','angle_deg'],['sigmaLambda','wavelength_nm']])$(id).onchange=()=>{const value=parseNumber($(id).value,true);if(value!==null&&(!Number.isFinite(value)||value<0))return toast('Kalibrierunsicherheit muss leer oder nicht negativ sein.');mutate(()=>state.settings.calibration[key]=value);numericInput(id,value);};
 $('runFit').onclick=run;$('cancelFit').onclick=async()=>{if(!state.busy||!state.job||state.fitPhase!=='search')return;$('cancelFit').disabled=true;try{await api(`/api/jobs/${state.job}/cancel`,{method:'POST'});status('Abbruch angefordert …');}catch(e){if(state.busy&&state.fitPhase==='search')$('cancelFit').disabled=false;toast(e.message,'critical');}};
 for(const [id,key]of [['plotLogX','logX'],['plotLogY','logY']])$(id).onchange=()=>{state.view[key]=$(id).checked;errorPlot();if(state.result?.identifiability?.profile)profilePlot();};$('comparisonLogX').onchange=()=>{state.view.comparisonLog=$('comparisonLogX').checked;comparisonPlot();};$('surfaceView').onchange=()=>{refreshLines();errorPlot();};
 $('resultTable').onclick=e=>{
  if(e.target.closest('summary'))return;
  const jump=e.target.closest('[data-jump-family]');
  if(jump){jumpToFamilyMember(Number(jump.dataset.jumpFamily));return;}
  const row=e.target.closest('[data-family]');
  if(row)selectSolution(Number(row.dataset.family),row.dataset.alias==null?null:Number(row.dataset.alias));
 };
 $('applySolution').onclick=applyFittedParameters;
 bindMeasurementImport();$('exampleReference').onclick=()=>reference().catch(e=>toast(e.message,'critical'));
 $('addMeasurement').onclick=()=>{const angle=parseNumber($('manualAngle').value),delta=parseNumber($('manualDelta').value),psi=parseNumber($('manualPsi').value);if(!Number.isFinite(angle+delta+psi)||angle<=0||angle>=90||psi<0||psi>90)return toast('Erforderlich: 0 < φ < 90°, 0 ≤ Ψ ≤ 90°, Δ endlich.');setRows([{id:crypto.randomUUID(),angle,delta:(delta%360+360)%360,psi,source:'Manuell',line:0,comment:''}],'Manuell hinzugefügt',true);};
 for(const id of ['filter','angleFilter','onlySelected'])$(id).addEventListener(id==='filter'?'input':'change',()=>{state.page=0;lastRow=null;dataTable();});$('groupBy').onchange=()=>{state.view.groupBy=$('groupBy').value;state.page=0;dataTable();};
 $('selectAll').onchange=()=>{state.selected=$('selectAll').checked?new Set(state.rows.map(r=>r.id)):new Set();dataTable();scheduleStatistics();stale();};$('selectNone').onclick=()=>{state.selected.clear();dataTable();scheduleStatistics();stale();};$('selectFiltered').onclick=()=>{for(const i of filtered())state.selected.add(state.rows[i].id);dataTable();scheduleStatistics();stale();};
 $('measurementRows').onclick=e=>{const edit=e.target.closest('[data-row-context]');if(edit){editContext(Number(edit.dataset.rowContext));return;}const toggle=e.target.closest('[data-group-toggle]');if(toggle){const key=toggle.dataset.groupToggle;state.collapsed.has(key)?state.collapsed.delete(key):state.collapsed.add(key);dataTable();return;}const group=e.target.closest('[data-group-select]');if(group){const g=state.groups.find(g=>g.key===group.dataset.groupSelect);if(g)for(const i of g.indices)group.checked?state.selected.add(state.rows[i].id):state.selected.delete(state.rows[i].id);dataTable();scheduleStatistics();stale();return;}const row=e.target.closest('tr[data-row]');if(!row)return;const i=Number(row.dataset.row),on=e.target.type==='checkbox'?e.target.checked:!state.selected.has(state.rows[i].id),idx=filtered();let indices=[i];if(e.shiftKey&&lastRow!=null){const a=idx.indexOf(lastRow),b=idx.indexOf(i);if(a>=0&&b>=0)indices=idx.slice(Math.min(a,b),Math.max(a,b)+1);}for(const j of indices)on?state.selected.add(state.rows[j].id):state.selected.delete(state.rows[j].id);lastRow=i;dataTable();scheduleStatistics();stale();};
 $('firstPage').onclick=()=>goListEdge(false);$('lastPage').onclick=()=>goListEdge(true);$('prevPage').onclick=()=>goDataPage(state.page-1);$('nextPage').onclick=()=>goDataPage(state.page+1);$('goPage').onclick=jumpToPage;$('pageJump').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();jumpToPage();}};$('goMeasurement').onclick=()=>jumpToMeasurement();$('rowJump').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();jumpToMeasurement();}};$('lastMeasurement').onclick=()=>{const last=state.table.indices.reduce((m,i)=>Math.max(m,i),-1);if(last>=0)jumpToMeasurement(last+1);};$('removeSelected').onclick=()=>{state.rows=state.rows.filter(r=>!state.selected.has(r.id));state.selected.clear();angleOptions();dataTable();scheduleStatistics();stale();};
 $('exportData').onclick=()=>download('ElliFit_Messdaten.csv',csv([['Winkel_Grad','Delta_Grad','Psi_Grad','Kommentar','Quelle','Originalzeile','Messart','Messort','Azimut_Grad','Zeit_s'],...state.rows.map(r=>[r.angle,r.delta,r.psi,r.comment,r.source,r.line,r.measurement_kind||'repeat',r.site||'',r.azimuth_deg,r.time_s])]),'text/csv;charset=utf-8');$('exportResults').onchange=e=>{exportResult(e.target.value);e.target.value='';};
 $('saveSession').onclick=()=>download('ElliFit_Sitzung.json',JSON.stringify({type:'ellifit-session',version:1,model:state.model,measurements:state.rows,selected:[...state.selected],parameters:state.parameters,settings:settings(),view:state.view},null,2));$('openSession').onclick=()=>$('sessionInput').click();$('sessionInput').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;const s=await api('/api/validate-session',{method:'POST',body:JSON.parse(await file.text())});if(!await confirmDocumentChange('model','die Sitzung geöffnet wird')){e.target.value='';return;}state.parameters=s.parameters.map(p=>({...defaultBounds(p.path),...p}));state.settings=migratedSettings(s.settings);state.view={...state.view,...s.view};beginModelDocument(s.model,null,'Sitzung: '+file.name);changeArea('prepare');restoreTableView();delete state.view.localScroll;resetWheelZone();$('plotLogX').checked=state.view.logX;$('plotLogY').checked=state.view.logY;renderModel();renderSettings();setRows(s.measurements,'Geöffnete Sitzung: '+file.name);const ids=new Set(state.rows.map(r=>r.id));state.selected=new Set((s.selected||[]).filter(id=>ids.has(id)));dataTable();scheduleStatistics();stale();toast('Sitzung geladen. Ergebnisse bitte neu berechnen.','success');}catch(err){toast(err.message,'critical');}e.target.value='';};
 $('materialsButton').onclick=()=>materialsDialog().catch(e=>toast(e.message,'critical'));$('closeMaterials').onclick=()=>$('materialDialog').close();$('newMaterial').onclick=async()=>{if(await confirmDocumentChange('material','ein neues Material angelegt wird'))setMaterial({schema_version:1,name:'Neues Material',n:1.5,k:0,wavelength_nm:state.model.wavelength_nm,notes:'',uncertainty_n:null,uncertainty_k:null});};
 $('materialList').onchange=()=>chooseLibraryMaterial($('materialList').value);
 $('materialFromLayer').onclick=async()=>{if(!await confirmDocumentChange('material','ein Material aus dem Medium übernommen wird'))return;const m=getPath(state.model,$('materialTarget').value);setMaterial({schema_version:1,name:m.name,n:m.n,k:m.k,uncertainty_n:m.uncertainty_n??null,uncertainty_k:m.uncertainty_k??null,wavelength_nm:state.model.wavelength_nm,notes:''});};
 for(const [id,key]of [['materialName','name'],['materialNotes','notes'],['materialN','n'],['materialK','k'],['materialWavelength','wavelength_nm'],['materialUncertaintyN','uncertainty_n'],['materialUncertaintyK','uncertainty_k']])$(id).onchange=()=>{if(!state.material)return;const numeric=!['name','notes'].includes(key),optional=['wavelength_nm','uncertainty_n','uncertainty_k'].includes(key),v=numeric?parseNumber($(id).value,optional):$(id).value;if(numeric&&v!==null&&!Number.isFinite(v))return toast('Bitte eine gültige Zahl eingeben.');state.material[key]=v;if(numeric)numericInput(id,v);};
 $('saveMaterial').onclick=()=>saveDocument('material');
 $('applyMaterial').onclick=async()=>{try{const m=await api('/api/validate-material',{method:'POST',body:state.material});if(m.wavelength_nm!=null&&Math.abs(m.wavelength_nm-state.model.wavelength_nm)>.01&&!confirm(`Materialwerte gelten bei ${fmt(m.wavelength_nm)} nm, Modell bei ${fmt(state.model.wavelength_nm)} nm. Trotzdem übernehmen?`))return;const path=$('materialTarget').value;if(path==='ambient'&&m.k!==0)return toast('Das Einfallsmedium muss transparent sein (k = 0).');mutate(()=>{const target=getPath(state.model,path);for(const key of ['n','k','uncertainty_n','uncertainty_k'])target[key]=m[key]??null;if($('materialUseName').checked)target.name=m.name;});renderModel();$('materialDialog').close();toast('Material übernommen. Die Schichtdicke bleibt erhalten.');}catch(e){toast(e.message,'critical');}};
 $('exportMaterial').onclick=()=>download('ElliFit_Material.json',JSON.stringify(state.material,null,2));$('importMaterial').onclick=()=>$('materialInput').click();$('materialInput').onchange=async e=>{try{const f=e.target.files[0];if(f){const m=await api('/api/validate-material',{method:'POST',body:JSON.parse(await f.text())});if(await confirmDocumentChange('material','die Material-JSON-Datei geöffnet wird'))setMaterial(m,null,f.name);}}catch(err){toast(err.message,'critical');}e.target.value='';};$('changeMaterialFolder').onclick=async()=>{try{await api('/api/material-folder',{method:'POST',body:{path:$('materialFolder').value}});try{localStorage.setItem('ellifit-material-folder',$('materialFolder').value);}catch(_){}state.materialFile=null;state.materialOrigin='';await refreshMaterials();renderFileState('material');$('materialMessage').textContent='Materialordner gewechselt.';}catch(e){toast(e.message,'critical');}};
 $('help').onclick=()=>$('helpDialog').showModal();window.addEventListener('beforeunload',e=>{if(state.busy){e.preventDefault();e.returnValue='';}});
 bindDocuments();bindWorkspace();bindInteractions();bindObjective();bindMeasurements();bindWorkbench();bindResultClipboard();bindLocalFits();
}
async function init(){try{const info=await api('/api/info');if(info.version!==UI_VERSION)throw new Error(`Oberfläche ${UI_VERSION} und Rechenkern ${info.version} passen nicht zusammen. ElliFit vollständig neu starten und die Seite mit Strg+F5 neu laden.`);state.model=info.default_model;bind();for(const [key,url]of [['ellifit-model-folder','/api/model-folder'],['ellifit-material-folder','/api/material-folder']]){let path;try{path=localStorage.getItem(key);}catch(_){}if(path){try{await api(url,{method:'POST',body:{path}});}catch(_){toast('Ein gespeicherter Bibliotheksordner ist nicht erreichbar; Standardordner wird verwendet.');}}}await refreshModels();await refreshMaterials();renderModel();renderSettings();beginModelDocument(info.default_model);setRows([],'');await refreshRecipes();changeArea('prepare',false);state.history=[];state.future=[];historyButtons();}catch(e){$('runFit').disabled=true;status('Start fehlgeschlagen: '+e.message,0,true);}}
init();
