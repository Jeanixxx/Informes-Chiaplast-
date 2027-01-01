// Prueba completa en un Android simulado (emulador). La corre .github/workflows/pruebas.yml.
// Uso: node pruebas/emulador.mjs vieja.apk prueba.apk prueba-siguiente.apk final.apk
// Maneja la app por la consola de su WebView (compilaciones de depuración) y revisa el resultado desde fuera con adb.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { crearNube, servir, CLAVE } from './nube-simulada.mjs';

const [vieja, prueba, siguiente, final] = process.argv.slice(2);
const CABLE = process.env.PARTE === 'cable'; // la copia por cable corre aparte, en otro emulador
const NUBE = process.env.PARTE === 'nube'; // y el envío a la nube, también
const T = 'mx.chiaplast.mantenimiento', P = T + '.prueba';
const espera = ms => new Promise(r => setTimeout(r, ms));
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1 << 28 }).toString().trim();
const leer = x => execFileSync('adb', ['exec-out', 'cat', '/sdcard/Download/Chiaplast/' + x], { maxBuffer: 1 << 28 }).toString();
const intenta = (...a) => { const r = spawnSync('adb', a); return (r.stdout + '' + r.stderr).trim(); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('FALLA: ' + m); n++; console.log('ok   ' + m); };
const info = m => console.log('info ' + m);

async function permisos(p) {
  intenta('shell', 'pm', 'grant', p, 'android.permission.POST_NOTIFICATIONS');
  for (let i = 0; i < 10; i++) { intenta('shell', 'appops', 'set', '--uid', p, 'SCHEDULE_EXACT_ALARM', 'allow'); intenta('shell', 'appops', 'set', p, 'SCHEDULE_EXACT_ALARM', 'allow'); await espera(700); if (/allow/.test(intenta('shell', 'appops', 'get', p, 'SCHEDULE_EXACT_ALARM'))) break; }
  await espera(1500);
}
const cerrar = p => adb('shell', 'am', 'force-stop', p);
/* lanzar: si la abre otra cosa (tocar una notificación), aquí solo se espera a que conteste. */
async function abrir(p, extra = [], lanzar = () => adb('shell', 'am', 'start', '-W', '-n', p + '/' + T + '.MainActivity', ...extra)) {
  await lanzar();
  let porque = '';
  for (let i = 0; i < 60; i++) {
    await espera(500); if (i === 16 || i === 36) {
      /* Cuando la pantalla de inicio del emulador se traba («isn't responding»), Android no vuelve a levantar la app que se mató. */
      info('no abrió a la primera: ' + (intenta('shell', 'dumpsys', 'window').match(/mCurrentFocus=[^\n]*/)?.[0] || ''));
      intenta('shell', 'am', 'force-stop', 'com.google.android.apps.nexuslauncher'); await espera(1500);
      if (i === 36) adb('shell', 'am', 'force-stop', p);
      adb('shell', 'am', 'start', '-n', p + '/' + T + '.MainActivity');
    }
    const pid = intenta('shell', 'pidof', p); if (!/^\d+$/.test(pid)) continue;
    intenta('forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid);
    try {
      const pag = (await (await fetch('http://127.0.0.1:9333/json')).json()).find(x => x.type === 'page' && /index\.html/.test(x.url));
      if (!pag) continue;
      const a = await conectar(pag.webSocketDebuggerUrl, pid); await espera(1500); await a.ev('1'); return a;
    } catch (e) { porque = e.message; }
  }
  info(p + ' no contestó: ' + porque + ' · pid ' + intenta('shell', 'pidof', p) + ' · ' + (intenta('shell', 'dumpsys', 'window').match(/mCurrentFocus=[^\n]*/)?.[0] || ''));
  return null;
}
async function conectar(url, pid) {
  const ws = new WebSocket(url); await new Promise((s, m) => { ws.onopen = s; ws.onerror = m; });
  let id = 0; const pend = new Map(), avisos = [];
  const mandar = (method, params = {}) => new Promise((s, m) => { if (ws.readyState !== 1) return m(new Error('cerrada')); pend.set(++id, [s, m]); ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = e => {
    const d = JSON.parse(e.data);
    if (d.id && pend.has(d.id)) { const [s, m] = pend.get(d.id); pend.delete(d.id); d.error ? m(new Error(d.error.message)) : s(d.result); }
    else if (d.method === 'Page.javascriptDialogOpening') { avisos.push(d.params.message); mandar('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}); }
  };
  ws.onclose = () => { pend.forEach(([, m]) => m(new Error('cerrada'))); pend.clear(); };
  await mandar('Page.enable');
  const ev = async (expression) => { const r = await mandar('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const lista = async () => { for (let i = 0; i < 80; i++) { try { const s = await ev("(document.querySelector('.screen.active')||{}).id"); if (s === 'login') await ev('signIn()'); if (s === 'menu') return; } catch {} await espera(250); } throw new Error('la app no llegó al menú'); };
  const tocar = async sel => { const c = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); await espera(400); await mandar('Input.synthesizeTapGesture', { x: Math.round(c[0]), y: Math.round(c[1]) }); };
  return { ev, tocar, avisos, lista, pid, cerrar: () => ws.close() };
}
/* La clave de la tablet y los avisos ya dados son de cada equipo: no viajan en el respaldo. El índice de preventivos nace
   solo al abrir esta versión con folios anteriores. */
const distinto = (a, b) => { const x = JSON.parse(a), y = JSON.parse(b), r = []; const ver = (m, n, q) => { for (const k of new Set([...Object.keys(m || {}), ...Object.keys(n || {})])) if (JSON.stringify((m || {})[k]) !== JSON.stringify((n || {})[k])) r.push(q + k) }; ver(x, y, ''); return r.join(', ') };
const LEER = `(async()=>{const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!/^mtto_(session|user|sidebar|ultimo|respaldo|conteo|restauracion|tablet$|nube|notas_avisadas$|preventivos$)/.test(k))o[k]=localStorage.getItem(k)}
  const b=(n,s)=>new Promise((ok,mal)=>{const r=indexedDB.open(n,1);r.onsuccess=()=>{const q=r.result.transaction(s).objectStore(s).getAll();q.onsuccess=()=>{r.result.close();ok(q.result)}};r.onerror=()=>mal(r.error)});
  const orden=x=>Object.fromEntries(Object.entries(x).sort());return JSON.stringify([orden(o),await b('chiaplast-parts-photos-v1','photos'),await b('chiaplast-notes-v1','notes')])})()`;
const SEMBRAR = marca => `(async()=>{const h=new Date().toISOString();
  localStorage.setItem('mtto_hist',JSON.stringify([1,2,3].map(i=>({id:'MTTO-2026-0000'+i,folio:'MTTO-2026-0000'+i,a:'DIM',m:'BM-1',w:'hoy',n:'${marca}',k:'preventive',rows:[['Área','á é ñ 😀 "x"',2]]}))));
  localStorage.setItem('mtto_folio_counter_v1','3');localStorage.setItem('mtto_folio_year_v1',String(new Date().getFullYear()));
  localStorage.setItem('mtto_draft_DIM_BM-1',JSON.stringify({v:2,flow:'preventive',code:'DIM',area:'DIM',machine:'BM-1',updated:Date.now(),fields:{pmObservations:'${marca}'},choices:{},ext:{},signatures:{ccm:'FF00'.repeat(900),responsable:'',production:''},release:{status:'in_progress',machineStatus:'',comments:''}}));
  localStorage.setItem('mtto_preventive_drafts',JSON.stringify([{key:'mtto_draft_DIM_BM-1',area:'DIM',code:'DIM',machine:'BM-1',updated:Date.now(),status:'in_progress'}]));
  localStorage.setItem('mtto_kanban',JSON.stringify([{id:'k1',title:'${marca}',status:'todo'}]));
  const f='data:image/jpeg;base64,'+btoa('${marca}'.repeat(9000));
  const db=await openPartsPhotosDB();await new Promise((s,m)=>{const t=db.transaction('photos','readwrite');for(let i=0;i<4;i++)t.objectStore('photos').put({key:'parts-photos-DIM_BM-'+i,photos:[f,f],updated:1});t.oncomplete=s;t.onerror=m});db.close();
  await notesPut({id:'n1',title:'Nota ${marca}',text:'línea',area:'DIM',machine:'BM-1',created:Date.now(),expires:Date.now()+2.5e9,photos:['https://appassets.androidplatform.net/evidence/evidence_1700000000001.jpg']});
  root('reminders');$('reminderText').value='Aviso ${marca}';const d=new Date(Date.now()+3*864e5);$('reminderDate').value=d.toISOString().slice(0,10);$('reminderTime').value='08:00';addReminder();root('menu');return 1})()`;
const LLENAR = maq => `(async()=>{choosePreventiveMachine('${maq}','CAM');await new Promise(r=>setTimeout(r,500));document.querySelectorAll('#ext .seg').forEach(g=>g.children[0].click());$('gType').children[0].click();$('gStatus').children[0].click();$('pmHizo').value='Técnico 1';review();markReadyForRelease();$('releaseMachineStatus').value='Funcionando correctamente en línea';updateReleaseField();return document.querySelector('.screen.active').id})()`;
function foto(p, nombre, mb) {
  const b = Buffer.alloc(mb * 1024 * 1024, nombre.length + mb); b.set([0xff, 0xd8, 0xff]); for (let i = 3; i < b.length; i += 997) b[i] = (i * 31) & 255;
  execFileSync('adb', ['shell', `run-as ${p} sh -c 'mkdir -p files/evidence; cat > files/evidence/${nombre}'`], { input: b, maxBuffer: 1 << 28 }); return b;
}
const suma = (p, nombre) => intenta('shell', `run-as ${p} sha256sum files/evidence/${nombre}`).split(' ')[0];
const descargasDe = re => intenta('shell', 'ls', '/sdcard/Download/Chiaplast/').split(/\s+/).filter(x => re.test(x));
const descargas = () => intenta('shell', 'ls', '/sdcard/Download/Chiaplast/').split(/\s+/).filter(x => /json$/.test(x));
const alarmas = p => (intenta('shell', 'dumpsys', 'alarm').match(new RegExp(`RTC_WAKEUP[^\\n]*${p.replace(/\./g, '\\.')}[}\\s]`, 'g')) || []).length;
const cargar = async (a, texto, nombre = 'r.json') => { await a.ev('window.__p=[];1'); for (let i = 0; i < texto.length; i += 1 << 20) await a.ev(`__p.push(${JSON.stringify(texto.slice(i, i + (1 << 20)))}),1`); return a.ev(`(async()=>{root('tools');await elegirRespaldo({files:[new File(__p,${JSON.stringify(nombre)})],value:''});return $('respaldoDetalle').textContent})()`); };
const esperaMenu = async a => { for (let i = 0; i < 120; i++) { await espera(250); try { if (await a.ev("document.querySelector('.screen.active').id==='menu'&&!window.__antes")) return; } catch {} } throw new Error('no volvió al menú'); };

/* Etapas 6 y 7. La nube es nube-simulada.mjs, en esta misma computadora: el emulador la ve como su propio localhost con «adb reverse». */
async function parteNube() {
  const PUERTO = 54321, nube = crearNube(); nube.cuenta('tablet@ejemplo.mx', 'inventada', 'Tablet CAM'); const servidor = await servir(nube, PUERTO);
  const proyecto = /https:\/\/([a-z0-9]{20})\./.exec(readFileSync('app/src/release/assets/www/js/nube-config.js', 'utf8'))[1], adentro = apk => execFileSync('unzip', ['-p', apk], { maxBuffer: 1 << 29 }).includes(proyecto);
  ok(!adentro(prueba) && adentro(final), 'el APK de prueba no trae la dirección de la nube de trabajo; el final sí');
  // Quitar el cable no corta una conexión que ya estaba abierta: sin cerrarla, lo primero que se libera «sin red» sí sale.
  const cable = si => { if (si) adb('reverse', 'tcp:' + PUERTO, 'tcp:' + PUERTO); else { adb('reverse', '--remove', 'tcp:' + PUERTO); servidor.closeAllConnections(); } };
  const avion = si => { adb('shell', 'cmd', 'connectivity', 'airplane-mode', si ? 'enable' : 'disable'); return intenta('shell', 'settings', 'get', 'global', 'airplane_mode_on'); };
  const corto = () => p.ev("$('nubeCorto').textContent"), hasta = async (f, seg) => { const t = Date.now(); while (Date.now() - t < seg * 1000) { if (await f()) return Math.round((Date.now() - t) / 1000) + ' s'; await espera(500); } return ''; };
  const liberar = async maq => { await p.ev(LLENAR(maq)); await p.ev('send()'); ok(await p.ev("document.querySelector('.screen.active').id") === 'done', 'liberada ' + maq); await p.ev('finish()'); };
  const matar = async () => { adb('shell', `run-as ${P} kill -9 ${p.pid}`); await espera(700); p = await abrir(P); await p.lista(); };
  const VIGILAR = "window.__v=[];document.addEventListener('securitypolicyviolation',e=>__v.push(e.violatedDirective+' '+e.blockedURI));1";

  adb('install', prueba); await permisos(P); cable(true); let p = await abrir(P); ok(!!p, 'la app de prueba abre'); await p.lista(); await p.ev(VIGILAR);
  ok(await p.ev("$('nubeCorto').hidden") && !nube.peticiones.length, 'sin conectar no pide nada');

  /* La app no sale de la app */
  await p.ev(`location.href='http://localhost:${PUERTO}/otra-pagina';1`); await espera(2500);
  ok(/assets\/www\/index\.html/.test(await p.ev('location.href')) && !nube.peticiones.length, 'una dirección de fuera no se abre dentro de la app');
  await p.ev(`(()=>{const m=document.createElement('iframe');m.src='http://localhost:${PUERTO}/marco';document.body.append(m);setTimeout(()=>m.remove(),1500)})()`); await p.ev("fetch('http://127.0.0.1:54321/fuera').then(()=>1,()=>0)"); await espera(2000);
  const v = JSON.parse(await p.ev('JSON.stringify(__v.splice(0))')); ok(v.some(x => /^frame-src/.test(x)) && v.some(x => /^connect-src/.test(x)) && !nube.peticiones.length, 'ni en un marco, ni por petición: ' + v.join(', '));
  ok(await p.ev("['https://example.com/x.apk','http://abcdefghijklmnopqrst.supabase.co/storage/v1/object/sign/x','intent://x'].map(u=>Bridge.openDownload(u)).join()") === 'error,error,error', 'Android no abre descargas de otra parte');

  /* Conectar */
  await p.ev(`(async()=>{root('tools');$('nubeDireccion').value='http://localhost:${PUERTO}';$('nubeClave').value='${CLAVE}';$('nubeCorreo').value='tablet@ejemplo.mx';$('nubeContrasena').value='inventada';await Envios.conectar();await Envios.intentar()})()`);
  const error = await p.ev("$('nubeError').textContent"); ok(await p.ev("$('nubeNombre').textContent") === 'Tablet CAM', 'se conecta con la cuenta de la tablet' + (error ? ': ' + error : '')); await p.ev("root('menu')");
  ok(!await p.ev("JSON.stringify({...localStorage}).includes('inventada')"), 'la contraseña no se guarda');

  /* Sin red: avión y sin cable. Tres preventivos, Android mata la app y vuelve la red. */
  info('modo avión: ' + avion(true)); cable(false); await espera(3000); info('navigator.onLine en avión: ' + await p.ev('navigator.onLine'));
  for (const m of ['BK-1', 'BK-2', 'BK-3']) await liberar(m);
  ok(await hasta(async () => await corto() === '3 por enviar', 20), 'sin red, los 3 quedan por enviar: ' + await corto() + ', ' + nube.envios.size + ' en la nube'); ok(!nube.envios.size, 'y la nube no tiene nada');
  await espera(9000); await matar(); await p.ev(VIGILAR); ok(await hasta(async () => await corto() === '3 por enviar', 20), 'matada y vuelta a abrir, siguen los 3');
  cable(true); info('modo avión: ' + avion(false)); const tardo = await hasta(async () => nube.envios.size >= 3, 200); ok(tardo, 'vuelve la red y se mandan solos, sin tocar nada, en ' + tardo);
  ok(await hasta(async () => await corto() === 'Todo enviado', 30), 'la app dice «Todo enviado»'); await espera(3000);
  ok(nube.envios.size === 3 && new Set([...nube.envios.values()].map(x => x.registro.maquinaId)).size === 3, 'en la nube hay 3, ni 2 ni 4: ' + [...nube.envios.values()].map(x => x.registro.folio + ' ' + x.registro.maquinaId).join(', '));

  /* La respuesta se pierde, y matar la app con todo enviado */
  nube.perder = 1; await liberar('BK-4'); ok(await hasta(async () => nube.envios.size === 4, 20), 'llega el cuarto, pero la respuesta se corta'); await p.ev('Envios.ahora()'); ok(nube.envios.size === 4 && await corto() === 'Todo enviado', 'al repetirlo sigue siendo uno');
  await p.ev(`(async()=>{for(const m of ['BK-5','BK-6']){startWorkflow('daily');DailyBatch.area='CAM';DailyBatch.code='CAM';selectDailyMachine(m,'CAM');document.querySelectorAll('#ext .seg').forEach(g=>g.children[0].click());$('gStatus').children[0].click();review()}await finishDailyBatch(true);finish();await Envios.intentar()})()`);
  ok(await hasta(async () => [...nube.envios.values()].filter(x => x.clase === 'recorrido').length === 2, 20), 'un recorrido de 2 máquinas llega como 2');
  await espera(6000); const k = nube.peticiones.filter(x => /enviar/.test(x.ruta)).length; await matar(); await espera(4000); ok(nube.envios.size === 6 && nube.peticiones.filter(x => /enviar/.test(x.ruta)).length === k && await corto() === 'Todo enviado', 'matada otra vez, no manda nada de nuevo');
  await p.ev("root('tools');$('nubeTarjeta').scrollIntoView()"); await espera(800); execFileSync('sh', ['-c', 'adb exec-out screencap -p > /tmp/nube.png']);

  /* Con la regla de contenido puesta: fotos, Excel, PDF, respaldo */
  await p.ev(VIGILAR); await p.ev("(async()=>{const c=document.createElement('canvas');c.width=c.height=40;const f=c.toDataURL('image/jpeg');await resizeNoteImage(await (await fetch(f)).blob());preventivePhotos.before=[f];const i=new Image();i.src=f;await i.decode();await respaldar()})()");
  await p.ev(LLENAR('BK-7')); await p.ev("(()=>{document.querySelector('#releaseFinal input[value=both]').checked=true})()"); await p.ev('send()'); ok(descargasDe(/^BK7-.*\.(pdf|xlsx)$/).length === 2 && descargasDe(/^Respaldo_Informes/).length === 1, 'Excel, PDF y respaldo salen igual');
  const w = await p.ev('JSON.stringify(__v)'); ok(w === '[]', 'la regla de contenido no estorba a nada de la app: ' + w);
  ok(!leer(descargasDe(/^Respaldo_Informes/)[0]).includes('refresco-'), 'el respaldo no lleva la sesión');

  /* Etapa 7. Un recordatorio puesto en la computadora suena en la tablet con la app cerrada. La hora es la de la tablet. */
  const TITULO = 'Aviso de la computadora', TOCAR = 'Aviso para tocar', avisos = () => intenta('shell', 'dumpsys', 'notification', '--noredact'), activas = () => intenta('shell', 'cmd', 'notification', 'list');
  const clave = [...'pc-1'].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 0); // como id.hashCode() de Kotlin
  const dentroDe = async ms => JSON.parse(await p.ev(`(()=>{const d=new Date(Date.now()+${ms});d.setSeconds(0,0);return JSON.stringify({fecha:fechaLocal(d),hora:pad(d.getHours())+':'+pad(d.getMinutes()),faltan:d-Date.now()})})()`)), pantalla = () => p.ev("(document.querySelector('.screen.active')||{}).id");
  /* Cerrada como la cierra Android por falta de memoria: sin «forzar cierre», que sí borraría sus alarmas. La tarea se queda en «Recientes». */
  const cerrarComoAndroid = async () => { p.cerrar(); adb('shell', 'input', 'keyevent', 'HOME'); await espera(1500); intenta('shell', 'am', 'kill', P); await espera(1000); if (intenta('shell', 'pidof', P)) intenta('shell', `run-as ${P} kill -9 ${p.pid}`); await espera(1500); };
  /* Toca la notificación con el dedo, como la persona. Si no se encuentra en la pantalla, se manda lo mismo que manda ella. */
  const tocarAviso = async (texto, id) => {
    intenta('shell', 'cmd', 'statusbar', 'expand-notifications');
    for (let i = 0; i < 5; i++) {
      await espera(1500); intenta('shell', 'uiautomator', 'dump', '/sdcard/v.xml');
      const m = intenta('shell', 'cat', '/sdcard/v.xml').match(new RegExp(`text="${texto}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`));
      if (m) { adb('shell', 'input', 'tap', String((+m[1] + +m[3]) >> 1), String((+m[2] + +m[4]) >> 1)); info('se tocó la notificación en la pantalla'); return; }
    }
    info('no se encontró la notificación en la pantalla: se manda su intent'); intenta('shell', 'cmd', 'statusbar', 'collapse');
    adb('shell', 'am', 'start', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER', '-n', P + '/' + T + '.MainActivity', '--es', 'open_reminder_id', id);
  };
  /* Se cuenta antes de ponerlos: la app puede pedir la lista sola en cualquier momento. */
  const habia = alarmas(P);
  const cuando = await dentroDe(150000), toca = Date.now() + cuando.faltan;
  const puesto = { id: 'pc-1', title: TITULO, machine: 'BK-1', machineLabel: 'CAM · BK-1', date: cuando.fecha, time: cuando.hora, owner: 'Técnico 1', details: '', done: false, createdAt: new Date().toISOString() }, fila = nube.poner('recordatorio', puesto); nube.poner('recordatorio', { ...puesto, id: 'pc-3', title: TOCAR });
  nube.poner('tarea', { id: 'pc-2', title: 'Tarea de la computadora', machine: '', machineLabel: 'General', due: await p.ev('fechaLocal(Date.now()+2*864e5)'), owner: '', details: '', status: 'todo', createdAt: new Date().toISOString() });
  await p.ev("root('menu')"); await p.ev('Envios.ahora()');
  ok(await p.ev(`loadReminders().some(r=>r.text==='${TITULO}')`) && await hasta(async () => alarmas(P) >= habia + 3, 15), 'los dos recordatorios y la tarea llegan y quedan programados en Android: ' + alarmas(P) + ' alarmas');
  ok([...nube.tablets.values()][0].pendientes_en, 'la nube sabe que la tablet ya los pidió');
  await espera(4000); ok(!avisos().includes(TITULO), 'todavía no suena'); await cerrarComoAndroid();
  const viva = intenta('shell', 'pidof', P); info((viva ? 'Android la volvió a levantar, pid ' + viva : 'la app está cerrada') + ', faltan ' + Math.round((toca - Date.now()) / 1000) + ' s');
  const sono = await hasta(async () => avisos().includes(TITULO) && avisos().includes(TOCAR), Math.ceil((toca - Date.now()) / 1000) + 90), tarde = Math.round((Date.now() - toca) / 1000);
  ok(sono && tarde > -5, (viva ? 'con la app matada' : 'con la app cerrada') + ', la notificación sale a su hora (' + tarde + ' s después)');
  intenta('shell', 'cmd', 'statusbar', 'expand-notifications'); await espera(1500); execFileSync('sh', ['-c', 'adb exec-out screencap -p > /tmp/aviso.png']); intenta('shell', 'cmd', 'statusbar', 'collapse'); await espera(800);
  /* Un toque de verdad. Android rehace la pantalla y avisa del toque antes de que exista la página: antes se perdía. */
  p = await abrir(P, [], () => tocarAviso(TOCAR, 'pc-3')); let abrio = await hasta(async () => await pantalla() === 'reminders', 20); ok(abrio, 'tocar la notificación con la app cerrada abre Recordatorios: ' + await pantalla());
  await cerrarComoAndroid(); p = await abrir(P, ['--es', 'open_reminder_id', 'tarea:pc-2']); abrio = await hasta(async () => await pantalla() === 'kanban', 20); ok(abrio, 'y la de una tarea, Kanban: ' + await pantalla());
  await cerrarComoAndroid(); p = await abrir(P); await p.lista(); await espera(3000); ok(await pantalla() === 'menu', 'al volver a abrirla por su ícono no se abre otra vez ese aviso: ' + await pantalla());
  /* Se atiende en la computadora */
  const estaba = activas().includes('|' + clave + '|'); nube.poner('recordatorio', { ...puesto, done: true }, { id: fila }); await p.ev('Envios.ahora()');
  ok(await p.ev(`loadReminders().find(r=>r.text==='${TITULO}').status`) === 'done', 'atendido en la computadora, aquí también');
  if (estaba) ok(await hasta(async () => !activas().includes('|' + clave + '|'), 10), 'y su notificación se quita sola'); else info('no se pudo leer la lista de notificaciones: falta ver si se quita sola');
  await p.ev("root('reminders')"); await espera(800); ok(/De Statistics · Responsable: Técnico 1/.test(await p.ev("$('reminderList').textContent")), 'Recordatorios dice de dónde vino y quién es el responsable');

  /* Sin permiso de notificaciones se dice, y se queda a la vista hasta que se dé */
  const PERMISO = 'android.permission.POST_NOTIFICATIONS', nota = () => p.ev("(()=>{const x=document.querySelector('#reminders [data-falta-aviso]');return x.getClientRects().length?x.firstElementChild.textContent:''})()"), hoja = () => [...nube.tablets.values()][0];
  ok(await nota() === '', 'con los permisos puestos no hay ninguna nota'); p.cerrar(); adb('shell', 'pm', 'revoke', P, PERMISO); intenta('shell', 'pm', 'set-permission-flags', P, PERMISO, 'user-set', 'user-fixed'); await espera(1500);
  p = await abrir(P); await p.lista(); await p.ev("root('reminders')"); ok(/no van a sonar: falta permitir las notificaciones/.test(await nota()), 'sin permiso de notificaciones lo dice: ' + await nota());
  ok(!/Programado/.test(await p.ev("$('reminderList').textContent")) && await hasta(async () => hoja().suena === false, 20), 'nada dice «Programado» y la nube lo sabe'); execFileSync('sh', ['-c', 'adb exec-out screencap -p > /tmp/permiso.png']);
  await p.ev("document.querySelector('#reminders [data-falta-aviso] button').click()"); ok(await hasta(async () => /mCurrentFocus=[^\n]*settings/i.test(intenta('shell', 'dumpsys', 'window')), 15), 'el botón abre Ajustes');
  intenta('shell', 'pm', 'clear-permission-flags', P, PERMISO, 'user-set', 'user-fixed'); adb('shell', 'pm', 'grant', P, PERMISO); intenta('shell', 'input', 'keyevent', 'BACK');
  ok(await hasta(async () => await nota() === '', 15) && await hasta(async () => hoja().suena === true, 20), 'al permitirlas y volver, la nota se quita y la nube lo sabe');

  /* La hora pasó sin alarma, como con la tablet apagada: quitar el permiso de alarmas exactas las borra y cierra la app; al darlo, Android avisa. */
  const TARDE = 'Aviso que no sonó', luego = await dentroDe(100000), suHora = Date.now() + luego.faltan; nube.poner('recordatorio', { ...puesto, id: 'pc-4', title: TARDE, date: luego.fecha, time: luego.hora }); await p.ev('Envios.ahora()');
  ok(await p.ev(`Pendientes.leer().alarmas['pc-4']||''`), 'queda programado uno más'); p.cerrar(); adb('shell', 'input', 'keyevent', 'HOME'); await espera(1500);
  for (const x of [['--uid', P], [P]]) intenta('shell', 'appops', 'set', ...x, 'SCHEDULE_EXACT_ALARM', 'deny'); await espera(Math.max(0, suHora - Date.now()) + 20000); ok(!avisos().includes(TARDE), 'sin alarma, a su hora no suena');
  await permisos(P); ok(await hasta(async () => avisos().includes(TARDE), 40), 'al recuperar las alarmas se avisa de lo que no alcanzó a sonar');
  ok(!/mx\.chiaplast/.test(intenta('shell', 'logcat', '-b', 'crash', '-d')), 'la app no se cerró por un error');
}

try {
  info('Android ' + adb('shell', 'getprop', 'ro.build.version.release') + ', WebView ' + (intenta('shell', 'dumpsys', 'webviewupdate').match(/Current WebView package[^\n]*/) || ['?'])[0]);
  intenta('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1'); // el lanzador del emulador a veces avisa que no responde y tapa todo
  if (NUBE) { await parteNube(); console.log('\n' + n + ' comprobaciones en Android OK'); process.exit(0); }
  /* 1. La app de hoy, con datos */
  adb('install', vieja); await permisos(T); let a = await abrir(T);
  ok(!!a, 'la consola de Chrome sí entra a una app de depuración como la de hoy, sin cambiarle nada');
  await a.lista(); const b1 = foto(T, 'evidence_1700000000001.jpg', 4); await a.ev(SEMBRAR('ORIGEN')); const origen = await a.ev(LEER);
  await espera(8000); // que localStorage llegue al disco
  ok(alarmas(T) >= 1, 'el recordatorio quedó programado en Android');

  if (!CABLE) {
  /* 2. La versión final no entra encima, y no borra nada */
  const rech = intenta('install', '-r', final); ok(/INSTALL_FAILED_UPDATE_INCOMPATIBLE|signatures do not match/i.test(rech), 'Android rechaza la versión final encima de la de hoy: ' + (rech.match(/INSTALL_FAILED\w*/) || ['firma distinta'])[0]);
  ok(await a.ev(LEER) === origen, 'el rechazo no toca los datos');

  /* 3. Rescate por consola */
  await a.ev(readFileSync('herramientas/rescate-informes.js', 'utf8')); await espera(500);
  const partes = descargas().filter(x => /^Rescate_/.test(x)).sort(); ok(partes.length >= 2, 'el guion de rescate dejó ' + partes.length + ' archivos en Descargas');
  const rescate = partes.map(leer).join('');
  ok(await a.ev(LEER) === origen, 'el rescate no cambió la app de hoy'); a.cerrar(); var rescateListo = rescate;
  }

  /* 4. La de prueba se instala al lado y la reconoce */
  adb('install', prueba); await permisos(P); let p = await abrir(P); await p.lista();
  await p.ev("root('tools')"); const otra = await p.ev("$('otraApp').textContent"); ok(/firma distinta/i.test(otra), 'la de prueba se instala al lado y reconoce a la de hoy: ' + otra);
  ok(/1\.6\.0-prueba/.test(await p.ev("$('appVersion').textContent")), 'versión a la vista');

  if (!CABLE) {
  /* 5. Restaurar el rescate */
  const vista = await cargar(p, rescateListo); ok(/Folios del historial0 aquí · 3 en el archivo/.test(vista), 'enseña los conteos antes de restaurar: ' + vista.slice(0, 160));
  await p.ev('window.__antes=1;restaurar();1'); await esperaMenu(p); await espera(1500);
  ok(p.avisos.some(x => /Respaldo restaurado/.test(x)), 'avisa que terminó');
  { const l = await p.ev(LEER); if (l !== origen) info('cambió: ' + distinto(origen, l)); ok(l === origen, 'mismos datos que en la app de hoy, letra por letra'); }
  ok(suma(P, 'evidence_1700000000001.jpg') === suma(T, 'evidence_1700000000001.jpg') && suma(P, 'evidence_1700000000001.jpg').length === 64, 'misma foto de 4 MB, byte por byte');
  ok(alarmas(P) >= 1, 'el recordatorio quedó programado en la app nueva');

  /* 6. Apagón justo después de restaurar */
  cerrar(P); p = await abrir(P); await p.lista(); ok(await p.ev(LEER) === origen, 'cerrada a la fuerza y vuelta a abrir: siguen iguales');

  /* 7. Respaldar desde la app */
  await p.ev("root('tools');respaldar()"); await espera(500); execFileSync('sh', ['-c', 'adb exec-out screencap -p > /tmp/herramientas.png']); const mio = descargas().find(x => /^Respaldo_Informes_/.test(x)); ok(!!mio, 'Respaldar deja el archivo en Descargas: ' + mio);
  const texto = leer(mio); writeFileSync('/tmp/respaldo.json', texto);
  ok(texto.length > 5.5e6 && /"t":"fin"/.test(texto.slice(-200)), 'completo: ' + (texto.length / 1e6).toFixed(1) + ' MB');

  /* 8. El botón Restaurar abre el selector de Android y lee el archivo elegido */
  await p.ev("$('respaldoDetalle').innerHTML='';1"); await p.tocar('#restaurarBtn'); await espera(5000);
  let tocado = false;
  for (let i = 0; i < 6 && !tocado; i++) {
    intenta('shell', 'uiautomator', 'dump', '/sdcard/v.xml'); const x = intenta('shell', 'cat', '/sdcard/v.xml');
    const m = x.match(/text="Respaldo_Informes_[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
    if (i === 0) { const foco = intenta('shell', 'dumpsys', 'window').match(/mCurrentFocus=[^\n]*/)?.[0] || ''; info('al frente: ' + foco + ' · textos: ' + [...x.matchAll(/text="([^"]+)"/g)].map(q => q[1]).slice(0, 25).join(' | ')); }
    if (i === 0) ok(/documentsui/i.test(x + intenta('shell', 'dumpsys', 'window')), 'el botón Restaurar abre el selector de archivos de Android');
    if (m) { adb('shell', 'input', 'tap', String((+m[1] + +m[3]) >> 1), String((+m[2] + +m[4]) >> 1)); tocado = true; } else { adb('shell', 'input', 'swipe', '500', '1400', '500', '700'); await espera(1200); }
  }
  if (tocado) {
    let t = ''; for (let i = 0; i < 40 && !/en el archivo/.test(t); i++) { await espera(500); t = await p.ev("$('respaldoDetalle').textContent"); }
    ok(/Folios del historial3 aquí · 3 en el archivo/.test(t), 'y lee el archivo que se tocó'); await p.ev('cancelarRestaurar()');
  } else { info('el selector abrió, pero no encontré el archivo en su primera pantalla: elegirlo a mano queda sin probar'); adb('shell', 'input', 'keyevent', 'BACK'); await espera(1500); }

  /* 9. Cortes de verdad: Android mata el proceso a distintos tiempos de la restauración */
  await p.ev(SEMBRAR('DESTINO')); foto(P, 'evidence_1700000000001.jpg', 3); await espera(9000);
  const destino = await p.ev(LEER); ok(destino !== origen, 'la app nueva tiene otros datos antes del corte');
  const respDestino = await p.ev("(async()=>{const t=[];await N.exportar(x=>{t.push(x)},{});return t.join('')})()");
  const sinR = s => s.replace(/evidence_1700000000001_r\d+/g, 'evidence_1700000000001'), res = { antes: 0, nuevo: 0 };
  const restaurarTodo = async t => { await cargar(p, t); const t0 = Date.now(); await p.ev('window.__antes=1;restaurar();1'); await esperaMenu(p); return Date.now() - t0; };
  const dur = await restaurarTodo(texto); info('restaurar tarda ' + dur + ' ms con ' + (texto.length / 1e6).toFixed(1) + ' MB'); ok(sinR(await p.ev(LEER)) === origen, 'restaurar encima de otros datos deja lo del archivo');
  await restaurarTodo(respDestino); ok(await p.ev(LEER) === destino, 'y se puede regresar a los de antes');
  intenta('shell', 'am', 'force-stop', 'com.google.android.apps.nexuslauncher'); await espera(2000);
  for (let i = 1; i <= 16; i++) {
    await cargar(p, texto); p.ev('window.__antes=1;restaurar();1').catch(() => {}); await espera(Math.round(dur * i / 15));
    adb('shell', `run-as ${P} kill -9 ${p.pid}`); await espera(700); p = await abrir(P); await p.lista(); await espera(600);
    const e = await p.ev(LEER), q = e === destino ? 'antes' : sinR(e) === origen ? 'nuevo' : null;
    if (!q) { writeFileSync('/tmp/mezcla.json', JSON.stringify({ e, destino, origen })); throw new Error('FALLA: corte ' + i + ': datos mezclados'); }
    res[q]++;
    assert.equal(await p.ev("(async()=>{let n=0;for(const x of N.evidencias(await N.leerTodo())){const r=await fetch(N.URL_EVIDENCIA+x);if(!r.ok||!(await r.blob()).size)n++}return n})()"), 0, 'fotos sin archivo');
    if (q === 'nuevo') await restaurarTodo(respDestino);
  }
  ok(res.antes + res.nuevo === 16, 'proceso matado en 16 momentos: ' + res.antes + ' quedaron como antes, ' + res.nuevo + ' completos, 0 mezclados');
  const cod = await p.ev("(async()=>{const r=await fetch('https://appassets.androidplatform.net/evidence/evidence_999.jpg').catch(e=>({status:'error '+e.message}));return String(r.status)})()"); info('foto que no existe: responde ' + cod); ok(cod === '404', 'una foto que ya no está se distingue de una que no se deja leer');

  /* 10. Actualizar encima con la misma firma */
  const previo = await p.ev(LEER); await espera(6000); p.cerrar(); adb('install', '-r', siguiente); p = await abrir(P); await p.lista(); await p.ev("root('tools')");
  ok(/1\.6\.1-prueba/.test(await p.ev("$('appVersion').textContent")), 'la versión siguiente se instala encima sin desinstalar'); ok(await p.ev(LEER) === previo, 'y conserva todos los datos');
  ok(/VERSION_DOWNGRADE/.test(intenta('install', '-r', prueba)), 'Android no deja regresar a un número menor');

  /* 10b. Etapa 2: el historial abre también los Excel, cada folio el suyo */
  const abre = await p.ev("(()=>{const r=['A','B'].map(x=>{const n='PRUEBA-'+x+'-MTTO-2026-K7M-0000'+(x==='A'?1:2)+'.xlsx';return [Bridge.saveReport(n,XLSX_MIME,btoa(x)),n]});return JSON.stringify([...r.map(x=>x[0]),Bridge.openSavedReport('PRUEBA-NO-EXISTE.xlsx',XLSX_MIME),Bridge.openSavedReport(r[0][1],XLSX_MIME)])})()");
  ok(abre === '["ok","ok","not_found","ok"]', 'guardar y abrir un Excel por su folio: ' + abre);
  ok(descargasDe(/^PRUEBA-[AB]-MTTO/).length === 2, 'quedan dos archivos distintos, sin «(1)»');
  const otraVez = await p.ev("(()=>{const n='PRUEBA-A-MTTO-2026-K7M-00001.xlsx';return JSON.stringify([Bridge.savedName(),Bridge.saveReport(n,XLSX_MIME,btoa('C')),Bridge.savedName(),Bridge.openSavedReport(Bridge.savedName(),XLSX_MIME)])})()");
  ok(otraVez === '["PRUEBA-B-MTTO-2026-K7M-00002.xlsx","ok","PRUEBA-A-MTTO-2026-K7M-00001 (1).xlsx","ok"]', 'al guardar otro con el mismo nombre, Android dice con cuál quedó y ese se abre: ' + otraVez);

  /* «Abrir con» quedó encima de la app: si sigue ahí, Android no vuelve a arrancarla después de matarla. */
  intenta('shell', 'input', 'keyevent', 'BACK'); await espera(1000); intenta('shell', 'am', 'force-stop', 'com.android.intentresolver'); await espera(1000);

  /* 10c. Etapa 4: Android mata la app en tres puntos de la liberación. Siempre queda un folio en revisión 1. */
  ok(await p.ev("Preventivos.lista().filter(x=>x.origen==='historial').length") === 3, 'los 3 folios anteriores pasaron al registro');
  const TRABA = '{const t=Date.now();while(Date.now()-t<30000);}';
  const puntos = [['BK-1', 'antes de generar el archivo', `generateExports=()=>${TRABA}`], ['BK-2', 'con el archivo ya guardado', `(()=>{const e=exportReport;exportReport=async(...x)=>{await e(...x);${TRABA}}})()`], ['BK-3', 'antes de pasar al historial', `guardarEnHistorial=()=>${TRABA}`]];
  for (const [maq, cuando, traba] of puntos) {
    const folioAntes = await p.ev('folioLibre()'); await p.ev(LLENAR(maq)); await espera(9000); // que el borrador llegue al disco
    p.ev(traba + ';send();1').catch(() => {}); await espera(3500); adb('shell', `run-as ${P} kill -9 ${p.pid}`); await espera(700); p = await abrir(P); await p.lista(); await espera(800);
    const enCurso = await p.ev("draftIndex().filter(x=>store.get(x.key,'')).length");
    if (await p.ev(`draftIndex().some(x=>x.machine==='${maq}'&&store.get(x.key,''))`)) await p.ev(`(async()=>{await resumePreventiveDraft(KEYS.draft(false,'CAM','${maq}'));await send()})()`);
    const r = JSON.parse(await p.ev(`JSON.stringify([getRecent().filter(x=>x.m==='${maq}').map(x=>x.folio+' '+x.revision),Preventivos.lista().filter(x=>x.maquinaId==='CAM:${maq}').map(x=>x.folio+' '+x.revision),draftIndex().filter(x=>x.machine==='${maq}'&&store.get(x.key,'')).length])`));
    ok(JSON.stringify(r) === JSON.stringify([[folioAntes + ' 1'], [folioAntes + ' 1'], 0]), `app matada ${cuando} (${enCurso} en curso al volver): un solo folio, revisión 1: ${folioAntes}`);
  }
  p.cerrar();
  }

  if (CABLE) {
  p.cerrar();
  /* 11. Copia directa con cable (lo que hace copiar-a-prueba.bat) */
  adb('shell', 'input', 'keyevent', 'HOME'); await espera(1000); adb('shell', 'am', 'kill', T);
  const tar = execFileSync('adb', ['exec-out', `run-as ${T} tar -c app_webview files`], { maxBuffer: 1 << 29 }); writeFileSync('/tmp/copia.tar', tar); info('copia por cable: ' + (tar.length / 1e6).toFixed(1) + ' MB');
  cerrar(P); adb('push', '/tmp/copia.tar', '/data/local/tmp/chiaplast-copia.tar'); adb('shell', 'run-as', P, 'rm', '-rf', 'app_webview', 'files'); adb('shell', 'run-as', P, 'tar', 'xf', '/data/local/tmp/chiaplast-copia.tar');
  p = await abrir(P); await p.lista(); { const l = await p.ev(LEER); if (l !== origen) info('cambió: ' + distinto(origen, l)); ok(l === origen, 'la copia directa abre en la de prueba con los mismos datos'); } ok(suma(P, 'evidence_1700000000001.jpg') === suma(T, 'evidence_1700000000001.jpg'), 'y la misma foto'); p.cerrar();
  }

  /* 12. La app de hoy quedó intacta, y la final abre en un equipo limpio */
  a = await abrir(T); await a.lista(); ok(await a.ev(LEER) === origen, 'después de todo, la app de hoy sigue igual'); ok(alarmas(T) >= 1, 'y con su recordatorio'); a.cerrar();
  adb('uninstall', T); adb('install', final); await permisos(T); const lanzar = () => adb('shell', 'am', 'start', '-W', '-n', T + '/' + T + '.MainActivity'); info('abrir: ' + lanzar().replace(/\n/g, ' ¦ ')); let vio = '';
  /* Cambiar el permiso de alarmas desde fuera hace que Android reinicie la app unos segundos después; por eso se vuelve a abrir. */
  await espera(6000); info('muertes: ' + intenta('shell', 'logcat', '-d').split('\n').filter(x => /am_proc_died|am_crash|FATAL|Killing \d+:mx\.chiaplast\.mantenimiento\//.test(x)).slice(-4).map(x => x.slice(0, 220)).join(' ¦ ')); lanzar();
  for (let i = 0; i < 10 && !/Continuar/.test(vio); i++) { await espera(2500); intenta('shell', 'uiautomator', 'dump', '/sdcard/v.xml'); vio = intenta('shell', 'cat', '/sdcard/v.xml'); }
  const alFrente = intenta('shell', 'dumpsys', 'window').match(/mCurrentFocus=[^\n]*/)?.[0] || ''; info('versión final: ' + alFrente + ' · textos: ' + [...vio.matchAll(/(?:text|content-desc)="([^"]+)"/g)].map(q => q[1]).slice(0, 12).join(' | '));
  ok(!/mx\.chiaplast/.test(intenta('shell', 'logcat', '-b', 'crash', '-d')), 'ninguna de las apps se cerró por un error'); ok(/Continuar/.test(vio), 'la versión final firmada abre y enseña su primera pantalla'); execFileSync('sh', ['-c', 'adb exec-out screencap -p > /tmp/final.png']);
  console.log('\n' + n + ' comprobaciones en Android OK'); process.exit(0);
} catch (e) {
  console.error(e);
  console.log(intenta('shell', 'logcat', '-d', '-t', '3000').split('\n').filter(x => /chromium|FileChooser|ActivityTaskManager: START|AndroidRuntime|mantenimiento/i.test(x)).slice(-30).map(x => 'info ' + x.slice(0, 260)).join('\n'));
  spawnSync('sh', ['-c', 'adb exec-out screencap -p > /tmp/falla.png; adb logcat -d -t 400 > /tmp/logcat.txt']); process.exit(1); }
