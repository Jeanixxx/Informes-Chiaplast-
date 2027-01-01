// Pruebas de Respaldar y Restaurar. Uso: node pruebas/respaldo.test.cjs   (necesita jsdom y fake-indexeddb)
const assert=require('assert').strict,{boot,Device,soltar}=require('./arnes.cjs');
const AHORA='2026-12-31T10:00:00-06:00';
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;console.log('ok   '+m)};
const igual=(a,b,m)=>{assert.deepEqual(a,b,m);n++;console.log('ok   '+m)};

/* Llena una tablet usando las pantallas reales. */
async function llenar(a){
  const dev=a.dev;
  for(const [area,maq] of [['DIM','BM-1'],['DIM','BM-2'],['BSL','BN-1']]){await a.prev(area,maq);a.fill();a.toRelease();a.fmt('both');await a.release();a.click('Volver al menú')}
  // borrador con firma, fotos y refacciones
  await a.prev('DIM','BM-1');a.fill();a.set('pmObservations','cambio de rodamiento de 2" · señal débil 😀');
  const row=a.w.document.querySelector('.parts-row');row.children[0].value='Rodamiento';row.children[1].value='2';row.children[0].dispatchEvent(new a.w.Event('input'));
  a.click('Tomar foto antes');await a.lastPhoto;a.click('Tomar foto después');await a.lastPhoto;a.click('Tomar fotografía');await a.lastPhoto;
  a.toRelease();a.set('ccmName','PERSONA UNO');a.sign('ccmSigPad');await a.sleep(20);a.ev('saveDraft()');
  // nota con foto nativa
  a.ev("root('menu');openNotes('DIM','BM-1')");a.set('noteTitle','Nota "uno"');a.set('noteText','línea 1\nlínea 2');a.ev('captureNotePhoto()');await a.lastPhoto;await a.ev('saveNote()');
  // recordatorio, tarea, trabajo especial con foto, semana, tablero
  a.ev("root('reminders')");a.set('reminderText','Engrasar');a.set('reminderDate','2027-01-05');a.set('reminderTime','08:00');a.ev('addReminder()');
  a.ev("root('kanban')");a.set('kanbanTitle','Pedir banda');a.ev('addKanbanTask()');
  a.ev('openSpecialWorks()');a.set('specialArea','DIM');a.ev('specialAreaChanged()');a.set('specialMachine','BM-2');const t=a.w.document.querySelector('[data-special-key="activitiesToDo"]');t.value='Alinear';a.ev("specialCapture('before')");await a.lastPhoto;a.ev('specialSavePending()');
  a.w.localStorage.setItem('mtto_weekly_calendar_v1',JSON.stringify({'2027-01-04':[{code:'DIM',name:'BM-1'},{code:'DIM',name:'BM-2'}]}));
  await a.sleep(60);assert.deepEqual(a.errs,[]);
}
const estado=async a=>{a.dev.quieto=true;const d=await a.ev('N.leerTodo()');a.dev.quieto=false;return JSON.parse(JSON.stringify(d))};
const conteo=async a=>JSON.parse(JSON.stringify(a.ev('N').contar(await estado(a))));
const archivo=(b,name='r.json')=>{b=Buffer.from(b);return {name,size:b.length,slice:(i,j)=>({arrayBuffer:async()=>new Uint8Array(b.subarray(i,j)).buffer})}};
const respaldar=async a=>{const k=a.dev.descargas.length;a.ev("root('tools')");a.click('Respaldar');for(let i=0;i<200&&a.ev('respaldoOcupado');i++)await a.sleep(5);return a.dev.descargas.slice(k).pop()};
const elegir=async(a,...fs)=>{a.ev("root('tools')");await a.ev('elegirRespaldo')({files:fs,value:''});return a.$('respaldoDetalle').textContent};
const detalle=a=>a.$('respaldoDetalle').textContent;
/* Reabre hasta que la app deja de pedir recarga, como haría Android. */
async function reabrir(dev,o={}){
  let a,v=0;
  for(;;){a=await boot(dev,{now:AHORA,wait:60,noLogin:true,vueltas:v,...o});if(!a.recargas)break;assert.ok(++v<4,'demasiadas recargas');a.close()}
  await a.sleep(90);if(a.$('login').classList.contains('active'))a.click('Continuar');return a;
}
const clonar=async(dev)=>{ // copia exacta de la tablet
  soltar();const d=new Device(dev.n);d.ls={...dev.ls};d.evidencia=new Map(dev.evidencia);d.alarmas={...dev.alarmas};
  for(const [nombre,al,id] of [['chiaplast-parts-photos-v1','photos','key'],['chiaplast-notes-v1','notes','id'],['chiaplast-preventivos-v1','preventivos','key'],['chiaplast-restauracion-v1','diario','id']]){
    const abrir=(f)=>new Promise((s,m)=>{const r=f.open(nombre,1);r.onupgradeneeded=()=>r.result.createObjectStore(al,{keyPath:id});r.onsuccess=()=>s(r.result);r.onerror=()=>m(r.error)});
    const x=await abrir(dev.idb),y=await abrir(d.idb),q=dev.quieto;
    const todo=await new Promise(s=>{const r=x.transaction(al).objectStore(al).getAll();r.onsuccess=()=>s(r.result)});
    await new Promise(s=>{const t=y.transaction(al,'readwrite');todo.forEach(v=>t.objectStore(al).put(v));t.oncomplete=()=>s()});x.close();y.close();
  }
  return d;
};

(async()=>{
  /* 1. Respaldar una tablet y restaurar en otra vacía */
  const A=new Device(),a=await boot(A,{now:AHORA});await llenar(a);
  const ca=await conteo(a);console.log('     conteo de origen',JSON.stringify(ca));
  ok(ca.folios===3&&ca.borradores>=1&&ca.firmas===1&&ca.notas===1&&ca.recordatorios===1&&ca.especiales===1&&ca.calendario===2&&ca.fotos>=5,'la tablet de prueba tiene de todo');
  ok(a.$('respaldoEstado').textContent.includes('Todavía no hay respaldo'),'antes del primer respaldo lo dice');
  const f=await respaldar(a);ok(!!f&&/^Respaldo_Informes_2026-12-31_\d{6}\.json$/.test(f.name),'el archivo queda en Descargas: '+f.name+' ('+f.b.length+' bytes)');
  ok(a.$('respaldoEstado').textContent==='Último respaldo: hoy.','queda la fecha del último respaldo');
  ok(a.$('appVersion').textContent==='Versión 1.5.0','la versión está a la vista');
  igual(await conteo(a),ca,'respaldar no cambia nada en el origen');
  const ea=await estado(a);
  const B=new Device(500),b=await boot(B,{now:AHORA});
  const txt=await elegir(b,archivo(f.b,f.name));ok(/Folios del historial\s*0 aquí · 3 en el archivo/.test(txt),'antes de restaurar enseña los dos conteos');
  igual((await conteo(b)).folios,0,'solo elegir el archivo no cambia nada');
  b.click('Restaurar este respaldo');for(let i=0;i<300&&!b.recargas;i++)await b.sleep(5);
  igual(b.recargas,1,'al terminar se recarga');b.close();
  const b2=await reabrir(B);
  igual(await conteo(b2),ca,'mismos conteos en la otra tablet');igual(await estado(b2),ea,'mismo contenido, letra por letra');
  ok([...A.evidencia].every(([k,v])=>!f.b.includes(k)||B.evidencia.get(k)?.equals(v)),'mismas fotografías nativas, byte por byte ('+B.evidencia.size+')');
  ok(/Respaldo restaurado/.test(b2.log.alerts[0]||''),'avisa al volver a abrir, con conteo');
  ok(Object.keys(B.alarmas).length===1,'el recordatorio queda programado otra vez');
  await b2.prev('DIM','BM-1');await b2.sleep(80);
  ok(b2.ev('Signatures.ccm.hex.length')>0&&b2.ev('preventivePhotos.before.length')===1&&b2.ev('preventivePhotos.after.length')===1&&b2.ev('partsPhotosDraft.length')===1&&b2.$('pmObservations').value.includes('😀'),'el formato en curso abre con firma, fotos, refacciones y texto');
  b2.fill();b2.toRelease();await b2.release();ok(/^MTTO-2026-\w+-00004$/.test(b2.json('mtto_hist')[0].folio),'el siguiente folio continúa');b2.close();

  /* 2. Archivos malos */
  const C=new Device(900),c=await boot(C,{now:AHORA});await llenar(c);const ec=await estado(c);let malos=0;
  const probarMalo=async(buf,que)=>{const t=await elegir(c,...[].concat(buf));assert.ok(/No se cambió nada/.test(t),que+': '+t.slice(0,90));assert.equal(c.ev('respaldoListo'),null);malos++};
  const L=f.b.length;
  for(let i=0;i<40;i++)await probarMalo(archivo(f.b.subarray(0,Math.floor(L*i/40))),'cortado '+i+'/40');
  for(const q of [2,3,10,60,90,140])await probarMalo(archivo(f.b.subarray(0,L-q)),'cortado a '+q+' del final');
  let paso=Math.max(1,Math.floor(L/300));
  for(let i=3;i<L;i+=paso){const x=Buffer.from(f.b);x[i]=x[i]===0x41?0x42:0x41;if(x.equals(f.b))continue;await probarMalo(archivo(x),'byte '+i+' cambiado')}
  const lin=f.b.toString().split('\n');
  await probarMalo(archivo(lin.filter((_,i)=>i!==3).join('\n')),'renglón quitado');
  await probarMalo(archivo([lin[0],lin[2],lin[1],...lin.slice(3)].join('\n')),'renglones cambiados de lugar');
  await probarMalo(archivo(f.b.toString()+lin[1]+'\n'),'algo después del final');
  for(const x of ['{}','[]','null','"a"','hola','','{"machines":[]}\n','%PDF-1.4'])await probarMalo(archivo(x),'ajeno');
  await probarMalo(archivo(f.b.toString().replace('"v":1','"v":2')),'formato más nuevo');
  igual(await estado(c),ec,malos+' archivos malos: ninguno cambió nada');c.close();

  /* 3. Fallas y cierres de golpe en cada paso */
  const D=new Device(1500),d=await boot(D,{now:AHORA});await llenar(d);
  d.ev("root('kanban')");d.set('kanbanTitle','Solo aquí');d.ev('addKanbanTask()');d.ev("localStorage.setItem('mtto_folio_counter_v1','9')");
  const ed=await estado(d);const alarmasD=Object.keys(D.alarmas).sort();d.close();
  const espera=JSON.parse(JSON.stringify(ea));espera.claves.mtto_folio_counter_v1='9';
  const intento=async(prep)=>{const X=await clonar(D);X.quieto=true;const x=await boot(X,{now:AHORA,wait:120});await elegir(x,archivo(f.b,f.name));X.quieto=false;X.paso=0;prep(X);const p=x.ev('restaurar()');
    for(let i=0;i<400&&!x.recargas&&!X.muerto&&x.ev('respaldoOcupado');i++)await x.sleep(3);await x.sleep(10);return {X,x}};
  const base=await intento(()=>{});const pasos=base.X.paso;base.x.close();
  {const y=await reabrir(base.X);igual(await estado(y),espera,'restaurar sobre datos existentes: queda lo del archivo y el folio no retrocede ('+pasos+' escrituras)');
   ok(base.X.descargas.some(z=>/^Antes_de_restaurar_/.test(z.name)),'antes guardó una copia de lo que había');
   const co=base.X.descargas.find(z=>/^Antes_de_restaurar_/.test(z.name));
   igual(Object.keys(base.X.alarmas).length,1,'se apagan los avisos de antes y queda el restaurado');
   const t=await elegir(y,archivo(co.b,co.name));y.click('Restaurar este respaldo');for(let i=0;i<300&&!y.recargas;i++)await y.sleep(5);y.close();const z=await reabrir(base.X);igual(await estado(z),{...ed,claves:{...ed.claves}},'con esa copia se regresa a lo de antes');z.close()}
  const cual=async(y,m)=>{const e=await estado(y);const s=JSON.stringify(e);if(s===JSON.stringify(ed))return'antes';if(s===JSON.stringify(espera))return'nuevo';
    try{assert.deepEqual(e,ed);return'antes'}catch(_){try{assert.deepEqual(e,espera);return'nuevo'}catch(_){assert.fail(m+': quedó mezclado')}}};
  const sanas=async(y,m)=>{const e=await estado(y);y.ev('N').evidencias(e).forEach(q=>assert.ok(y.dev.evidencia.has(q),m+': falta la foto '+q))};
  let res={antes:0,nuevo:0};
  for(let k=1;k<=pasos;k++){const {X,x}=await intento(X=>{X.golpe=k});assert.ok(X.muerto);x.close();X.golpe=0;const y=await reabrir(X);const q=await cual(y,'golpe '+k);await sanas(y,'golpe '+k);res[q]++;y.close()}
  ok(res.antes+res.nuevo===pasos,'cierre de golpe en cada uno de '+pasos+' pasos: '+res.antes+' quedaron como antes, '+res.nuevo+' completos, 0 mezclados');
  // localStorage llega tarde al disco: al morir se pierde lo último que se escribió ahí
  res={antes:0,nuevo:0};
  for(let k=1;k<=pasos;k++){const {X,x}=await intento(X=>{X.golpe=k});x.close();X.ls={...X.lsAntesDeTodo||D.ls};X.golpe=0;const y=await reabrir(X);const q=await cual(y,'disco tarde '+k);await sanas(y,'disco tarde '+k);res[q]++;y.close()}
  {const {X,x}=await intento(()=>{});x.close();X.ls={...D.ls};const y=await reabrir(X);igual(await cual(y,'x'),'nuevo','terminó, pero localStorage no alcanzó a llegar al disco: se vuelve a escribir desde el diario');y.close()}
  ok(res.antes+res.nuevo===pasos,'lo mismo con localStorage atrasado: '+res.antes+' como antes, '+res.nuevo+' completos, 0 mezclados');
  // la recuperación también se corta
  let dobles=0;
  for(const k of [Math.floor(pasos*.3),Math.floor(pasos*.6),pasos-2])for(let j=1;j<=pasos;j+=3){
    const {X,x}=await intento(X=>{X.golpe=k});x.close();X.paso=0;X.golpe=j;const y=await boot(X,{now:AHORA,wait:120,noLogin:true});y.close();X.golpe=0;const z=await reabrir(X);await cual(z,'doble '+k+'/'+j);await sanas(z,'doble');dobles++;z.close()}
  ok(dobles>20,'cortar también la recuperación, '+dobles+' combinaciones: 0 mezclados');
  // falla una escritura (sin espacio) pero la app sigue viva
  res={antes:0,nuevo:0};
  for(let k=1;k<=pasos;k++){const {X,x}=await intento(X=>{X.falla=k});x.close();X.falla=0;const y=await reabrir(X);res[await cual(y,'falla '+k)]++;await sanas(y,'falla '+k);y.close()}
  ok(res.antes>=pasos-1,'una escritura que falla en cada paso: '+res.antes+' de '+pasos+' regresan a lo de antes, '+res.nuevo+' completo');
  // sin espacio para la copia previa: ni empieza
  {const X=await clonar(D);const x=await boot(X,{now:AHORA});await elegir(x,archivo(f.b,f.name));X.espacio=5000;x.ev('restaurar()');await x.sleep(150);ok(/No se cambió nada/.test(detalle(x))&&!x.recargas,'sin espacio para la copia previa, no empieza');igual(await estado(x),ed,'y todo sigue igual');
   const g=await respaldar(x);ok(!g&&/No se hizo el respaldo/.test(detalle(x)),'sin espacio, respaldar lo dice y no deja archivo a medias');x.close()}

  /* 3b. Dos restauraciones seguidas, con cortes en la segunda */
  {const {X,x}=await intento(()=>{});x.close();const y=await reabrir(X);const uno=await estado(y);
   const co=X.descargas.find(z=>/^Antes_de_restaurar_/.test(z.name));y.close();let r2={antes:0,nuevo:0};
   for(let k=1;k<=60;k++){const Z=await clonar(X);Z.quieto=true;const z=await boot(Z,{now:AHORA,wait:120});await elegir(z,archivo(co.b,co.name));Z.quieto=false;Z.paso=0;Z.golpe=k;z.ev('restaurar()');
     for(let i=0;i<400&&!z.recargas&&!Z.muerto;i++)await z.sleep(3);const fin=!!z.recargas;z.close();Z.golpe=0;const w=await reabrir(Z),e=await estado(w);
     const m=[uno,ed].findIndex(q=>{try{assert.deepEqual(e,q);return true}catch(_){return false}});assert.ok(m>=0,'segunda restauración, golpe '+k+': mezclado');r2[m?'nuevo':'antes']++;w.close();if(fin)break}
   ok(r2.antes>10&&r2.nuevo>=1,'dos restauraciones seguidas con corte en la segunda: '+r2.antes+' como antes, '+r2.nuevo+' completa, 0 mezcladas')}
  /* 3c. Algo se guarda mientras se copian las fotos; y la app queda tapada */
  {const X=await clonar(D);const x=await boot(X,{now:AHORA});await elegir(x,archivo(f.b,f.name));const o=x.w.ChiaplastNative.evidenceFinish;let tapada=null;
   x.w.ChiaplastNative.evidenceFinish=()=>{tapada=!x.$('respaldoTapa').hidden;x.w.localStorage.setItem('mtto_kanban','[{"id":"z","title":"Capturada"}]');return o()};
   x.ev('restaurar()');for(let i=0;i<200&&x.ev('respaldoOcupado');i++)await x.sleep(5);
   ok(tapada===true&&x.$('respaldoTapa').hidden,'la app se tapa mientras restaura y se destapa al terminar');
   ok(!x.recargas&&/Algo se guardó/.test(detalle(x))&&x.w.localStorage.getItem('mtto_kanban').includes('Capturada'),'si algo se guardó mientras tanto, no restaura y no lo pierde');x.close()}
  /* 3d. Una foto que está pero no se deja leer detiene el respaldo */
  {const X=await clonar(D);const x=await boot(X,{now:AHORA});const o=x.w.fetch;let v=0;x.w.fetch=u=>String(u).includes('/evidence/')&&v++<2?Promise.reject(new Error('red')):o(u);
   const g=await respaldar(x);for(let i=0;i<300&&x.ev('respaldoOcupado');i++)await x.sleep(5);ok(X.descargas.length===1,'una falla pasajera al leer una foto se reintenta');ok(!/ya no estaban/.test(detalle(x)),'y no la da por perdida');
   const n0=X.descargas.length;x.w.fetch=u=>String(u).includes('/evidence/')?Promise.reject(new Error('red')):o(u);x.click('Respaldar');for(let i=0;i<600&&x.ev('respaldoOcupado');i++)await x.sleep(5);
   ok(X.descargas.length===n0&&/No se hizo el respaldo.*No se pudo leer/.test(detalle(x)),'si sigue sin leerse, no hay respaldo a medias y lo dice');x.close()}
  /* 3e. Sin espacio para terminar: no se entra a la app con datos a medias */
  {const {X,x}=await intento(X=>{X.golpe=14});x.close();X.golpe=0;const y=await boot(X,{now:AHORA,wait:200,noLogin:true,vueltas:3});
   ok(!y.$('respaldoTapa').hidden&&/Reintentar/.test(y.$('respaldoTapa').textContent)&&y.scr()==='splash','con una restauración que no puede terminar, la app se queda en Reintentar');y.close();
   const z=await reabrir(X);await cual(z,'tras reintentar');z.close()}

  /* 4. Foto con el mismo nombre y otro contenido */
  {const E=new Device(0),e=await boot(E,{now:AHORA});e.ev('takeX=1');const nom=[...A.evidencia.keys()].find(k=>f.b.includes(k)),otra=Buffer.from('otra foto distinta');E.evidencia.set(nom,otra);
   await elegir(e,archivo(f.b,f.name));e.click('Restaurar este respaldo');for(let i=0;i<300&&!e.recargas;i++)await e.sleep(5);e.close();const y=await reabrir(E);
   ok(E.evidencia.get(nom).equals(otra),'una foto existente con el mismo nombre no se pisa');await sanas(y,'renombrada');igual(await conteo(y),ca,'y el respaldo apunta al nombre nuevo');y.close()}

  /* 5. Avisos de 7 días y conteo tras actualizar */
  {const X=await clonar(A);X.ls={...A.ls,...a.dev.verLs()};const y=await reabrir(X,{now:'2027-01-08T11:00:00-06:00'});await y.sleep(700);
   ok(y.log.toasts.some(t=>/8 días sin respaldo/.test(t)),'a los 8 días avisa');y.ev("root('tools')");ok(/hace 8 días\. Haz uno nuevo/.test(y.$('respaldoEstado').textContent),'y lo dice en Herramientas');y.close();
   const z=await reabrir(X,{now:'2027-01-08T12:00:00-06:00'});await z.sleep(700);ok(!z.log.toasts.some(t=>/sin respaldo/.test(t)),'una vez al día, no en cada apertura');
   z.close();const h=JSON.parse(X.ls.mtto_hist);X.ls.mtto_hist=JSON.stringify(h.slice(0,1));const w=await reabrir(X,{now:'2027-01-08T13:00:00-06:00',version:'1.6.0'});
   ok(w.log.alerts.some(t=>/Folios del historial: 3 antes, 1 ahora/.test(t)),'si tras actualizar faltan folios, lo dice');w.close();
   const v=await reabrir(X,{now:'2027-01-08T14:00:00-06:00',version:'1.6.0'});ok(!v.log.alerts.length,'y no lo repite');v.close()}

  /* 6. Guion de rescate, pegado en una app sin los métodos nuevos */
  {const y=await boot(await clonar(D),{now:AHORA,viejo:true});const antes=await estado(y),fotos=[...y.dev.evidencia.keys()].length,cl=y.dev.verLs();
   y.w.console.log=y.w.console.table=()=>{};const fuente=require('fs').readFileSync(__dirname+'/../herramientas/rescate-informes.js','utf8').replace('TROZO=3*1024*1024','TROZO=20000');
   await y.w.eval(fuente);const ps=y.dev.descargas.filter(z=>/^Rescate_Informes_.*\.parte\d{3}\.json$/.test(z.name));ok(ps.length>2,'el rescate sale en partes ('+ps.length+')');
   igual([await estado(y),y.dev.evidencia.size,y.dev.verLs()],[antes,fotos,cl],'el rescate no cambia la app de origen');y.close();
   const z=await boot(new Device(),{now:AHORA});const t1=await elegir(z,...ps.slice(1).map(p=>archivo(p.b,p.name)));ok(/No se cambió nada/.test(t1),'si falta una parte, lo rechaza');
   await elegir(z,...ps.reverse().map(p=>archivo(p.b,p.name)));z.click('Restaurar este respaldo');for(let i=0;i<300&&!z.recargas;i++)await z.sleep(5);z.close();const w=await reabrir(z.dev);igual(await estado(w),ed,'el rescate se restaura completo en la app nueva, aunque se elijan las partes en desorden');await sanas(w,'rescate');w.close()}

  /* 7. Tablet nueva y navegador */
  {const y=await boot(new Device(),{now:AHORA});await y.sleep(700);ok(!y.log.toasts.length&&!y.log.alerts.length,'una tablet nueva no recibe avisos');const g=await respaldar(y);ok(g&&g.b.length<1500,'respaldo vacío válido');y.close()}
  {const y=await boot(new Device(),{now:AHORA,otra:{version:'1.0.2',codigo:77,depuracion:true,huella:'0011223344556677',mismaFirma:false}});y.ev("root('tools')");ok(/bajada de GitHub.*Firma distinta/.test(y.$('otraApp').textContent),'la compilación de prueba identifica la app de trabajo');y.close()}
  assert.deepEqual(a.errs,[]);a.close();
  console.log('\n'+n+' comprobaciones OK');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
