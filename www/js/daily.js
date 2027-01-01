const DailyBatch={active:false,area:'',code:'',machine:'',reports:[],editIndex:-1};
const dailyBatchKey=()=>KEYS.dailyBatch;
function loadDailyBatch(){try{const v=JSON.parse(store.get(dailyBatchKey(),'[]'));return Array.isArray(v)?v:[]}catch(e){return[]}}
function saveDailyBatch(){return store.set(dailyBatchKey(),JSON.stringify(DailyBatch.reports))}
/* ===== Máquina del recorrido que se quedó a medias =====
   Se guarda en su propia clave mientras se captura y se borra al agregarla al recorrido. `abierto` la distingue
   de los borradores que dejaban las versiones anteriores, que ya estaban en el reporte. */
function dailyOpenDrafts(){
  const l=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.indexOf(KEYS.dailyDraftPrefix)===0){try{const s=JSON.parse(store.get(k,'null'));if(s&&s.abierto)l.push({key:k,s})}catch(e){}}}}catch(e){}
  return l.sort((a,b)=>(b.s.updated||0)-(a.s.updated||0));
}
/* Para saber si cambió algo desde que se abrió. */
const contenidoDiario=()=>{const s=getFormState();return JSON.stringify([s.fields,s.choices,s.ext])};
function renderDailyDrafts(){
  const box=$('dailyDrafts'),l=dailyOpenDrafts();box.hidden=!l.length;if(!l.length){box.innerHTML='';return}
  box.innerHTML='<h3>Sin terminar</h3>'+l.map(({key,s})=>'<div class="rec"><div><b>'+esc(s.machine||s.area)+'</b><span>'+esc(s.area)+' · '+esc(fmtD(s.fields&&s.fields.d))+' '+esc(s.fields&&s.fields.t||'')+'</span></div><div style="display:flex;gap:8px"><button class="link" type="button" onclick="resumeDailyDraft(&quot;'+esc(key)+'&quot;)">Continuar</button><button class="link" type="button" onclick="discardDailyDraft(&quot;'+esc(key)+'&quot;)">Descartar</button></div></div>').join('');
}
function resumeDailyDraft(key){
  const x=dailyOpenDrafts().find(d=>d.key===key);if(!x){renderDailyDrafts();return}
  DailyBatch.area=x.s.area;DailyBatch.code=x.s.code;selectDailyMachine(x.s.machine,x.s.code,true);
}
function discardDailyDraft(key){
  const x=dailyOpenDrafts().find(d=>d.key===key);
  if(x&&!confirm('¿Descartar lo capturado de '+(x.s.machine||x.s.area)+'? No se puede deshacer.'))return;
  store.del(key);renderDailyDrafts();
}
/* Lo que quedó de otro día no se mezcla ni se tira sin preguntar. Devuelve false si se arrepiente. */
function dailyDraftDecided(){
  const x=dailyOpenDrafts().find(d=>d.key===draftStorageKey()),f=x&&x.s.fields||{};
  if(!x||f.d===fechaLocal())return true;
  const quien=x.s.machine||x.s.area,cuando=fmtD(f.d);
  if(confirm('Hay un chequeo de '+quien+' sin terminar del '+cuando+'. ¿Continuarlo?'))return true;
  if(!confirm('¿Empezar uno nuevo de '+quien+'? Lo capturado el '+cuando+' se borra.'))return false;
  store.del(x.key);return true;
}
/* Se llama al abrir la captura de una máquina. Devuelve true si cargó lo que estaba a medias. */
function loadDailyOpenDraft(){
  const x=dailyOpenDrafts().find(d=>d.key===draftStorageKey());
  if(!x||(DailyBatch.editIndex>=0&&!x.s.editando))return false;
  if(x.s.editando&&DailyBatch.editIndex<0)DailyBatch.reports.forEach((r,i)=>{if(r.code===Runtime.code&&r.machine===Runtime.machine)DailyBatch.editIndex=i});
  setFormState(x.s);if(!$('d').value)setNow();
  toast('Sigue donde se quedó: '+(x.s.machine||x.s.area)+'.');return true;
}
function startWorkflow(kind){
  resetRuntime(kind==='daily'?'daily':'preventive');Runtime.workflow=kind;
  if(kind==='daily')beginDailyBatch();else go('preventiveArea');
}
function choosePreventiveArea(area,code){
  resetRuntime('preventive',{area,code});
  const data=MACHINE_DB[code];if(!data){toast('No se encontró el área en el catálogo.');return}
  $('preventiveMachineSubtitle').textContent=area+' · '+data.machines.length+' máquinas';
  $('preventiveMachineChoices').innerHTML=data.machines.map(name=>'<button class="area" onclick="choosePreventiveMachine(&quot;'+esc(name)+'&quot;,&quot;'+esc(code)+'&quot;)"><b>'+esc(name)+'</b></button>').join('');
  go('preventiveMachine');
}
function choosePreventiveMachine(machine,code){
  /* Un borrador que corrige un folio no es un preventivo nuevo: que se sepa antes de escribir encima. */
  let b=null;try{b=JSON.parse(store.get(KEYS.draft(false,code,machine),'null'))}catch(e){}
  const e=b&&Preventivos.ver(b.captura);
  if(e&&e.revision&&!confirm('Hay una corrección de '+e.folio+' sin terminar.\n\n¿Continuarla? Para empezar un preventivo nuevo de '+machine+', termínela o elimínela en «Preventivos en curso».'))return;
  resetRuntime('preventive',{area:MACHINE_DB[code].area,code,machine});
  startCheck('preventive');
}
function prepararRecorrido(){DailyBatch.active=true;DailyBatch.reports=loadDailyBatch();DailyBatch.editIndex=-1}
/* Al abrir: la app se cerró con el recorrido ya entregado y el lote sin vaciar. Sin esto saldría otra vez, con otro folio. */
async function cerrarRecorridoEntregado(){if(await Envios.loteEntregado(loadDailyBatch()))store.del(dailyBatchKey())}
function beginDailyBatch(){
  prepararRecorrido();
  renderDailyBatch();go('dailyArea');
}
function chooseDailyArea(area,code){
  const dbCode=code==='E1AREA'?'E1':code==='E2AREA'?'E2':code;
  DailyBatch.area=area;DailyBatch.code=code;
  const data=MACHINE_DB[dbCode];const list=(data?data.machines:[]).map(name=>({name,code:dbCode})),done=new Set(DailyBatch.reports.map(r=>r.code+'|'+r.machine));
  $('dailyMachineSubtitle').textContent=area+' · '+list.length+' máquinas';
  $('customMachine').value='';
  $('dailyMachineChoices').innerHTML=list.map(m=>'<button class="area" onclick="selectDailyMachine(&quot;'+esc(m.name)+'&quot;,&quot;'+esc(m.code)+'&quot;)"><b>'+esc(m.name)+(done.has(m.code+'|'+m.name)?' ✓':'')+'</b></button>').join('');
  go('dailyMachine');
}
function startDailyArea(area,code){beginDailyBatch();chooseDailyArea(area,code)}
function chooseCustomDailyMachine(){
  const name=$('customMachine').value.trim();
  if(!name){toast('Escribe el nombre de la máquina.');$('customMachine').focus();return}
  const code=DailyBatch.code==='E1AREA'?'E1':DailyBatch.code==='E2AREA'?'E2':DailyBatch.code;
  selectDailyMachine(name,code);
}
function selectDailyMachine(machine,code,retomar=false){
  if(MACHINE_DB[code]&&MACHINE_DB[code].area!==DailyBatch.area)DailyBatch.area=MACHINE_DB[code].area;
  resetRuntime('daily',{area:DailyBatch.area,code,machine,batchMode:true});DailyBatch.machine=machine;
  if(!retomar&&!dailyDraftDecided())return;
  startCheck('daily');
}
function renderDailyBatch(){
  const reports=DailyBatch.reports;
  $('dailyBatchCount').textContent=reports.length+' '+(reports.length===1?'informe recopilado':'informes recopilados');
  $('dailyBatchEmpty').hidden=reports.length>0;
  $('dailyBatchList').innerHTML=reports.map((r,i)=>'<div class="rec"><div><b>'+esc(r.machine||r.area)+'</b><span>'+esc(r.area)+' · '+esc(r.date)+' '+esc(r.time)+'</span></div><div style="display:flex;gap:8px"><button class="link" onclick="editDailyReport('+i+')">Editar</button><button class="link" onclick="removeDailyReport('+i+')" aria-label="Eliminar informe de '+esc(r.machine||r.area)+'">Eliminar</button></div></div>').join('');
  $('finishBatchBtn').disabled=reports.length===0;
}
function editDailyReport(i){
  const report=DailyBatch.reports[i];if(!report)return;
  resetRuntime('daily',{area:report.area,code:report.code,machine:report.machine,batchMode:true});
  DailyBatch.area=report.area;DailyBatch.code=report.code==='E1'||report.code==='E2'?'EXT':report.code;DailyBatch.machine=report.machine;
  DailyBatch.editIndex=i;startCheck('daily');
  if(!Runtime.retomado)setFormState(normalizeDraft(report.draft));
  Runtime.inicial=contenidoDiario();
  toast('Edita el informe y vuelve a agregarlo al lote.');
}
function removeDailyReport(i){
  if(!confirm('¿Eliminar el informe de '+(DailyBatch.reports[i]?.machine||'esta máquina')+'?'))return;
  DailyBatch.reports.splice(i,1);
  /* La que se está editando cambia de lugar en la lista, o ya no está. */
  const mover=k=>k===i?-1:k>i?k-1:k;DailyBatch.editIndex=mover(DailyBatch.editIndex);if(Captura&&!Captura.viva)Captura.editIndex=mover(Captura.editIndex);
  saveDailyBatch();renderDailyBatch();toast('Informe eliminado.');
}
function leaveDailyBatch(){
  if(DailyBatch.reports.length){
    if(confirm('Has recopilado '+DailyBatch.reports.length+' informe(s). ¿Deseas generar ahora los archivos con el formato seleccionado?')){
      finishDailyBatch(true);return;
    }
    if(!confirm('Los informes quedarán guardados temporalmente en este dispositivo. ¿Deseas salir sin generar el Excel por ahora?'))return;
  }
  go('menu');
}
async function finishDailyBatch(skipConfirm=false){
  if(!DailyBatch.reports.length){toast('Agrega al menos una máquina.');return}
  const faltan=dailyOpenDrafts().map(x=>x.s.machine||x.s.area);
  if(faltan.length&&!confirm('Sin terminar: '+faltan.join(', ')+'.\n\nLo que capturó ahí no va en este reporte. ¿Generarlo de todos modos?')){go('dailyArea');return}
  const b=$('finishBatchBtn');b.disabled=true;b.textContent='Generando…';
  try{
    const folio=currentFolio(),areas=[...new Set(DailyBatch.reports.map(r=>cleanName(MACHINE_DB[r.code]?MACHINE_DB[r.code].board.zone:r.area)))].join('-');
    const baseName=['LOTE',areas,fechaLocal().replaceAll('-',''),folio].join('-');
    const ids=[...new Set(DailyBatch.reports.flatMap(maquinasDe))];
    const results=await generateExports(batchExcelRows(folio),baseName,selectedExport('batchExportChoice'),null,ids);
    showDone(results,'Reporte diario generado');
    addRecent({id:folio,folio,n:results.map(r=>r.name).join(', '),files:exportFiles(results),a:'Diario ('+DailyBatch.reports.length+' máquinas)',maquinaIds:ids,w:new Date().toLocaleDateString('es-MX'),k:'daily'});
    /* Antes de vaciar el lote: desde aquí ya está entregado, aunque la app se cierre. */
    try{await Envios.guardarRecorrido(DailyBatch.reports,folio)}catch(e){alert('El reporte salió, pero el recorrido no se guardó en la tablet: no se va a enviar a la nube.\n\nHaga un respaldo en Herramientas y libere espacio.')}
    DailyBatch.reports=[];DailyBatch.active=false;DailyBatch.editIndex=-1;if(Runtime.batchMode)Captura=null;saveDailyBatch();store.del(dailyBatchKey());Runtime.batchMode=false;
    history.replaceState({s:'done'},'');show('done');Envios.cambio();
  }catch(e){toast(e.message||'No se pudo generar el reporte.')}
  finally{b.disabled=false;b.textContent='Terminar y guardar';renderDailyBatch()}
}
