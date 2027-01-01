// Pruebas de la etapa 3: lista única de máquinas, identificador en cada registro y plano de la planta.
// Uso: node pruebas/etapa3.test.cjs   (necesita jsdom y fake-indexeddb)
const fs=require('fs'),path=require('path'),{createHash}=require('crypto'),{JSDOM}=require('jsdom');
const {boot,Device}=require('./arnes.cjs');
const www=n=>fs.readFileSync(path.join(__dirname,'..','www',n),'utf8');
/* La misma huella se revisa en Statistics. Si la lista cambia, cambia en las dos apps a la vez. */
const HUELLA='ce0174b0143617cc94eeb27b1ce3c1d2cfddea04097834940377dfa7111635a6';
const hayPlano=fs.existsSync(path.join(__dirname,'..','www','js/plano-datos.js'));
const AHORA='2026-12-31T10:00:00-06:00';
let n=0,mal=0;const ok=(c,m)=>{n++;if(!c)mal++;console.log((c?'ok   ':'FALLA ')+m)};
const igual=(a,b,m)=>{const x=JSON.stringify(a),y=JSON.stringify(b);ok(x===y,m+(x===y?'':': '+x.slice(0,160)+' ≠ '+y.slice(0,160)))};
const caso=async(nombre,f)=>{console.log('\n'+nombre);try{await f()}catch(e){n++;mal++;console.log('FALLA '+nombre+': '+String(e&&e.stack||e).slice(0,400))}};
const revisar=a=>[...a.w.document.querySelectorAll('#form button')].find(b=>/review\(\)/.test(b.getAttribute('onclick')||'')).click();
const diario=(a,area,maq)=>{a.ev("startWorkflow('daily')");a.click(new RegExp('^'+area));a.click(new RegExp('^'+maq+'( |$)'))};
const maq=(a,id)=>[...a.w.document.querySelectorAll('#planoDibujo [data-maq]')].find(x=>x.dataset.maq===id);
const pulsar=(w,el)=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
const cat=JSON.parse(www('js/catalogo.js').slice('const CATALOGO='.length,-1));

/* Lo que Informes 1.2.0 ofrecía, en su orden. No debe cambiar. */
const ANTES={
  CAM:['BK-1','BK-2','BK-3','BK-4','BK-5','BK-6','BK-7','BK-8','BNG-1','BNG-2','BC-1','FLEJADORA'],
  IMP:['IMP-1','IMP-2','IMP-3'],
  DIM:['BM-1','BM-2','BM-3','BM-4','BM-5','BD-1','BD-2','BD-3','FLEJADORA-1','FLEJADORA-2',
    {name:'HORNOS ×5',group:'HORNOS',span:4,cols:5,units:['HORNO-1','HORNO-2','HORNO-3','HORNO-4','HORNO-5']},
    {name:'SELLADORAS ×5',group:'SELLADORAS',span:4,cols:5,units:['SELLADORA M1','SELLADORA M2','SELLADORA M3','SELLADORA M4','SELLADORA M5']}],
  BSL:['BW-1','BN-1','BN-2','BN-3','BN-4','B-06','B-02','B-03','BD-4','BSL-1','BSL-2','BSL-3','BSL-4','BSL-5','BSL-6','FLEJADORA','ELEVADOR'],
  E1:['EXT-19','ECB-1','CRI-3','CRI-4','CRI-5','EXT-6','EXT-7','EXT-8','EXT-9','EXT-10','EXT-11','EXT-12','EXT-13','EXT-14','EXT-15','EXT-16','EXT-17','EXT-20','EXT-21','EXT-22','EXT-A1','EXT-A2','EXT-N1','EXT-N2','EXT-A3','RF-1','RF-2','FUELLADORA 1','FUELLADORA 2','SILO 1','SILO 2','SILO 3'],
  E2:['EXT-A4','EXT-A5','EXT-A6','EXT-A7','EXT-A8','EXT-A9','EXT-A10','EXT-A11','EXT-A12','EXT-A13','EXT-N3','EXT-N4','EXT-N5','EXT-N6','EXT-N7','CRI-1','CRI-2']
};
const ZONA={CAM:['CAM',4,'CAM'],IMP:['IMP',3,'IMP'],DIM:['DIM',4,'DIM'],BSL:['BSL',4,'BSL'],E1:['EXT1',7,'Extrusión 1'],E2:['EXT2',7,'Extrusión 2']};
const TABLERO_ANTES=['CAM:IMP-1>IMP:IMP-1','CAM:IMP-2>IMP:IMP-2','CAM:IMP-3>IMP:IMP-3','DIM:HORNO-M-1>DIM:HORNO-1','DIM:HORNO-M-2>DIM:HORNO-2','DIM:HORNO-M-3>DIM:HORNO-3','DIM:HORNO-M-4>DIM:HORNO-4',
  'DIM:SELLADORA-1>DIM:SELLADORA M1','DIM:SELLADORA-2>DIM:SELLADORA M2','DIM:SELLADORA-3>DIM:SELLADORA M3','DIM:SELLADORA-4>DIM:SELLADORA M4','DIM:SELLADORA-5>DIM:SELLADORA M5','EXT1:RF>EXT1:RF-1','EXT1:RF 2>EXT1:RF-2','EXT1:FUELLADORA>EXT1:FUELLADORA 1'];

const archivo=(b,name)=>({name,size:b.length,slice:(i,j)=>({arrayBuffer:async()=>new Uint8Array(b.subarray(i,j)).buffer})});
async function restaurar(dev,b,name){
  const a=await boot(dev,{now:AHORA});a.ev("root('tools')");await a.ev('elegirRespaldo')({files:[archivo(b,name)],value:''});
  a.click('Restaurar este respaldo');for(let i=0;i<300&&!a.recargas;i++)await a.sleep(5);a.close();
  const c=await boot(dev,{now:AHORA,wait:150});await c.sleep(60);return c;
}

(async()=>{
  await caso('1. Lista única',async()=>{
    const t=www('js/catalogo.js');ok(t.startsWith('const CATALOGO=')&&t.endsWith(';'),'catalogo.js solo envuelve la lista');
    igual(createHash('sha256').update(t.slice('const CATALOGO='.length,-1)).digest('hex'),HUELLA,'la huella de la lista es la acordada');
    const ids=cat.maquinas.map(m=>m.id);ok(cat.maquinas.filter(m=>!m.fuera).length===101&&new Set(ids).size===103&&cat.maquinas.every(m=>m.id===m.area+':'+m.nombre),'101 máquinas y 2 fuera, con identificador único');
    const d=new Device(),a=await boot(d,{now:AHORA}),db=JSON.parse(a.ev('JSON.stringify(MACHINE_DB)'));
    igual(Object.keys(db),Object.keys(ANTES),'las seis áreas, en su orden');
    for(const k of Object.keys(ANTES)){const [zone,cols,label]=ZONA[k];igual(db[k].entries,ANTES[k],label+': '+db[k].machines.length+' máquinas, las mismas de antes');igual([db[k].board,db[k].label,db[k].area],[{zone,cols},label,label],label+': tablero y nombre')}
    const r=JSON.parse(a.ev('JSON.stringify(PM_BOARD_RENAMES)'));ok(TABLERO_ANTES.every(x=>r[x.split('>')[0]]===x.split('>')[1]),'los '+TABLERO_ANTES.length+' cambios de casilla del tablero siguen');
    const m=JSON.parse(a.ev('JSON.stringify(MACHINE_RENAMES.map(x=>x.from.code+":"+x.from.name+">"+x.to.code+":"+x.to.name))'));
    ok(['E1:RF>E1:RF-1','E1:FUELLADORA>E1:FUELLADORA 1','DIM:FLEJADORA>DIM:FLEJADORA-1','CAM:IMP-1>IMP:IMP-1','CAM:IMP-2>IMP:IMP-2','CAM:IMP-3>IMP:IMP-3'].every(x=>m.includes(x))&&!m.some(x=>/HORNO M>/.test(x)),'los nombres anteriores también; HORNO M no se convierte en otro');
    igual(JSON.parse(a.ev('JSON.stringify(PM_ITEMS.map(i=>i.id).sort())')),cat.maquinas.filter(x=>!x.fuera).map(x=>x.id).sort(),'las 101 casillas del tablero llevan el identificador de la lista');
    /* lo que se ve */
    const visto=[],ver=()=>visto.push(a.w.document.querySelector('.screen.active').textContent+a.w.document.querySelector('.screen.active').innerHTML.match(/(title|aria-label)="[^"]*"/g));
    for(const z of ['E1','E2','CAM','IMP','DIM','BSL']){a.ev("startWorkflow('preventive')");ver();a.click(new RegExp('^'+z));ver();a.ev("startWorkflow('daily')");ver();a.click(new RegExp('^'+z));ver();a.ev('openSpecialWorks()');a.set('specialArea',z);a.ev('specialAreaChanged()');visto.push(a.$('specialMachine').textContent);a.ev('openWeeklyCalendar();Weekly.area='+JSON.stringify(z)+';renderWeekly()');ver()}
    a.ev('openPreventiveBoard()');ver();a.ev('openPlano()');ver();a.ev("root('menu')");ver();
    ok(!visto.some(x=>/HORNO M(?!-)\b|SELLADORA M6/.test(x)),'HORNO M y SELLADORA M6 no se ofrecen en ningún lado');
    ok(!visto.some(x=>/\bEXT[12]\b/.test(x))&&visto.some(x=>/Extrusión 1/.test(x)),'en pantalla siempre dice Extrusión 1 y Extrusión 2');
    await a.ev("Preventivos.marcarAMano('EXT1:EXT-20','2026-12-05')");await a.ev('pmExportCsv()');const csv=d.descargas.at(-1);ok(/"Extrusión 1","EXT-20","Hecho","05\/12\/2026","EXT1:EXT-20"/.test(csv.b.toString())&&csv.name==='PREVENTIVO_202612.csv','el CSV del mes usa los mismos nombres y lleva el identificador');
    ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  await caso('2. Cada registro guarda su máquina',async()=>{
    const d=new Device(),a=await boot(d,{now:AHORA}),json=k=>a.json(k);
    await a.prev('DIM','SELLADORA M2');a.fill();a.w.document.querySelectorAll('#ext .seg')[2].children[1].click();
    igual(json('mtto_draft_DIM_SELLADORA_M2').maquinaId,'DIM:SELLADORA M2','borrador');igual(json('mtto_preventive_drafts')[0].maquinaId,'DIM:SELLADORA M2','lista de borradores');
    a.toRelease();a.fmt('both');await a.release();igual(json('mtto_hist')[0].maquinaId,'DIM:SELLADORA M2','historial');igual(json('mtto_kanban')[0].maquinaId,'DIM:SELLADORA M2','tarea que nace de una falla');
    const [xls,pdf]=['xlsx','pdf'].map(x=>d.descargas.find(f=>f.name.endsWith(x)).b.toString('latin1'));
    ok(xls.includes('<cp:keywords>DIM:SELLADORA M2</cp:keywords>')&&xls.includes('PartName="/docProps/core.xml"')&&pdf.includes('/Keywords (DIM:SELLADORA M2)'),'el Excel y el PDF lo llevan en sus propiedades');
    const visible=s=>s.slice(s.indexOf('<worksheet'),s.indexOf('</worksheet>'));ok(!visible(xls).includes('DIM:SELLADORA'),'y no se ve en la hoja');
    diario(a,'E1','EXT-20');a.fill();revisar(a);diario(a,'CAM','FLEJADORA');a.fill();revisar(a);
    igual(json('mtto_daily_batch').map(x=>[x.maquinaId,x.draft.maquinaId]),[['EXT1:EXT-20','EXT1:EXT-20'],['CAM:FLEJADORA','CAM:FLEJADORA']],'recorrido diario, y su captura');
    a.ev("startWorkflow('daily')");a.click(/^CAM/);a.set('customMachine','Bomba 1');a.ev('chooseCustomDailyMachine()');a.fill();revisar(a);igual(json('mtto_daily_batch')[2].maquinaId,'','una escrita a mano queda sin identificador');
    await a.ev('finishDailyBatch(true)');igual(json('mtto_hist')[0].maquinaIds,['EXT1:EXT-20','CAM:FLEJADORA'],'el folio del recorrido lleva las suyas');
    a.ev("root('kanban')");for(const [t,x] of [['DIM · BM-2','DIM:BM-2'],['bm-3','DIM:BM-3'],['Extrusión 1 · RF','EXT1:RF-1'],['FLEJADORA',''],['Oficina','']]){a.set('kanbanTitle','t');a.set('kanbanArea',t);a.ev('addKanbanTask()');igual(json('mtto_kanban').at(-1).maquinaId,x,'tarea «'+t+'»: '+(x||'sin identificador, no se adivina'))}
    a.ev("openWeeklyCalendar();wkAdd('2026-12-28',{code:'E2',name:'CRI-1'});wkAdd('2026-12-28',{code:'DIM',name:'HORNOS ×5'});wkMove('2026-12-28','2026-12-30',{code:'E2',name:'CRI-1'})");
    const s=json('mtto_weekly_calendar_v1');igual(s['2026-12-30'],[{code:'E2',name:'CRI-1',maquinaId:'EXT2:CRI-1'}],'calendario semanal, también al mover');igual(s['2026-12-28'][0].maquinaIds,[1,2,3,4,5].map(i=>'DIM:HORNO-'+i),'un grupo lleva sus cinco');
    await a.ev('wkGeneratePdf()');ok(/\/Keywords \(DIM:HORNO-1; .*EXT2:CRI-1\)/.test(d.descargas.at(-1).b.toString('latin1')),'y el PDF de la semana');
    a.ev('openSpecialWorks()');a.set('specialArea','BSL');a.ev('specialAreaChanged()');a.set('specialMachine','ELEVADOR');a.w.document.querySelector('[data-special-key="activitiesToDo"]').value='x';a.ev('specialSavePending()');await a.sleep(60);igual(json('chiaplast_special_works_v1')[0].maquinaId,'BSL:ELEVADOR','trabajo especial');
    a.ev("root('reminders')");a.set('reminderText','Engrasar');a.set('reminderMachine','BSL · BN-1');a.set('reminderDate','2027-01-05');a.set('reminderTime','08:00');a.ev('addReminder()');igual(json('mtto_reminders')[0].maquinaId,'BSL:BN-1','aviso');
    a.ev("root('menu');openNotes('General','BM-5')");a.set('noteTitle','n');await a.ev('saveNote()');igual((await a.ev('notesAll()'))[0].maquinaId,'DIM:BM-5','nota');
    a.ev("calendarArea.innerHTML='<option>DIM</option>';updateCalendarMachines()");a.set('calendarMachine','BD-1');a.set('calendarTitle','t');a.set('calendarStartDate','2027-01-05');a.ev('addPreventiveOrder({preventDefault(){}})');igual(json('mtto_preventive_calendar')[0].maquinaId,'DIM:BD-1','orden preventiva');
    /* firmar y volver a abrir: el identificador no cuenta como cambio */
    await a.prev('DIM','BM-1');a.fill();a.toRelease();a.sign('ccmSigPad');const k=a.ev('draftStorageKey()'),x=json(k);delete x.maquinaId;a.w.localStorage.setItem(k,JSON.stringify(x));a.close();
    const b=await boot(d,{now:AHORA});b.ev('openPreventiveDrafts()');b.click('Continuar liberación');await b.sleep(80);b.set('releaseComments','bien');ok(b.ev('Signatures.ccm.hex').length>0&&b.json(k).maquinaId==='DIM:BM-1','un borrador firmado de antes conserva su firma y gana el identificador al guardarse');
    ok(!a.errs.length&&!b.errs.length,'sin errores '+a.errs.concat(b.errs).join());b.close();
  });

  await caso('3. Lo anterior se resuelve al leer',async()=>{
    const d=new Device(),a=await boot(d,{now:AHORA}),de=x=>JSON.parse(a.ev('JSON.stringify(maquinasDe('+JSON.stringify(x)+'))'));
    for(const [x,r,m] of [[{a:'DIM',m:'BM-1'},['DIM:BM-1'],'folio'],[{a:'Extrusión 1',m:'RF'},['EXT1:RF-1'],'folio con nombre anterior'],[{a:'CAM',m:'IMP-2'},['IMP:IMP-2'],'folio de cuando IMP estaba en CAM'],[{a:'Diario (3 máquinas)',w:'x'},[],'recorrido viejo, sin lista'],
      [{code:'E1',area:'Extrusión 1',machine:'FUELLADORA'},['EXT1:FUELLADORA 1'],'borrador'],[{code:'DIM',name:'SELLADORAS ×5'},[1,2,3,4,5].map(i=>'DIM:SELLADORA M'+i),'grupo del calendario'],[{area:'BSL · FLEJADORA',title:'t'},['BSL:FLEJADORA'],'tarea'],[{machine:'Extrusión 2 · CRI-2',text:'t'},['EXT2:CRI-2'],'aviso'],
      [{area:'E2',areaName:'Extrusión 2',machine:'CRI-1'},['EXT2:CRI-1'],'trabajo especial'],[{code:'DIM',machine:'HORNO M'},['DIM:HORNO M'],'HORNO M sigue siendo HORNO M'],[{a:'DIM',m:'DIM'},[],'solo el área'],[null,[],'nada']])igual(de(x),r,m);
    a.close();
    /* tablet que viene de la app de noviembre, esquema 1 */
    const v=new Device(),bor=(c,m)=>JSON.stringify({v:2,flow:'preventive',code:c,area:c,machine:m,updated:1,fields:{pmObservations:'obs '+m},choices:{},ext:{},signatures:{},release:{status:'in_progress'}});
    v.ls={mtto_session:'true',mtto_draft_DIM_HORNO_M:bor('DIM','HORNO M'),mtto_draft_DIM_FLEJADORA:bor('DIM','FLEJADORA'),mtto_preventive_drafts:JSON.stringify([['DIM','HORNO M','HORNO_M'],['DIM','FLEJADORA','FLEJADORA']].map(([c,m,k])=>({key:'mtto_draft_'+c+'_'+k,code:c,area:c,machine:m,updated:1,status:'in_progress'}))),mtto_parts_DIM_HORNO_M:'[{"name":"Banda","quantity":"1"}]'};
    const b=await boot(v,{now:AHORA});b.ev('openPreventiveDrafts()');ok(/HORNO M/.test(b.$('savedPreventiveDrafts').textContent)&&/FLEJADORA-1/.test(b.$('savedPreventiveDrafts').textContent),'el borrador de HORNO M se queda con su nombre; FLEJADORA pasa a FLEJADORA-1');
    await b.ev("resumePreventiveDraft('mtto_draft_DIM_HORNO_M')");ok(b.$('pmObservations').value==='obs HORNO M'&&b.ev('readParts().length')===1,'y se retoma con lo escrito y su refacción');b.close();
  });

  for(const ver of ['1.1.0','1.2.0'])await caso('4. Respaldo hecho con la versión '+ver,async()=>{
    const f=fs.readFileSync(path.join(__dirname,'datos','respaldo-'+ver+'.json')),d=new Device(),a=await restaurar(d,f,'r.json');
    const lin=f.toString().trim().split('\n').map(x=>JSON.parse(x)),claves=Object.fromEntries(lin.filter(x=>x.t==='clave').map(x=>[x.k,x.v])),hoy=JSON.parse(JSON.stringify(await a.ev('N.leerTodo()')));
    igual(Object.keys(claves).filter(k=>hoy.claves[k]!==claves[k]),[],Object.keys(claves).length+' claves quedan letra por letra, sin reescribirse');igual(hoy.notas,lin.filter(x=>x.t==='nota').map(x=>x.r),'y las notas');
    const l=(k,i=0)=>JSON.parse(a.ev('JSON.stringify(maquinasDe(JSON.parse(store.get('+JSON.stringify(k)+'))['+i+']))'));
    igual([l('mtto_hist',0),l('mtto_hist',1),l('mtto_preventive_drafts'),l('mtto_daily_batch'),JSON.parse(a.ev('JSON.stringify(maquinasDe(loadKanban().at(-1)))')),l('mtto_reminders'),l('chiaplast_special_works_v1')],[['EXT1:EXT-19'],['DIM:BM-1'],['DIM:SELLADORA M2'],['BSL:FLEJADORA'],['DIM:BM-2'],['EXT1:RF-1'],['EXT2:CRI-1']],'cada registro encuentra su máquina');
    if(hayPlano){a.ev('openPlano()');ok(maq(a,'EXT1:EXT-7')&&/3 de 101/.test(a.$('planoMes').textContent),'el plano trae las dos marcas del mes y el folio de EXT-19 (desde la etapa 4 el folio cuenta)');
    a.ev("abrirHojaPlano('DIM:BM-1','')");ok(/MTTO-2026-/.test(a.$('planoHoja').textContent)&&/Hecho el 20\/12\/2026/.test(a.$('planoHoja').textContent),'y el último folio de BM-1');}
    a.ev('openWeeklyCalendar()');a.ev("wkMove('2026-12-21','2026-12-23',{code:'DIM',name:'BM-3'})");const s=a.json('mtto_weekly_calendar_v1');ok(s['2026-12-23'][0].maquinaId==='DIM:BM-3'&&s['2026-12-22'][0].maquinaIds.length===5,'al tocar el calendario, lo que se guarda ya lleva identificador');
    ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  await caso('4b. Sin el acomodo de la planta no se ofrece el plano',async()=>{
    const a=await boot(new Device(),{now:AHORA});ok([...a.w.document.querySelectorAll('[data-plano]')].length===3&&[...a.w.document.querySelectorAll('[data-plano]')].every(b=>b.hidden===!hayPlano),hayPlano?'con el acomodo, tres botones a la vista':'sin el acomodo, los tres botones escondidos');ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });
  if(!hayPlano)console.log('El acomodo de la planta no está en el repositorio: el plano no se prueba aquí.');

  if(hayPlano)await caso('5. El dibujo solo, sin la app',async()=>{
    const js=www('js/plano-datos.js')+'\n'+www('js/plano.js');
    for(const [ancho,alto] of [[336,700],[760,1100],[1100,760]]){
      const w=new JSDOM('<div id="c"></div>',{runScripts:'dangerously'}).window,antes=new Set(Object.getOwnPropertyNames(w));w.innerHeight=alto;w.eval(js);
      if(ancho===336)igual(Object.getOwnPropertyNames(w).filter(x=>!antes.has(x)).sort(),['PLANO_DATOS','dibujarPlano'],'deja una sola función global y no pide nada de la app');
      const c=w.document.getElementById('c'),ids=new Set(),tocadas=[];Object.defineProperty(c,'clientWidth',{value:ancho});
      const op={estado:id=>id==='DIM:BM-1'?{clase:'bien',texto:'Hecho <b>"1"'}:id==='DIM:BM-2'?{clase:'falla',texto:'En paro'}:id==='DIM:BM-3'?{clase:'rara',texto:'x'}:undefined,alTocar:(i,d)=>tocadas.push([i,d])};
      w.dibujarPlano(c,op);ok(c.querySelectorAll('.plano-zona').length===6&&!c.querySelector('svg [data-maq]'),ancho+' px: toda la planta con 6 áreas para acercar');
      igual([...c.querySelectorAll('.plano-zona')].reduce((t,z)=>t+ +z.getAttribute('aria-label').split(' de ')[1],0),101,ancho+' px: las cuentas de las áreas suman 101');
      c.querySelectorAll('.plano-suelta').forEach(b=>ids.add(b.dataset.maq));const sueltas=ids.size;let enc=0,chicas=0,total=0,alMaximo=0;
      for(const z of ['EXT1','SILOS','CAM','EXT2','DIM','BSL']){
        pulsar(w,c.querySelector('.plano-zona[data-area="'+z+'"]')||c.querySelector('.plano-areas [data-area="'+z+'"]'));
        const medir=()=>{const s=c.querySelector('svg'),k=s.getAttribute('width')/s.getAttribute('viewBox').split(' ')[2],r=[...s.querySelectorAll('.plano-toque')].map(e=>['x','y','width','height'].map(q=>+e.getAttribute(q)));
          r.forEach((p,i)=>r.forEach((q,j)=>{if(j>i&&p[0]<q[0]+q[2]-.02&&q[0]<p[0]+p[2]-.02&&p[1]<q[1]+q[3]-.02&&q[1]<p[1]+p[3]-.02)enc++}));return [r.length,r.filter(p=>Math.min(p[2],p[3])*k<43.5).length]};
        const [t,ch]=medir();total+=t;chicas+=ch;c.querySelectorAll('svg [data-maq]').forEach(e=>ids.add(e.dataset.maq));
        for(let i=0;i<3;i++)pulsar(w,c.querySelector('[data-zoom="1"]'));alMaximo+=medir()[1];ok(c.querySelector('[data-zoom="1"]').disabled,ancho+' px, '+z+': se acerca hasta el tope');
        pulsar(w,c.querySelector('.plano-areas [data-area=""]'));
      }
      igual([...ids].sort(),cat.maquinas.filter(m=>!m.fuera).map(m=>m.id).sort(),ancho+' px: están las 101 ('+(101-sueltas)+' en el dibujo, '+sueltas+' sin lugar)');
      ok(!enc&&!alMaximo,ancho+' px: '+total+' zonas de toque, 0 encimadas; '+(total-chicas)+' miden 44 px de entrada y todas al acercar');
      w.dibujarPlano(c,{...op,area:'DIM'});const m=id=>[...c.querySelectorAll('[data-maq]')].find(x=>x.dataset.maq===id);
      ok(m('DIM:BM-1').getAttribute('aria-label')==='BM-1, Hecho <b>"1"'&&!c.querySelector('svg b')&&m('DIM:BM-2').querySelector('.plano-esquina')&&!m('DIM:BM-3').querySelector('.rara'),ancho+' px: el estado se lee, la falla lleva además una esquina y nada se cuela como código');
      pulsar(w,m('DIM:BM-1').querySelector('text'));pulsar(w,m('DIM:SELLADORA M4'));igual(tocadas,[['DIM:BM-1',''],['DIM:SELLADORA M4','Falta confirmar su número']],ancho+' px: tocar avisa cuál, con su duda');
      pulsar(w,c.querySelector('[data-duda]'));ok(tocadas.length===2&&/BM-6 está en el dibujo, pero no en la lista/.test(c.querySelector('.plano-aviso').textContent),ancho+' px: lo que no está en la lista se explica y no se abre');
      m('DIM:BM-2').focus();m('DIM:BM-2').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));igual(tocadas.at(-1)[0],'DIM:BM-2',ancho+' px: también con el teclado');
      w.dibujarPlano(c,op);ok(w.document.activeElement.dataset.maq==='DIM:BM-2'&&c.querySelector('.plano-areas [aria-pressed="true"]').dataset.area==='DIM','al refrescar no se pierde el área ni el foco');
      w.dibujarPlano(c,{...op,area:'IMP'});ok(m('IMP:IMP-1')&&m('CAM:BK-1'),ancho+' px: IMP abre el área donde están las imprentas');
      ok(/Dibujo sin escala; el acomodo entre áreas falta confirmarlo/.test(c.textContent),'dice que es sin escala');
    }
  });

  if(hayPlano)await caso('6. El plano en Informes',async()=>{
    const d=new Device(),a=await boot(d,{now:AHORA}),atras=async()=>{a.w.history.back();await a.sleep(40)},hoja=()=>a.$('planoHoja');
    a.ev('openPreventiveBoard()');await a.ev("Preventivos.marcarAMano('DIM:BM-1','2026-12-31')");
    for(const [q,f] of [['inicio',()=>{a.ev("root('menu')");a.click(/^Toda la plantaPlano/)}],['áreas del preventivo',()=>{a.ev("startWorkflow('preventive')");a.click(/^Plano/)}],['áreas del recorrido',()=>{a.ev("startWorkflow('daily')");a.click(/^Plano/)}]]){f();ok(a.scr()==='plano','se abre desde '+q)}
    ok(/Diciembre de 2026 · 1 de 101/.test(a.$('planoMes').textContent)&&/DIM 1\/20/.test(a.$('planoDibujo').textContent),'cuenta lo mismo que el tablero del mes: '+a.$('planoMes').textContent);
    a.ev('pmShiftMonth(-1)');a.ev("go('plano')");ok(/1 de 101/.test(a.$('planoMes').textContent),'aunque el tablero esté en otro mes');a.ev('pmShiftMonth(1)');
    a.click('DIM');ok(/, Hecho 31\/12$/.test(maq(a,'DIM:BM-1').getAttribute('aria-label'))&&/, Pendiente$/.test(maq(a,'DIM:BM-2').getAttribute('aria-label')),'cada máquina dice si su preventivo está hecho');
    pulsar(a.w,maq(a,'DIM:BM-2'));ok(!hoja().hidden&&/BM-2DIM/.test(hoja().textContent)&&/Preventivo de diciembrePendiente/.test(hoja().textContent)&&/Ninguno en esta tablet/.test(hoja().textContent),'la hoja trae nombre, área, mes y último folio');
    await atras();ok(a.scr()==='plano'&&hoja().hidden&&a.w.document.activeElement===maq(a,'DIM:BM-2'),'Atrás cierra la hoja y regresa a la máquina');
    pulsar(a.w,maq(a,'DIM:BM-2'));a.click('Preventivo',hoja());await a.sleep(60);ok(a.scr()==='form'&&a.ev('Runtime.code+Runtime.machine+Runtime.checkType')==='DIMBM-2preventive'&&a.$('fTitle').textContent==='DIM','Preventivo abre el formato con área y máquina puestas');
    a.set('pmObservations','desde el plano');await atras();ok(a.scr()==='plano'&&hoja().hidden&&maq(a,'DIM:BM-3'),'Atrás regresa al plano, en la misma área');
    igual(a.json('mtto_preventive_drafts').map(x=>x.maquinaId),['DIM:BM-2'],'lo escrito quedó guardado');
    pulsar(a.w,maq(a,'DIM:BM-2'));a.click('Preventivo',hoja());await a.sleep(60);ok(a.$('pmObservations').value==='desde el plano','y se retoma desde el plano');a.fill();a.toRelease();await a.release();a.click('Volver al menú');
    a.ev('openPlano()');pulsar(a.w,maq(a,'DIM:BM-2'));ok(hoja().textContent.includes(a.json('mtto_hist')[0].folio),'el folio nuevo sale en la hoja');
    a.click(/^Chequeo diario/,hoja());await a.sleep(20);ok(a.scr()==='form'&&a.ev('Runtime.checkType+Runtime.machine+Runtime.area+Runtime.batchMode')==='dailyBM-2DIMtrue','Chequeo diario abre la captura de esa máquina');
    a.fill();revisar(a);ok(a.scr()==='dailyBatch'&&a.json('mtto_daily_batch').length===1,'y entra al recorrido');await atras();await atras();
    a.ev('openPlano()');pulsar(a.w,maq(a,'DIM:BM-2'));a.click('Chequeo diario ✓',hoja());await a.sleep(20);await atras();ok(a.json('mtto_daily_batch').length===1,'si ya está en el recorrido, lleva su ✓; entrar y salir no la duplica');
    /* captura a medias de otra máquina */
    diario(a,'CAM','BK-3');a.set('obs','a medias');a.ev('openPlano()');a.click('Extrusión 1',a.$('planoDibujo'));pulsar(a.w,maq(a,'EXT1:EXT-20'));a.click('Chequeo diario',hoja());await a.sleep(20);ok(a.ev('Runtime.code+Runtime.area')==='E1Extrusión 1'&&a.$('obs').value==='','no mezcla lo de otra máquina');
    await atras();ok(a.scr()==='plano','Atrás regresa al plano');igual(JSON.parse(a.ev("JSON.stringify(dailyOpenDrafts().map(x=>x.s.machine+'='+x.s.fields.obs))")),['BK-3=a medias'],'y la que estaba a medias sigue en «Sin terminar»');
    /* recorrido: último folio */
    a.answers=[true,true];await a.ev('finishDailyBatch()');a.ev('openPlano()');a.click('DIM',a.$('planoDibujo'));pulsar(a.w,maq(a,'DIM:BM-2'));ok(/Último folioMTTO-2026-\w+-00002Diario/.test(hoja().textContent),'el folio del recorrido cuenta para cada una de sus máquinas');
    a.w.document.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await a.sleep(40);ok(hoja().hidden,'Escape cierra la hoja');
    pulsar(a.w,maq(a,'DIM:HORNO-5'));ok(/Por confirmarEl croquis trae 4 hornos/.test(hoja().textContent)&&/Sin lugar en el dibujo/.test(a.$('planoDibujo').textContent),'las que no están en el dibujo también se abren, con su duda');
    a.w.history.back();await a.sleep(40);a.ev('showHelp()');ok(/Toca un área/.test(a.$('helpText').textContent),'la ayuda explica el plano');
    ok(!a.errs.length&&!a.log.alerts.length,'sin errores '+a.errs.join());a.close();
  });

  console.log('\n'+n+' comprobaciones, '+mal+' fallas');process.exit(mal?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
