// Fotos de las pantallas con datos inventados, para revisar el aspecto. Uso: node pruebas/fotos.mjs <carpeta www> <prefijo>
// La foto sale en el registro como texto (base64). Necesita Playwright.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { crearNube, servir, CLAVE } from './nube-simulada.mjs';
const [, , www, prefijo] = process.argv, TIPO = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const s = createServer(async (q, r) => { try { const n = q.url.split('?')[0], x = await readFile(join(www, n)); r.writeHead(200, { 'content-type': TIPO[extname(n)] || 'application/octet-stream' }); r.end(x); } catch { r.writeHead(404).end(); } }).listen(0);
await new Promise(r => s.once('listening', r));
const b = await chromium.launch({ args: ['--no-sandbox'] });
for (const [tam, width, height, colorScheme] of [['tel', 412, 892, 'light'], ['tab', 1280, 800, 'light'], ['oscuro', 412, 892, 'dark']]) {
  const c = await b.newContext({ viewport: { width, height }, colorScheme, timezoneId: 'America/Mexico_City', locale: 'es-MX' }), p = await c.newPage();
  p.on('dialog', d => d.accept()); p.on('pageerror', e => console.log('error de la página: ' + e.message));
  await p.goto(`http://localhost:${s.address().port}/index.html`); await p.waitForTimeout(2200);
  const foto = async n => { await p.waitForTimeout(700); const x = await p.screenshot({ type: 'jpeg', quality: 62 }); console.log(`FOTO ${prefijo}-${tam}-${n} ${x.toString('base64')}`); };
  const ya = f => p.evaluate(t => (0, eval)(t), f).catch(e => console.log('no se pudo: ' + f + ' ' + e.message));
  await foto('entrada'); await ya('signIn()'); await p.waitForTimeout(300);
  await foto('inicio');
  await ya("startWorkflow('preventive')"); await foto('areas');
  await ya("choosePreventiveMachine('BM-1','DIM')"); await p.waitForTimeout(400); await foto('formato');
  await ya("(()=>{const b=document.querySelectorAll('#ext .seg button');[0,4,6,9,12].forEach(i=>b[i]&&b[i].click());document.querySelector('#ext').scrollIntoView()})()"); await foto('puntos');
  await ya('openPreventiveBoard()'); await foto('tablero');
  await ya('openWeeklyCalendar()'); await foto('semana');
  await ya("root('tools')"); await foto('ajustes');
  if (await p.evaluate(() => !!globalThis.dibujarPlano)) { await ya('openPlano()'); await foto('plano'); await ya("[...document.querySelectorAll('.plano-areas button')].find(b=>/^CAM/.test(b.textContent)).click()"); await foto('plano-area'); }
  /* Etapa 4: el registro. En la versión de antes estas funciones no existen y solo queda el aviso. */
  const liberar = (code, maq, estado, ccm = '') => ya(`(async()=>{resetRuntime('preventive');choosePreventiveMachine('${maq}','${code}');await new Promise(r=>setTimeout(r,300));document.querySelectorAll('#ext input').forEach((i,k)=>{i.value=String(150+k)});document.querySelectorAll('#ext .seg').forEach(g=>g.children[0].click());$('gType').children[0].click();$('gStatus').children[0].click();$('pmHizo').value='Técnico 1, Técnico 2';review();markReadyForRelease();$('releaseLibero').value='Persona A';$('releaseMachineStatus').value='${estado}';$('ccmApproval').value='${ccm}';updateReleaseField();await send()})()`);
  if (await p.evaluate(() => { try { return !!(0, eval)('Preventivos'); } catch { return false; } })) {
    await liberar('DIM', 'BM-1', 'Funcionando correctamente en línea'); await liberar('BSL', 'BSL-3', 'No funciona / requiere ajuste', 'No aprobado'); await foto('hecho-no-liberada');
    await ya("(async()=>{await Preventivos.corregir(Preventivos.todos().find(x=>x.maquinaId==='DIM:BM-1').id);$('obs').value='Se cambió la banda';saveDraft()})()"); await foto('correccion'); await ya('openPreventiveDrafts()'); await foto('en-curso'); await ya("go('form')");
    await ya('review();markReadyForRelease()'); await ya('send()'); await p.waitForTimeout(400);
    await ya("(async()=>{for(const m of ['CAM:BK-1','CAM:BK-2','DIM:HORNO-1','DIM:HORNO-2'])await Preventivos.marcarAMano(m,fechaLocal())})()");
    await ya('openPreventiveBoard()'); await foto('tablero-registro'); await ya("pmAbrir('DIM:BM-1')"); await foto('hoja-hecha'); await ya('cerrarHoja()'); await p.waitForTimeout(200);
    await ya("pmAbrir('BSL:BSL-3')"); await foto('hoja-no-liberada'); await ya('cerrarHoja()'); await p.waitForTimeout(200); await ya("pmAbrir('DIM:BM-2')"); await foto('hoja-pendiente'); await ya('cerrarHoja()'); await p.waitForTimeout(200);
    await ya('pmShiftMonth(-1)'); await ya("pmAbrir('DIM:BM-2')"); await ya("document.querySelector('#hoja [data-pm=hacer]').click()"); await foto('hoja-mes-pasado'); await ya('cerrarHoja()'); await p.waitForTimeout(200); await ya('pmShiftMonth(1)');
    await ya("(()=>{openWeeklyCalendar();const l=wkKey(wkMondayOf(new Date())),h=fechaLocal();[['DIM','BM-1',h],['DIM','BM-1',l],['BSL','BSL-3',h],['DIM','HORNOS ×5',h],['CAM','BK-1',l],['CAM','BK-5',h]].forEach(([code,name,d])=>wkAdd(d,{code,name}))})()"); await p.waitForTimeout(5200); await foto('semana-registro');
    await ya("go('notes');$('enviarPreventivos').scrollIntoView()"); await foto('historial-revision'); await ya("verRevision(Preventivos.todos().find(x=>x.maquinaId==='DIM:BM-1').id,1)"); await foto('revision-1'); await ya('cerrarHoja()'); await p.waitForTimeout(200);
    await ya("(async()=>{choosePreventiveMachine('BM-2','DIM');await new Promise(r=>setTimeout(r,300));document.querySelectorAll('#ext .seg').forEach(g=>g.children[0].click());$('gType').children[0].click();$('gStatus').children[0].click();review();markReadyForRelease();$('releaseMachineStatus').value='No funciona / requiere ajuste';updateReleaseField();$('releaseMachineStatus').scrollIntoView()})()"); await foto('cierre-no-liberada');
    if (await p.evaluate(() => !!globalThis.dibujarPlano)) { await ya('openPlano()'); await foto('plano-registro'); }
  }
  /* Etapa 6: la tarjeta Nube contra la nube simulada, y el Centro de Control ya conectado. */
  if (await p.evaluate(() => { try { return !!(0, eval)('Envios'); } catch { return false; } })) {
    const nube = crearNube(); nube.cuenta('tablet@ejemplo.mx', 'inventada', 'Tablet DIM'); const s6 = await servir(nube), tarjeta = async n => { await ya("root('tools');$('nubeTarjeta').scrollIntoView()"); await foto(n); };
    await tarjeta('nube-sin-conectar');
    await ya(`(async()=>{$('nubeDireccion').value='http://localhost:${s6.address().port}';$('nubeClave').value='${CLAVE}';$('nubeCorreo').value='tablet@ejemplo.mx';$('nubeContrasena').value='inventada';await Envios.conectar();await Envios.intentar()})()`);
    nube.cortada = true; await ya("(async()=>{for(const m of ['CAM:BK-6','CAM:BK-7','CAM:BK-8'])await Preventivos.marcarAMano(m,fechaLocal())})()"); await p.waitForTimeout(600); await ya('Envios.intentar()');
    await tarjeta('nube-3-por-enviar'); await ya("root('menu')"); await foto('inicio-3-por-enviar');
    nube.cortada = false; nube.archivos['informes.json'] = JSON.stringify({ version: '9.0.0', notas: 'Ejemplo de aviso.', android: { archivo: 'informes-9.0.0.apk' } }); await ya('Envios.ahora()');
    await tarjeta('nube-todo-enviado'); await ya("root('menu')"); await foto('inicio-todo-enviado');
    /* Etapa 7: Kanban y Recordatorios con pendientes de Statistics. */
    if (await p.evaluate(() => { try { return !!(0, eval)('Pendientes'); } catch { return false; } })) {
      const dia = n => p.evaluate(k => (0, eval)('fechaLocal')(Date.now() + k * 864e5), n), de = { owner: '', details: '', createdAt: new Date().toISOString() };
      nube.poner('tarea', { ...de, id: 'f1', title: 'Cambiar banda de la descarga', machine: 'BM-2', machineLabel: 'DIM · BM-2', due: await dia(3), owner: 'Técnico 1', details: 'La banda nueva está en el almacén.', status: 'todo' });
      nube.poner('tarea', { ...de, id: 'f2', title: 'Pintar líneas del pasillo', machine: '', machineLabel: 'General', due: await dia(-1), owner: 'Técnico 2', status: 'doing' });
      nube.poner('recordatorio', { ...de, id: 'f3', title: 'Engrasar chumaceras', machine: 'BSL-3', machineLabel: 'BSL · BSL-3', date: await dia(1), time: '09:30', owner: 'Técnico 1', done: false });
      nube.poner('recordatorio', { ...de, id: 'f4', title: 'Revisar extintores', machine: '', machineLabel: 'General', date: await dia(2), time: '', details: 'Los de las dos naves.', done: false });
      nube.poner('recordatorio', { ...de, id: 'f5', title: 'Pedir aceite', machine: '', machineLabel: 'General', date: await dia(-1), time: '12:00', done: false });
      await ya("(async()=>{root('kanban');$('kanbanTitle').value='Pedir tornillos M8';$('kanbanArea').value='DIM · BM-1';addKanbanTask()})()"); await ya('Envios.ahora()'); await foto('pendientes-llegaron');
      /* Como en una tablet sin permiso de notificaciones */
      await ya("(()=>{window.ChiaplastNative={reminderStatus:()=>JSON.stringify({notificaciones:false,canal:true,exacta:false})};root('reminders')})()"); await foto('avisos-sin-permiso'); await tarjeta('nube-sin-permiso'); await ya("(()=>{delete window.ChiaplastNative;Pendientes.pintarFalta();root('kanban')})()");
      for (const x of ['kanbanTodo', 'kanbanDoing']) { await ya(`$('${x}').scrollIntoView({block:'center'})`); await foto('kanban-statistics-' + x.slice(6).toLowerCase()); }
      await ya("root('reminders');$('reminderList').scrollIntoView()"); await foto('recordatorios-statistics'); await ya("$('reminderList').lastElementChild.scrollIntoView()"); await foto('recordatorios-statistics-fin');
      await tarjeta('nube-areas'); await ya("$('nubeAreas').scrollIntoView({block:'center'})"); await foto('nube-areas-abajo');
    }
    await ya("(async()=>{APP_INFO.version='1.6.0';const a=JSON.parse(localStorage.getItem('mtto_nube_envio'));localStorage.setItem('mtto_nube_envio',JSON.stringify({...a,version:null}));await Envios.ahora()})()"); await foto('inicio-version-nueva'); s6.close();
  }
  await c.close();
}
process.exit(0);
