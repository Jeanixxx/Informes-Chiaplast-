/* Las dos cargas devuelven true si no hay registro de fotos, que no es lo mismo que uno vacío. */
async function loadPreventivePhotos(){try{const db=await openPartsPhotosDB(),key=preventivePhotoKey();const saved=await new Promise((resolve,reject)=>{const tx=db.transaction('photos','readonly'),req=tx.objectStore('photos').get(key);req.onsuccess=()=>resolve(req.result&&req.result.photos||null);req.onerror=()=>reject(req.error);tx.oncomplete=()=>db.close()}),f=saved||{};preventivePhotos={before:(f.before||[]).slice(0,5),after:(f.after||[]).slice(0,5)};renderPreventivePhotos();return !saved}catch(e){preventivePhotos={before:[],after:[]};renderPreventivePhotos();toast('No se pudieron cargar las fotos del preventivo.')}}
async function savePreventivePhotos(){const db=await openPartsPhotosDB(),key=preventivePhotoKey(),record={key,photos:{before:preventivePhotos.before.slice(0,5),after:preventivePhotos.after.slice(0,5)},updated:Date.now()};return new Promise((resolve,reject)=>{const tx=db.transaction('photos','readwrite');tx.objectStore('photos').put(record);tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>{db.close();reject(tx.error||new Error('No se pudo guardar la evidencia.'))};tx.onabort=()=>{db.close();reject(tx.error||new Error('Se canceló el guardado.'))}})}
function renderPreventivePhotos(){['before','after'].forEach(stage=>{const box=$(stage==='before'?'pmBeforePreview':'pmAfterPreview');if(!box)return;box.innerHTML=preventivePhotos[stage].map((src,i)=>'<figure><img src="'+esc(src)+'" alt="Foto '+(stage==='before'?'antes':'después')+' '+(i+1)+'"><button type="button" aria-label="Quitar fotografía" onclick="removePreventivePhoto(\''+stage+'\','+i+')">×</button></figure>').join('')})}
function capturePreventivePhoto(stage){if(preventivePhotos[stage].length>=5){toast('Máximo 5 fotos por etapa.');return}partsPhotoTarget=stage==='before'?'pmBefore':'pmAfter';if(Bridge.has('takePhoto')){Bridge.takePhoto('preventive-'+stage);return}$('pm'+(stage==='before'?'Before':'After')+'Input').click()}
function pickPreventivePhoto(stage){if(preventivePhotos[stage].length>=5){toast('Máximo 5 fotos por etapa.');return}partsPhotoTarget=stage==='before'?'pmBefore':'pmAfter';if(Bridge.has('pickPhoto')){Bridge.pickPhoto('preventive-'+stage);return}$('pm'+(stage==='before'?'Before':'After')+'Input').click()}
async function previewPreventivePhotos(input,stage){const files=Array.from(input.files||[]),antes=preventivePhotos[stage].length;input.value='';for(const file of files){if(preventivePhotos[stage].length>=5){toast('Máximo 5 fotos por etapa.');break}if(file.type.startsWith('image/')){try{preventivePhotos[stage].push(await resizeNoteImage(file))}catch(e){toast('No se pudo preparar una foto.')}}}renderPreventivePhotos();if(preventivePhotos[stage].length>antes)cambioFoto();try{await savePreventivePhotos()}catch(e){toast('No se pudo guardar la evidencia.')}}
async function removePreventivePhoto(stage,index){const src=preventivePhotos[stage][index];preventivePhotos[stage].splice(index,1);if(typeof src==='string'&&src.includes('/evidence/')&&Bridge.has('deleteEvidence'))Bridge.deleteEvidence(src);renderPreventivePhotos();cambioFoto();try{await savePreventivePhotos()}catch(e){toast('No se pudo actualizar la evidencia.')}}

/* Primero el archivo de la cámara: trae anotado cómo se sostuvo la tablet. La copia chica que manda Android no lo trae y
   la foto sale acostada; queda de respaldo por si el archivo no se puede leer. */
async function fotoDeAndroid(item){
  for(const src of [item.uri,item.dataUrl].filter(Boolean))try{
    const r=await fetch(src);if(r.ok)return await resizeNoteImage(await r.blob());
  }catch(e){}
  throw new Error('No se pudo leer la fotografía seleccionada.');
}

/* Recepción ÚNICA de cámara/selector nativo Android (MainActivity.returnEvidence).
   Recibe {uri, dataUrl, name, createdAt} y la reparte según partsPhotoTarget:
   - pmBefore/pmAfter/parts: se incrusta el JPEG (data URL) en IndexedDB y se borra el archivo nativo.
   - specialBefore/specialAfter y note: se conserva la URI del archivo privado, porque esos datos
     viven en localStorage (especiales) o se limpian con deleteNoteEvidence (notas).
   No definir otro window.onEvidenceCaptured: el último script cargado sobrescribe al anterior. */
window.onEvidenceCaptured=async function(raw){
  let item=null;
  const discard=()=>{if(item&&item.uri&&Bridge.has('deleteEvidence'))Bridge.deleteEvidence(item.uri)};
  try{
    item=typeof raw==='string'?JSON.parse(raw):raw;
    if(!item||(!item.uri&&!item.dataUrl))throw new Error('Android no devolvió la fotografía.');
    const target=partsPhotoTarget;

    if(target==='specialBefore'||target==='specialAfter'){
      const stage=target==='specialBefore'?'before':'after';
      if(!item.uri)throw new Error('Android no devolvió la ubicación de la fotografía.');
      if(specialPhotos[stage].length>=5){discard();toast('Máximo 5 fotos por etapa.');return}
      specialPhotos[stage].push(item.uri);specialRenderPhotos();specialSaveDraftOnly();
      toast('Evidencia del trabajo especial agregada.');return;
    }
    if(target==='note'){
      if(!item.uri)throw new Error('Android no devolvió la ubicación de la fotografía.');
      if(notePhotosDraft.length>=5){discard();toast('Se admiten hasta 5 fotografías por nota.');return}
      notePhotosDraft.push(item.uri);renderPhotoPreview();
      toast('Evidencia agregada a la nota.');return;
    }

    const isPm=target==='pmBefore'||target==='pmAfter',stage=target==='pmBefore'?'before':'after';
    if(!isPm&&target!=='parts'){discard();return}
    if(isPm&&preventivePhotos[stage].length>=5){discard();toast('Máximo 5 fotos por etapa.');return}
    if(!isPm&&partsPhotosDraft.length>=5){discard();toast('Se admiten hasta 5 fotografías de refacciones.');return}
    const photo=await fotoDeAndroid(item);
    if(isPm){
      preventivePhotos[stage].push(photo);renderPreventivePhotos();cambioFoto();await savePreventivePhotos();
      discard();toast('Fotografía agregada al preventivo.');
    }else{
      partsPhotosDraft.push(photo);renderPartsPhotos();cambioFoto();await savePartsPhotos();
      discard();toast('Fotografía de refacción agregada.');
    }
  }catch(e){toast(e&&e.message?e.message:'No se pudo agregar la fotografía.')}
};

/* Refacciones y fotografías: almacenamiento local independiente por máquina */
const partsStorageKey=()=>KEYS.parts(Runtime.code,Runtime.machine||Runtime.area);
let preventivePhotos={before:[],after:[]};
const preventivePhotoKey=()=>KEYS.pmEvidence(Runtime.code,Runtime.machine||Runtime.area);
const partsPhotosKey=()=>KEYS.partsPhotos(Runtime.code,Runtime.machine||Runtime.area);
let partsPhotosDraft=[];
let partsPhotoTarget='parts';
function openPartsPhotosDB(){
  return new Promise((resolve,reject)=>{
    if(!('indexedDB' in window)){reject(new Error('Este dispositivo no permite guardar fotografías localmente.'));return}
    const req=indexedDB.open(KEYS.idb.partsPhotos,1);
    req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('photos'))db.createObjectStore('photos',{keyPath:'key'})};
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||new Error('No se pudo abrir el almacenamiento de fotografías.'));
  });
}
async function loadPartsPhotos(){
  try{
    const db=await openPartsPhotosDB(),key=partsPhotosKey();
    const photos=await new Promise((resolve,reject)=>{const tx=db.transaction('photos','readonly'),req=tx.objectStore('photos').get(key);req.onsuccess=()=>resolve(req.result&&Array.isArray(req.result.photos)?req.result.photos:null);req.onerror=()=>reject(req.error);tx.oncomplete=()=>db.close()});
    partsPhotosDraft=(photos||[]).slice(0,5);renderPartsPhotos();return !photos;
  }catch(e){partsPhotosDraft=[];renderPartsPhotos();toast('No se pudieron cargar las fotografías guardadas.')}
}
async function deletePreventiveEvidenceForMachine(code,machine){
  const keys=[KEYS.pmEvidence(code,machine),KEYS.partsPhotos(code,machine)];
  const db=await openPartsPhotosDB();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction('photos','readwrite'),os=tx.objectStore('photos');
    keys.forEach(key=>{
      const req=os.get(key);
      req.onsuccess=()=>{
        const record=req.result;
        if(record&&Array.isArray(record.photos))record.photos.forEach(src=>{if(typeof src==='string'&&src.includes('/evidence/')&&Bridge.has('deleteEvidence'))Bridge.deleteEvidence(src)});
        if(record&&record.photos&&record.photos.before)Object.values(record.photos).flat().forEach(src=>{if(typeof src==='string'&&src.includes('/evidence/')&&Bridge.has('deleteEvidence'))Bridge.deleteEvidence(src)});
        os.delete(key);
      };
      req.onerror=()=>reject(req.error);
    });
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });
  db.close();
}
/* Borra todo lo que un preventivo deja guardado para su máquina: fotos antes/después,
   fotos de refacciones (IndexedDB) y la lista de refacciones (localStorage).
   Se usa al liberar el reporte y al eliminar un formato, para que el siguiente
   preventivo de la misma máquina empiece limpio. Una corrección no usa esa lista: con sinLista se queda. */
async function clearPreventiveWorkspace(code,machine,sinLista){
  if(!sinLista)store.del(KEYS.parts(code,machine));
  await deletePreventiveEvidenceForMachine(code,machine);
}
async function savePartsPhotos(){
  const db=await openPartsPhotosDB(),record={key:partsPhotosKey(),photos:partsPhotosDraft.slice(0,5),updated:Date.now()};
  return new Promise((resolve,reject)=>{const tx=db.transaction('photos','readwrite');tx.objectStore('photos').put(record);tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>{db.close();reject(tx.error||new Error('No se pudieron guardar las fotografías.'))};tx.onabort=()=>{db.close();reject(tx.error||new Error('Se canceló el guardado de fotografías.'))}});
}
function capturePartsPhoto(){
  if(partsPhotosDraft.length>=5){toast('Se admiten hasta 5 fotografías de refacciones.');return}
  partsPhotoTarget='parts';
  if(Bridge.has('takePhoto')){Bridge.takePhoto('parts');return}
  $('partsPhotosInput').click();
}
function pickPartsPhoto(){
  if(partsPhotosDraft.length>=5){toast('Se admiten hasta 5 fotografías de refacciones.');return}
  partsPhotoTarget='parts';
  if(Bridge.has('pickPhoto')){Bridge.pickPhoto('parts');return}
  $('partsPhotosInput').removeAttribute('capture');$('partsPhotosInput').click();
}
async function previewPartsPhotos(input){
  const files=Array.from(input.files||[]);
  if(partsPhotosDraft.length+files.length>5)toast('Solo se permiten 5 fotografías en total.');
  const room=Math.max(0,5-partsPhotosDraft.length),selected=files.slice(0,room);
  try{
    for(const file of selected){if(file.type.startsWith('image/'))partsPhotosDraft.push(await resizeNoteImage(file))}
    renderPartsPhotos();if(selected.length)cambioFoto();await savePartsPhotos();
    if(selected.length)toast(selected.length+' fotografía(s) agregadas.');
  }catch(e){toast(e.message||'No se pudieron preparar las fotografías.')}
  input.value='';
}
function renderPartsPhotos(){
  const box=$('partsPhotoPreview');if(!box)return;
  box.innerHTML=partsPhotosDraft.map((src,i)=>'<figure><img src="'+esc(src)+'" alt="Fotografía de refacción '+(i+1)+'"><button type="button" aria-label="Quitar fotografía" onclick="removePartsPhoto('+i+')">×</button></figure>').join('');
  const label=document.querySelector('#partsCard .parts-photo-note');
  if(label)label.textContent='Fotografías guardadas: '+partsPhotosDraft.length+' de 5. Se conservan localmente para esta máquina.';
}
async function removePartsPhoto(index){
  const src=partsPhotosDraft[index];partsPhotosDraft.splice(index,1);
  if(typeof src==='string'&&src.includes('/evidence/')&&Bridge.has('deleteEvidence'))Bridge.deleteEvidence(src);
  renderPartsPhotos();cambioFoto();
  try{await savePartsPhotos()}catch(e){toast('No se pudo actualizar el almacenamiento de fotografías.')}
}
function readParts(){
  return [...document.querySelectorAll('#partsList .parts-row')].map(row=>({
    name:row.querySelector('.part-name').value.trim(),
    quantity:row.querySelector('.part-quantity').value.trim()
  })).filter(p=>p.name&&p.quantity&&Number(p.quantity)>0);
}
function renderParts(parts){
  const list=$('partsList');
  list.innerHTML='';
  (Array.isArray(parts)&&parts.length?parts:[{name:'',quantity:''}]).forEach(p=>addPartRow(p.name,p.quantity,false));
}
function addPartRow(name='',quantity='',persist=true){
  const list=$('partsList');if(!list)return;
  const row=document.createElement('div');row.className='parts-row';
  const nameInput=document.createElement('input');nameInput.className='part-name';nameInput.type='text';nameInput.maxLength=100;nameInput.placeholder='Ej. Rodamiento';nameInput.setAttribute('aria-label','Nombre de la refacción');nameInput.value=name||'';nameInput.addEventListener('input',saveParts);
  const qtyInput=document.createElement('input');qtyInput.className='part-quantity';qtyInput.type='number';qtyInput.min='0.01';qtyInput.step='any';qtyInput.inputMode='decimal';qtyInput.placeholder='0';qtyInput.setAttribute('aria-label','Cantidad utilizada');qtyInput.value=quantity||'';qtyInput.addEventListener('input',saveParts);
  const remove=document.createElement('button');remove.type='button';remove.className='parts-remove';remove.textContent='×';remove.title='Eliminar refacción';remove.setAttribute('aria-label','Eliminar refacción');remove.addEventListener('click',()=>{row.remove();if(!$('partsList').children.length)addPartRow();saveParts()});
  row.append(nameInput,qtyInput,remove);list.appendChild(row);
  if(persist)saveParts();
}
function loadParts(){
  let parts=[];try{parts=JSON.parse(store.get(partsStorageKey(),'[]'))}catch(e){}
  renderParts(parts);
}
/* Al corregir un folio la lista va en su borrador: si quedara suelta, la heredaría el siguiente preventivo de la máquina. */
function saveParts(){if(corrigiendo()){saveDraft();return}store.set(partsStorageKey(),JSON.stringify(readParts()));if(Runtime.firmado&&hayFirmas()&&Runtime.firmado!==huellaFirmada()){borrarFirmas();saveDraft()}}
/* ===== Calendario local de órdenes preventivas ===== */
const preventiveCalendarKey=()=>KEYS.preventiveCalendar;
let currentPreventiveOrderId='';
function loadPreventiveCalendar(){
  try{const orders=JSON.parse(store.get(preventiveCalendarKey(),'[]'));return Array.isArray(orders)?orders:[]}
  catch(e){return[]}
}
function savePreventiveCalendar(orders){return store.set(preventiveCalendarKey(),JSON.stringify(orders))}
function calendarToday(){const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function addCalendarDays(value,count){
  const parts=value.split('-').map(Number),d=new Date(parts[0],parts[1]-1,parts[2]);
  d.setDate(d.getDate()+count);
  return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
}
function updateCalendarMachines(){
  const code=$('calendarArea').value,data=MACHINE_DB[code],machineSelect=$('calendarMachine');
  machineSelect.innerHTML=data?'<option value="">Selecciona una máquina</option>'+data.machines.map(machine=>'<option value="'+esc(machine)+'">'+esc(machine)+'</option>').join(''):'<option value="">Primero selecciona un área</option>';
  machineSelect.disabled=!data;
}
function updateCalendarPeriodHint(){
  const date=$('calendarStartDate').value,week=$('calendarPeriod').value==='week';
  $('calendarPeriodHint').textContent=!date?'':week?'Periodo de 7 días: del '+fmtD(date)+' al '+fmtD(addCalendarDays(date,6))+'.':'Programado para el '+fmtD(date)+'.';
}
function addPreventiveOrder(event){
  event.preventDefault();
  const code=$('calendarArea').value,data=MACHINE_DB[code],machine=$('calendarMachine').value,title=$('calendarTitle').value.trim(),startDate=$('calendarStartDate').value;
  if(!data||!data.machines.includes(machine)||!title||!startDate){toast('Completa el trabajo, el área, la máquina y la fecha.');return}
  const week=$('calendarPeriod').value==='week';
  const order={id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),title,area:data.area,code,machine,maquinaId:maquinaId(code,machine),details:$('calendarDetails').value.trim(),period:week?'week':'day',startDate,endDate:week?addCalendarDays(startDate,6):startDate,status:'pending',createdAt:Date.now(),completedAt:null};
  const orders=loadPreventiveCalendar();orders.push(order);
  if(!savePreventiveCalendar(orders)){toast('No se pudo guardar la orden en este dispositivo.');return}
  $('calendarTitle').value='';$('calendarDetails').value='';
  renderPreventiveCalendar();renderHomeFollowup();toast('Orden preventiva agregada al calendario.');
}
function renderPreventiveCalendar(){
  const target=$('preventiveCalendarList');if(!target)return;
  const orders=loadPreventiveCalendar().sort((a,b)=>String(a.startDate).localeCompare(String(b.startDate))||Number(b.createdAt||0)-Number(a.createdAt||0));
  target.innerHTML=orders.length?orders.map(order=>{
    const done=order.status==='done',overdue=!done&&order.endDate<calendarToday(),status=done?'Hecho':'Aún no hecho';
    const dates=order.period==='week'?'Periodo: '+fmtD(order.startDate)+' – '+fmtD(order.endDate):'Fecha: '+fmtD(order.startDate);
    return '<article class="calendar-item'+(done?' is-done':overdue?' is-overdue':'')+'"><b>'+esc(order.title)+'</b><div class="calendar-meta">'+esc(order.area)+' · '+esc(order.machine)+'<br>'+esc(dates)+'<br><span class="calendar-status '+(done?'is-done':'is-pending')+'">'+status+'</span></div><button type="button" class="btn btn-s" style="width:100%;min-height:42px" onclick="openPreventiveOrder(&quot;'+esc(order.id)+'&quot;)">Abrir orden</button></article>';
  }).join(''):'<div class="empty">No hay órdenes programadas. Agrega una orden para verla en este calendario.</div>';
}
function openPreventiveOrder(id){
  if(!loadPreventiveCalendar().some(order=>order.id===id)){toast('No se encontró la orden preventiva.');return}
  currentPreventiveOrderId=id;go('preventiveOrder');
}
function renderPreventiveOrder(){
  const target=$('preventiveOrderDetail');if(!target)return;
  const order=loadPreventiveCalendar().find(item=>item.id===currentPreventiveOrderId);
  if(!order){$('preventiveOrderSubtitle').textContent='Orden no disponible';target.innerHTML='<p class="empty">No se encontró esta orden en el dispositivo.</p>';return}
  const done=order.status==='done',dates=order.period==='week'?'Del '+fmtD(order.startDate)+' al '+fmtD(order.endDate)+' (7 días)':fmtD(order.startDate);
  $('preventiveOrderSubtitle').textContent=order.machine+' · '+(done?'Hecho':'Aún no hecho');
  target.innerHTML='<h2>'+esc(order.title)+'</h2><p class="calendar-status '+(done?'is-done':'is-pending')+'">'+(done?'Hecho':'Aún no hecho')+'</p><p><b>Área:</b> '+esc(order.area)+'</p><p><b>Máquina:</b> '+esc(order.machine)+'</p><p><b>Programación:</b> '+esc(dates)+'</p>'+(order.details?'<p><b>Detalle:</b> '+esc(order.details)+'</p>':'')+(done&&order.completedAt?'<p><b>Marcado como hecho:</b> '+esc(new Date(order.completedAt).toLocaleString('es-MX'))+'</p>':'')+(done?'<button type="button" class="btn btn-s" onclick="setPreventiveOrderStatus(&quot;pending&quot;)">Marcar como aún no hecho</button>':'<button type="button" class="btn btn-p" onclick="setPreventiveOrderStatus(&quot;done&quot;)">Marcar como hecho</button>');
}
function setPreventiveOrderStatus(status){
  if(status!=='done'&&status!=='pending')return;
  const orders=loadPreventiveCalendar(),order=orders.find(item=>item.id===currentPreventiveOrderId);if(!order)return;
  const previousStatus=order.status,previousCompletedAt=order.completedAt;
  order.status=status;order.completedAt=status==='done'?Date.now():null;
  if(!savePreventiveCalendar(orders)){order.status=previousStatus;order.completedAt=previousCompletedAt;toast('No se pudo actualizar el estado de la orden.');return}
  renderPreventiveOrder();renderPreventiveCalendar();renderHomeFollowup();
}
/* ===== Tablero mensual de mantenimiento preventivo =====
   Replica el plano de la planta. No guarda nada: dice qué máquinas tienen un preventivo liberado en el mes, según el
   registro (preventivos.js). Lo que antes se palomeaba (mtto_pm_board_AAAA-MM) se sigue leyendo, pero ya no se escribe. */
const pmM=(name,key)=>({name,short:name,key:key||name});
/* Se construye desde MACHINE_DB (machines.js): cada área es una zona y los grupos (HORNOS, SELLADORAS)
   muestran sus unidades. El id de cada celda es zona:nombre; las zonas EXT1/EXT2 se conservan como
   metadato (board.zone) para no cambiar los ids guardados. */
const PM_LAYOUT=Object.keys(MACHINE_DB).map(code=>{
  const a=MACHINE_DB[code];
  return {code:a.board.zone,title:a.label,cols:a.board.cols,items:a.entries.map(e=>typeof e==='string'?pmM(e)
    :{group:e.group,span:e.span,cols:e.cols,subs:e.units.map(u=>({name:u,short:u.split(/[\s-]/).pop(),key:u}))})};
});
const PMBoard={month:'',date:'',estado:new Map()};
const pmMonthNow=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)};
const pmDaysIn=month=>{const p=month.split('-').map(Number);return new Date(p[0],p[1],0).getDate()};
const pmMonthName=(month,short)=>{const p=month.split('-').map(Number);return new Date(p[0],p[1]-1,1).toLocaleDateString('es-MX',{month:short?'short':'long',year:'numeric'})};
const pmDefaultDate=month=>month===pmMonthNow()?calendarToday():month+'-01';
/* Lista plana de máquinas: [{id,name,short,zone}] */
const PM_ITEMS=(()=>{
  const out=[];
  PM_LAYOUT.forEach(z=>z.items.forEach(it=>{
    if(it.group)it.subs.forEach(s=>out.push({id:z.code+':'+s.key,name:s.name,zone:z.code}));
    else out.push({id:z.code+':'+it.key,name:it.name,zone:z.code});
  }));
  return out;
})();
/* maquinaId → {hecha, noLiberada}. Una hecha manda sobre una no liberada del mismo mes. */
const pmEstado=month=>Registro.mes(Preventivos.lista(),month);
const pmHecha=id=>(PMBoard.estado.get(id)||{}).hecha;
const pmNoLiberada=id=>{const x=PMBoard.estado.get(id)||{};return x.hecha?undefined:x.noLiberada};
function openPreventiveBoard(){go('preventiveBoard')}
function pmShiftMonth(delta){
  const p=PMBoard.month.split('-').map(Number),d=new Date(p[0],p[1]-1+delta,1);
  PMBoard.month=d.getFullYear()+'-'+pad(d.getMonth()+1);
  PMBoard.date=pmDefaultDate(PMBoard.month);
  renderPmBoard();
}
function pmSetDate(value){
  const n=pmDaysIn(PMBoard.month);
  if(!value||value<PMBoard.month+'-01'||value>PMBoard.month+'-'+pad(n)){
    toast('La fecha debe estar dentro de '+pmMonthName(PMBoard.month)+'.');
    $('pmDate').value=PMBoard.date;return;
  }
  PMBoard.date=value;
}
const pmOrigen=r=>r.origen==='mano'?'Marcada a mano, sin formato':r.origen==='tablero'?'Marcada en el tablero anterior, sin formato':r.folio;
/* Al tocar una máquina: qué se le hizo este mes, o con qué empezar. */
function pmAbrir(id){
  const item=PM_ITEMS.find(i=>i.id===id);if(!item)return;
  const r=pmHecha(id)||pmNoLiberada(id),hecha=!!pmHecha(id),mes=pmMonthName(PMBoard.month).replace(/ de \d+$/,''),folio=r&&Registro.conFolio(r);
  let h=hojaAlto(item.name,PM_LAYOUT.find(z=>z.code===item.zone).title)+hojaDato('Preventivo de '+mes,hecha?'Hecho':r?'No liberada':'Pendiente',r&&!hecha?'Sigue faltando':'');
  if(r)h+=hojaDato('Fecha',fmtD(r.fecha)+(r.hora?' '+r.hora:''))+hojaDato('Folio',pmOrigen(r),r.revision>1?'Revisión '+r.revision:'')
    +(folio?hojaDato('Quién lo hizo',r.hizo||'Sin dato')+hojaDato('Liberó',r.libero||'Sin dato'):'');
  const hoy=calendarToday(),tope=[PMBoard.month+'-'+pad(pmDaysIn(PMBoard.month)),hoy].sort()[0],cabe=tope>=PMBoard.month+'-01';
  if(!hecha&&cabe)h+='<div class="f pm-hoja-fecha"><label for="pmHojaFecha">Si ya se hizo, ¿qué día?</label><input id="pmHojaFecha" type="date" min="'+PMBoard.month+'-01" max="'+tope+'" value="'+(PMBoard.date>tope?tope:PMBoard.date)+'"></div>';
  h+='<div class="plano-acciones pm-acciones'+(!hecha&&folio?' pm-no-liberada':'')+'">'
    +(folio?'<button type="button" class="btn '+(hecha?'btn-s':'btn-p')+'" data-pm="corregir">Corregir el folio</button>':'')
    +(!hecha?'<button type="button" class="btn '+(folio?'btn-s':'btn-p')+'" data-pm="hacer">Hacer el preventivo</button>':'')
    +(!hecha&&cabe?'<button type="button" class="btn btn-s" data-pm="mano">Ya se hizo, sin formato</button>':'')
    +(hecha&&!folio?'<button type="button" class="btn btn-s" data-pm="quitar">Quitar la marca</button>':'')+'</div>';
  abrirHoja(h);
  const al={hacer:()=>PMBoard.month===pmMonthNow()?cerrarHoja(()=>pmHacer(item)):pmPreguntarFecha(item,cabe&&tope),corregir:()=>cerrarHoja(()=>Preventivos.corregir(r.id)),
    mano:()=>pmMarcar(item,$('pmHojaFecha')),quitar:()=>pmQuitar(item)};
  $('hoja').querySelectorAll('[data-pm]').forEach(b=>{b.onclick=al[b.dataset.pm]});
}
/* Un preventivo cuenta en el mes de su fecha, no en el que está en pantalla. tope: último día que se puede elegir. */
function pmPreguntarFecha(item,tope){
  const campo=$('pmHojaFecha'),fecha=campo&&campo.value&&campo.checkValidity()?campo.value:PMBoard.date;
  abrirHoja(hojaAlto(item.name,'Hacer el preventivo')+'<p class="pm-aviso">Está viendo '+esc(pmMonthName(PMBoard.month))+'. Con la fecha de hoy contará para '+esc(pmMonthName(pmMonthNow()))+'.</p>'
    +(tope?'<div class="f pm-hoja-fecha"><label for="pmHojaFecha">Fecha del preventivo</label><input id="pmHojaFecha" type="date" min="'+PMBoard.month+'-01" max="'+tope+'" value="'+(fecha>tope?tope:fecha)+'"></div>':'')
    +'<div class="plano-acciones pm-acciones">'+(tope?'<button type="button" class="btn btn-p" data-pm="elegida">Usar esa fecha</button>':'')+'<button type="button" class="btn '+(tope?'btn-s':'btn-p')+'" data-pm="hoy">Usar la de hoy</button></div>');
  const al={hoy:()=>cerrarHoja(()=>pmHacer(item)),elegida:()=>{
    const c=$('pmHojaFecha'),v=c.value;if(!v||!c.checkValidity()){toast('Elija un día de '+pmMonthName(PMBoard.month)+' que ya haya pasado.');c.focus();return}
    cerrarHoja(()=>pmHacer(item,v));
  }};
  $('hoja').querySelectorAll('[data-pm]').forEach(b=>{b.onclick=al[b.dataset.pm]});
}
function pmHacer(item,fecha){
  const m=partesId(item.id),nuevo=!store.get(KEYS.draft(false,m.code,m.name),'');
  choosePreventiveMachine(m.name,m.code);
  if(!fecha||Runtime.machine!==m.name||!$('form').classList.contains('active'))return;
  if(nuevo)$('d').value=fecha;else toast('Había un formato sin terminar de '+m.name+': revise su fecha.');
}
const PM_LLENO='No se guardó: el dispositivo está lleno. Haga un respaldo en Herramientas y libere espacio.';
async function pmMarcar(item,campo){
  if(!campo.value||!campo.checkValidity()){toast('Elija un día de '+pmMonthName(PMBoard.month)+' que ya haya pasado.');campo.focus();return}
  let ok=false,porque=PM_LLENO;try{ok=await Preventivos.marcarAMano(item.id,campo.value)}catch(e){if(e&&e.noAbre)porque='No se guardó. '+e.message}
  if(!ok)alert(porque);else{buzz(10);toast(item.name+' quedó hecha el '+fmtD(campo.value)+', sin formato.')}
  cerrarHoja(renderPmBoard);
}
/* Todas las marcas sin folio de una máquina en el mes, para que al quitarla de verdad quede pendiente. */
const pmMarcas=ids=>Preventivos.lista().filter(r=>!r.baja&&!Registro.conFolio(r)&&r.fecha.slice(0,7)===PMBoard.month&&(!ids||ids.includes(r.maquinaId)));
async function pmQuitar(item){
  if(!window.confirm('¿Quitar la marca de '+item.name+'? Vuelve a quedar pendiente en '+pmMonthName(PMBoard.month)+'.'))return;
  let ok=false,porque=PM_LLENO;try{ok=await Preventivos.quitarMarcas(pmMarcas([item.id]))}catch(e){if(e&&e.noAbre)porque='No se guardó. '+e.message}
  if(!ok)alert(porque);
  cerrarHoja(renderPmBoard);
}
async function pmResetMonth(){
  const marcas=pmMarcas(),n=new Set(marcas.map(r=>r.maquinaId)).size,folios=PM_ITEMS.filter(i=>pmHecha(i.id)&&Registro.conFolio(pmHecha(i.id))).length,mes=pmMonthName(PMBoard.month);
  const quedan=folios?'\n\n'+(folios===1?'El preventivo que tiene folio se queda.':'Los '+folios+' preventivos que tienen folio se quedan.'):'';
  if(!n){toast(folios?'No hay marcas sin formato que quitar. Los preventivos con folio se quedan.':'Este mes no tiene marcas que quitar.');return}
  if(!window.confirm('Se '+(n===1?'quitará la marca sin formato de 1 máquina':'quitarán las marcas sin formato de '+n+' máquinas')+' en '+mes+'.'+quedan+'\n\n¿Continuar?'))return;
  let ok=false,porque=PM_LLENO;try{ok=await Preventivos.quitarMarcas(marcas)}catch(e){if(e&&e.noAbre)porque='No se guardó. '+e.message}
  renderPmBoard();if(ok)toast('Se quitaron las marcas sin formato de '+mes+'.');else alert(porque);
}
async function pmExportCsv(){
  const q=v=>'"'+String(v).replace(/"/g,'""')+'"';
  PMBoard.estado=pmEstado(PMBoard.month);
  const rows=[['Zona','Máquina','Preventivo','Fecha','maquinaId','Folio','Quién','Estado']],zona=Object.fromEntries(PM_LAYOUT.map(z=>[z.code,z.title]));
  PM_ITEMS.forEach(i=>{const r=pmHecha(i.id),x=r||pmNoLiberada(i.id);rows.push([zona[i.zone],i.name,r?'Hecho':'Pendiente',r?fmtD(r.fecha):'',i.id,x&&x.folio||'',x&&x.hizo||'',r?(Registro.conFolio(r)?'Liberada':'Sin formato'):x?'No liberada':''])});
  const blob=new Blob(['﻿'+rows.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  try{
    const mode=await exportReport(blob,'PREVENTIVO_'+PMBoard.month.replace('-','')+'.csv','text/csv');
    LastExports.length=0;
    toast(mode==='android-saved'?'CSV guardado en Descargas/Chiaplast':'CSV exportado.');
  }catch(e){toast(e&&e.message?e.message:'No se pudo exportar el CSV.')}
}
/* En la casilla no cabe la palabra completa; el nombre entero va en el título. */
const corto=t=>t.replace('FLEJADORA','FLEJ.').replace('ELEVADOR','ELEV.').replace('FUELLADORA','FUELL.');
function pmCellHtml(zone,m){
  const id=zone+':'+m.key,hecha=pmHecha(id),no=pmNoLiberada(id),que=hecha?'Hecho el '+fmtD(hecha.fecha):no?'No liberada':'Pendiente';
  return '<button type="button" class="pm-cell'+(hecha?' is-done':no?' is-no':'')+(corto(m.short).length>=9&&corto(m.short).indexOf(' ')<0?' is-long':'')+'" data-id="'+esc(id)+'" title="'+esc(m.name+' · '+que)+'" aria-label="'+esc(m.name+'. '+que)+'">'+esc(corto(m.short))+'<small>'+(hecha?esc(fmtD(hecha.fecha).slice(0,5)):no?'No lib.':'')+'</small></button>';
}
function pmZoneStats(code){
  const items=PM_ITEMS.filter(i=>i.zone===code);
  return{total:items.length,done:items.filter(i=>pmHecha(i.id)).length};
}
function pmHistory(){
  const lista=Preventivos.lista(),meses=[...new Set(lista.filter(r=>!r.baja&&/^\d{4}-\d{2}/.test(r.fecha)).map(r=>r.fecha.slice(0,7)))];
  return meses.sort((a,b)=>b.localeCompare(a)).slice(0,6).map(month=>{const e=Registro.mes(lista,month);return{month,done:PM_ITEMS.filter(i=>(e.get(i.id)||{}).hecha).length}});
}
function renderPmBoard(){
  if(!PMBoard.month){PMBoard.month=pmMonthNow();PMBoard.date=pmDefaultDate(PMBoard.month)}
  PMBoard.estado=pmEstado(PMBoard.month);
  const month=PMBoard.month,days=pmDaysIn(month),total=PM_ITEMS.length;
  const doneItems=PM_ITEMS.filter(i=>pmHecha(i.id)),done=doneItems.length,pending=total-done,pct=total?Math.round(done*100/total):0;
  const monthLabel=pmMonthName(month);$('pmMonthLabel').textContent=monthLabel.charAt(0).toUpperCase()+monthLabel.slice(1);
  const dateInput=$('pmDate');dateInput.min=month+'-01';dateInput.max=month+'-'+pad(days);dateInput.value=PMBoard.date;

  $('pmPlant').innerHTML=PM_LAYOUT.map(z=>{
    const s=pmZoneStats(z.code);
    const cells=z.items.map(it=>it.group
      ?'<div class="pm-group" style="--span:'+it.span+'"><b>'+esc(it.group)+'</b><div class="pm-subs" style="--n:'+it.cols+'">'+it.subs.map(sub=>pmCellHtml(z.code,sub)).join('')+'</div></div>'
      :pmCellHtml(z.code,it)).join('');
    return '<section class="pm-zone" data-z="'+z.code+'"><div class="pm-zone-head"><h3>'+esc(z.title)+'</h3><span>'+s.done+'/'+s.total+'</span></div><div class="pm-scroll"><div class="pm-grid" style="--cols:'+z.cols+'">'+cells+'</div></div></section>';
  }).join('');

  $('pmSummaryText').textContent=done+' de '+total+' · '+pct+'%';
  $('pmSummaryFill').style.width=pct+'%';
  const sinFormato=doneItems.filter(i=>!Registro.conFolio(pmHecha(i.id))).length,noLib=PM_ITEMS.filter(i=>pmNoLiberada(i.id));
  $('pmSavedAt').textContent=[sinFormato?sinFormato+' sin formato':'',noLib.length?noLib.length+(noLib.length===1?' no liberada':' no liberadas'):''].filter(Boolean).join(' · ')||(done?'Todos con folio':'Se llena solo al liberar cada preventivo');

  /* Estadísticas */
  const now=pmMonthNow(),elapsed=month===now?new Date().getDate():month<now?days:0;
  const rate=elapsed?done/elapsed:0;
  const rateText=elapsed?(rate<10?rate.toFixed(1):Math.round(rate))+'':'—';
  const rateNote=month===now&&elapsed?'Proyección al cierre: '+Math.min(total,Math.round(rate*days)):month<now?'Mes cerrado':'Mes por iniciar';
  const perDay=Array(days).fill(0);
  doneItems.forEach(i=>{const d=Number(String(pmHecha(i.id).fecha).slice(8,10));if(d>=1&&d<=days)perDay[d-1]++});
  const maxDay=Math.max(1,...perDay);
  const zoneRows=PM_LAYOUT.map(z=>{const s=pmZoneStats(z.code),p=s.total?Math.round(s.done*100/s.total):0;
    return '<div class="pm-row"><b>'+esc(z.title)+'</b><div class="pm-track"><div class="pm-fill" style="width:'+p+'%"></div></div><em>'+s.done+'/'+s.total+' · '+p+'%</em></div>'}).join('');
  const dayBars=perDay.map((n,i)=>'<div class="pm-day" title="Día '+(i+1)+': '+n+'">'+(n?'<u>'+n+'</u>':'')+'<i style="height:'+Math.round(n*100/maxDay)+'%"></i></div>').join('');
  const axis=perDay.map((n,i)=>'<span>'+((i+1===1||(i+1)%5===0)?i+1:'')+'</span>').join('');
  const pendingHtml=pending?PM_LAYOUT.map(z=>{
    const list=PM_ITEMS.filter(i=>i.zone===z.code&&!pmHecha(i.id));
    return list.length?'<div class="pm-pending-zone"><b>'+esc(z.title)+' · '+list.length+'</b><div class="pm-chips">'+list.map(i=>'<span class="pm-chip">'+esc(i.name)+(pmNoLiberada(i.id)?' · No liberada':'')+'</span>').join('')+'</div></div>':'';
  }).join(''):'<p class="empty">Todas las máquinas ya tienen su preventivo de este mes.</p>';
  const hist=pmHistory();
  const histHtml=hist.length?hist.map(h=>{const p=total?Math.round(h.done*100/total):0;
    return '<div class="pm-row"><b>'+esc(pmMonthName(h.month,true))+'</b><div class="pm-track"><div class="pm-fill" style="width:'+p+'%"></div></div><em>'+h.done+'/'+total+' · '+p+'%</em></div>'}).join(''):'<p class="empty">Aún no hay meses guardados.</p>';
  $('pmStats').innerHTML=
    '<div class="h2" style="margin-top:0">Estadísticas de '+esc(pmMonthName(month))+'</div>'+
    '<div class="pm-kpis">'+
      '<div class="pm-kpi"><span>CON PREVENTIVO</span><b>'+done+'</b><small>de '+total+' máquinas</small></div>'+
      '<div class="pm-kpi"><span>PENDIENTES</span><b>'+pending+'</b><small>por atender</small></div>'+
      '<div class="pm-kpi"><span>AVANCE DEL MES</span><b>'+pct+'%</b><small>cumplimiento</small></div>'+
      '<div class="pm-kpi"><span>RITMO DIARIO</span><b>'+rateText+'</b><small>'+esc(rateNote)+'</small></div>'+
    '</div>'+
    '<div class="pm-panels">'+
      '<div class="pm-panel"><h3>Avance por área</h3>'+zoneRows+'</div>'+
      '<div class="pm-panel"><h3>Preventivos por día</h3><div class="pm-days">'+dayBars+'</div><div class="pm-axis">'+axis+'</div></div>'+
      '<div class="pm-panel"><h3>Máquinas pendientes</h3>'+pendingHtml+'</div>'+
      '<div class="pm-panel"><h3>Historial de meses</h3>'+histHtml+'</div>'+
    '</div>';
}
$('pmPlant').addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(b)pmAbrir(b.dataset.id)});
