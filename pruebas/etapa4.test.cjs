// Pruebas de la etapa 4: un preventivo se escribe una vez y de ahí salen el mes, la semana, el reporte y el archivo.
// Uso: node pruebas/etapa4.test.cjs [partes]   (necesita jsdom y fake-indexeddb). partes: letras de los casos, p. ej. AB
const fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process');
const {boot,Device}=require('./arnes.cjs'),{armar,RUTA,VIEJO,pieza,tiempo,punto}=require('./ejemplo.cjs');
const AHORA='2027-01-05T10:40:00-06:00',partes=process.argv[2]||'';
let n=0,mal=0;const ok=(c,m)=>{n++;if(!c)mal++;console.log((c?'ok   ':'FALLA ')+m)};
const igual=(a,b,m)=>{const x=JSON.stringify(a),y=JSON.stringify(b);ok(x===y,m+(x===y?'':': '+String(x).slice(0,300)+' ≠ '+String(y).slice(0,300)))};
const caso=async(nombre,f)=>{if(partes&&!partes.includes(nombre[0]))return;console.log('\n'+nombre);try{await f()}catch(e){n++;mal++;console.log('FALLA '+nombre+': '+String(e&&e.stack||e).slice(0,600))}};
const BIEN='Funcionando correctamente en línea',NO='No funciona / requiere ajuste';
const abrir=(d,o={})=>boot(d,{now:AHORA,...o});
const hist=a=>a.json('mtto_hist')||[],tareas=a=>a.json('mtto_kanban')||[];
const fila=(r,t)=>(r.find(x=>x[0]===t)||[])[1];
const texto=b=>Buffer.from(b).toString('latin1').replace(/\\(\d{3})/g,(_,o)=>String.fromCharCode(parseInt(o,8)));
const todo=async a=>{const t=JSON.parse(JSON.stringify(await a.ev('N.leerTodo()')));t.claves=Object.fromEntries(Object.entries(t.claves).sort());return t};
const revs=async(a,id)=>JSON.parse(JSON.stringify(await a.ev('Preventivos.revisiones('+JSON.stringify(id)+')')));
const hecho=(a,id,mes='2027-01')=>JSON.parse(a.ev('JSON.stringify(pmEstado('+JSON.stringify(mes)+').get('+JSON.stringify(id)+')||{})'));
const celda=(a,id)=>[...a.w.document.querySelectorAll('#pmPlant [data-id]')].find(x=>x.dataset.id===id);
const hoja=a=>a.$('hoja');
const archivo=(b,name)=>({name,size:b.length,slice:(i,j)=>({arrayBuffer:async()=>new Uint8Array(b.subarray(i,j)).buffer})});
const respaldar=async a=>{const k=a.dev.descargas.length;a.ev("root('tools')");a.click('Respaldar');for(let i=0;i<200&&a.ev('respaldoOcupado');i++)await a.sleep(5);return a.dev.descargas.slice(k).pop()};
async function restaurar(dev,b,o={}){
  const a=await abrir(dev,o);a.ev("root('tools')");await a.ev('elegirRespaldo')({files:[archivo(b,'r.json')],value:''});
  const t=a.$('respaldoDetalle').textContent;if(!/Restaurar este respaldo/.test(t)){a.close();throw new Error(t)}
  a.click('Restaurar este respaldo');for(let i=0;i<300&&!a.recargas;i++)await a.sleep(5);a.close();
  const c=await abrir(dev,{wait:150,...o});await c.sleep(60);return c;
}
const bm1=async(a,o={})=>{await a.prev('DIM',o.maq||'BM-1');a.fill();if(o.falla)punto(a,'ESTADO DE BALEROS','Falla');tiempo(a,'2027-01-05','08:00','10:30');pieza(a,'Rodamiento',2);a.set('pmHizo',o.hizo||'Técnico 1')};
const filasDe=s=>s.split('\r\n').map(l=>l.replace(/^\ufeff/,'').slice(1,-1).split('","'));

(async()=>{
  await caso('A. Las cuentas',async()=>{
    const a=await abrir(new Device()),R=s=>JSON.parse(a.ev('JSON.stringify('+s+')'));
    igual(R("['2 h 30 min','1 día(s) 2 h 5 min','45 min','3 h','0 min','Sin calcular','',null].map(Registro.minutosDe)"),[150,1565,45,180,0,null,null,null],'el texto del tiempo vuelve a minutos; sin texto, sin dato');
    igual(R("Registro.capturado([['Temperatura y consumo','',1],['Zona 1','180 °C · 12.5 A'],['Zona 2',' °C ·  A'],['Cabezal','Sin dato'],['Motor Principal','40 °C ·  A'],['Prueba operativa','—',1],['Soplador 1','NO'],['Luminaria','—'],['ZONA MECÁNICA','',1],['ESTADO DE LAS BANDAS','Falla'],['ESTADO DEL CABEZAL','Sin revisar'],['Observaciones','—']])"),
      {puntos:[{zona:'ZONA MECÁNICA',punto:'ESTADO DE LAS BANDAS',resultado:'Falla'},{zona:'ZONA MECÁNICA',punto:'ESTADO DEL CABEZAL',resultado:''}],mediciones:[{punto:'Zona 1',temp:180,amp:12.5},{punto:'Zona 2',temp:null,amp:null},{punto:'Cabezal',temp:null,amp:null},{punto:'Motor Principal',temp:40,amp:null}],pruebas:[{punto:'Soplador 1',resultado:'NO'},{punto:'Luminaria',resultado:''}],grasera:null},'lo que no se midió queda sin dato, nunca en 0');
    const r=(id,x)=>({id,folio:id,revision:1,maquinaId:'DIM:BM-1',fecha:'2027-01-05',hora:'10:00',estado:'liberada',origen:'informes',...x}),mes=l=>R("[...Registro.mes("+JSON.stringify(l)+",'2027-01')].map(([k,v])=>[k,v.hecha&&v.hecha.id,v.noLiberada&&v.noLiberada.id])");
    igual(mes([r('a'),r('b',{fecha:'2027-01-20'}),r('c',{fecha:'2027-02-01'})]),[['DIM:BM-1','b',null]],'tres preventivos de una máquina cuentan una vez; el de febrero no es de enero');
    igual(mes([r('a',{estado:'no_liberada'}),r('b',{baja:true}),r('c',{tipo:'correctivo'})]),[['DIM:BM-1',null,'a']],'no liberada, dada de baja o correctiva no cuenta como hecha');
    igual(mes([r('a'),r('m',{origen:'mano',fecha:'2027-01-30'}),r('t',{origen:'tablero',fecha:'2027-01-31'})])[0][1],'a','con marca y folio, manda el folio');
    igual(R("['2027-01-03','2027-01-04','2027-01-10','2027-01-11'].map(f=>Registro.semana([{maquinaId:'x',fecha:f,estado:'liberada',origen:'mano'}],'2027-01-04').size)"),[0,1,1,0],'la semana va de lunes a domingo');
    const hex=Array.from({length:30000},(_,i)=>i%997<3?(i%200).toString(16).padStart(2,'0'):'ff').join(''),c=a.ev('Registro.apretar('+JSON.stringify(hex)+')');ok(a.ev('Registro.soltar('+JSON.stringify(c)+')')===hex&&c.length<2000,'una firma se guarda en '+c.length+' letras en vez de '+hex.length+' y vuelve idéntica');
    a.close();
  });

  await caso('B. Liberar BM-1: 2 h 30 min, 1 falla y 2 rodamientos',async()=>{
    const d=new Device(),a=await abrir(d);a.ev("openWeeklyCalendar();wkAdd('2027-01-04',{code:'DIM',name:'BM-1'});wkAdd('2027-01-05',{code:'DIM',name:'BM-2'})");
    a.ev('openPreventiveBoard()');ok(/^0 de 101/.test(a.$('pmSummaryText').textContent),'el mes empieza en 0 de 101');
    await bm1(a,{falla:true,hizo:'Técnico 1, Técnico 2'});a.toRelease();ok(a.$('sendBtn').textContent==='Liberar y generar reporte','el botón dice liberar');a.set('releaseLibero','Persona A');a.fmt('both');const id=a.ev('Runtime.captura');await a.release();
    const [x]=await revs(a,id),r=x.registro;
    igual([r.minutos,r.fallas,r.piezas,r.estado,r.hizo,r.libero,r.revision,r.origen,r.inicio,r.fin,r.hz],[150,1,[{nombre:'Rodamiento',cantidad:2}],'liberada','Técnico 1, Técnico 2','Persona A',1,'informes','2027-01-05T08:00','2027-01-05T10:30',null],'el registro dice 150 minutos, 1 falla y 2 piezas');
    ok(r.id===id&&r.folio===hist(a)[0].folio&&hist(a)[0].captura===id&&x.documento===true,'su identificador es la captura, no el folio; el historial apunta a él');
    a.ev('openPreventiveBoard()');ok(/^1 de 101/.test(a.$('pmSummaryText').textContent)&&celda(a,'DIM:BM-1').classList.contains('is-done')&&/05\/01/.test(celda(a,'DIM:BM-1').textContent),'el mes sube en 1 sin palomear nada');
    a.ev('openWeeklyCalendar()');const t=[...a.w.document.querySelectorAll('.wk-item')].find(e=>/BM-1/.test(e.textContent));ok(t.classList.contains('is-done')&&/Hecha mar 5/.test(t.textContent),'la semana la marca y dice que se hizo otro día: '+t.textContent);
    ok(![...a.w.document.querySelectorAll('.wk-item')].find(e=>/BM-2/.test(e.textContent)).classList.contains('is-done'),'la que no se ha hecho sigue igual');
    const pdf=texto(d.descargas.find(f=>/pdf$/.test(f.name)).b),xls=d.descargas.find(f=>/xlsx$/.test(f.name)).b.toString();
    ok([pdf,xls].every(s=>/Quién lo hizo/.test(s===pdf?s:s)&&/Técnico 1, Técnico 2/.test(s)&&/Liberó/.test(s)&&/Persona A/.test(s)),'el PDF y el Excel dicen quién lo hizo y quién liberó');
    ok(!/NO LIBERADA|Revisi.n 2/.test(pdf+xls),'y no dicen nada de más');
    a.ev('openPreventiveBoard()');celda(a,'DIM:BM-1').click();const h=hoja(a).textContent;ok(h.includes(r.folio)&&/Técnico 1, Técnico 2/.test(h)&&/Persona A/.test(h)&&!/Quitar/.test(h),'al tocarla en el tablero: folio, fecha y quién, sin poder quitarla');
    a.w.history.back();for(let i=0;i<50&&!hoja(a).hidden;i++)await a.sleep(10);ok(hoja(a).hidden&&a.scr()==='preventiveBoard','Atrás cierra la hoja y deja el tablero');
    await a.ev('pmExportCsv()');const csv=filasDe(d.descargas.at(-1).b.toString());igual(csv[0],['Zona','Máquina','Preventivo','Fecha','maquinaId','Folio','Quién','Estado'],'el CSV agrega Folio, Quién y Estado al final');igual(csv.find(f=>f[4]==='DIM:BM-1'),['DIM','BM-1','Hecho','05/01/2027','DIM:BM-1',r.folio,'Técnico 1, Técnico 2','Liberada'],'con los datos del registro');
    ok(!Object.keys(d.verLs()).some(k=>/^mtto_pm_board/.test(k)),'nadie escribe el tablero anterior');ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  await caso('C. Android cierra la app en cualquier punto al liberar',async()=>{
    const preparar=async()=>{const d=new Device();d.ls={mtto_tablet:'K7'};const a=await abrir(d);await bm1(a,{falla:true});a.click('Tomar foto antes');await a.lastPhoto;a.toRelease();a.sign('ccmSigPad');a.fmt('both');a.set('releaseMachineStatus',BIEN);await a.sleep(20);d.lsAntes=d.verLs();d.paso=0;return [d,a]};
    const soltar=async(a,d)=>{a.ev('send()');for(let i=0;i<80&&!d.muerto&&a.scr()!=='done';i++)await a.sleep(5);await a.sleep(10)};
    let [d,a]=await preparar();await soltar(a,d);const pasos=d.paso;ok(a.scr()==='done'&&pasos>10,'liberar son '+pasos+' escrituras');a.close();
    for(const tarde of [false,true]){
      const fin={terminada:0,reintento:0};let malas=[];
      for(let k=1;k<=pasos;k++){
        [d,a]=await preparar();d.golpe=k;await soltar(a,d);a.close();if(tarde)d.ls={...d.lsAntes};d.golpe=0;
        const b=await abrir(d,{wait:60});await b.sleep(40);const id=hist(b)[0]&&hist(b)[0].captura;
        const enCurso=()=>b.ev('draftIndex().filter(x=>store.get(x.key,"")).length');
        if(enCurso()){fin.reintento++;b.ev('openPreventiveDrafts()');b.click('Continuar liberación');await b.sleep(60);if(!b.ev('hayFirmas()'))malas.push(k+': sin firma');b.fmt('both');await b.release()}else fin.terminada++;
        const t=await todo(b),recs=t.preventivos.filter(x=>x.registro),h=hist(b),v=[recs.length,recs[0].revision,recs[0].documento,recs[0].registro.folio,h.length,h[0].folio,b.ev('folioLibre()'),tareas(b).length,enCurso(),b.ev('Preventivos.ver('+JSON.stringify(recs[0].id)+').revision'),h[0].files.length,t.fotos.length,b.ev("store.get('mtto_parts_DIM_BM-1','')")];
        if(JSON.stringify(v)!==JSON.stringify([1,1,true,'MTTO-2027-K7-00001',1,'MTTO-2027-K7-00001','MTTO-2027-K7-00002',1,0,1,2,0,'']))malas.push(k+': '+JSON.stringify(v));
        b.close();
      }
      igual(malas,[],(tarde?'con localStorage atrasado, ':'')+'cortado en cada uno de los '+pasos+' pasos: siempre 1 folio, revisión 1, 1 tarea y el siguiente es el 00002 ('+fin.terminada+' se terminaron solas, '+fin.reintento+' al reintentar)');
    }
  });

  await caso('D. Corregir: mismo folio, revisión 2, y la 1 se puede ver',async()=>{
    const d=new Device();d.ls={mtto_tablet:'K7'};let a=await abrir(d);await bm1(a);a.click('Tomar foto antes');await a.lastPhoto;a.toRelease();a.set('ccmName','PERSONA C');a.sign('ccmSigPad');a.fmt('pdf');const id=a.ev('Runtime.captura');await a.release();a.click('Volver al menú');
    await bm1(a,{maq:'BM-2'});a.toRelease();await a.release();a.click('Volver al menú');a.close();
    a=await abrir(d,{now:'2027-01-06T09:00:00-06:00'});a.ev("root('notes')");
    const ren=()=>[...a.w.document.querySelectorAll('#notesRecent .rec-folio')].find(x=>/00001/.test(x.textContent));a.click('Corregir',ren());for(let i=0;i<30&&a.scr()!=='form';i++)await a.sleep(10);await a.sleep(40);
    ok(a.scr()==='form'&&a.$('pmHizo').value==='Técnico 1'&&a.$('pmStopTime').value==='10:30'&&a.ev('readParts().length')===1&&a.ev('preventivePhotos.before.length')===1&&a.ev('Signatures.ccm.hex.length')>0,'desde el historial, con la app cerrada y vuelta a abrir, regresa todo: tiempos, refacción, foto y firma');
    ok(/corrigiendo MTTO-2027-K7-00001.*revisión 2/.test(a.w.document.querySelector('#form [data-correccion]').textContent),'la pantalla dice qué folio se corrige');ok(a.log.confirms.some(x=>/ya tiene firmas/.test(x[0])),'avisa que al cambiar se borran las firmas');
    ok(!a.ev('draftIndex().length'),'abrir para corregir no deja nada a medias');
    a.set('pmStopTime','11:00');ok(!a.ev('hayFirmas()')&&a.ev('draftIndex().length')===1,'al cambiar algo se borran las firmas y queda en curso');
    /* se cierra a la mitad y se sigue otro día */
    a.close();a=await abrir(d,{now:'2027-01-07T09:00:00-06:00'});ok(a.ev('draftIndex().length')===1,'la corrección a medias sobrevive al cierre');
    a.answers=[false];a.ev("startWorkflow('preventive')");a.click(/^DIM/);a.click('BM-1');ok(a.scr()==='preventiveMachine'&&a.log.confirms.some(x=>/corrección de MTTO-2027-K7-00001/.test(x[0])),'al empezar otro de BM-1 avisa que hay una corrección sin terminar: no se escribe encima del folio sin querer');
    a.click('BM-1');await a.sleep(60);a.toRelease();a.fmt('pdf');await a.release();
    const r=await revs(a,id),h=hist(a),e=h.find(x=>x.captura===id);
    igual(r.map(x=>[x.registro.folio,x.revision,x.registro.minutos,x.registro.fotos,x.documento]),[['MTTO-2027-K7-00001',1,150,1,true],['MTTO-2027-K7-00001',2,180,1,true]],'dos revisiones completas del mismo folio; la primera quedó como estaba');
    ok(r[0].registro.creado===r[1].registro.creado&&r[1].registro.modificado>r[0].registro.modificado,'nace una sola vez');
    igual([h.length,h.map(x=>x.folio),e.revision,a.ev('folioLibre()')],[2,['MTTO-2027-K7-00002','MTTO-2027-K7-00001'],2,'MTTO-2027-K7-00003'],'el historial sigue con 2 folios, en su lugar, y no se gastó otro');
    const f=d.descargas.at(-1);ok(/-MTTO-2027-K7-00001-R2\.pdf$/.test(f.name)&&/Revisión 2/.test(texto(f.b)),'el archivo es '+f.name+' y adentro dice Revisión 2');
    ok(/Revisión 2 generada/.test(a.$('rTitle').textContent),'y la pantalla también');
    a.ev("root('notes')");ok(/Revisión 2/.test(ren().textContent),'el historial dice la revisión');a.click('Ver revisión 1',ren());await a.sleep(40);ok(/Revisión 1/.test(hoja(a).textContent)&&/2 h 30 min/.test(hoja(a).textContent)&&/Abrir archivo/.test(hoja(a).textContent),'«Ver revisión 1» la enseña completa');a.w.history.back();await a.sleep(30);
    igual(hecho(a,'DIM:BM-1').hecha.revision,2,'solo la última cuenta');ok(!a.errs.length,'sin errores '+a.errs.join());
    /* sin cambios */
    const k=d.descargas.length;await a.ev('Preventivos.corregir('+JSON.stringify(id)+')');a.toRelease();a.answers=[false];await a.release(null);ok(d.descargas.length===k&&a.scr()==='releaseFinal'&&/No cambió nada desde la revisión 2/.test(a.log.confirms.at(-1)[0]),'si no cambió nada, pregunta y no inventa otra revisión');
    await a.release(null);ok(a.scr()==='done'&&(await revs(a,id)).length===2&&d.descargas.length===k+1&&/00001-R2/.test(d.descargas.at(-1).name),'si dice que sí, sale otra vez la revisión 2');
    /* a la mitad de una corrección */
    a.click('Volver a editar reporte');a.set('obs','tercera');a.toRelease();d.paso=0;d.golpe=7;a.ev('send()');for(let i=0;i<40&&!d.muerto;i++)await a.sleep(5);a.close();d.golpe=0;
    a=await abrir(d,{now:'2027-01-08T09:00:00-06:00'});igual(hecho(a,'DIM:BM-1').hecha.revision,2,'si se corta al generar la 3, sigue contando la 2');a.ev('openPreventiveDrafts()');a.click('Continuar liberación');await a.sleep(60);await a.release(null);igual((await revs(a,id)).map(x=>x.revision),[1,2,3],'y al reintentar sale la 3, no la 4');
    /* otro preventivo de la misma máquina sin terminar; fotos de más de 15 días */
    a.click('Volver al menú');await a.prev('DIM','BM-1');a.set('pmObservations','febrero');await a.ev('Preventivos.corregir('+JSON.stringify(id)+')');ok(/Hay otro preventivo de BM-1 sin terminar/.test(a.log.alerts.at(-1))&&a.ev("JSON.parse(store.get('mtto_draft_DIM_BM-1')).fields.pmObservations")==='febrero','con otro de BM-1 a medias no lo pisa, lo dice');
    a.ev("deletePreventiveDraft('mtto_draft_DIM_BM-1')");await a.sleep(40);a.close();
    a=await abrir(d,{now:'2027-01-25T09:00:00-06:00'});ok(!(await todo(a)).preventivos.some(x=>/^preventivo-fotos/.test(x.key))&&(await revs(a,id)).length===3,'a los 15 días se van las fotos y se quedan las revisiones');
    a.answers=[false];a.ev("root('notes')");await a.ev('Preventivos.corregir('+JSON.stringify(id)+')');ok(a.scr()==='notes'&&/fotos.*ya no están/.test(a.log.confirms.at(-1)[0]),'y al corregir lo avisa antes');a.close();
  });

  await caso('E. «No funciona» queda como no liberada',async()=>{
    const d=new Device(),a=await abrir(d);a.ev("openWeeklyCalendar();wkAdd('2027-01-05',{code:'DIM',name:'BM-1'})");await bm1(a,{falla:true});a.toRelease();a.set('releaseMachineStatus',NO);const id=a.ev('Runtime.captura');
    ok(a.$('sendBtn').textContent==='Cerrar como no liberada','el botón cambia a «Cerrar como no liberada»');a.set('releaseMachineStatus',BIEN);a.set('ccmApproval','No aprobado');ok(a.$('sendBtn').textContent==='Cerrar como no liberada','también con CCM «No aprobado»');a.set('releaseMachineStatus',NO);
    a.answers=[false];await a.release(null);ok(!d.descargas.length&&!tareas(a).length&&a.scr()==='releaseFinal'&&/No cuenta como preventivo hecho/.test(a.log.confirms.at(-1)[0]),'pregunta y dice la consecuencia; si no, no pasa nada');
    const k=a.log.confirms.length;a.fmt('both');await a.release(null);ok(a.log.confirms.length===k+1,'no pregunta además por la tarea de la falla');
    const pdf=texto(d.descargas.find(f=>/pdf$/.test(f.name)).b),xls=d.descargas.find(f=>/xlsx$/.test(f.name)).b.toString();ok(pdf.indexOf('NO LIBERADA')>0&&pdf.indexOf('NO LIBERADA')<pdf.indexOf('(Folio)')&&/NO LIBERADA/.test(xls),'el documento lo dice arriba');
    let t=tareas(a);ok(t.length===1&&t[0].status==='todo'&&/No liberada · BM-1/.test(t[0].title)&&/ESTADO DE BALEROS/.test(t[0].details)&&/No funciona/.test(t[0].details),'hay 1 pendiente, con el resultado y la falla adentro');
    const q=hecho(a,'DIM:BM-1');ok(!q.hecha&&q.noLiberada.id===id,'no cuenta como hecha');a.ev('openPreventiveBoard()');ok(/^0 de 101/.test(a.$('pmSummaryText').textContent)&&celda(a,'DIM:BM-1').classList.contains('is-no')&&/1 no liberada/.test(a.$('pmSavedAt').textContent),'en el tablero se ve aparte y sigue faltando');
    celda(a,'DIM:BM-1').click();ok(/No liberada/.test(hoja(a).textContent)&&/Hacer el preventivo/.test(hoja(a).textContent)&&/Corregir el folio/.test(hoja(a).textContent),'al tocarla dice qué sigue');
    a.ev('openWeeklyCalendar()');ok(/No liberada/.test(a.w.document.querySelector('.wk-item.is-no').textContent),'en la semana también');a.ev('openPlano()');ok(!a.ev('!!globalThis.dibujarPlano')||/0 de 101/.test(a.$('planoMes').textContent),'y en el plano no suma');
    /* corregir y que siga sin liberarse; luego sí */
    await a.ev('Preventivos.corregir('+JSON.stringify(id)+')');a.set('obs','Falta la tarjeta');a.toRelease();await a.release(null);t=tareas(a);ok(t.length===1&&/Falta la tarjeta/.test(t[0].details),'al corregir no se repite: el mismo pendiente, al día');
    a.click('Volver a editar reporte');punto(a,'ESTADO DE BALEROS','OK');a.toRelease();a.set('ccmApproval','Aprobado');await a.release();t=tareas(a);ok(t.length===1&&t[0].status==='done'&&/Liberada el 05\/01\/2027, revisión 3/.test(t[0].details),'al quedar liberada, el pendiente se termina solo y lo anota');
    ok(hecho(a,'DIM:BM-1').hecha.id===id&&!/NO LIBERADA/.test(d.descargas.at(-1).b.toString()),'y ya cuenta');ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  await caso('F. Folios anteriores',async()=>{
    const otro={...VIEJO,id:'MTTO-2026-K7-00012',folio:'MTTO-2026-K7-00012',rows:VIEJO.rows.map(r=>r[0]==='Estado de máquina en línea'?[r[0],NO]:r[0]==='Observaciones del mantenimiento'?r:r).concat([['Tiempo muerto total','2 h 30 min']])};
    const gemelo={...VIEJO,id:'MTTO-2026-K7-00013',folio:'MTTO-2026-K7-00013'},diario={id:'MTTO-2026-K7-00014',folio:'MTTO-2026-K7-00014',a:'Diario (2 máquinas)',maquinaIds:['DIM:BM-1'],w:'18/12/2026',k:'daily',n:'x.xlsx'},pelon={id:'MTTO-1798812001698',n:'x.xlsx',a:'DIM',m:'BM-4',w:'20/12/2026 10:00',k:'preventive'};
    const ls=()=>({mtto_tablet:'K7',mtto_schema_version:'2',mtto_hist:JSON.stringify([diario,gemelo,otro,VIEJO,pelon])});
    const d=new Device();d.ls=ls();let a=await abrir(d),t=await todo(a),l=t.preventivos.filter(x=>x.registro).map(x=>x.registro);
    igual([l.length,new Set(l.map(x=>x.folio)).size],[4,4],'4 folios de preventivo antes, 4 registros después, también dos de la misma máquina el mismo día');ok(t.claves.mtto_hist===ls().mtto_hist,'el historial anterior no se toca');
    const de=f=>l.find(x=>x.folio===f);igual([de('MTTO-2026-K7-00011').minutos,de('MTTO-2026-K7-00012').minutos,de(pelon.id).minutos],[null,150,null],'el que no traía tiempo dice sin dato, no cero');
    igual([de('MTTO-2026-K7-00012').estado,de('MTTO-2026-K7-00011').fallas,de('MTTO-2026-K7-00011').piezas,de('MTTO-2026-K7-00011').grasera,de('MTTO-2026-K7-00011').firmas.responsable,de('MTTO-2026-K7-00011').origen],['no_liberada',1,[{nombre:'Banda',cantidad:1}],[1],true,'historial'],'puntos, piezas, grasera, firmas y cómo quedó');
    a.ev("PMBoard.month='2026-12';PMBoard.date='2026-12-01';openPreventiveBoard()");ok(/^2 de 101/.test(a.$('pmSummaryText').textContent),'BD-1 y BM-4 cuentan en diciembre, una vez cada una');
    a.ev("root('notes')");ok(a.w.document.querySelectorAll('#notesRecent .rec-folio').length===5,'el historial se ve con los mismos 5');await a.ev('Preventivos.corregir('+JSON.stringify(de('MTTO-2026-K7-00011').id)+')');ok(/versión anterior/.test(a.log.alerts.at(-1))&&a.scr()==='notes','corregir uno anterior no se puede, y lo dice');
    a.close();a=await abrir(d);igual((await todo(a)).preventivos,t.preventivos,'volver a abrir no agrega ni cambia nada');a.close();
    const malas=[];for(let k=1;k<=12;k++){const x=new Device();x.ls=ls();x.golpe=k;const b=await boot(x,{now:AHORA,noLogin:true,wait:120});const murio=x.muerto;b.close();x.golpe=0;const c=await abrir(x,{wait:60});const q=(await todo(c)).preventivos.filter(z=>z.registro).length,i=c.ev('Preventivos.lista().length');if(q!==4||i!==4)malas.push([k,q,i]);c.close();if(!murio)break}
    igual(malas,[],'cortar la traducción en cada paso: siempre quedan los 4');
  });

  await caso('G. Tablero: marcas viejas y a mano',async()=>{
    const viejo=JSON.stringify({v:1,month:'2027-01',savedAt:1,done:{'DIM:BM-3':{d:'2027-01-03',t:1799000000000},'CAM:IMP-2':{d:'2027-01-02',t:1799000000000}}});
    const d=new Device();d.ls={mtto_schema_version:'2','mtto_pm_board_2027-01':viejo};let a=await abrir(d);a.ev('openPreventiveBoard()');ok(/^2 de 101/.test(a.$('pmSummaryText').textContent)&&celda(a,'IMP:IMP-2').classList.contains('is-done'),'las marcas del tablero anterior se siguen leyendo, con su nombre de hoy');
    celda(a,'DIM:BM-5').click();ok(/Pendiente/.test(hoja(a).textContent)&&/Hacer el preventivo/.test(hoja(a).textContent),'tocar una pendiente ofrece hacer el preventivo');a.set('pmHojaFecha','2027-01-04');a.click('Ya se hizo, sin formato',hoja(a));await a.sleep(60);
    ok(/^3 de 101/.test(a.$('pmSummaryText').textContent)&&hoja(a).hidden&&/04\/01/.test(celda(a,'DIM:BM-5').textContent),'o marcar que ya se hizo, con su día');
    const m=(await revs(a,'mano:2027-01-04:DIM:BM-5'))[0].registro;igual([m.origen,m.folio,m.minutos,m.fallas,m.hizo,m.estado],['mano','',null,0,'','liberada'],'sin inventar tiempo ni nombre');
    celda(a,'DIM:BM-3').click();ok(/tablero anterior, sin formato/.test(hoja(a).textContent),'una vieja dice de dónde viene');a.click('Quitar la marca',hoja(a));await a.sleep(60);ok(/^2 de 101/.test(a.$('pmSummaryText').textContent)&&a.w.localStorage.getItem('mtto_pm_board_2027-01')===viejo,'se puede quitar, y el tablero anterior queda intacto');
    a.close();a=await abrir(d);a.ev('openPreventiveBoard()');ok(/^2 de 101/.test(a.$('pmSummaryText').textContent),'sigue quitada al volver a abrir');
    await bm1(a);a.toRelease();await a.release();a.click('Volver al menú');a.ev('openPreventiveBoard()');await a.ev('pmResetMonth()');const c=a.log.confirms.at(-1)[0];
    ok(/2 máquinas/.test(c)&&/tiene folio se queda/.test(c)&&/^1 de 101/.test(a.$('pmSummaryText').textContent)&&celda(a,'DIM:BM-1').classList.contains('is-done'),'«Reiniciar mes» quita solo las marcas sin formato y lo dice');
    await a.ev('pmResetMonth()');ok(/No hay marcas/.test(a.log.toasts.at(-1)),'y ya no hay qué quitar');a.ev("PMBoard.month='2027-01'");celda(a,'DIM:BM-2').click();a.set('pmHojaFecha','2027-01-30');a.click('Ya se hizo, sin formato',hoja(a));await a.sleep(30);ok(!hecho(a,'DIM:BM-2').hecha,'un día que todavía no llega no se acepta');
    a.click('Hacer el preventivo',hoja(a));await a.sleep(80);ok(a.scr()==='form'&&a.ev('Runtime.machine')==='BM-2','«Hacer el preventivo» abre el formato de esa máquina');ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  await caso('H. Semana: grupos y PDF',async()=>{
    const d=new Device(),a=await abrir(d);a.ev("openWeeklyCalendar();wkAdd('2027-01-04',{code:'DIM',name:'HORNOS ×5'});wkAdd('2027-01-06',{code:'CAM',name:'BK-1'});wkAdd('2027-01-12',{code:'CAM',name:'BK-1'})");
    for(const i of [1,2,3])await a.ev("Preventivos.marcarAMano('DIM:HORNO-"+i+"','2027-01-04')");await a.ev("Preventivos.marcarAMano('CAM:BK-1','2027-01-10')");a.ev('renderWeekly()');
    const t=x=>[...a.w.document.querySelectorAll('.wk-item')].find(e=>e.textContent.includes(x));ok(/Van 3 de 5/.test(t('HORNOS').textContent)&&!t('HORNOS').classList.contains('is-done'),'un grupo dice cuántas van');ok(/Hecha dom 10/.test(t('BK-1').textContent),'el domingo todavía es de esa semana');
    for(const i of [4,5])await a.ev("Preventivos.marcarAMano('DIM:HORNO-"+i+"','2027-01-04')");a.ev('renderWeekly()');ok(t('HORNOS').classList.contains('is-done')&&/Hecha$/.test(t('HORNOS').textContent),'con las cinco, queda hecho');
    await a.ev('wkGeneratePdf()');const p=texto(d.descargas.at(-1).b),verde='0.137 0.529 0.353 rg 0.137 0.529 0.353 RG';ok(p.split(verde).length-1===2,'en el PDF salen marcadas las dos casillas');a.ev('wkShift(1)');ok(!t('BK-1').classList.contains('is-done'),'en la semana siguiente sigue pendiente');await a.ev('wkGeneratePdf()');ok(!texto(d.descargas.at(-1).b).includes(verde),'y su casilla sale vacía');a.close();
  });

  await caso('I. Archivo para Statistics',async()=>{
    const r=await armar(),x=JSON.parse(fs.readFileSync(RUTA,'utf8'));igual(r.archivo,x,'el ejemplo guardado es el que hace la app');ok(r.nombre==='Preventivos-Informes-20270108-1805.json','se llama '+r.nombre);
    const por=f=>x.registros.find(f),b=por(y=>y.maquinaId==='DIM:BM-1'),s=por(y=>y.maquinaId==='EXT1:SILO 2'),k=por(y=>y.maquinaId==='CAM:BK-2');
    igual([x.formato,x.v,x.equipo,x.total,x.registros.length],['chiaplast-preventivos',1,'K7',9,9],'forma y cuenta');igual([b.minutos,b.fallas,b.piezas],[150,1,[{nombre:'Rodamiento',cantidad:2}]],'BM-1');
    ok(s.minutos===null&&s.hz===null&&s.mediciones.length===9&&s.mediciones.every(y=>y.temp===null&&y.amp===null),'SILO sin lecturas: sin dato, ningún número inventado');igual([k.revision,k.minutos,k.anteriores.map(y=>[y.revision,y.minutos,y.folio===k.folio])],[2,105,[[1,60,true]]],'un folio en revisión 2 lleva adentro la 1');
    igual(x.registros.map(y=>y.origen+(y.baja?' baja':'')+(y.estado==='no_liberada'?' no':'')),['historial','historial','tablero baja','informes','informes','informes no','informes','informes','mano'],'lleva todo: anteriores, marca quitada, no liberada y a mano');
    const c=por(y=>y.maquinaId==='CAM:BK-3'),q=por(y=>y.folio==='MTTO-2026-K7-00010');igual([c.tipo,c.revision,c.anteriores.map(y=>y.tipo||'')],['correctivo',2,['']],'el que pasó a correctivo va, y lo dice solo en la última revisión');igual([q.maquinaId,q.maquina,x.registros.filter(y=>'maquina' in y).length],['','BOMBA DE AGUA',1],'el de una máquina que no está en la lista lleva su nombre; los demás no');
    ok(!/data:image|"ccmSig|"signatures"/.test(JSON.stringify(x)),'sin fotos ni dibujos de firma');const a=r.app;ok(/Guardado en Descargas\/Chiaplast: 7 preventivos\. También van 2 que ya no cuentan/.test(a.log.toasts.at(-1)),'dice cuántos lleva');
    a.ev("root('notes')");ok(/Enviar archivo a Statistics \(7\)/.test(a.$('enviarPreventivos').textContent),'el botón también, en el historial');await a.ev('enviarPreventivos()');const y=JSON.parse(r.dev.descargas.at(-1).b.toString());igual(y.registros,x.registros,'enviarlo otra vez da lo mismo');
    /* un correctivo hecho en el formato de preventivo */
    await bm1(a,{maq:'BM-5'});a.$('gType').children[1].click();a.toRelease();await a.release();ok(/no cuenta como preventivo/.test(a.$('rMsg').textContent)&&!hecho(a,'DIM:BM-5').hecha,'un CORRECTIVO se guarda, pero no cuenta como preventivo del mes y lo dice');
    igual((await a.ev('Preventivos.armarArchivo()')).total,9,'ni viaja a Statistics como preventivo');a.close();
    const v=await abrir(new Device());await v.ev('enviarPreventivos()');ok(!v.dev.descargas.length&&/Todavía no hay/.test(v.log.toasts.at(-1)),'sin preventivos no hace un archivo vacío');v.close();
  });

  await caso('J. Respaldo',async()=>{
    const d=new Device();d.ls={mtto_tablet:'K7'};const a=await abrir(d);await bm1(a);a.click('Tomar foto antes');await a.lastPhoto;a.toRelease();a.sign('ccmSigPad');const id=a.ev('Runtime.captura');await a.release();a.click('Volver a editar reporte');a.set('pmStopTime','11:00');a.toRelease();await a.release();a.click('Volver al menú');await a.ev("Preventivos.marcarAMano('CAM:BK-1','2027-01-04')");
    const t=await todo(a),f=await respaldar(a),arch=JSON.stringify(await a.ev('Preventivos.armarArchivo()').then(x=>x.registros));ok(t.preventivos.length===6&&/Preventivos registrados2/.test(a.$('respaldoDetalle').textContent),'el respaldo cuenta 2 preventivos registrados');
    const e=new Device(50),b=await restaurar(e,f.b);igual(await todo(b),t,'en otra tablet queda todo igual: revisiones, fotos y firmas');b.close();
    const c=await restaurar(e,f.b);igual(await todo(c),t,'restaurar dos veces no duplica');igual(JSON.stringify((await c.ev('Preventivos.armarArchivo()')).registros),arch,'y el archivo para Statistics sale igual');
    await c.ev('Preventivos.corregir('+JSON.stringify(id)+')');ok(c.scr()==='form'&&c.ev('preventivePhotos.before.length')===1&&c.$('pmStopTime').value==='11:00','lo restaurado se puede corregir');c.close();
    for(const v of ['1.1.0','1.2.0']){const g=new Device(),h=await restaurar(g,fs.readFileSync(path.join(__dirname,'datos','respaldo-'+v+'.json')));ok(h.ev('Preventivos.lista().length')===4&&/^3 de 101/.test((h.ev("PMBoard.month='2026-12';PMBoard.date='2026-12-01';openPreventiveBoard()"),h.$('pmSummaryText').textContent)),'un respaldo de la '+v+' se traduce solo: 2 folios y 2 marcas, 3 máquinas');const q=await respaldar(h);h.close();const i=await restaurar(g,fs.readFileSync(path.join(__dirname,'datos','respaldo-'+v+'.json')));ok(i.ev('Preventivos.lista().length')===4,'y restaurarlo otra vez no duplica');i.close()}
    /* la versión anterior abre lo que deja esta */
    const vieja=fs.mkdtempSync(path.join(os.tmpdir(),'informes-130-'));let hay=true;try{fs.writeFileSync(path.join(vieja,'w.tar'),execFileSync('git',['archive','8469a93','www'],{cwd:path.join(__dirname,'..'),maxBuffer:1<<28,stdio:['ignore','pipe','ignore']}));execFileSync('tar',['xf',path.join(vieja,'w.tar'),'-C',vieja])}catch(x){hay=false;console.log('     la 1.3.0 no está en esta copia del repositorio: no se prueba')}
    if(hay){
      const g=new Device(),o={raiz:path.join(vieja,'www')+'/',version:'1.3.0'},h=await restaurar(g,f.b,o);ok(h.json('mtto_hist').length===1&&h.scr()==='menu'&&!h.errs.length,'la 1.3.0 abre un respaldo de la 1.4.0 sin romperse '+h.errs.join());
      h.ev("openHistoryReport("+JSON.stringify(h.json('mtto_hist')[0].id)+")");await h.prev('DIM','BM-2');h.fill();h.toRelease();h.set('releaseMachineStatus',BIEN);h.click('Liberar y generar reporte');await h.sleep(200);ok(h.json('mtto_hist').length===2,'y sigue trabajando');const q=await respaldar(h);h.close();
      const i=await abrir(g);ok((await revs(i,id)).length===2&&i.ev('Preventivos.lista().length')===3,'al actualizarla otra vez, no se perdió ninguna revisión y el folio que hizo se suma');i.close();
      const j=await restaurar(new Device(),q.b);ok((await revs(j,id)).length===2&&j.ev('Preventivos.lista().length')===3,'el respaldo que hizo la 1.3.0 también los trae');j.close();
    }
  });

  await caso('K. Si no se puede guardar',async()=>{
    const d=new Device();d.ls={mtto_tablet:'K7'};let a=await abrir(d);await bm1(a);a.toRelease();a.set('releaseMachineStatus',BIEN);await a.sleep(30);
    a.ev("window.__o=RespaldoNucleo.abrir;RespaldoNucleo.abrir=b=>b.almacen==='preventivos'?Promise.reject(new Error('lleno')):__o(b)");await a.release(null);
    ok(a.scr()==='releaseFinal'&&/No se liberó/.test(a.log.alerts.at(-1))&&!d.descargas.length&&!hist(a).length&&a.ev('draftIndex().length')===1,'sin dónde guardar: lo dice, no genera nada y conserva el borrador');
    a.ev('RespaldoNucleo.abrir=__o');await a.release(null);ok(a.scr()==='done'&&hist(a)[0].folio==='MTTO-2027-K7-00001','al liberar espacio sale, con el primer folio');a.click('Volver al menú');
    await bm1(a,{maq:'BM-2'});a.toRelease();a.set('releaseMachineStatus',BIEN);await a.sleep(20);a.w.ChiaplastNative.saveReport=()=>'error';await a.release(null);ok(a.scr()==='releaseFinal'&&!hecho(a,'DIM:BM-2').hecha&&a.ev('draftIndex().length')===1,'si el archivo no se pudo guardar, no cuenta como hecha');a.close();
    a=await abrir(d);ok(a.ev('draftIndex().length')===1&&!hecho(a,'DIM:BM-2').hecha,'ni al volver a abrir');a.ev('openPreventiveDrafts()');a.click('Continuar liberación');await a.sleep(60);await a.release(null);ok(hist(a)[0].folio==='MTTO-2027-K7-00002'&&hist(a)[0].revision===1,'y al reintentar lleva el folio que ya tenía');a.close();
  });

  await caso('L. Quién lo hizo',async()=>{
    const d=new Device(),a=await abrir(d);await a.prev('DIM','BM-1');ok(a.$('pmHizo').value==='','«Usuario local» no es el nombre de nadie: el campo empieza vacío');a.fill();a.toRelease();await a.release();
    ok(fila(hist(a)[0].rows,'Quién lo hizo')==='Sin dato'&&fila(hist(a)[0].rows,'Liberó')==='Sin dato','si nadie lo escribe, el reporte dice «Sin dato»');a.click('Volver al menú');
    a.ev("AppState.user='Técnico 7'");await a.prev('DIM','BM-2');ok(a.$('pmHizo').value==='Técnico 7','con un usuario identificado, sale puesto');a.fill();a.set('pmHizo','Técnico 7, Técnico 8');a.toRelease();ok(a.$('releaseLibero').value==='Técnico 7','y al liberar también');await a.release();a.click('Volver al menú');
    a.ev("AppState.user='Usuario local'");await a.prev('DIM','BM-3');const chips=()=>[...a.$('pmHizoNombres').children];igual(chips().map(b=>b.textContent),['Técnico 7','Técnico 8'],'después sugiere los nombres de este equipo');chips()[1].click();chips()[0].click();ok(a.$('pmHizo').value==='Técnico 8, Técnico 7'&&chips().every(b=>b.getAttribute('aria-pressed')==='true'),'se puede tocar más de uno');chips()[1].click();ok(a.$('pmHizo').value==='Técnico 7','y quitarlo');
    a.fill();a.toRelease();a.sign('ccmSigPad');a.set('releaseLibero','Persona B');ok(a.ev('hayFirmas()'),'decir quién libera no borra firmas');a.click('Editar preventivo');a.set('pmHizo','Técnico 9');ok(!a.ev('hayFirmas()'),'cambiar quién lo hizo después de firmar, sí');
    a.close();const b=await abrir(d);b.ev('openPreventiveDrafts()');b.click(/^Continuar/);await b.sleep(60);ok(b.$('pmHizo').value==='Técnico 9','queda en el borrador');b.close();
  });

  /* ----- Correcciones de la segunda revisión ----- */
  const elegir=(a,t)=>[...a.$('gType').children].find(b=>b.textContent.trim()===t).click();
  const corregir=(a,id)=>a.ev('Preventivos.corregir('+JSON.stringify(id)+')');
  const nuevoYa=async(a,maq,o={})=>{await a.prev(o.area||'DIM',maq);a.fill();if(o.falla)punto(a,'ESTADO DE BALEROS','Falla');if(o.pieza)pieza(a,'Rodamiento',o.pieza);a.toRelease();const id=a.ev('Runtime.captura');a.fmt('pdf');await a.release(o.st);return id};
  const deArchivo=async a=>JSON.parse(JSON.stringify(await a.ev('Preventivos.armarArchivo()')));
  const esperar=async(a,f)=>{for(let i=0;i<60&&!f();i++)await a.sleep(10)};
  const estilo=fs.readFileSync(path.join(__dirname,'..','www','css','main.css'),'utf8');

  await caso('M. Correctivo: decide la última revisión',async()=>{
    for(const [de,a_] of [['CORRECTIVO','PREVENTIVO'],['PREVENTIVO','CORRECTIVO'],['CORRECTIVO','CORRECTIVO']]){
      const a=await abrir(new Device());await a.prev('DIM','BM-1');a.fill();elegir(a,de);a.toRelease();const id=a.ev('Runtime.captura');await a.release();
      await corregir(a,id);elegir(a,a_);a.set('obs','otra');a.toRelease();await a.release();
      const f=await deArchivo(a),x=f.registros[0],cuenta=a_==='PREVENTIVO'?1:0;a.ev('pintarEnvio()');
      igual([!!hecho(a,'DIM:BM-1').hecha,f.total,x?x.tipo||'':'-',x?x.anteriores.map(y=>y.tipo||''):'-',a.$('enviarPreventivos').textContent],
        a_==='PREVENTIVO'?[true,1,'',['correctivo'],'Enviar archivo a Statistics (1)']:de==='PREVENTIVO'?[false,1,'correctivo',[''],'Enviar archivo a Statistics (0)']:[false,0,'-','-','Enviar archivo a Statistics (0)'],de+' → '+a_+': mes, archivo y botón');
      if(f.total){await a.ev('enviarPreventivos()');ok(new RegExp(': '+cuenta+' preventivo').test(a.log.toasts.at(-1))&&/va 1 que ya no cuenta/.test(a.log.toasts.at(-1))===!cuenta,'al enviar dice el mismo número que el botón: '+a.log.toasts.at(-1))}
      a.close();
    }
    const b=await abrir(new Device()),r=(id,x)=>({id,folio:id,revision:1,maquinaId:'DIM:BM-1',fecha:'2027-01-05',hora:'10:00',estado:'liberada',origen:'informes',modificado:'2027-01-05T10:00:00.000Z',...x}),manda=l=>b.ev("Registro.mes("+JSON.stringify(l)+",'2027-01').get('DIM:BM-1').hecha.id");
    igual([[r('a',{hora:'11:00'}),r('b')],[r('a',{modificado:'2027-01-06T10:00:00.000Z'}),r('b')],[r('a'),r('b')],[r('b'),r('a')]].map(manda),['a','a','b','b'],'el folio que manda: fecha y hora, luego modificado, luego identificador; no depende del orden');b.close();
  });

  await caso('N. Firmas: el visto bueno de CCM y las cantidades como se escribieron',async()=>{
    const a=await abrir(new Device()),n=()=>a.log.confirms.length;await bm1(a);a.toRelease();a.set('releaseMachineStatus',BIEN);a.sign('ccmSigPad');a.sign('productionSigPad');
    a.set('ccmApproval','Aprobado');ok(!n()&&a.ev('hayFirmas()'),'aprobar lo que ya quedaba liberado no toca las firmas');
    a.answers=[false];a.set('ccmApproval','No aprobado');ok(n()===1&&/queda como no liberada/.test(a.log.confirms[0][0])&&a.$('ccmApproval').value==='Aprobado'&&a.ev('hayFirmas()')&&a.$('sendBtn').textContent==='Liberar y generar reporte','pasar a «No aprobado» con firmas pregunta; si no, todo sigue igual');
    a.set('ccmApproval','No aprobado');ok(!a.ev('hayFirmas()')&&a.$('ccmApproval').value==='No aprobado'&&a.$('sendBtn').textContent==='Cerrar como no liberada','si sí, se borran las firmas y se queda el valor nuevo');
    const id=a.ev('Runtime.captura');a.sign('ccmSigPad');await a.release(null);await corregir(a,id);a.toRelease();const k=n();a.answers=[false];a.set('ccmApproval','Aprobado');ok(n()===k+1&&/queda liberada/.test(a.log.confirms.at(-1)[0])&&a.$('ccmApproval').value==='No aprobado'&&a.ev('hayFirmas()'),'al revés también: de no liberada a liberada');
    a.set('ccmApproval','Aprobado');await a.release(null);igual((await revs(a,id)).map(x=>[x.revision,x.registro.estado,x.registro.ccm,x.registro.firmas.ccm]),[[1,'no_liberada','No aprobado',true],[2,'liberada','Aprobado',false]],'la revisión 2 no lleva la firma de la 1');a.close();
    const b=await abrir(new Device());await b.prev('DIM','BM-1');b.fill();pieza(b,'Aceite','2.50');b.toRelease();b.sign('ccmSigPad');const j=b.ev('Runtime.captura');await b.release();b.click('Volver al menú');await corregir(b,j);b.click('Revisar reporte');b.click('Marcar listo para liberación');
    ok(b.ev('hayFirmas()')&&b.ev('readParts()[0].quantity')==='2.50','«2.50» vuelve como se escribió y no borra las firmas');igual((await revs(b,j))[0].registro.piezas,[{nombre:'Aceite',cantidad:2.5}],'en el registro es el número 2.5');b.close();
  });

  await caso('O. Una corrección no ensucia el siguiente preventivo',async()=>{
    const d=new Device();let a=await abrir(d);const suelta=x=>x.ev("store.get('mtto_parts_DIM_BM-1','')"),id=await nuevoYa(a,'BM-1',{pieza:2});a.click('Volver al menú');
    await corregir(a,id);a.click('Revisar reporte');ok(!suelta(a)&&!a.ev('draftIndex().length'),'revisar una corrección no deja refacciones sueltas ni borrador');a.ev("root('menu')");await a.prev('DIM','BM-1');ok(!a.ev('readParts().length')&&a.ev('Runtime.captura')!==id,'el preventivo nuevo empieza sin las refacciones del folio');
    a.ev("root('menu')");await corregir(a,id);pieza(a,'Rodamiento',5);ok(!suelta(a)&&a.ev('draftIndex().length')===1,'cambiar solo la cantidad ya es una corrección en curso');a.close();
    a=await abrir(d);a.ev('openPreventiveDrafts()');a.click(/^Continuar/);await a.sleep(60);igual([a.ev('Runtime.captura')===id,JSON.parse(a.ev('JSON.stringify(readParts())'))],[true,[{name:'Rodamiento',quantity:'5'}]],'y sobrevive a cerrar la app');
    a.toRelease();await a.release();igual((await revs(a,id)).map(x=>x.registro.piezas[0].cantidad),[2,5],'la revisión 2 lleva 5');a.close();
    /* lo escrito para otro preventivo antes de corregir */
    a=await abrir(new Device());const i2=await nuevoYa(a,'BM-1',{pieza:2});a.click('Volver al menú');await a.prev('DIM','BM-1');pieza(a,'Banda',1);a.ev("root('menu')");await corregir(a,i2);pieza(a,'Rodamiento',3);a.ev("window.__k=draftIndex()[0].key;openPreventiveDrafts()");await a.ev('deletePreventiveDraft(__k)');ok(/Banda/.test(suelta(a)),'descartar la corrección no borra la lista que ya estaba');a.close();
    /* corte en cada escritura al empezar a corregir */
    const malas=[];let cortes=0;
    for(let k=1;k<=9;k++){
      const e=new Device();let b=await abrir(e,{wait:60});await b.prev('DIM','BM-1');b.fill();b.click('Tomar foto antes');await b.lastPhoto;b.ev('capturePartsPhoto()');await b.lastPhoto;b.toRelease();const i=b.ev('Runtime.captura');await b.release();b.click('Volver al menú');
      await corregir(b,i);e.paso=0;e.golpe=k;try{b.set('obs','cambio')}catch(x){}await b.sleep(40);const murio=e.muerto;b.close();e.golpe=0;if(!murio)break;
      b=await abrir(e,{wait:60});if(b.ev('draftIndex().length')){cortes++;b.ev('openPreventiveDrafts()');b.click(/^Continuar/);await b.sleep(80);const q=[b.ev('preventivePhotos.before.length'),b.ev('partsPhotosDraft.length'),b.$('obs').value];if(JSON.stringify(q)!=='[1,1,"cambio"]')malas.push([k,q]);b.toRelease();await b.release();const v=(await revs(b,i)).map(x=>x.registro.fotos);if(JSON.stringify(v)!=='[2,2]')malas.push([k,v])}b.close();
    }
    ok(cortes>0,'hubo '+cortes+' cortes con el borrador ya guardado');igual(malas,[],'al retomar, las fotos que no alcanzaron a guardarse se toman de la revisión');
    /* quitarlas a propósito no las regresa */
    const g=new Device();let c=await abrir(g);await c.prev('DIM','BM-1');c.fill();c.click('Tomar foto antes');await c.lastPhoto;c.toRelease();const i3=c.ev('Runtime.captura');await c.release();c.click('Volver al menú');await corregir(c,i3);await c.ev("removePreventivePhoto('before',0)");await c.sleep(30);c.close();
    c=await abrir(g);c.ev('openPreventiveDrafts()');c.click(/^Continuar/);await c.sleep(80);ok(c.ev('preventivePhotos.before.length')===0,'una foto quitada a propósito no regresa');c.close();
  });

  await caso('P. Kanban',async()=>{
    const a=await abrir(new Device()),t=id=>tareas(a).filter(x=>x.origen===id).map(x=>[x.title,x.status]),mover=(id,s)=>a.ev('moveKanbanTask('+JSON.stringify(tareas(a).find(x=>x.origen===id).id)+','+JSON.stringify(s)+')');
    const id=await nuevoYa(a,'BM-1',{falla:true});mover(id,'done');
    await corregir(a,id);a.toRelease();await a.release(null);igual([a.$('rTitle').textContent,t(id)],['Reporte generado',[['Seguimiento · BM-1','done']]],'imprimir otra vez lo mismo no toca la tarea terminada');
    await corregir(a,id);a.set('obs','solo una nota');a.toRelease();await a.release(null);igual(t(id),[['Seguimiento · BM-1','done']],'una revisión con las mismas fallas no crea otra ni la reabre');
    await corregir(a,id);punto(a,'ESTADO DE RODILLOS','Falla');a.toRelease();await a.release(null);igual(t(id),[['Seguimiento · BM-1','todo']],'con fallas distintas se reabre la misma');ok(/ESTADO DE RODILLOS/.test(tareas(a)[0].details),'y dice las de ahora');a.click('Volver al menú');
    const no=await nuevoYa(a,'BM-2',{st:NO});mover(no,'done');await corregir(a,no);a.toRelease();await a.release(null);igual(t(no),[['No liberada · BM-2','done']],'reimprimir una no liberada tampoco reabre el pendiente');ok(!/quedó en Kanban/.test(a.$('rMsg').textContent),'y no dice que quedó uno');
    mover(no,'todo');a.click('Volver al menú');const otra=await nuevoYa(a,'BM-3',{st:NO});a.click('Volver al menú');
    await a.prev('DIM','BM-2');a.fill();a.set('d','2027-01-02');a.toRelease();await a.release();igual(t(no),[['No liberada · BM-2','todo']],'un preventivo de fecha anterior no cierra el pendiente');a.click('Volver al menú');
    await nuevoYa(a,'BM-2');igual([t(no),t(otra)],[[['No liberada · BM-2','done']],[['No liberada · BM-3','todo']]],'un folio nuevo liberado termina el pendiente de esa máquina, y solo de esa');ok(/Liberada el 05\/01\/2027, con MTTO-/.test(tareas(a).find(x=>x.origen===no).details),'con su nota');a.close();
  });

  await caso('Q. El historial abre el archivo que es',async()=>{
    const d=new Device();d.ls={mtto_tablet:'K7'};const a=await abrir(d);await a.prev('DIM','BM-1');a.fill();a.set('obs','PRIMERINTENTO');a.toRelease();a.fmt('both');a.set('releaseMachineStatus',BIEN);
    const g=a.w.ChiaplastNative.saveReport;let k=0;a.w.ChiaplastNative.saveReport=(...x)=>++k===2?'error':g(...x);await a.release(null);a.w.ChiaplastNative.saveReport=g;a.click('Editar preventivo');a.set('obs','SEGUNDOINTENTO');a.toRelease();await a.release(null);
    const de=()=>hist(a)[0].files.map(f=>texto(d.descargas.find(x=>x.name===f.name).b));ok(d.descargas.length===3&&de().length===2&&de().every(x=>/SEGUNDOINTENTO/.test(x)),'si el primer intento dejó un archivo a medias, el historial apunta al que salió bien: '+hist(a)[0].files.map(f=>f.name).join(', '));
    ok((await revs(a,hist(a)[0].captura))[0].archivos.every(f=>/SEGUNDO/.test(texto(d.descargas.find(x=>x.name===f.name).b)))&&a.$('rFile').textContent.includes(hist(a)[0].files[0].name),'la revisión y la pantalla dicen el mismo nombre');
    await corregir(a,hist(a)[0].captura);a.toRelease();a.fmt('pdf');await a.release(null);igual(hist(a)[0].files.map(f=>f.name),['BM1-DIM-20270105-MTTO-2027-K7-00001 (1).xlsx','BM1-DIM-20270105-MTTO-2027-K7-00001 (1).pdf'],'al imprimir otra vez el PDF, abre el último');
    delete a.w.ChiaplastNative.savedName;a.click('Volver al menú');await nuevoYa(a,'BM-2');ok(/^BM2-.*00002\.pdf$/.test(hist(a)[0].n),'con un Android que no dice el nombre, sigue como antes');a.close();
  });

  await caso('R. Datos dañados, máquinas fuera de la lista y dos ventanas',async()=>{
    const v=(f,x={})=>({...VIEJO,id:f,folio:f,...x}),hecho12={'DIM:BM-3':{t:1797000000000},'DIM:BM-4':true,'DIM:BM-5':{d:'2027-02-09',t:1e20},'DIM:BD-2':{d:'2026-12-41'},'DIM:BD-3':false,'CAM:IMP-2':{d:'2026-12-02'},'IMP:IMP-2':{d:'2026-12-03'}};
    const d=new Device();d.ls={mtto_schema_version:'2',mtto_tablet:'K7',mtto_hist:JSON.stringify([v('B1'),v('B2',{rows:[null,...VIEJO.rows]}),null,v('B3',{w:'45/13/2026',rows:[['x','y']]}),v('B4',{m:'Bomba rara',maquinaId:undefined,rows:'roto',files:'roto'})]),'mtto_pm_board_2026-11':'{roto','mtto_pm_board_2026-12':JSON.stringify({v:1,done:hecho12})};
    let a=await abrir(d);const f=await deArchivo(a),por=o=>f.registros.filter(r=>r.origen===o);igual(por('tablero').map(r=>[r.id,r.fecha]),[['tablero:2026-12:DIM:BD-2','2026-12-01'],['tablero:2026-12:DIM:BM-3','2026-12-01'],['tablero:2026-12:DIM:BM-4','2026-12-01'],['tablero:2026-12:DIM:BM-5','2026-12-01'],['tablero:2026-12:IMP:IMP-2','2026-12-03']],'marcas viejas: un mes roto no tumba a los demás, sin fecha buena es el día 1 y dos casillas de una máquina son una');
    igual(por('historial').map(r=>[r.folio,r.fecha,r.maquina]).sort(),[['B1','2026-12-18',null],['B2','2026-12-18',null],['B3','',null],['B4','2026-12-18','Bomba rara']],'un folio dañado no tumba a los demás; el de una máquina que no está en la lista lleva su nombre');
    a.ev("root('notes')");ok(a.w.document.querySelectorAll('#notesRecent .rec-folio').length===4&&!a.errs.length,'el historial se pinta con lo que hay');igual(a.log.alerts.filter(x=>/No se pudieron leer 1 folio anterior y 1 mes/.test(x)).length,1,'avisa cuántos no se pudieron leer');
    await nuevoYa(a,'BM-1');const crudo=a.json('mtto_hist');ok(crudo.length===6&&crudo[3]===null,'escribir en el historial no borra los dañados');a.close();a=await abrir(d);ok(!a.log.alerts.some(x=>/No se pud/.test(x)),'y solo avisa una vez');a.close();
    /* dos ventanas con la misma base: cada una guarda su índice */
    const e=new Device();e.ls={mtto_tablet:'K7'};const x=await abrir(e),y=await abrir(e),pasar=(p,q)=>{const l=JSON.parse(p.ev('JSON.stringify({...localStorage})'));Object.keys(l).forEach(k=>q.w.localStorage.setItem(k,l[k]))};
    const id=await nuevoYa(x,'BM-1');pasar(x,y);await y.ev("Preventivos.marcarAMano('DIM:BM-2','2027-01-04')");igual(JSON.parse(y.ev("JSON.stringify([...pmEstado('2027-01').keys()].sort())")),['DIM:BM-1','DIM:BM-2'],'la segunda ventana no borra del índice lo que guardó la primera');
    pasar(y,x);await corregir(x,id);x.set('obs','dos');x.toRelease();await x.release();pasar(x,y);await corregir(y,id);y.set('obs','tres');y.toRelease();await y.release();igual((await revs(y,id)).map(r=>[r.revision,r.estado.fields.obs]),[[1,''],[2,'dos'],[3,'tres']],'ni encima la revisión que hizo la otra');
    const ls=JSON.parse(y.ev('JSON.stringify({...localStorage})')),i=JSON.parse(ls.mtto_preventivos);i.lista=i.lista.filter(r=>r.id!==id);ls.mtto_preventivos=JSON.stringify(i);x.close();y.close();e.ls=ls;const z=await abrir(e);ok(hecho(z,'DIM:BM-1').hecha&&hecho(z,'DIM:BM-1').hecha.revision===3,'si al índice le falta uno, aunque el sello coincida, al abrir se recupera');z.close();
  });

  await caso('S. Lo que dice cuando no está lo capturado',async()=>{
    const {IDBFactory}=require('fake-indexeddb'),d=new Device();d.ls={mtto_schema_version:'2',mtto_hist:JSON.stringify([VIEJO])};let a=await abrir(d);const id=await nuevoYa(a,'BM-1');a.click('Volver al menú');a.close();d.idb=new IDBFactory();
    a=await abrir(d);await corregir(a,id);ok(/No se encontró lo capturado de MTTO-.*Restaure un respaldo/.test(a.log.alerts.at(-1))&&!/versión anterior/.test(a.log.alerts.at(-1)),'al corregir: que se perdió lo capturado, no que era de una versión anterior');
    await a.ev('enviarPreventivos()');ok(/No se encontró lo capturado de 1 preventivo\. Restaure un respaldo/.test(a.log.alerts.at(-1))&&/con lo demás/.test(a.log.alerts.at(-1))&&JSON.parse(d.descargas.at(-1).b).total===1,'al enviar también; el folio anterior se vuelve a leer del historial y sí va');a.close();
    const e=new Device();e.ls={mtto_schema_version:'2'};e.idb={open(){const r={};setTimeout(()=>{r.error=new Error('no');r.onerror&&r.onerror({})},0);return r}};a=await abrir(e);a.ev('openPreventiveBoard()');a.ev("pmAbrir('DIM:BM-5')");a.click('Ya se hizo, sin formato',hoja(a));await a.sleep(40);ok(/No se pudo abrir lo guardado/.test(a.log.alerts.at(-1))&&!/lleno/.test(a.log.alerts.at(-1)),'si la base no abre, no dice que está lleno');
    await nuevoYa(a,'BM-1');ok(a.scr()==='releaseFinal'&&/No se liberó\. No se pudo abrir/.test(a.log.alerts.at(-1))&&!/espacio/.test(a.log.alerts.at(-1)),'al liberar tampoco');await a.ev('enviarPreventivos()');ok(/No se hizo el archivo\. No se pudo abrir/.test(a.log.alerts.at(-1)),'ni al enviar');a.close();
  });

  await caso('T. Descartar, cancelar y elegir el mes',async()=>{
    const d=new Device();d.ls={mtto_tablet:'K7'};let a=await abrir(d);const id=await nuevoYa(a,'BM-1');a.click('Volver al menú');await corregir(a,id);a.set('obs','z');a.ev('openPreventiveDrafts()');
    ok(/Corrección de MTTO-2027-K7-00001/.test(a.$('savedPreventiveDrafts').textContent),'la tarjeta en curso dice qué folio corrige');a.click('Descartar corrección');await a.sleep(40);ok(a.log.confirms.at(-1)[0]==='¿Descartar la corrección de MTTO-2027-K7-00001? El folio se queda como está.'&&!a.ev('draftIndex().length')&&hecho(a,'DIM:BM-1').hecha.revision===1,'y al descartarla el folio se queda como estaba');
    /* folio apartado que nunca sacó documento */
    a.ev("root('menu')");await a.prev('DIM','BM-2');a.fill();a.toRelease();a.set('releaseMachineStatus',BIEN);const g=a.w.ChiaplastNative.saveReport;a.w.ChiaplastNative.saveReport=()=>'error';await a.release(null);a.w.ChiaplastNative.saveReport=g;a.ev('openPreventiveDrafts()');ok(!/Corrección/.test(a.$('savedPreventiveDrafts').textContent),'uno que no ha salido no es una corrección');a.click('Eliminar formato');await a.sleep(60);
    await nuevoYa(a,'BM-3');a.click('Volver al menú');a.close();a=await abrir(d);a.ev("root('notes')");const l=[...a.w.document.querySelectorAll('#notesRecent .rec-folio')].map(x=>x.textContent);ok(l.length===3&&/00003/.test(l[0])&&/00002/.test(l[1])&&/Cancelado, sin documento/.test(l[1])&&!/Corregir/.test(l[1])&&/00001/.test(l[2]),'el folio saltado se ve en su lugar: '+l[1]);
    a.ev("openHistoryReport('MTTO-2027-K7-00002')");ok(/se canceló/.test(a.log.toasts.at(-1)),'al tocarlo lo dice');igual([(await deArchivo(a)).registros.map(r=>r.folio),!!hecho(a,'DIM:BM-2').hecha,a.ev('folioLibre()')],[['MTTO-2027-K7-00001','MTTO-2027-K7-00003'],false,'MTTO-2027-K7-00004'],'no se envía, no cuenta y su número no se repite');
    /* mes pasado */
    const abrirMes=()=>{a.ev("PMBoard.month='2026-12';PMBoard.date='2026-12-01';go('preventiveBoard')");celda(a,'DIM:BM-4').click();a.set('pmHojaFecha','2026-12-28');a.click('Hacer el preventivo',hoja(a))};
    abrirMes();ok(a.scr()==='preventiveBoard'&&/contará para enero de 2027/.test(hoja(a).textContent)&&a.$('pmHojaFecha').value==='2026-12-28','viendo diciembre, avisa que con la fecha de hoy cuenta para enero');a.click('Usar la de hoy',hoja(a));await esperar(a,()=>a.scr()==='form');ok(a.$('d').value==='2027-01-05','se puede seguir con la de hoy');
    abrirMes();a.click('Usar esa fecha',hoja(a));await esperar(a,()=>a.scr()==='form');ok(a.$('d').value==='2026-12-28','o con la elegida');a.fill();a.toRelease();await a.release();ok(!!hecho(a,'DIM:BM-4','2026-12').hecha&&!hecho(a,'DIM:BM-4').hecha,'y entonces cuenta en diciembre');ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  await caso('U. Foto de la cámara y aspecto',async()=>{
    const a=await abrir(new Device());await a.prev('DIM','BM-1');a.ev("window.__u=[];window.__r=resizeNoteImage;resizeNoteImage=b=>{__u.push(b.size);return __r(b)}");const p=a.w.fetch,cual=[];a.w.fetch=u=>{cual.push(/^data:/.test(u)?'copia':'archivo');return p(u)};
    a.click('Tomar foto antes');await a.lastPhoto;igual([cual,a.ev('preventivePhotos.before.length')],[['archivo'],1],'usa el archivo de la cámara, que trae el giro');ok(a.ev('__u.length')===1&&!a.dev.evidencia.size,'lo achica el navegador, que sí lo endereza, y borra el original');
    cual.length=0;a.w.fetch=u=>{cual.push(/^data:/.test(u)?'copia':'archivo');return /^data:/.test(u)?p(u):Promise.reject(new Error('no'))};a.click('Tomar foto después');await a.lastPhoto;igual([cual,a.ev('preventivePhotos.after.length')],[['archivo','copia'],1],'si no se puede leer, usa la copia chica');a.w.fetch=p;
    a.fill();a.toRelease();await a.release(NO);const q=a.$('done');ok(q.classList.contains('is-aviso')&&q.querySelector('.tick').textContent==='!'&&/El pendiente quedó en Kanban/.test(a.$('rMsg').textContent),'«Cerrado como no liberada» va en ámbar, sin palomita, y dice dónde quedó el pendiente');
    a.click('Volver al menú');a.ev('openPreventiveBoard()');celda(a,'DIM:BM-1').click();const b=[...hoja(a).querySelectorAll('.pm-acciones .btn')];igual(b.map(x=>[x.textContent,x.classList.contains('btn-p')]),[['Corregir el folio',true],['Hacer el preventivo',false],['Ya se hizo, sin formato',false]],'en una no liberada, corregir va primero y es la principal');ok(b[0].parentNode.classList.contains('pm-no-liberada')&&/#hoja \.pm-no-liberada \.btn-p\{flex-basis:100%\}/.test(estilo),'a todo lo ancho, y las otras a la mitad');a.w.history.back();await a.sleep(30);
    await nuevoYa(a,'BM-2');ok(!q.classList.contains('is-aviso')&&q.querySelector('.tick').textContent==='✓','una liberada vuelve a la palomita');
    a.ev("openWeeklyCalendar();wkAdd('2027-01-04',{code:'DIM',name:'BM-2'});wkAdd('2027-01-05',{code:'DIM',name:'BM-1'});wkAdd('2027-01-06',{code:'DIM',name:'BM-3'})");const w=x=>[...a.w.document.querySelectorAll('.wk-item')].find(e=>e.textContent.includes(x));
    ok(w('BM-2').classList.contains('con-estado')&&/Hecha <span>mar 5<\/span>/.test(w('BM-2').innerHTML)&&w('BM-1').classList.contains('con-estado')&&!w('BM-3').classList.contains('con-estado'),'en la semana el día no se parte, y solo crece la tarjeta que tiene algo que decir');ok(/\.wk-item\.con-estado \.wk-item-name\{display:block;overflow:visible\}/.test(estilo),'y el texto no se recorta');
    ok(/\.pm-zone\[data-z=IMP\] \.pm-grid\{grid-template-columns:minmax\(0,1fr\)\}/.test(estilo),'las tres de IMP caben en el tablero de la tablet');ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  console.log('\n'+n+' comprobaciones, '+mal+' fallas');process.exit(mal?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
