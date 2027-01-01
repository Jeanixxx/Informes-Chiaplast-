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
    a.w.history.back();await a.sleep(30);ok(hoja(a).hidden&&a.scr()==='preventiveBoard','Atrás cierra la hoja y deja el tablero');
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
    igual([x.formato,x.v,x.equipo,x.total,x.registros.length],['chiaplast-preventivos',1,'K7',7,7],'forma y cuenta');igual([b.minutos,b.fallas,b.piezas],[150,1,[{nombre:'Rodamiento',cantidad:2}]],'BM-1');
    ok(s.minutos===null&&s.hz===null&&s.mediciones.length===9&&s.mediciones.every(y=>y.temp===null&&y.amp===null),'SILO sin lecturas: sin dato, ningún número inventado');igual([k.revision,k.minutos,k.anteriores.map(y=>[y.revision,y.minutos,y.folio===k.folio])],[2,105,[[1,60,true]]],'un folio en revisión 2 lleva adentro la 1');
    igual(x.registros.map(y=>y.origen+(y.baja?' baja':'')+(y.estado==='no_liberada'?' no':'')),['historial','tablero baja','informes','informes','informes no','informes','mano'],'lleva todo: anterior, marca quitada, no liberada y a mano');
    ok(!/data:image|"ccmSig|"signatures"/.test(JSON.stringify(x)),'sin fotos ni dibujos de firma');const a=r.app;ok(/Guardado en Descargas\/Chiaplast: 6 preventivos/.test(a.log.toasts.at(-1)),'dice cuántos lleva');
    a.ev("root('notes')");ok(/Enviar archivo a Statistics \(6\)/.test(a.$('enviarPreventivos').textContent),'el botón también, en el historial');await a.ev('enviarPreventivos()');const y=JSON.parse(r.dev.descargas.at(-1).b.toString());igual(y.registros,x.registros,'enviarlo otra vez da lo mismo');
    /* un correctivo hecho en el formato de preventivo */
    await bm1(a,{maq:'BM-5'});a.$('gType').children[1].click();a.toRelease();await a.release();ok(/no cuenta como preventivo/.test(a.$('rMsg').textContent)&&!hecho(a,'DIM:BM-5').hecha,'un CORRECTIVO se guarda, pero no cuenta como preventivo del mes y lo dice');
    igual((await a.ev('Preventivos.armarArchivo()')).total,7,'ni viaja a Statistics como preventivo');a.close();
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

  console.log('\n'+n+' comprobaciones, '+mal+' fallas');process.exit(mal?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
