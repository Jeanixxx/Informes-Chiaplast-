/* ===== Respaldar y restaurar =====
   Respaldar solo lee. Restaurar primero revisa el archivo completo; después guarda una copia de lo que hay
   y anota en un diario (IndexedDB propia) el estado anterior y el nuevo. Si la app se cierra a la mitad,
   recuperarRestauracion() lo resuelve al volver a abrir: o queda todo lo anterior, o todo lo nuevo.
   El diario son tres registros: 'actual' (pequeño, se lee en cada arranque), 'antes' y 'despues' (los datos). */
const N=RespaldoNucleo;
const RESPALDO_CLAVES={ultimo:'mtto_ultimo_respaldo',desde:'mtto_respaldo_desde',aviso:'mtto_respaldo_aviso',conteo:'mtto_conteo_version',marca:'mtto_restauracion_marca'};
const RESPALDO_DIAS=7,DIA_MS=24*60*60*1000;
const APP_INFO=(()=>{try{return Bridge.has('appInfo')?JSON.parse(Bridge.appInfo()):{}}catch(e){return{}}})();
const appVersion=()=>APP_INFO.version||'web';
let respaldoOcupado=false,respaldoListo=null;

/* ---------- Salida: archivo en Descargas/Chiaplast ---------- */
function destinoRespaldo(nombre){
  if(Bridge.has('backupBegin')){
    const TROZO=512*1024;let cola='',total=0;
    const mandar=t=>{if(Bridge.backupAppend(t)!=='ok')throw new Error('No se pudo escribir el archivo. Revisa el espacio libre de la tablet.')};
    if(Bridge.backupBegin(nombre)!=='ok')throw new Error('Android no permitió crear el archivo en Descargas.');
    return {
      escribir(t){total+=t.length;cola+=t;while(cola.length>=TROZO){mandar(cola.slice(0,TROZO));cola=cola.slice(TROZO)}},
      cerrar(){
        if(cola)mandar(cola);cola='';
        const r=String(Bridge.backupFinish());
        if(r!=='ok:'+total)throw new Error('El archivo quedó incompleto. Revisa el espacio libre de la tablet.');
        return 'Descargas/Chiaplast';
      },
      cancelar(){try{Bridge.backupCancel()}catch(e){}}
    };
  }
  if(Bridge.available)throw new Error('Esta versión de Android no puede guardar el respaldo.');
  const partes=[];
  return {escribir(t){partes.push(t)},cancelar(){},cerrar(){
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(partes,{type:'application/json'}));a.download=nombre;
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);return 'las descargas del navegador';
  }};
}
async function guardarRespaldo(prefijo,avance){
  const nombre=prefijo+'_'+N.sello()+'.json',destino=destinoRespaldo(nombre);
  try{const r=await N.exportar(t=>destino.escribir(t),{version:appVersion(),avance});return {...r,nombre,lugar:destino.cerrar()}}
  catch(e){destino.cancelar();throw e}
}
/* Devuelve true si el archivo quedó completo. */
async function respaldar(){
  if(respaldoOcupado)return false;
  respaldoOcupar(true,'Respaldando…');respaldoDetalle('');
  try{
    const r=await guardarRespaldo('Respaldo_Informes',(i,n)=>respaldoOcupar(true,'Respaldando foto '+i+' de '+n+'…'));
    store.set(RESPALDO_CLAVES.ultimo,JSON.stringify({fecha:Date.now(),nombre:r.nombre,conteo:r.conteo}));
    respaldoDetalle('<p class="muted"><b>Respaldo guardado</b> en '+esc(r.lugar)+':<br>'+esc(r.nombre)+'</p>'+conteoHtml(r.conteo)
      +(r.faltan?'<p class="muted">'+r.faltan+' fotografía(s) ya no estaban en el dispositivo y no se pudieron copiar.</p>':'')
      +'<p class="muted">Pásalo a una computadora o memoria. Si solo está en este dispositivo, se pierde con él.</p>');
    toast('Respaldo guardado.');return true;
  }catch(e){respaldoDetalle('<p class="muted">No se hizo el respaldo. '+esc(e&&e.message||'Error desconocido.')+'</p>');toast('No se pudo guardar el respaldo.');return false}
  finally{respaldoOcupar(false);renderRespaldo()}
}

/* ---------- Entrada: leer y revisar el archivo completo ---------- */
const RESPALDO_MALO='Archivo incompleto o dañado. No se cambió nada.';
async function recorrerRenglones(archivos,hacer){
  const PASO=1024*1024,dec=new TextDecoder();let trozos=[];
  for(const a of archivos){
    for(let i=0;i<a.size;i+=PASO){
      let t=dec.decode(await a.slice(i,i+PASO).arrayBuffer(),{stream:true}),j;
      while((j=t.indexOf('\n'))>=0){trozos.push(t.slice(0,j));t=t.slice(j+1);const l=trozos.join('');trozos=[];await hacer(l)}
      if(t)trozos.push(t);
    }
  }
  const resto=trozos.join('');if(resto)await hacer(resto);
}
async function revisarRespaldo(lista){
  const archivos=[...lista].sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0),s=N.sumador();
  const d={claves:{},fotos:[],notas:[],preventivos:[]},ev=new Set();let inicio=null,fin=null,faltan=0;
  const mal=()=>{throw new Error(RESPALDO_MALO)};
  await recorrerRenglones(archivos,l=>{
    if(fin)mal();
    let o;try{o=JSON.parse(l)}catch(e){mal()}
    if(!o||typeof o!=='object')mal();
    if(!inicio){
      if(o.t!=='inicio'||o.formato!==N.FORMATO)throw new Error('Este archivo no es un respaldo de Informes. No se cambió nada.');
      if(o.v>N.V||Number(o.esquema)>STORAGE_VERSION)throw new Error('El respaldo se hizo con una versión más nueva de la app. Actualiza la app y vuelve a intentar. No se cambió nada.');
      inicio=o;
    }else if(o.t==='clave'){if(!N.esClave(o.k)||typeof o.v!=='string')mal();d.claves[o.k]=o.v}
    else if(o.t==='foto'){if(!o.r||typeof o.r.key!=='string')mal();(N.esPreventivo(o.r)?d.preventivos:d.fotos).push(o.r)}
    else if(o.t==='nota'){if(!o.r||typeof o.r.id!=='string')mal();d.notas.push(o.r)}
    else if(o.t==='evidencia'){if(!N.NOMBRE_EVIDENCIA.test(o.n)||typeof o.b!=='string'||!o.b||!/^[A-Za-z0-9+/]+={0,2}$/.test(o.b)||o.b.length%4)mal();ev.add(o.n)}
    else if(o.t==='falta')faltan++;
    else if(o.t==='fin'){const e=s.estado;if(o.lineas!==e.lineas||o.largo!==e.largo||o.suma!==e.suma)mal();fin=o;return}
    else mal();
    s.agregar(l);
  });
  if(!inicio||!fin)mal();
  return {archivos,inicio,datos:d,evidencias:[...ev],faltan,conteo:N.contar(d)};
}
async function elegirRespaldo(input){
  const archivos=[...(input.files||[])];if(!archivos.length||respaldoOcupado)return;
  respaldoListo=null;respaldoOcupar(true,'Revisando el archivo…');respaldoDetalle('');
  try{
    const r=await revisarRespaldo(archivos),aqui=N.contar(await N.leerTodo());
    respaldoListo=r;
    const viejas=r.datos.notas.filter(n=>!n.conservar&&!(Date.now()-n.created<30*DIA_MS)).length;
    respaldoDetalle('<p class="muted"><b>Respaldo del '+esc(new Date(r.inicio.creado).toLocaleString('es-MX',{dateStyle:'long',timeStyle:'short'}))+'</b>, versión '+esc(r.inicio.version||'—')+'.</p>'
      +conteoHtml(r.conteo,aqui)
      +(viejas?'<p class="muted">'+viejas+' nota(s) ya pasaron sus 30 días. La app avisará tres días antes de quitarlas; con «Conservar» se quedan.</p>':'')
      +'<p class="muted">Lo que hay en este dispositivo se cambia por lo del archivo. Antes se guarda una copia en Descargas/Chiaplast.</p>'
      +'<div class="reminder-actions"><button class="btn btn-p" type="button" onclick="restaurar()">Restaurar este respaldo</button><button class="btn btn-s" type="button" onclick="cancelarRestaurar()">Cancelar</button></div>');
  }catch(e){respaldoDetalle('<p class="muted">'+esc(e&&e.message||RESPALDO_MALO)+'</p>');toast('No se cambió nada.')}
  finally{input.value='';respaldoOcupar(false)}
}
function cancelarRestaurar(){respaldoListo=null;respaldoDetalle('');toast('No se cambió nada.')}

/* ---------- Diario de restauración ---------- */
function abrirDiario(){
  return new Promise((ok,mal)=>{
    const r=indexedDB.open('chiaplast-restauracion-v1',1);
    r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('diario'))r.result.createObjectStore('diario',{keyPath:'id'})};
    r.onsuccess=()=>ok(r.result);r.onerror=()=>mal(r.error||new Error('No se pudo preparar la restauración.'));
  });
}
/* Corre una transacción completa: si algo falla a la mitad se cancela entera. */
async function transaccion(db,almacen,modo,hacer){
  const tx=db.transaction(almacen,modo,{durability:'strict'});
  const fin=new Promise((ok,mal)=>{tx.oncomplete=()=>ok();tx.onerror=tx.onabort=()=>mal(tx.error||new Error('No se pudieron guardar los datos.'))});
  fin.catch(()=>{});let r;
  try{r=hacer(tx.objectStore(almacen))}catch(e){try{tx.abort()}catch(x){}throw e}
  await fin;return r?r.result:undefined;
}
async function conDiario(modo,hacer){
  const db=await abrirDiario();
  try{return await transaccion(db,'diario',modo,hacer)}finally{db.close()}
}
const leerDiario=(id='actual')=>conDiario('readonly',s=>s.get(id));
const anotarDiario=d=>conDiario('readwrite',s=>{s.put({...d,id:'actual'})});
const empezarDiario=(d,antes,despues)=>conDiario('readwrite',s=>{s.put({id:'antes',...antes});s.put({id:'despues',...despues});s.put({...d,id:'actual'})});
const borrarDiario=()=>conDiario('readwrite',s=>{s.delete('antes');s.delete('despues');s.delete('actual')});

async function escribirBase(base,registros){
  const db=await N.abrir(base);
  try{
    await transaccion(db,base.almacen,'readwrite',s=>{s.clear();registros.forEach(r=>s.put(r))});
    const n=(await N.leerBase(base)).length;if(n!==registros.length)throw new Error('No se guardaron todas las fotografías.');
  }finally{db.close()}
}
function escribirClaves(claves,marca){
  Object.keys(N.leerClaves()).forEach(k=>{if(!(k in claves))localStorage.removeItem(k)});
  /* Primero lo que se hace más chico, para no pasar por un punto que ocupe más que el inicio y el final. */
  const falta=k=>claves[k].length-(localStorage.getItem(k)||'').length;
  Object.keys(claves).sort((a,b)=>falta(a)-falta(b)).forEach(k=>localStorage.setItem(k,claves[k]));
  localStorage.setItem(RESPALDO_CLAVES.marca,marca);
  const hoy=N.leerClaves();
  if(Object.keys(hoy).length!==Object.keys(claves).length||Object.keys(claves).some(k=>hoy[k]!==claves[k]))throw new Error('No se guardaron todos los datos.');
}
async function poner(estado,marca){await escribirBase(N.BASES.fotos,estado.fotos);await escribirBase(N.BASES.notas,estado.notas);if(estado.preventivos)await escribirBase(N.BASES.preventivos,estado.preventivos);escribirClaves(estado.claves,marca)}

/* Fotografías nativas: se agregan sin tocar las que ya existen. Si el nombre está ocupado por otra foto, Android da uno nuevo. */
async function escribirEvidencias(r,nuevas){
  const cambios={};if(!r.evidencias.length)return cambios;
  if(!Bridge.has('evidenceBegin'))throw new Error('Este dispositivo no puede recibir las fotografías del respaldo.');
  const TROZO=512*1024,mal=()=>{throw new Error('No se pudieron guardar las fotografías. Revisa el espacio libre de la tablet.')};let i=0;
  await recorrerRenglones(r.archivos,l=>{
    if(l.indexOf('{"t":"evidencia"')!==0)return;
    const o=JSON.parse(l);respaldoOcupar(true,'Copiando foto '+(++i)+' de '+r.evidencias.length+'…');
    if(Bridge.evidenceBegin(o.n)!=='ok')mal();
    for(let j=0;j<o.b.length;j+=TROZO)if(Bridge.evidenceAppend(o.b.slice(j,j+TROZO))!=='ok'){Bridge.evidenceCancel();mal()}
    const [que,nombre]=String(Bridge.evidenceFinish()).split(':');
    if(!nombre||(que!=='nueva'&&que!=='igual'))mal();
    if(que==='nueva')nuevas.push(nombre);
    if(nombre!==o.n)[o.n,encodeURIComponent(o.n)].forEach(n=>{cambios[N.URL_EVIDENCIA+n]=N.URL_EVIDENCIA+encodeURIComponent(nombre)});
  });
  return cambios;
}
function quitarEvidencias(nombres){(nombres||[]).forEach(n=>{try{if(Bridge.has('deleteEvidence'))Bridge.deleteEvidence(N.URL_EVIDENCIA+n)}catch(e){}})}
function cambiarTexto(x,cambios){
  const de=Object.keys(cambios);if(!de.length)return x;
  if(typeof x==='string')return de.reduce((t,a)=>t.split(a).join(cambios[a]),x);
  if(Array.isArray(x))return x.map(y=>cambiarTexto(y,cambios));
  if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,cambiarTexto(v,cambios)]));
  return x;
}
/* El contador de folios nunca retrocede: un número ya usado en un PDF no se vuelve a dar. */
function cuidarFolio(nuevas,antes){
  const n=o=>({a:Number(o[KEYS.folioYear])||0,c:Number(o[KEYS.folioCounter])||0}),x=n(nuevas),y=n(antes);
  if(y.a>x.a||(y.a===x.a&&y.c>x.c)){nuevas[KEYS.folioYear]=String(y.a);nuevas[KEYS.folioCounter]=String(y.c)}
  return nuevas;
}
function mismosDatos(a,b){
  const j=x=>JSON.stringify(x),k=Object.keys(a.claves);
  return k.length===Object.keys(b.claves).length&&k.every(x=>a.claves[x]===b.claves[x])
    &&['fotos','notas','preventivos'].every(t=>a[t].length===b[t].length&&a[t].every((r,i)=>j(r)===j(b[t][i])));
}
async function restaurar(){
  const r=respaldoListo;if(!r||respaldoOcupado)return;
  respaldoOcupar(true,'Guardando copia de lo actual. No cierres la app…');
  const nuevasEv=[];let diario=false,antes=null;
  try{
    antes=await N.leerTodo();
    if(Object.values(N.contar(antes)).some(Boolean))await guardarRespaldo('Antes_de_restaurar');
    const cambios=await escribirEvidencias(r,nuevasEv);
    respaldoOcupar(true,'Restaurando. No cierres la app…');
    if(!mismosDatos(antes,await N.leerTodo()))throw new Error('Algo se guardó mientras se copiaban las fotos. Vuelve a intentar.');
    const despues={claves:cuidarFolio(cambiarTexto(r.datos.claves,cambios),antes.claves),fotos:cambiarTexto(r.datos.fotos,cambios),notas:cambiarTexto(r.datos.notas,cambios),preventivos:cambiarTexto(r.datos.preventivos,cambios)};
    const d={numero:Date.now().toString(36),estado:'aplicando',fecha:Date.now(),nuevasEv};
    await empezarDiario(d,antes,despues);diario=d;
    localStorage.setItem(RESPALDO_CLAVES.marca,d.numero+':aplicando');
    await poner(despues,d.numero+':aplicado');
    await anotarDiario({...d,estado:'aplicado'});
    location.reload();
  }catch(e){
    const motivo=e&&e.message||'Error desconocido.';
    if(diario){
      try{await revertir(diario);location.reload();return}
      catch(e2){detenerApp('La restauración se detuvo. Toca Reintentar para dejar todo como estaba.');return}
    }
    quitarEvidencias(nuevasEv);
    respaldoDetalle('<p class="muted">No se cambió nada. '+esc(motivo)+'</p>');respaldoOcupar(false);
  }
}
async function revertir(d){
  await poner(await leerDiario('antes'),d.numero+':revertido');
  await anotarDiario({...d,estado:'revertido'});
}

/* Con datos a medias no se entra a la app: lo que se capturara se perdería al terminar. */
function detenerApp(texto){
  respaldoTapar(texto+' No desinstales la app.','<button class="btn btn-p" type="button" onclick="sessionStorage.removeItem(\'restauracion_vueltas\');location.reload()">Reintentar</button>');
  return new Promise(()=>{});
}
/* Al abrir la app, antes que nada. localStorage llega al disco después que IndexedDB: por eso la marca se compara
   y, si no está, se vuelve a escribir desde el diario. El navegador puede tardar minutos en llevar localStorage al disco,
   por eso el diario se conserva un día. */
async function recuperarRestauracion(){
  let d;
  try{if(typeof indexedDB==='undefined'||!indexedDB)return;d=await leerDiario()}
  catch(e){if(/:aplicando$/.test(store.get(RESPALDO_CLAVES.marca,'')))return detenerApp('Hay una restauración a medias y no se pudo leer para terminarla.');return}
  if(!d)return;
  if(d.estado!=='aplicando'&&store.get(RESPALDO_CLAVES.marca,'')===d.numero+':'+d.estado){
    if(!d.avisado){
      const [van,otros]=await Promise.all((d.estado==='aplicado'?['despues','antes']:['antes','despues']).map(leerDiario));
      if(d.estado==='aplicado')Pendientes.callar();
      d.avisado=true;await anotarDiario(d).catch(()=>{});
      if(d.estado==='revertido')quitarEvidencias(d.nuevasEv);
      const ids=x=>{try{return JSON.parse(x.claves[KEYS.reminders]||'[]').map(i=>i.id)}catch(e){return[]}},quedan=new Set(ids(van));
      try{if(Bridge.has('cancelReminder'))ids(otros).filter(i=>!quedan.has(i)).forEach(i=>Bridge.cancelReminder(i))}catch(e){}
      recuperarRestauracion.aviso=d.estado;
    }
    /* Al abrir no hay restauración en marcha, así que aquí no se puede borrar el diario de otra. */
    try{sessionStorage.removeItem('restauracion_vueltas')}catch(e){}
    if(!(Date.now()-d.fecha<DIA_MS))await borrarDiario().catch(()=>{});
    return;
  }
  let vueltas=0;try{vueltas=Number(sessionStorage.getItem('restauracion_vueltas'))||0;sessionStorage.setItem('restauracion_vueltas',String(vueltas+1))}catch(e){}
  if(vueltas>=3)return detenerApp('Hay una restauración a medias y no hay espacio para terminarla. Libera espacio en la tablet.');
  try{
    if(d.estado==='aplicado')await poner(await leerDiario('despues'),d.numero+':aplicado');else await revertir(d);
  }catch(e){}
  location.reload();await new Promise(()=>{});
}

/* ---------- Pantalla (Herramientas) ---------- */
function respaldoOcupar(si,texto){
  respaldoOcupado=si;
  ['respaldarBtn','restaurarBtn'].forEach(id=>{const b=$(id);if(b)b.disabled=si});
  $('respaldoDetalle').querySelectorAll('button').forEach(b=>{b.disabled=si});
  respaldoTapar(si?texto:'');
  if(si)$('respaldoEstado').textContent=texto;else renderRespaldo();
}
/* Tapa toda la app mientras se respalda o restaura: nada se captura a la mitad. */
function respaldoTapar(texto,extra=''){
  const t=$('respaldoTapa');if(!t)return;
  t.hidden=!texto;t.firstElementChild.innerHTML=texto?'<p>'+esc(texto)+'</p>'+extra:'';
}
function respaldoDetalle(html){$('respaldoDetalle').innerHTML=html}
function conteoHtml(c,aqui){
  const filas=Object.keys(N.NOMBRES).filter(k=>c[k]||(aqui&&aqui[k]));
  if(!filas.length)return '<p class="muted">Sin registros.</p>';
  return '<div class="respaldo-conteo">'+filas.map(k=>'<div><span>'+esc(N.NOMBRES[k])+'</span><b>'+(aqui?esc(aqui[k])+' aquí · '+esc(c[k])+' en el archivo':esc(c[k]))+'</b></div>').join('')+'</div>';
}
const ultimoRespaldo=()=>{try{return JSON.parse(store.get(RESPALDO_CLAVES.ultimo,'null'))}catch(e){return null}};
/* Días sin respaldo: desde el último, o desde que esta versión vio registros por primera vez. */
function diasSinRespaldo(){
  const u=ultimoRespaldo(),desde=u&&u.fecha||Number(store.get(RESPALDO_CLAVES.desde,'0'))||0;
  return desde?Math.max(0,Math.floor((Date.now()-desde)/DIA_MS)):0;
}
function renderRespaldo(){
  const u=ultimoRespaldo(),dias=diasSinRespaldo(),tarde=dias>=RESPALDO_DIAS,cuando=dias===0?'hoy':dias===1?'hace 1 día':'hace '+dias+' días';
  const e=$('respaldoEstado');if(!e)return;
  e.textContent=u?'Último respaldo: '+cuando+'.'+(tarde?' Haz uno nuevo.':''):'Todavía no hay respaldo de este dispositivo.'+(tarde?' Haz uno ahora.':'');
  e.style.color=tarde?'var(--err)':'';
  $('appVersion').textContent='Versión '+appVersion();
  const o=APP_INFO.otra;
  $('otraApp').textContent=o?'La otra Chiaplast de esta tablet: versión '+o.version+' ('+o.codigo+'), '+(o.depuracion?(o.codigo===1?'de prueba, hecha en una computadora':'de prueba, bajada de GitHub'):'versión final')+'. '+(o.mismaFirma?'Misma firma que esta.':'Firma distinta a esta: no se puede actualizar encima.')+' Firma '+o.huella+'.':'';
}
/* Cada arranque: conteo tras actualizar, primer día con registros y aviso de respaldo atrasado. */
async function revisarRespaldoAlAbrir(){
  const c=N.contar(await N.leerTodo(true)),vigilar=['folios','preventivos','borradores','especiales','calendario','tablero','refacciones','tareas','recordatorios'];
  let previo=null;try{previo=JSON.parse(store.get(RESPALDO_CLAVES.conteo,'null'))}catch(e){}
  const anotar=x=>store.set(RESPALDO_CLAVES.conteo,JSON.stringify({version:appVersion(),conteo:x}));
  if(recuperarRestauracion.aviso){
    if(recuperarRestauracion.aviso==='aplicado')store.del(KEYS.notesWarned);
    if(recuperarRestauracion.aviso==='aplicado')alert('Respaldo restaurado.\n\n'+Object.keys(N.NOMBRES).filter(k=>c[k]).map(k=>N.NOMBRES[k]+': '+c[k]).join('\n'));
    else alert('La restauración no se completó. Todo quedó como estaba antes.');
  }else if(previo&&previo.version!==appVersion()&&previo.conteo){
    const menos=vigilar.filter(k=>(previo.conteo[k]||0)>c[k]);
    if(menos.length)alert('Después de actualizar hay menos registros que antes:\n\n'+menos.map(k=>N.NOMBRES[k]+': '+previo.conteo[k]+' antes, '+c[k]+' ahora').join('\n')+'\n\nNo borres nada. En Herramientas puedes restaurar un respaldo.');
  }
  anotar(c);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&!respaldoOcupado)N.leerTodo(true).then(d=>anotar(N.contar(d))).catch(()=>{})});
  if(!Object.values(c).some(Boolean))return;
  if(!store.get(RESPALDO_CLAVES.desde,''))store.set(RESPALDO_CLAVES.desde,String(Date.now()));
  const hoy=new Date().toDateString(),dias=diasSinRespaldo();
  if(dias>=RESPALDO_DIAS&&store.get(RESPALDO_CLAVES.aviso,'')!==hoy){store.set(RESPALDO_CLAVES.aviso,hoy);setTimeout(()=>toast('Llevas '+dias+' días sin respaldo. Hazlo en Herramientas.'),600)}
}
