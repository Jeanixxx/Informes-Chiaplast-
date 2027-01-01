/* ===== Preventivos: dónde viven, cómo se liberan y cómo se corrigen =====
   Cada revisión completa (registro, formulario, filas del reporte y firmas) está en IndexedDB; sus fotos, 15 días.
   En localStorage hay un índice de un renglón por preventivo, para pintar mes y semana sin esperar.
   Siempre se escribe primero IndexedDB y luego el índice. Las dos partes llevan el mismo sello: si al abrir no
   coincide, la app se cerró entre una y otra, y el índice se vuelve a hacer desde IndexedDB. También si en IndexedDB
   hay algo que el índice no tiene: pasa con la app abierta en dos ventanas.
   Llaves: «preventivo|id|revisión», «preventivo-fotos|momento|id|revisión» y «preventivo-sello».
   En la misma base van los recorridos diarios, «preventivo-recorrido|fecha|folio|lugar»: son de envios.js. */
const Preventivos=(()=>{
  const FOTOS_DIAS=15,SELLO='preventivo-sello',base=()=>RespaldoNucleo.BASES.preventivos;
  const DEL_INDICE=['id','folio','revision','maquinaId','fecha','hora','estado','hizo','libero','origen','modificado','baja','tipo','maquina'];
  const NO_ABRE='No se pudo abrir lo guardado en este dispositivo. Cierre la app, vuelva a abrirla e intente otra vez.';
  const llave=(id,rev)=>'preventivo|'+id+'|'+String(rev).padStart(4,'0');
  const rango=p=>IDBKeyRange.bound(p,p+'\uffff');
  let sello='',indice=new Map(),enBase=null;
  /* Lo anterior que no se pudo leer, y de cuántos ya se avisó. */
  let foliosMalos=0,mesesMalos=0,avisados=0;

  function indiceGuardado(){
    let v=null;try{v=JSON.parse(store.get(KEYS.preventivos,'null'))}catch(e){}
    return v&&Array.isArray(v.lista)?{...v,lista:v.lista.filter(x=>x&&x.id)}:{lista:[]};
  }
  function leerIndice(){const v=indiceGuardado();sello=v.sello||'';avisados=v.ilegibles||0;indice=new Map(v.lista.map(x=>[x.id,x]))}
  const guardarIndice=()=>store.set(KEYS.preventivos,JSON.stringify({v:1,sello,...(avisados?{ilegibles:avisados}:{}),lista:[...indice.values()]}));
  /* Otra ventana pudo guardar después de que esta leyó: se queda lo más nuevo de cada preventivo. */
  function mezclar(){
    const gana=(a,b)=>(a.revision||0)-(b.revision||0)||(a.p||0)-(b.p||0)||((a.modificado||'')>(b.modificado||'')?1:-1);
    indiceGuardado().lista.forEach(x=>{const y=indice.get(x.id);if(!y||gana(x,y)>0)indice.set(x.id,x)});
  }
  /* Renglón del índice. `revision` es la última con documento; `p`, una que empezó y no ha terminado de salir. */
  function anotar(mapa,rec){
    const x=mapa.get(rec.id)||{id:rec.id,folio:rec.registro.folio};
    if(!rec.documento){
      if(!(rec.revision<=x.revision)){
        x.p=rec.revision;delete x.cancelado;
        if(rec.cancelado){x.cancelado=true;['maquinaId','maquina','fecha','hora'].forEach(k=>{if(rec.registro[k])x[k]=rec.registro[k]})}
      }
      mapa.set(rec.id,x);return;
    }
    if(rec.revision<x.revision)return;
    const y={};DEL_INDICE.forEach(k=>{const v=rec.registro[k];if(v)y[k]=v});
    if(x.p>rec.revision)y.p=x.p;
    mapa.set(rec.id,y);
  }

  async function conBase(hacer){
    let db;try{db=await RespaldoNucleo.abrir(base())}catch(e){throw Object.assign(new Error(NO_ABRE),{noAbre:true})}
    try{return await hacer(db)}finally{db.close()}
  }
  const pedir=(modo,hacer)=>conBase(db=>transaccion(db,base().almacen,modo,hacer));
  /* Todo o nada. Devuelve false si quedó en IndexedDB pero no cupo el índice. */
  async function guardar(recs,fotos){
    const s=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
    await pedir('readwrite',t=>{recs.forEach(r=>t.put(r));(fotos||[]).forEach(f=>t.put(f));t.put({key:SELLO,sello:s})});
    mezclar();sello=s;recs.forEach(r=>anotar(indice,r));return guardarIndice();
  }
  const leer=(id,rev)=>pedir('readonly',t=>t.get(llave(id,rev)));
  const revisiones=id=>pedir('readonly',t=>t.getAll(rango('preventivo|'+id+'|')));
  /* De uno en uno, para no cargar a la vez firmas y filas de todos. */
  const recorrer=hacer=>conBase(db=>new Promise((ok,mal)=>{
    const q=db.transaction(base().almacen,'readonly').objectStore(base().almacen).openCursor(rango('preventivo|'));
    q.onerror=()=>mal(q.error);q.onsuccess=()=>{const c=q.result;if(!c){ok();return}hacer(c.value);c.continue()};
  }));
  const deRegistro=(registro,mas)=>({key:llave(registro.id,registro.revision),id:registro.id,revision:registro.revision,documento:true,registro,...mas});

  /* ---------- Al abrir la app ---------- */
  /* Un respaldo de esta versión abierto con la 1.3.0 deja los preventivos en la base de fotos: aquí regresan a la suya. */
  async function recoger(){
    const f=RespaldoNucleo.BASES.fotos,db=await RespaldoNucleo.abrir(f);
    try{
      const l=await RespaldoNucleo.pedir(db.transaction(f.almacen,'readonly').objectStore(f.almacen).getAll(rango('preventivo')));
      if(!l.length)return;
      await pedir('readwrite',t=>{l.forEach(r=>t.put(r))});
      await transaccion(db,f.almacen,'readwrite',t=>{l.forEach(r=>t.delete(r.key))});
    }finally{db.close()}
  }
  async function cuadrar(){
    const x=await pedir('readonly',t=>t.get(SELLO)),llaves=await pedir('readonly',t=>t.getAllKeys(rango('preventivo|')));enBase=new Set();
    const completo=llaves.reduce((si,k)=>{const i=k.lastIndexOf('|'),id=k.slice('preventivo|'.length,i),e=indice.get(id);enBase.add(id);return si&&!!e&&Math.max(e.revision||0,e.p||0)>=Number(k.slice(i+1))},true);
    if(completo&&(x&&x.sello||'')===sello)return;
    const nuevo=new Map();await recorrer(r=>anotar(nuevo,r));
    indice.forEach((v,k)=>{if(!nuevo.has(k))nuevo.set(k,v)});
    indice=nuevo;sello=x&&x.sello||'';guardarIndice();
  }
  /* Los folios que había antes de esta versión pasan al registro. mtto_hist no se toca. */
  async function traducir(){
    const arreglo=x=>Array.isArray(x)?x:[],t=Registro.traducir(historialCrudo()),faltan=t.lista.filter(({registro:{id}})=>!indice.has(id)||(enBase&&!enBase.has(id)));
    foliosMalos=t.ilegibles;
    if(faltan.length)await guardar(faltan.map(x=>deRegistro(x.registro,{filas:arreglo(x.origen.rows).filter(Array.isArray),archivos:arreglo(x.origen.files).filter(Boolean)})));
  }
  function avisarIlegibles(){
    tableroAnterior();const n=foliosMalos+mesesMalos;if(n<=avisados)return;
    avisados=n;guardarIndice();
    alert((n===1?'No se pudo leer ':'No se pudieron leer ')+[foliosMalos?foliosMalos+(foliosMalos===1?' folio anterior':' folios anteriores'):'',mesesMalos?mesesMalos+(mesesMalos===1?' mes del tablero anterior':' meses del tablero anterior'):''].filter(Boolean).join(' y ')+', porque están dañados.\n\nNo se cuentan. Lo demás está completo y no se borró nada.');
  }
  const borradorDe=x=>{try{return JSON.parse(store.get(x.key,'null'))}catch(e){return null}};
  /* El documento salió, pero la app se cerró antes de pasar al historial o de quitar el borrador. */
  async function terminarCierres(){
    for(const x of draftIndex()){
      const b=x&&borradorDe(x),e=b&&indice.get(b.captura);
      if(e&&e.revision&&!e.p&&(b.corrige||0)<e.revision){const r=await leer(e.id,e.revision);if(r)await cerrar(r)}
    }
  }
  const quitarFotosViejas=()=>pedir('readwrite',t=>{t.delete(IDBKeyRange.bound('preventivo-fotos|','preventivo-fotos|'+String(Date.now()-FOTOS_DIAS*864e5).padStart(14,'0')))});
  async function preparar(){
    leerIndice();if(!('indexedDB' in window))return;
    for(const paso of [recoger,cuadrar,traducir,terminarCierres,cerrarRecorridoEntregado,quitarFotosViejas])try{await paso()}catch(e){}
  }

  /* ---------- Consultas ---------- */
  function tableroAnterior(){
    const r=[],meses=[];mesesMalos=0;
    try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i),m=k&&k.indexOf(KEYS.pmBoardPrefix)===0?k.slice(KEYS.pmBoardPrefix.length):'';if(/^\d{4}-\d{2}$/.test(m))meses.push(m)}}catch(e){}
    meses.forEach(m=>{try{const v=JSON.parse(store.get(KEYS.pmBoardPrefix+m,'null'));if(v&&v.done&&typeof v.done==='object'&&!Array.isArray(v.done))r.push(...Registro.deTablero(m,v.done))}catch(e){mesesMalos++}});
    return r;
  }
  /* Un renglón por preventivo: los que ya tienen documento, las marcas a mano y las del tablero anterior. */
  const lista=()=>Registro.conTablero([...indice.values()].filter(x=>x.revision),tableroAnterior());
  const ver=id=>indice.get(id);
  const porHistorial=r=>{if(!r||!Registro.esPreventivo(r))return undefined;if(r.captura)return indice.get(r.captura);try{return indice.get(Registro.deHistorial(r).id)}catch(e){return undefined}};

  /* ---------- Marcas sin formato ---------- */
  /* La hora de un cambio siempre va después de la anterior, aunque entre los dos se haya atrasado el reloj: la más alta es la que vale. */
  const despuesDe=t=>new Date(Math.max(Date.now(),(Date.parse(t||'')||0)+1)).toISOString();
  async function marcarAMano(maquina,fecha){
    const r=Registro.aMano(maquina,fecha,new Date().toISOString()),antes=indice.get(r.id);
    if(antes){const x=await leer(r.id,1);if(x){r.creado=x.registro.creado;r.modificado=despuesDe(x.registro.modificado)}}
    const cupo=await guardar([deRegistro(r)]);Envios.cambio();return cupo;
  }
  /* Quitar = guardar el mismo identificador dado de baja. */
  async function quitarMarcas(marcas){
    const viejas=new Map(tableroAnterior().map(r=>[r.id,r])),recs=[];
    for(const m of marcas){
      if(Registro.conFolio(m))continue;
      const x=await leer(m.id,1),r=x?x.registro:viejas.get(m.id);
      if(r)recs.push(deRegistro({...r,baja:true,modificado:despuesDe(r.modificado)}));
    }
    const cupo=await guardar(recs);Envios.cambio();return cupo;
  }

  /* ---------- Liberar ---------- */
  const fotosAhora=()=>({antes:preventivePhotos.before.slice(0,5),despues:preventivePhotos.after.slice(0,5),refacciones:partsPhotosDraft.slice(0,5)});
  function desdeFormulario(filas){
    const s=getFormState(),f=s.fields,t=x=>String(x||'').trim(),ahora=new Date().toISOString(),fotos=fotosAhora();
    const c=typeof puntosCapturados==='function'?puntosCapturados():Registro.capturado(filas),momento=(d,h)=>f[d]&&f[h]?f[d]+'T'+f[h]:null;
    return Registro.nuevo({id:Runtime.captura,maquinaId:s.maquinaId,fecha:f.d,hora:f.t,inicio:momento('pmStartDate','pmStartTime'),fin:momento('pmStopDate','pmStopTime'),minutos:downtimeMinutes(),
      estado:Registro.noLiberada(f.releaseMachineStatus,f.ccmApproval)?'no_liberada':'liberada',resultado:t(f.releaseMachineStatus),ccm:f.ccmApproval,hizo:t(f.pmHizo),libero:t(f.releaseLibero),
      ...c,hz:isExt()?Registro.numero(f.motorHz):null,fallas:Registro.fallasDe(c),piezas:readParts().map(p=>({nombre:p.name,cantidad:Registro.numero(p.quantity)})),
      observaciones:[t(f.pmObservations),t(f.obs)].filter(Boolean).join('\n'),comentarios:t(f.releaseComments),
      firmas:{ccm:!!Signatures.ccm.hex,responsable:!!Signatures.responsable.hex,produccion:!!Signatures.production.hex},
      fotos:Object.values(fotos).flat().length,creado:ahora,modificado:ahora,...(s.maquinaId?{}:{maquina:s.machine||s.area||''}),...(s.choices.gType==='CORRECTIVO'?{tipo:'correctivo'}:{})});
  }
  /* El orden aguanta que Android cierre la app en cualquier punto: registro → archivos → «documento» → historial y
     tareas → borrador. Si se corta antes de «documento», al reintentar salen el mismo folio y la misma revisión.
     Devuelve false si la persona se arrepiente. */
  async function liberar(){
    updateReleaseField();mezclar();
    const sinLiberar=esCierreNoLiberado(),maquina=Runtime.machine||Runtime.area;
    if(sinLiberar&&!window.confirm('¿Cerrar '+maquina+' como no liberada?\n\nNo cuenta como preventivo hecho. El reporte dirá «NO LIBERADA» y quedará un pendiente en Kanban.'))return false;
    appendFinalReleaseRows();
    if(!saveDraft())throw new Error('No se guardó: el dispositivo está lleno.');
    const filas=await resolveReportEvidence(Runtime.rows.slice(1)),registro=desdeFormulario(filas),fotos=fotosAhora(),e=indice.get(registro.id);
    const firmas=['ccm','responsable','production'].map(w=>Signatures[w].hex),huella=Registro.huella(registro,filas,firmas,Object.values(fotos));
    let previa=null,igual=false;
    if(e&&e.revision&&!e.p){
      previa=await leer(e.id,e.revision);igual=!!previa&&previa.huella===huella;
      if(igual&&!window.confirm('No cambió nada desde la revisión '+e.revision+' de '+e.folio+'.\n\n¿Generar otra vez el mismo reporte?'))return false;
    }else if(e&&e.p)previa=await leer(e.id,e.p);
    registro.folio=e?e.folio:folioLibre();registro.revision=!e?1:e.p||(igual?e.revision:e.revision+1);
    if(e){const primera=await leer(e.id,1);if(primera)registro.creado=primera.registro.creado}
    const tarea=!sinLiberar&&!igual&&quiereSeguimiento(Registro.enFalla(registro));
    currentReportFolio=registro.folio;currentReportRevision=registro.revision;
    const hoja=singleReportDoc(filas,[['Liberó',registro.libero||'Sin dato']],sinLiberar);
    let rec=previa;
    if(!igual){
      const llaveFotos='preventivo-fotos|'+String(Date.now()).padStart(14,'0')+'|'+registro.id+'|'+registro.revision,s=getFormState();
      Object.keys(s.signatures).forEach(k=>{s.signatures[k]=Registro.apretar(s.signatures[k])});
      rec={...deRegistro(registro),documento:false,huella,tarea,estado:s,filas:hoja.filter(r=>r[2]!==5),archivos:[],fotos:registro.fotos?llaveFotos:''};
      let cupo=false,fallo=null;
      try{
        if(previa&&!previa.documento&&previa.fotos)await pedir('readwrite',t=>{t.delete(previa.fotos)});
        cupo=await guardar([rec],rec.fotos?[{key:llaveFotos,...fotos}]:[]);
      }catch(x){fallo=x}
      if(!cupo)throw new Error(fallo&&fallo.noAbre?'No se liberó. '+NO_ABRE+' Su captura sigue en «Preventivos en curso».':'No se liberó: el dispositivo no dejó guardar el preventivo. Su captura sigue en «Preventivos en curso». Libere espacio y vuelva a intentar.');
      if(!e)apartarFolio(registro.folio);
    }
    const results=await generateExports(hoja,fileName(),selectedExport('exportChoice'),{ccm:Signatures.ccm,responsable:Signatures.responsable,production:Signatures.production},maquinasDe({code:Runtime.code,machine:Runtime.machine}));
    const salieron=exportFiles(results);
    rec.archivos=(rec.archivos||[]).filter(a=>!salieron.some(b=>b.format===a.format)).concat(salieron);rec.documento=true;
    if(!await guardar([rec]))alert('El reporte salió, pero el dispositivo está lleno. Haga un respaldo en Herramientas y libere espacio antes de seguir.');
    await cerrar(rec,igual);
    /* Lo que está en pantalla es ya lo liberado: si se corrige, el borrador nuevo lleva otra vez refacciones y fotos. */
    Runtime.reponer=true;
    Envios.cambio();
    showDone(results,sinLiberar?'Cerrado como no liberada':registro.revision>1&&!igual?'Revisión '+registro.revision+' generada':'Reporte generado',{aviso:sinLiberar});
    if(sinLiberar&&pendienteNoLiberada(registro.id))$('rMsg').textContent+='. El pendiente quedó en Kanban';
    if(registro.tipo==='correctivo')$('rMsg').textContent+='. Es correctivo: no cuenta como preventivo del mes.';
    return true;
  }
  /* Lo que sigue después del documento. Se puede repetir sin duplicar nada. Imprimir otra vez lo mismo no toca Kanban. */
  async function cerrar(rec,igual){
    const r=rec.registro,s=rec.estado||{},archivos=rec.archivos||[];
    guardarEnHistorial({id:r.folio,folio:r.folio,revision:r.revision,captura:r.id,n:archivos.map(a=>a.name).join(', '),files:archivos,a:s.area,m:s.machine||'',maquinaId:r.maquinaId,w:fmtD(r.fecha)+' '+r.hora,k:'preventive',rows:rec.filas});
    if(!igual)tareasDelPreventivo(rec);
    /* El reporte ya lleva las fotos: se borra lo guardado para que el siguiente preventivo de esta máquina no las herede.
       Una corrección lleva sus refacciones en su borrador: la lista suelta no es suya. */
    try{await clearPreventiveWorkspace(s.code,s.machine||s.area,r.revision>1)}catch(e){toast('Reporte generado, pero no se pudo limpiar la evidencia guardada de la máquina.')}
    /* El borrador se quita al final: mientras esté, un cierre a la mitad se termina al volver a abrir. */
    const quedan=draftIndex().filter(x=>{const b=borradorDe(x);if(!b||b.captura!==r.id||(b.corrige||0)>r.revision)return true;store.del(x.key);return false});
    store.set(KEYS.preventiveDrafts,JSON.stringify(quedan));
  }

  /* ---------- Corregir un folio ya liberado ---------- */
  async function corregir(id){
    mezclar();const e=indice.get(id);let rec=null;
    try{rec=e&&await leer(id,e.revision)}catch(x){alert('No se puede corregir ahora. '+NO_ABRE);return}
    if(!rec){alert(noEncontrado(e&&e.folio||'ese folio'));return}
    if(!rec.estado){alert(e.folio+' se hizo con una versión anterior de la app, que no guardaba lo capturado.\n\nSe puede consultar, pero no corregir.');return}
    const s=JSON.parse(JSON.stringify(rec.estado)),maquina=s.machine||s.area,pendiente=(()=>{try{return JSON.parse(store.get(KEYS.draft(false,s.code,maquina),'null'))}catch(x){return null}})();
    if(pendiente&&pendiente.captura===id){resumePreventiveDraft(KEYS.draft(false,s.code,maquina));return}
    if(pendiente){alert('Hay otro preventivo de '+maquina+' sin terminar.\n\nTermínelo o elimínelo en «Preventivos en curso» antes de corregir '+e.folio+'.');return}
    let f=null;if(rec.fotos)try{f=await pedir('readonly',t=>t.get(rec.fotos))}catch(x){}
    if(rec.fotos&&!f&&!window.confirm('Las fotos de '+e.folio+' ya no están en la app: se guardan '+FOTOS_DIAS+' días. Siguen en el archivo anterior.\n\nLa revisión nueva sale sin ellas si no las agrega otra vez. ¿Corregir?'))return;
    Object.keys(s.signatures||{}).forEach(k=>{s.signatures[k]=Registro.soltar(s.signatures[k])});
    resetRuntime('preventive',{area:s.area||s.code,code:s.code,machine:s.machine||''});await startCheck('preventive');
    /* Como se escribieron: «2.50» no es lo mismo que 2.5 para la huella de las firmas. */
    renderParts(s.refacciones||rec.registro.piezas.map(p=>({name:p.nombre,quantity:p.cantidad})));
    preventivePhotos={before:f?f.antes:[],after:f?f.despues:[]};renderPreventivePhotos();
    partsPhotosDraft=f?f.refacciones:[];renderPartsPhotos();
    s.release={...s.release,status:'in_progress'};setFormState(s);updateDowntimeTotal();
    Runtime.reponer=true;
    if(!avisarFirmas()){setFormState(null);Captura=null;history.back();return}
    pintarCorreccion();
  }
  /* La app se cerró al empezar a corregir, con el borrador guardado y las fotos todavía no: se toman de la revisión.
     `faltan` dice cuáles no están; si la persona las quitó todas, sí hay registro y no faltan. */
  async function reponerFotos(id,faltan){
    const e=indice.get(id);if(!e||!e.revision||!faltan.some(Boolean))return;
    let rec=null,f=null;try{rec=await leer(id,e.revision);if(rec&&rec.fotos)f=await pedir('readonly',t=>t.get(rec.fotos))}catch(x){}
    if(!rec||!rec.fotos||Runtime.captura!==id)return;
    if(!f){toast('Las fotos de '+e.folio+' ya no están en la app. Siguen en el archivo anterior.');return}
    if(faltan[0]){partsPhotosDraft=f.refacciones;renderPartsPhotos()}
    if(faltan[1]){preventivePhotos={before:f.antes,after:f.despues};renderPreventivePhotos()}
    Runtime.reponer=true;
  }
  /* Se elimina un preventivo que ya había apartado folio y nunca sacó documento: el folio queda dicho, no cuenta ni se envía. */
  async function cancelar(id){
    const e=indice.get(id);if(!e||e.revision||!e.p)return;
    const r=await leer(id,e.p);if(r)await guardar([{...r,cancelado:true,registro:{...r.registro,baja:true}}]);
  }

  /* ---------- Archivo para Statistics ---------- */
  const noEncontrado=de=>'No se encontró lo capturado de '+de+'. Restaure un respaldo en Herramientas.';
  /* Cada folio o marca con todas sus revisiones. viejas: las marcas del tablero anterior que nadie ha cambiado. */
  async function agrupar(){
    const m=new Map();
    await recorrer(r=>{if(!r.documento)return;const g=m.get(r.id)||[];g.push(r.registro);m.set(r.id,g)});
    return {guardados:[...m.values()],ya:new Set(m.keys()),viejas:tableroAnterior().filter(r=>!m.has(r.id)).map(r=>[r])};
  }
  /* Para la nube (envios.js): lo mismo que lleva el archivo, y cómo saber si cambió sin volver a leer todo. */
  const grupos=async()=>{const g=await agrupar();return g.guardados.concat(g.viejas)};
  const selloEnBase=async()=>{const x=await pedir('readonly',t=>t.get(SELLO));return x&&x.sello||''};
  /* faltan: los que están en el índice y no en IndexedDB. */
  async function armar(){
    const {guardados,ya,viejas}=await agrupar();
    return {faltan:[...indice.values()].filter(x=>x.revision&&!ya.has(x.id)).length,
      archivo:Registro.archivo(guardados.concat(viejas),{equipo:claveTablet(),creado:new Date().toISOString()})};
  }
  const armarArchivo=async()=>(await armar()).archivo;

  leerIndice();
  return {preparar,pedir,guardar,leer,revisiones,grupos,selloEnBase,lista,ver,porHistorial,marcarAMano,quitarMarcas,liberar,corregir,reponerFotos,cancelar,armar,armarArchivo,noEncontrado,avisarIlegibles,todos:()=>[...indice.values()]};
})();

const esCierreNoLiberado=()=>!isDaily()&&Registro.noLiberada($('releaseMachineStatus').value,$('ccmApproval').value);
/* Visto bueno de CCM: si con él cambia que la máquina quede liberada o no, lo firmado ya no es lo mismo. */
function cambiarCcm(){
  const c=$('ccmApproval'),antes=Runtime.ccm||'',ahora=c.value,no=v=>Registro.noLiberada($('releaseMachineStatus').value,v);
  if(no(antes)!==no(ahora)&&hayFirmas()){
    if(!window.confirm('Este reporte ya tiene firmas. Con ese visto bueno, la máquina '+(no(ahora)?'queda como no liberada':'queda liberada')+': se borran las firmas y hay que firmar de nuevo.\n\n¿Cambiarlo?')){c.value=antes;return}
    Runtime.avisoFirmas=true;borrarFirmas();c.value=ahora;
  }
  Runtime.ccm=ahora;updateReleaseField();
}
const textoLiberar=()=>esCierreNoLiberado()?'Cerrar como no liberada':'Liberar y generar reporte';
function pintarLiberar(){const b=$('sendBtn');if(b&&!b.disabled)b.textContent=textoLiberar()}
/* Nombre de quien usa la app, si se ha identificado. */
const nombreUsuario=()=>Registro.persona(currentUser());

/* ---------- Nombres sugeridos en «Quién lo hizo» y «Quién libera» ---------- */
function nombresConocidos(){
  const n=[nombreUsuario()];
  Preventivos.todos().reverse().forEach(x=>n.push(...partirNombres(x.hizo),...partirNombres(x.libero)));
  try{n.push(...Object.values(JSON.parse(store.get(KEYS.signatureNames,'{}'))).map(Registro.persona))}catch(e){}
  const v=new Set();return n.filter(x=>{const k=aTexto(x);if(!k||v.has(k))return false;v.add(k);return true}).slice(0,8);
}
const partirNombres=t=>String(t||'').split(',').map(x=>x.trim()).filter(Boolean);
/* Tocar un nombre lo agrega o lo quita; donde solo cabe uno, lo cambia. */
function pintarNombres(campo,varios){
  const caja=$(campo+'Nombres'),puestos=partirNombres($(campo).value).map(aTexto);
  caja.innerHTML=nombresConocidos().map(n=>'<button type="button" aria-pressed="'+puestos.includes(aTexto(n))+'">'+esc(n)+'</button>').join('');caja.hidden=!caja.innerHTML;
  [...caja.children].forEach(b=>{b.onclick=()=>{
    const n=b.textContent,l=partirNombres($(campo).value),esta=l.some(x=>aTexto(x)===aTexto(n));
    $(campo).value=esta?l.filter(x=>aTexto(x)!==aTexto(n)).join(', '):(varios?l.concat(n):[n]).join(', ');
    $(campo).dispatchEvent(new Event('input'));
  }});
}
/* Aviso de que lo que está abierto corrige un folio que ya existe. */
function pintarCorreccion(){
  const e=!isDaily()&&Preventivos.ver(Runtime.captura),t=e&&e.revision?'Está corrigiendo '+e.folio+'. Conserva el folio y sale como revisión '+(e.p||e.revision+1)+'.':'';
  document.querySelectorAll('[data-correccion]').forEach(x=>{x.textContent=t;x.hidden=!t});
}

/* ---------- Hoja que sube desde abajo. Atrás la cierra sin volver a pintar la pantalla ---------- */
let hojaSigue=null;
function abrirHoja(html){
  const t=$('hoja'),ya=!t.hidden;t.firstElementChild.innerHTML=html;t.hidden=false;
  if(!ya)history.pushState({...(history.state||{}),hoja:1},'');
  t.firstElementChild.scrollTop=0;t.firstElementChild.focus();
}
function cerrarHoja(luego){hojaSigue=luego||null;history.back()}
addEventListener('popstate',e=>{
  const t=$('hoja');if(t.hidden)return;
  e.stopImmediatePropagation();t.hidden=true;t.firstElementChild.innerHTML='';const f=hojaSigue;hojaSigue=null;if(f)f();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('hoja').hidden)cerrarHoja()});
const hojaAlto=(titulo,sub)=>'<div class="plano-hoja-alto"><div><h2 id="hojaTitulo">'+esc(titulo)+'</h2><p>'+esc(sub)+'</p></div><button type="button" class="iconbtn" aria-label="Cerrar" onclick="cerrarHoja()">×</button></div>';
const hojaDato=(t,v,nota)=>'<div class="plano-dato"><span>'+esc(t)+'</span><b>'+esc(v)+(nota?'<small>'+esc(nota)+'</small>':'')+'</b></div>';

/* ---------- Historial: revisiones y envío ---------- */
async function verRevision(id,rev){
  let r=null;try{r=await Preventivos.leer(id,rev)}catch(e){toast(e.message);return}
  if(!r){const e=Preventivos.ver(id);alert(Preventivos.noEncontrado(e&&e.folio||'esa revisión'));return}
  const filas=(r.filas||[]).filter(f=>f[2]!==3&&f[2]!==4&&f[2]!==5),archivo=(r.archivos||[]).find(a=>/\.pdf$/i.test(a.name))||(r.archivos||[])[0];
  abrirHoja(hojaAlto(r.registro.folio,'Revisión '+r.revision+(r.registro.estado==='no_liberada'?' · No liberada':''))
    +'<div class="confirm-summary">'+filas.map(f=>f[2]===1?'<div class="h2">'+esc(f[0])+'</div>':'<div class="row"><span>'+esc(f[0])+'</span><b>'+esc(f[1]||'—')+'</b></div>').join('')+'</div>'
    +(archivo&&Bridge.has('openSavedReport')?'<div class="plano-acciones"><button type="button" class="btn btn-p" id="hojaArchivo">Abrir archivo</button></div>':''));
  const b=$('hojaArchivo');if(b)b.onclick=()=>{if(Bridge.openSavedReport(archivo.name,archivo.mime)!=='ok')toast('No se pudo abrir el archivo. Compruebe que siga en Descargas/Chiaplast.')};
}
function pintarEnvio(){const b=$('enviarPreventivos');if(b)b.textContent='Enviar archivo a Statistics ('+Registro.vigentes(Preventivos.lista()).length+')'}
async function enviarPreventivos(){
  const b=$('enviarPreventivos');b.disabled=true;
  try{
    const {archivo:a,faltan}=await Preventivos.armar(),d=new Date(),n=Registro.vigentes(a.registros).length,otros=a.total-n;
    if(faltan)alert(Preventivos.noEncontrado(faltan+(faltan===1?' preventivo':' preventivos'))+(a.total?'\n\nEl archivo sale con lo demás.':''));
    if(!a.total){if(!faltan)toast('Todavía no hay preventivos que enviar.');return}
    LastExports.length=0;
    const modo=await exportReport(new Blob([JSON.stringify(a)],{type:'application/json'}),'Preventivos-Informes-'+fechaLocal().replaceAll('-','')+'-'+pad(d.getHours())+pad(d.getMinutes())+'.json','application/json');
    toast((modo==='android-saved'?'Guardado en Descargas/Chiaplast: ':'Archivo listo: ')+n+(n===1?' preventivo.':' preventivos.')+(otros?' También '+(otros===1?'va 1 que ya no cuenta.':'van '+otros+' que ya no cuentan.'):''));
    if(modo==='android-saved')shareLast(0);
  }catch(e){alert('No se hizo el archivo. '+(e&&e.message||''))}
  finally{b.disabled=false;pintarEnvio()}
}
