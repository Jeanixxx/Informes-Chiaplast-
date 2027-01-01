// Pruebas de la etapa 2: cada falla de la auditoría con el caso que la enseñó.
// Uso: node pruebas/etapa2.test.cjs   (necesita jsdom y fake-indexeddb). Con RAIZ=carpeta/www/ prueba otra versión.
const assert=require('assert').strict,{boot,Device,foto}=require('./arnes.cjs');
const raiz=process.env.RAIZ;
const DIA=24*60*60*1000;
let n=0,mal=0;const ok=(c,m)=>{n++;if(!c)mal++;console.log((c?'ok   ':'FALLA ')+m)};
const abrir=(dev,now,o={})=>boot(dev,{now,...(raiz?{raiz}:{}),...o});
const caso=async(nombre,f)=>{console.log('\n'+nombre);try{await f()}catch(e){n++;mal++;console.log('FALLA '+nombre+': '+String(e&&e.message||e).slice(0,300))}};
const historial=a=>a.json('mtto_hist')||[];
const fila=(r,t)=>(r.rows||[]).find(x=>x[0]===t);
const texto=b=>Buffer.from(b).toString('latin1');
/* Abre el archivo de Excel sin librerías: va sin compresión. */
const hoja=b=>{const t=Buffer.from(b).toString('utf8'),i=t.indexOf('<worksheet');return t.slice(i,t.indexOf('</worksheet>',i))};
const estilos=b=>{const t=Buffer.from(b).toString('utf8'),i=t.indexOf('<styleSheet');return t.slice(i,t.indexOf('</styleSheet>',i))};
const colorDe=(b,valor)=>{const c=new RegExp('<c r="B\\d+" s="(\\d+)"[^>]*><is><t[^>]*>'+valor+'<').exec(hoja(b));if(!c)return null;const e=estilos(b),xf=e.slice(e.indexOf('<cellXfs')).match(/<xf [^>]*fontId="(\d+)"/g)[+c[1]],f=/fontId="(\d+)"/.exec(xf)[1];return e.slice(0,e.indexOf('</fonts>')).split('<font>')[+f+1].match(/rgb="FF(\w+)"/)[1]};
const diario=(a,area,maq)=>{a.ev("startWorkflow('daily')");a.click(new RegExp('^'+area));a.click(new RegExp('^'+maq+'( |$)'))};
const agregar=a=>a.click('Revisar y agregar')||0;
const botonRevisar=a=>[...a.w.document.querySelectorAll('#form button')].find(b=>/review\(\)/.test(b.getAttribute('onclick')||''));

(async()=>{
  await caso('10. La tarea de seguimiento de una falla',async()=>{
    const d=new Device(),a=await abrir(d,'2026-12-31T10:00:00-06:00');
    await a.prev('DIM','BM-1');a.fill();a.w.document.querySelectorAll('#ext .seg')[2].children[1].click();a.set('obs','Ruido al arrancar');
    const punto=a.w.document.querySelectorAll('#ext .seg')[2].parentElement.querySelector('b').textContent;
    a.toRelease();await a.release();
    const t=a.json('mtto_kanban')||[];
    ok(a.scr()==='done'&&t.length===1,'al decir que sí queda 1 tarea guardada y el reporte sale igual ('+t.length+', pantalla '+a.scr()+')');
    ok(!!t[0]&&/BM-1/.test(t[0].title)&&t[0].details.includes(punto)&&t[0].details.includes('Ruido al arrancar'),'la tarea dice la máquina, el punto en falla y lo observado');
    ok(a.log.toasts.some(x=>/Tarea creada/.test(x)),'y avisa «Tarea creada»');
    a.ev("go('kanban')");ok(/BM-1/.test(a.$('kanbanTodo').textContent),'se ve en el tablero');
    a.close();const b=await abrir(d,'2026-12-31T12:00:00-06:00');ok((b.json('mtto_kanban')||[]).length===1,'sigue ahí al cerrar y abrir');b.close();
    const d2=new Device(),c=await abrir(d2,'2026-12-31T10:00:00-06:00',{answers:[false]});
    await c.prev('DIM','BM-1');c.fill('Falla');c.toRelease();await c.release();
    ok((c.json('mtto_kanban')||[]).length===0&&c.scr()==='done','al decir que no, no se crea nada');c.close();
    const d3=new Device(),e=await abrir(d3,'2026-12-31T10:00:00-06:00');
    await e.prev('DIM','BM-1');e.fill('Falla');e.toRelease();await e.release(null);
    ok((e.json('mtto_kanban')||[]).length===0&&e.scr()==='releaseFinal','si falta el estado de la máquina, ni tarea ni reporte: se queda en la liberación');
    await e.release();ok((e.json('mtto_kanban')||[]).length===1,'al completarlo se crea una sola');
    e.click('Volver a editar reporte');e.set('obs','corregido');e.toRelease();await e.release();
    ok((e.json('mtto_kanban')||[]).length===1&&historial(e).length===1&&historial(e)[0].revision===2,'corregir y volver a generar no repite la tarea ni el folio: es su revisión 2');e.close();
  });

  await caso('11. El recorrido diario se retoma',async()=>{
    const d=new Device(),a=await abrir(d,'2026-12-30T10:00:00-06:00');
    diario(a,'E1','EXT-19');[...a.w.document.querySelectorAll('#ext input')].slice(0,8).forEach((i,k)=>{i.value=String(150+k);i.dispatchEvent(new a.w.Event('input'))});a.set('obs','Fuga chica');
    a.click('Guardar y cerrar');
    const act=()=>a.w.document.querySelector('.screen.active').textContent;
    ok(/EXT-19/.test(act())&&/sin terminar/i.test(act()),'«Guardar y cerrar» enseña la máquina en «Sin terminar»');
    a.close();
    const b=await abrir(d,'2026-12-30T10:20:00-06:00');b.ev("startWorkflow('daily')");b.click('Continuar');
    const v=[...b.w.document.querySelectorAll('#ext input')].map(i=>i.value);
    ok(v.filter(Boolean).length===8&&v[0]==='150'&&b.$('obs').value==='Fuga chica','cerrar la app y volver: las 8 lecturas y la nota siguen');
    b.w.document.querySelectorAll('#ext input').forEach((i,k)=>{i.value=String(150+k);i.dispatchEvent(new b.w.Event('input'))});botonRevisar(b).click();
    ok((b.json('mtto_daily_batch')||[]).length===1&&b.scr()==='dailyBatch','al agregarla entra una vez al recorrido');
    b.ev("go('dailyArea')");ok(!/sin terminar/i.test(b.$('dailyArea').textContent),'y ya no sale como sin terminar');
    diario(b,'E1','EXT-20');ok([...b.w.document.querySelectorAll('#ext input')].every(i=>!i.value),'otra máquina empieza vacía');
    diario(b,'E1','EXT-19');ok([...b.w.document.querySelectorAll('#ext input')].every(i=>!i.value),'la que ya se agregó no revive lo anterior');b.close();
    // por la lista de máquinas, sin pasar por «Continuar»; Android mata la app a media captura
    const d2=new Device(),c=await abrir(d2,'2026-12-30T10:00:00-06:00');diario(c,'CAM','BK-3');c.w.document.querySelectorAll('#ext .seg')[0].children[1].click();c.close();
    const e=await abrir(d2,'2026-12-30T11:00:00-06:00');diario(e,'CAM','BK-3');ok(e.w.document.querySelector('#ext .seg').dataset.v==='Falla','si Android cierra la app, al tocar la máquina sigue el punto marcado');e.close();
    const f=await abrir(d2,'2026-12-31T08:00:00-06:00',{answers:[false,true]});diario(f,'CAM','BK-3');
    ok(f.log.confirms.some(x=>/30\/12\/2026/.test(x[0]))&&f.w.document.querySelector('#ext .seg').dataset.v==='','si es de otro día pregunta antes, y se puede empezar de nuevo');f.close();
    // editar una ya agregada y dejarla a medias no la duplica
    const d3=new Device(),g=await abrir(d3,'2026-12-30T10:00:00-06:00');diario(g,'CAM','BK-3');g.fill();botonRevisar(g).click();
    g.click('Editar');g.set('obs','Corregido');g.click('Guardar y cerrar');g.close();
    const h=await abrir(d3,'2026-12-30T10:10:00-06:00');h.ev("startWorkflow('daily')");h.click('Continuar');ok(h.$('obs').value==='Corregido','una corrección a medias también se retoma');
    botonRevisar(h).click();const l=h.json('mtto_daily_batch')||[];ok(l.length===1&&fila(l[0],'Observaciones')[1]==='Corregido','y corrige la misma, no agrega otra');h.close();
  });

  await caso('13. Cambiar un punto borra las firmas',async()=>{
    const d=new Device(),a=await abrir(d,'2026-12-31T10:00:00-06:00');
    await a.prev('DIM','BM-1');a.fill();a.toRelease();a.set('ccmName','PERSONA UNO');a.sign('ccmSigPad');a.sign('respSigPad');a.set('ccmApproval','Aprobado');
    ok(a.ev('Signatures.ccm.hex').length>0&&a.ev('Signatures.responsable.hex').length>0,'hay dos firmas puestas');
    a.close();const b=await abrir(d,'2026-12-31T10:05:00-06:00');b.ev('openPreventiveDrafts()');b.click('Continuar liberación');await b.sleep(80);
    ok(b.ev('Signatures.ccm.hex').length>0&&b.$('ccmApproval').value==='Aprobado','cerrar y abrir sin cambiar nada conserva las firmas');
    b.click('Editar preventivo');ok(b.log.confirms.some(x=>/firma/i.test(x[0])),'antes de editar avisa que las firmas se borran');
    b.click('Revisar reporte');b.click('Marcar listo para liberación');ok(b.ev('Signatures.ccm.hex').length>0,'entrar y salir sin cambiar nada tampoco las borra');
    b.click('Editar preventivo');b.w.document.querySelectorAll('#ext .seg')[0].children[1].click();
    ok(!b.ev('Signatures.ccm.hex')&&!b.ev('Signatures.responsable.hex')&&b.$('ccmApproval').value==='','al cambiar un OK a Falla se borran firmas y visto bueno');
    b.toRelease();b.answers=[false];await b.release();const r=historial(b)[0];
    ok(fila(r,'Firma CCM')[1]==='Sin firma'&&fila(r,'Visto bueno de CCM')[1]==='Pendiente'&&fila(r,'Responsable de CCM')[1]==='PERSONA UNO','el reporte sale sin firma y pide de nuevo el visto bueno; el nombre escrito se queda');b.close();
    // decir que no: se queda en la liberación
    const d2=new Device(),c=await abrir(d2,'2026-12-31T10:00:00-06:00');await c.prev('DIM','BM-2');c.fill();c.toRelease();c.sign('ccmSigPad');c.answers=[false];c.click('Editar preventivo');
    ok(c.scr()==='releaseFinal'&&c.ev('Signatures.ccm.hex').length>0,'si dice que no, se queda donde estaba con su firma');
    c.click('Editar preventivo');c.ev("partsPhotoTarget='pmBefore'");c.click('Tomar foto antes');await c.lastPhoto;ok(!c.ev('Signatures.ccm.hex'),'agregar una foto después de firmar también la borra');
    c.toRelease();c.sign('ccmSigPad');c.click('Editar preventivo');const q=c.w.document.querySelector('.parts-row');q.children[0].value='Banda';q.children[1].value='1';q.children[1].dispatchEvent(new c.w.Event('input'));
    ok(!c.ev('Signatures.ccm.hex'),'agregar una refacción también');
    c.toRelease();c.set('releaseMachineStatus','Funcionando correctamente en línea');c.sign('ccmSigPad');c.answers=[false];const otra=[...c.$('releaseMachineStatus').options].map(o=>o.value).find(v=>/No funciona/.test(v));c.set('releaseMachineStatus',otra);
    ok(c.$('releaseMachineStatus').value==='Funcionando correctamente en línea'&&c.ev('Signatures.ccm.hex').length>0,'cambiar el resultado ya firmado pregunta, y se puede dejar como estaba');
    c.set('releaseMachineStatus',otra);ok(c.$('releaseMachineStatus').value===otra&&!c.ev('Signatures.ccm.hex'),'si acepta, cambia y pide firmar de nuevo');c.close();
    // un borrador firmado de la versión anterior conserva sus firmas
    const d4=new Device(),x=await abrir(d4,'2026-12-31T10:00:00-06:00');await x.prev('DIM','BM-3');x.fill();x.toRelease();x.sign('ccmSigPad');
    const k=x.ev('draftStorageKey()'),s=x.json(k);delete s.firmado;x.w.localStorage.setItem(k,JSON.stringify(s));x.close();
    const y=await abrir(d4,'2026-12-31T11:00:00-06:00');y.ev('openPreventiveDrafts()');y.click('Continuar liberación');await y.sleep(80);y.set('releaseComments','todo bien');
    ok(y.ev('Signatures.ccm.hex').length>0,'un borrador firmado con la versión anterior conserva su firma');y.close();
  });

  await caso('14. Folios que no se repiten y que sí abren',async()=>{
    const d1=new Device(),d2=new Device(),a=await abrir(d1,'2026-12-31T10:00:00-06:00'),abiertos=[];
    a.w.ChiaplastNative.openSavedReport=(f,m)=>{abiertos.push([f,m]);return d1.descargas.some(x=>x.name===f)?'ok':'not_found'};
    for(const f of ['excel','pdf']){await a.prev('DIM','BM-1');a.fill();a.toRelease();a.fmt(f);await a.release()}
    const h=historial(a),[u,p]=h;
    ok(h.length===2&&u.folio!==p.folio&&u.files[0].name.replace(/\.\w+$/,'')!==p.files[0].name.replace(/\.\w+$/,''),'dos reportes de la misma máquina el mismo día llevan archivos distintos: '+h.map(x=>x.files[0].name).join(' y '));
    ok(h.every(x=>x.files.every(f=>f.name.includes(x.folio))),'el folio va dentro del nombre del archivo');
    ok(!d1.descargas.some(x=>/\(1\)/.test(x.name)),'ninguno quedó como «(1)»');
    a.ev("openHistoryReport("+JSON.stringify(u.id)+")");a.ev("openHistoryReport("+JSON.stringify(p.id)+")");
    ok(abiertos.length===2&&abiertos[0][0]===u.files[0].name&&abiertos[1][0]===p.files[0].name&&/pdf/.test(abiertos[0][1])&&/spreadsheet/.test(abiertos[1][1]),'cada folio abre su propio archivo, también el de Excel');
    const b=await abrir(d2,'2026-12-31T10:00:00-06:00');await b.prev('BSL','BN-1');b.fill();b.toRelease();await b.release();
    ok(historial(b)[0].folio!==p.folio&&/^MTTO-2026-\w+-00001$/.test(historial(b)[0].folio),'dos tablets ya no sacan el mismo folio: '+p.folio+' y '+historial(b)[0].folio);
    b.ev("root('tools')");b.set('claveTablet',' dim 2 ');ok(b.$('claveTablet').value==='DIM2','la clave de la tablet se puede cambiar en Herramientas');
    await b.prev('BSL','BN-2');b.fill();b.toRelease();await b.release();ok(historial(b)[0].folio==='MTTO-2026-DIM2-00002','y el siguiente folio la usa sin regresar el número: '+historial(b)[0].folio);
    b.ev("root('tools')");b.set('claveTablet','--');ok(b.$('claveTablet').value==='DIM2','una clave vacía no se acepta');b.close();
    a.close();const c=await abrir(d1,'2027-01-02T10:00:00-06:00');await c.prev('DIM','BM-2');c.fill();c.toRelease();await c.release();
    ok(historial(c)[0].folio.split('-')[2]===u.folio.split('-')[2],'la clave es la misma al cerrar y abrir');c.close();
    // reporte viejo sin la lista de archivos
    const d3=new Device();d3.ls={mtto_hist:JSON.stringify([{id:'MTTO-1798812001698',n:'LOTE-EXT1Y2-20261230.xlsx',a:'Diario (1 máquinas)',w:'30/12/2026',k:'daily'}]),mtto_schema_version:'2'};
    const e=await abrir(d3,'2026-12-31T10:00:00-06:00');const ab=[];e.w.ChiaplastNative.openSavedReport=(f,m)=>{ab.push(f);return'ok'};e.ev("openHistoryReport('MTTO-1798812001698')");ok(ab[0]==='LOTE-EXT1Y2-20261230.xlsx','un diario anterior también abre su archivo');e.close();
  });

  await caso('39. El recorrido dice DIARIO',async()=>{
    const d=new Device(),a=await abrir(d,'2026-12-31T10:00:00-06:00');diario(a,'CAM','BK-3');
    a.w.document.querySelectorAll('#ext .seg').forEach(g=>g.children[1].click());
    ok(!!a.$('gType').closest('[hidden]'),'no pide tipo de mantenimiento');botonRevisar(a).click();
    const l=a.json('mtto_daily_batch')||[];ok(l.length===1&&fila(l[0],'Tipo')[1]==='DIARIO','el renglón Tipo dice DIARIO: '+(l[0]&&fila(l[0],'Tipo')||''));
    a.close();
    // recorrido empezado con la versión anterior
    const v=JSON.parse(d.ls.mtto_daily_batch);fila(v[0],'Tipo')[1]='PREVENTIVO';d.ls.mtto_daily_batch=JSON.stringify(v);
    const b=await abrir(d,'2026-12-31T11:00:00-06:00');b.ev('beginDailyBatch()');ok(!b.ev('JSON.stringify(batchExcelRows())').includes('PREVENTIVO'),'un recorrido empezado con la versión anterior sale bien');
    await b.prev('DIM','BM-1');ok(!b.$('gType').closest('[hidden]'),'el preventivo sí sigue pidiendo el tipo');b.close();
  });

  await caso('40. EN PARO en rojo',async()=>{
    const d=new Device(),a=await abrir(d,'2026-12-31T10:00:00-06:00');await a.prev('DIM','BM-1');a.fill();a.$('gStatus').children[2].click();a.click('Revisar reporte');
    ok([...a.w.document.querySelectorAll('#sum .row-failure')].some(x=>/EN PARO/.test(x.textContent)),'en la revisión sale marcado como falla');
    a.click('Marcar listo para liberación');a.fmt('both');await a.release();
    const pdf=texto(d.descargas.find(x=>/\.pdf$/.test(x.name)).b),xls=d.descargas.find(x=>/\.xlsx$/.test(x.name)).b;
    const color=v=>{const m=new RegExp('Tf ([\\d. ]+) rg [^\\n]*\\('+v+'\\) Tj').exec(pdf);return m?m[1].split(' ').map(Number):null};
    const rojo=color('EN PARO'),ambar=color('PENDIENTE'),verde=color('OK');
    ok(rojo&&rojo[0]>.6&&rojo[1]<.3,'PDF: EN PARO en rojo '+rojo);ok(ambar&&ambar[0]>ambar[1]&&ambar[1]>ambar[2],'PDF: PENDIENTE en ámbar '+ambar);ok(verde&&verde[1]>verde[0],'PDF: OK sigue en verde '+verde);
    ok(colorDe(xls,'EN PARO')==='B3261E','Excel: EN PARO en rojo '+colorDe(xls,'EN PARO'));const e=colorDe(xls,'PENDIENTE');ok(e&&parseInt(e.slice(0,2),16)>parseInt(e.slice(2,4),16),'Excel: PENDIENTE en ámbar '+e);ok(colorDe(xls,'OK')==='13804A','Excel: OK sigue en verde');a.close();
  });

  await caso('41. Las notas avisan antes de borrarse',async()=>{
    const t0=new Date('2026-12-01T10:00:00-06:00').getTime(),en=x=>new Date(t0+x*DIA).toISOString();
    const d=new Device(),a=await abrir(d,en(0));a.ev("root('menu');openNotes('DIM','BM-1')");a.set('noteTitle','Rodamiento A');a.ev('captureNotePhoto()');await a.lastPhoto;await a.ev('saveNote()');a.set('noteTitle','Rodamiento B');await a.ev('saveNote()');a.close();
    const abre=async(dia,o)=>{const b=await abrir(d,en(dia),o);await b.sleep(150);return b},hay=async b=>(await b.ev('notasDe()')).map(x=>x.title).sort().join();
    const pon=b=>b.ev('window.notasDe=()=>notesAll()');
    let b=await abre(26);pon(b);ok(await hay(b)==='Rodamiento A,Rodamiento B'&&!b.log.confirms.some(x=>/nota/i.test(x[0])),'día 26: siguen y todavía no molesta');b.close();
    b=await abre(27.1);pon(b);ok(b.log.confirms.filter(x=>/borra/i.test(x[0])&&/Rodamiento A/.test(x[0])).length===1,'día 27: avisa tres días antes cuáles se borran');
    await b.sleep(60);ok(b.scr()==='notes','y lleva a verlas');const tarjeta=[...b.w.document.querySelectorAll('.note-card')].find(x=>/Rodamiento A/.test(x.textContent));[...tarjeta.querySelectorAll('button')].find(x=>x.textContent==='Conservar').click();await b.sleep(60);b.close();
    b=await abre(28);pon(b);ok(!b.log.confirms.some(x=>/borra/i.test(x[0])),'no repite el aviso cada día');b.close();
    b=await abre(31);pon(b);ok(await hay(b)==='Rodamiento A'&&d.evidencia.size===1,'día 31: la que tocó Conservar sigue con su foto; la otra ya no');b.close();
    b=await abre(400);pon(b);ok(await hay(b)==='Rodamiento A','un año después sigue');b.close();
    // nadie abrió la app en 45 días
    const d2=new Device(),c=await abrir(d2,en(0));c.ev("root('menu');openNotes('DIM','BM-1')");c.set('noteTitle','Olvidada');await c.ev('saveNote()');c.close();
    const e=await abrir(d2,en(45),{answers:[false]});await e.sleep(150);ok((await e.ev('notesAll()')).length===1&&e.log.confirms.some(x=>/Olvidada/.test(x[0])),'si nadie abrió la app en 45 días, avisa primero y no borra sin decir');e.close();
    const f=await abrir(d2,en(47));await f.sleep(150);ok((await f.ev('notesAll()')).length===1,'da tres días completos desde el aviso');f.close();
    const g=await abrir(d2,en(48.2));await g.sleep(150);ok((await g.ev('notesAll()')).length===0,'y después se borra');g.close();
  });

  await caso('43. Nombre y fecha de los archivos',async()=>{
    const d=new Device(),a=await abrir(d,'2027-01-05T18:30:00-06:00');
    diario(a,'DIM','BM-1');a.fill();botonRevisar(a).click();a.ev("document.querySelector('input[name=batchExportChoice][value=both]').checked=true");await a.ev('finishDailyBatch(true)');
    const nombres=d.descargas.map(x=>x.name);ok(nombres.length===2&&nombres.every(x=>/DIM/.test(x)&&!/EXT/.test(x)&&/20270105/.test(x)),'un recorrido solo de DIM, a las 18:30 del 5: '+nombres[0]);
    const r=historial(a)[0];ok(r.files&&r.files.length===2&&r.files.every(f=>f.name.includes(r.folio)),'queda en el historial con su folio y sus archivos');
    diario(a,'E1','EXT-19');a.fill();botonRevisar(a).click();diario(a,'CAM','BK-1');a.fill();botonRevisar(a).click();await a.ev('finishDailyBatch(true)');
    ok(/EXT1/.test(d.descargas.at(-1).name)&&/CAM/.test(d.descargas.at(-1).name),'con dos áreas lleva las dos: '+d.descargas.at(-1).name);
    a.ev('openSpecialWorks()');a.set('specialArea','CAM');a.ev('specialAreaChanged()');a.set('specialMachine','BK-1');const t=a.w.document.querySelector('[data-special-key="activitiesToDo"]');t.value='Alinear';a.ev('specialSavePending()');await a.sleep(80);
    ok(/20270105/.test(d.descargas.at(-1).name),'el trabajo especial también lleva la fecha de hoy: '+d.descargas.at(-1).name);a.close();
  });

  await caso('Revisión. Salir por el menú y regresar con Atrás',async()=>{
    const d=new Device(),a=await abrir(d,'2026-12-30T10:00:00-06:00'),atras=async()=>{a.w.history.back();await a.sleep(40)};
    diario(a,'CAM','BK-3');a.set('obs','parte 1');a.ev("startWorkflow('daily')");await atras();a.set('obs','parte 1 y 2');
    a.fill();a.set('obs','parte 1 y 2');botonRevisar(a).click();
    ok(a.json('mtto_daily_batch').length===1&&a.json('mtto_daily_batch')[0].machine==='BK-3'&&fila(a.json('mtto_daily_batch')[0],'Observaciones')[1]==='parte 1 y 2','el recorrido sigue siendo de BK-3');
    await atras();ok(a.scr()==='dailyBatch','después de agregarla, Atrás no abre un formato vacío');
    await a.prev('DIM','BM-1');a.fill();a.toRelease();a.ev("startWorkflow('preventive')");await atras();a.sign('ccmSigPad');await a.release();
    const h=historial(a)[0];ok(h.m==='BM-1'&&/^BM1-DIM-/.test(h.files[0].name)&&!(a.json('mtto_preventive_drafts')||[]).length,'un preventivo también: '+h.files[0].name);
    await a.prev('DIM','BM-2');a.set('pmObservations','p1');a.ev("startWorkflow('preventive')");a.click(/^CAM/);await atras();await atras();a.set('pmObservations','p1 p2');
    ok((a.json('mtto_preventive_drafts')||[]).map(x=>x.machine).join()==='BM-2','lo escrito al volver queda en BM-2 y en ninguna otra');
    a.fill();a.toRelease();a.sign('ccmSigPad');a.answers=[false];await atras();await atras();await a.sleep(20);
    ok(a.scr()==='releaseFinal'&&a.ev('Signatures.ccm.hex').length>0,'con firmas, regresar con Atrás también pregunta antes');a.close();
  });

  await caso('Revisión. El recorrido no pierde ni confunde máquinas',async()=>{
    const d=new Device(),a=await abrir(d,'2026-12-30T10:00:00-06:00'),atras=async()=>{a.w.history.back();await a.sleep(40)};
    for(const m of ['BK-1','BK-2','BK-3']){diario(a,'CAM',m);a.fill();botonRevisar(a).click()}
    a.ev('editDailyReport(1)');await atras();a.ev('removeDailyReport(0)');await atras();
    if(a.scr()!=='form'){a.ev('editDailyReport(0)')}
    a.set('obs','corregida');botonRevisar(a).click();ok(a.json('mtto_daily_batch').map(x=>x.machine).join()==='BK-2,BK-3','editar una, quitar otra y seguir: quedan BK-2 y BK-3');
    a.ev('editDailyReport(1)');a.click('Guardar y cerrar');ok(!a.ev('dailyOpenDrafts().length'),'abrir para editar y cerrar sin cambios no deja nada a medias');
    a.ev('editDailyReport(1)');a.set('obs','BIEN');a.click('Guardar y cerrar');a.answers=[false];await a.ev('finishDailyBatch()');
    ok(!d.descargas.length&&a.log.confirms.some(x=>/Sin terminar: BK-3/.test(x[0])),'antes de generar avisa cuál falta terminar');
    a.click('Continuar');botonRevisar(a).click();await a.ev('finishDailyBatch()');ok(d.descargas.length===1&&/BIEN/.test(texto(d.descargas[0].b)),'y al terminarla, el archivo lleva lo corregido');
    const mano=(t)=>{a.ev("startWorkflow('daily')");a.click(/^CAM/);a.set('customMachine',t);a.ev('chooseCustomDailyMachine()')};
    mano('Bomba.1');a.set('obs','FUGA');a.click('Guardar y cerrar');mano('Bomba 1');ok(a.$('obs').value==='','«Bomba.1» y «Bomba 1» no comparten lo capturado');a.set('obs','otra');a.click('Guardar y cerrar');
    ok(a.ev('dailyOpenDrafts()').map(x=>x.s.machine+'='+x.s.fields.obs).sort().join()==='Bomba 1=otra,Bomba.1=FUGA','y las dos quedan en la lista');
    diario(a,'DIM','BM-1');a.set('obs','x');a.click('Guardar y cerrar');a.ev("startWorkflow('daily')");a.click(/^CAM/);a.ev("go('dailyArea')");a.ev("resumeDailyDraft(dailyOpenDrafts().find(x=>x.s.machine==='BM-1').key)");a.ev("selectDailyMachine('BK-4','CAM')");
    ok(a.ev('Runtime.area')==='CAM','al cambiar de área la máquina lleva la suya');a.close();
    const d2=new Device(),b=await abrir(d2,'2026-12-30T10:00:00-06:00');diario(b,'CAM','BK-3');b.set('obs','parte1');const SP=b.w.Storage.prototype,o=SP.setItem;SP.setItem=function(){throw new Error('lleno')};b.set('obs','parte1 y 2');b.click('Guardar y cerrar');
    ok(b.scr()==='form'&&b.log.alerts.some(x=>/No se guardó/.test(x))&&!b.log.toasts.some(x=>/^Guardado/.test(x)),'con la memoria llena dice «No se guardó» y no cierra');
    b.fill();botonRevisar(b).click();ok(b.scr()==='form'&&!b.ev('DailyBatch.reports.length'),'y tampoco dice que la agregó');SP.setItem=o;b.close();
    const d3=new Device(),c=await abrir(d3,'2026-12-30T22:00:00-06:00');diario(c,'CAM','BK-3');c.set('obs','turno de noche');c.close();
    const e=await abrir(d3,'2026-12-31T00:10:00-06:00',{answers:[false,false]});diario(e,'CAM','BK-3');ok(e.scr()==='dailyMachine'&&e.ev('dailyOpenDrafts().length')===1,'pasada la medianoche, un toque equivocado no borra lo capturado');e.close();
  });

  await caso('Revisión. Tareas, folios y correcciones',async()=>{
    const d=new Device(),a=await abrir(d,'2026-12-31T10:00:00-06:00');
    await a.prev('DIM','BM-1');a.fill();a.w.document.querySelectorAll('#ext .seg')[0].children[1].click();a.toRelease();await a.release();a.ev("moveKanbanTask(loadKanban()[0].id,'doing')");a.click('Volver al menú');
    await a.prev('DIM','BM-1');a.fill();a.w.document.querySelectorAll('#ext .seg')[3].children[1].click();a.set('obs','No');a.toRelease();await a.release();
    const t=a.json('mtto_kanban');ok(t.length===2&&/00001/.test(t[0].details)&&/00002/.test(t[1].details),'otra falla de la misma máquina el mismo día es otra tarea; la primera queda como estaba');
    ok(!/falla:.*Observaciones/.test(t[1].details),'una observación que dice «No» no cuenta como punto en falla');
    a.click('Volver a editar reporte');a.set('d','2026-12-30');a.toRelease();await a.release();ok(a.json('mtto_kanban').length===2,'corregir la fecha del reporte no repite la tarea');a.click('Volver al menú');
    // corregir un reporte ya generado y cerrar a la mitad
    await a.prev('DIM','BM-2');a.fill();const q=a.w.document.querySelector('.parts-row');q.children[0].value='Banda';q.children[1].value='1';q.children[1].dispatchEvent(new a.w.Event('input'));a.click('Tomar foto antes');await a.lastPhoto;a.toRelease();a.sign('ccmSigPad');await a.release();
    a.click('Volver a editar reporte');a.click('Guardar y cerrar');await a.sleep(80);a.close();
    const b=await abrir(d,'2026-12-31T11:00:00-06:00');b.ev('openPreventiveDrafts()');b.click(/^Continuar/);await b.sleep(80);
    ok(b.ev('readParts()').length===1&&b.ev('preventivePhotos.before.length')===1&&b.ev('Signatures.ccm.hex').length>0&&!b.log.alerts.length,'«Volver a editar» y cerrar conserva refacción, foto y firma, sin avisos falsos');b.close();
    const d2=new Device(),c=await abrir(d2,'2026-12-31T10:00:00-06:00');const uno=async()=>{await c.prev('DIM','BM-1');c.fill();c.toRelease();await c.release();c.click('Volver al menú')};
    await uno();c.setNow('2020-01-01T10:00:00-06:00');await uno();c.setNow('2026-12-31T11:00:00-06:00');await uno();
    ok(new Set(historial(c).map(x=>x.folio)).size===3&&!d2.descargas.some(x=>/\(1\)/.test(x.name)),'si el reloj salta de año y regresa, los folios no se repiten: '+historial(c).map(x=>x.folio).join(' '));c.close();
  });

  console.log('\n'+n+' comprobaciones, '+mal+' fallas');process.exit(mal?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
