// Pruebas de la etapa 7: los pendientes y recordatorios de Statistics llegan a la tablet y suenan; lo que se hace en ella regresa.
// Uso: node pruebas/etapa7.test.cjs [partes]   (necesita jsdom y fake-indexeddb). partes: letras de los casos, p. ej. AB
// La nube es pruebas/nube-simulada.mjs, dentro del mismo proceso: nada de esto sale a internet. La computadora es `pc`, aquí abajo.
const fs=require('fs'),path=require('path');
const {boot,Device}=require('./arnes.cjs');
const AHORA='2027-01-05T10:40:00-06:00',URL_PRUEBA='http://localhost:54321',partes=process.argv[2]||'';
const BIEN='Funcionando correctamente en línea',NO='No funciona / requiere ajuste';
let crearNube,CLAVE,n=0,mal=0;const ok=(c,m)=>{n++;if(!c)mal++;console.log((c?'ok   ':'FALLA ')+m)};
const igual=(a,b,m)=>{const x=JSON.stringify(a),y=JSON.stringify(b);ok(x===y,m+(x===y?'':': '+String(x).slice(0,500)+' ≠ '+String(y).slice(0,500)))};
const caso=async(nombre,f)=>{if(partes&&!partes.includes(nombre[0]))return;console.log('\n'+nombre);try{await f()}catch(e){n++;mal++;console.log('FALLA '+nombre+': '+String(e&&e.stack||e).slice(0,700))}};
let hora=AHORA; // la de la nube, la buena
const abrir=(d,o={})=>boot(d,{now:hora,wait:60,...o});
const nueva=()=>{hora=AHORA;const nube=crearNube();nube.ahora=()=>Date.parse(hora);nube.cuenta('dim@ejemplo.mx','clave-inventada','Tablet DIM');nube.cuenta('cam@ejemplo.mx','clave-inventada','Tablet CAM');return nube};
const equipo=(nube,ls={})=>{const d=new Device();d.ls={mtto_tablet:'K7',mtto_schema_version:'2',...ls};d.nube=nube;return d};
const termino=a=>a.ev('Envios.intentar()');
const entrar=async(a,correo='dim@ejemplo.mx',areas)=>{
  a.ev("root('tools')");a.set('nubeDireccion',a.otraUrl||URL_PRUEBA);a.set('nubeClave',CLAVE);a.set('nubeCorreo',correo);a.set('nubeContrasena','clave-inventada');await a.ev('Envios.conectar()');await termino(a);
  if(areas){const todas=['CAM','IMP','DIM','BSL','EXT1','EXT2'];todas.filter(x=>!areas.includes(x)).forEach(x=>a.ev("Envios.area('"+x+"')"));await termino(a)}a.ev("root('menu')");
};
/* Volver a la app: pide la lista. */
const volver=async a=>{a.w.dispatchEvent(new a.w.Event('online'));await a.sleep(5);await termino(a)};
const llega=async(a,t)=>{if(t){hora=t;a.setNow(t)}await volver(a)};
const tareas=a=>a.json('mtto_kanban')||[],avisos=a=>a.json('mtto_reminders')||[],cola=a=>(a.json('mtto_nube_pendientes')||{}).cola||[];
const pend=nube=>[...nube.envios.values()].filter(e=>e.clase==='pendiente'),estado=a=>a.$('nubeEstado').textContent,corto=a=>a.$('nubeCorto').textContent;
const nativas=(a,que)=>a.log.native.filter(x=>x[0]===que).map(x=>x[1]),limpia=a=>{a.log.native.length=0;a.log.toasts.length=0};
const suenan=d=>Object.fromEntries(Object.values(d.alarmas).map(x=>[x.title,x.when.slice(0,16)]));
const tarjeta=(a,lista,texto)=>[...a.$(lista).querySelectorAll('[data-pendiente]')].find(x=>x.textContent.includes(texto));
const nuevaTarea=(a,o)=>{a.ev("root('kanban')");a.set('kanbanTitle',o.title);a.set('kanbanArea',o.area||'');a.set('kanbanDue',o.due||'');a.set('kanbanDetails',o.details||'');a.ev('addKanbanTask()')};
const nuevoAviso=(a,o)=>{a.ev("root('reminders')");a.$('reminderId').value='';a.set('reminderText',o.text);a.set('reminderMachine',o.machine||'');a.set('reminderDate',o.date);a.set('reminderTime',o.time);a.ev('addReminder()')};
const T=(id,o={})=>({id,title:'Tarea '+id,machine:'BM-1',machineLabel:'DIM · BM-1',due:'',owner:'',details:'',status:'todo',createdAt:'2027-01-04T15:00:00.000Z',...o});
const V=(id,o={})=>({id,title:'Aviso '+id,machine:'BM-1',machineLabel:'DIM · BM-1',date:'2027-01-06',time:'09:30',owner:'',details:'',done:false,createdAt:'2027-01-04T15:00:00.000Z',...o});
/* Una computadora con Statistics, en lo que aquí importa: recoge el buzón en orden y sube las filas. */
const pc=nube=>({
  avance:0,
  recoge(){
    pend(nube).filter(e=>e.orden>this.avance).forEach(e=>{
      this.avance=e.orden;const r=e.registro,f=nube.filas.get(r.nube),hecho=r.tipo==='tarea'?'status':'done';
      if(f&&f.deleted)return;
      if(!f){if(r.nuevo&&!r.baja&&r.cambios.title)nube.poner(r.tipo,{id:r.id,...r.cambios,envio:e.orden},{id:r.nube});return}
      if(r.baja){nube.quitar(r.nube);return}
      const c={...r.cambios};if(Date.parse(f.record.estadoEn||0)>Date.parse(e.recibido_en))delete c[hecho];nube.poner(r.tipo,{...f.record,...c,envio:e.orden},{id:r.nube});
    });
  },
  cambia(nubeId,x){const f=nube.filas.get(nubeId),t=new Date(nube.ahora()).toISOString();nube.poner(f.collection==='kanban'?'tarea':'recordatorio',{...f.record,...x,...('status' in x||'done' in x?{estadoEn:t}:{editadoEn:t})},{id:nubeId})},
  de(id){return [...nube.filas.values()].map(f=>f.record).find(r=>r&&r.id===id)}
});
const archivo=(b,name)=>({name,size:b.length,slice:(i,j)=>({arrayBuffer:async()=>new Uint8Array(b.subarray(i,j)).buffer})});
const respaldo=async a=>{a.ev("root('tools')");await a.ev('respaldar()');return a.dev.descargas.at(-1).b};
const restaurar=async(d,b)=>{let c=await abrir(d);c.ev("root('tools')");await c.ev('elegirRespaldo')({files:[archivo(b,'r.json')],value:''});c.click('Restaurar este respaldo');for(let i=0;i<300&&!c.recargas;i++)await c.sleep(5);c.close();c=await abrir(d,{wait:150});await c.sleep(40);return c};

(async()=>{
  ({crearNube,CLAVE}=await import('./nube-simulada.mjs'));

  await caso('A. Ida y vuelta completa',async()=>{
    const nube=nueva(),d=equipo(nube),a=await abrir(d),p=pc(nube);
    const de=[
      nube.poner('tarea',T('t1',{title:'Cambiar banda',due:'2027-01-08',owner:'Técnico 1',details:'Línea 1\nLínea 2',status:'doing'})),
      nube.poner('recordatorio',V('r1',{title:'Engrasar',owner:'Técnico 2',details:'Con grasa azul',tarea:'t1'})),
      nube.poner('tarea',T('t2',{title:'Pintar piso',machine:'',machineLabel:'General'})),
      nube.poner('tarea',T('t3',{title:'Ajustar',machine:'FLEJADORA BSL',machineLabel:'BSL · FLEJADORA BSL'})),
      nube.poner('tarea',T('t4',{title:'Rodillo',machine:'IMP-2',machineLabel:'CAM · IMP-2'})),
      nube.poner('tarea',T('t5',{title:'De una que solo está allá',machine:'NUEVA-9',machineLabel:'Cam · NUEVA-9',createdAt:'2027-01-01T15:00:00.000Z'}))];
    await entrar(a);
    igual(tareas(a).map(t=>[t.title,t.area,t.maquinaId,t.due,t.owner,t.details,t.status]),[['De una que solo está allá','CAM · NUEVA-9','','','','','todo'],['Cambiar banda','DIM · BM-1','DIM:BM-1','2027-01-08','Técnico 1','Línea 1\nLínea 2','doing'],['Pintar piso','','','','','','todo'],['Ajustar','BSL · FLEJADORA','BSL:FLEJADORA','','','','todo'],['Rodillo','IMP · IMP-2','IMP:IMP-2','','','','todo']],'las tareas de Statistics quedan en el Kanban con sus datos, en el orden en que se crearon');
    igual(avisos(a).map(r=>[r.text,r.machine,r.maquinaId,r.date,r.time,r.due,r.status,r.owner,r.details,r.taskId]),[['Engrasar','DIM · BM-1','DIM:BM-1','2027-01-06','09:30','2027-01-06T15:30:00.000Z','pending','Técnico 2','Con grasa azul','t1']],'y el recordatorio, con su tarea');
    ok(tareas(a).concat(avisos(a)).every(x=>de.includes(x.nube)),'cada uno sabe cuál es en la nube');
    a.ev("root('kanban')");const c=tarjeta(a,'kanbanDoing','Cambiar banda');ok(/De Statistics · Responsable: Técnico 1/.test(c.textContent)&&/Se elimina en Statistics/.test(c.textContent)&&![...c.querySelectorAll('button')].some(b=>b.textContent==='Eliminar'),'la tarjeta dice de dónde viene y quién es el responsable, y no deja eliminar');
    a.ev("root('reminders')");const v=tarjeta(a,'reminderList','Engrasar');ok(/De Statistics · Responsable: Técnico 2/.test(v.textContent)&&/Con grasa azul/.test(v.textContent)&&[...v.querySelectorAll('button')].map(b=>b.textContent).join()==='Completar','el recordatorio también: solo se puede completar');
    ok(!pend(nube).length,'recibir no manda nada de regreso');
    /* de aquí para allá */
    const t1=tareas(a).find(t=>t.title==='Cambiar banda').id;a.ev(`moveKanbanTask('${t1}','done')`);await termino(a);
    igual(pend(nube).map(e=>[e.registro.tipo,e.registro.id,e.registro.nube,e.registro.nuevo,e.registro.baja,e.registro.cambios]),[['tarea','t1',de[0],false,false,{status:'done'}],['recordatorio','r1',de[1],false,false,{done:true}]],'terminar la tarea manda solo eso, y su aviso queda atendido');
    const e=pend(nube)[0];igual([e.llave,e.fecha,e.registro.v],['pendiente|tarea|t1|'+e.registro.modificado,'2027-01-05',1],'con su llave, su fecha y su versión');
    nuevaTarea(a,{title:'Pedir tornillos',area:'dim · bm-2',due:'2027-01-09',details:'M8\nM10'});await termino(a);nuevoAviso(a,{text:'Revisar fuga',machine:'Taller de afuera',date:'2027-01-07',time:'14:05'});await termino(a);
    const [x,y]=pend(nube).slice(-2).map(e=>e.registro);
    igual([x.nuevo,x.nube===a.ev(`ReglaPendientes.nubeDe('tarea','${x.id}')`),x.cambios],[true,true,{title:'Pedir tornillos',machine:'BM-2',machineLabel:'DIM · BM-2',due:'2027-01-09',owner:'',details:'M8\nM10',status:'todo',createdAt:x.cambios.createdAt}],'una tarea nueva viaja completa, con los nombres de Statistics');
    igual([y.nuevo,{...y.cambios,createdAt:0}],[true,{title:'Revisar fuga',machine:'',machineLabel:'Taller de afuera',date:'2027-01-07',time:'14:05',owner:'',details:'',done:false,tarea:'',createdAt:0}],'un recordatorio nuevo también; lo que no está en la lista de máquinas va como se escribió');
    ok(Math.abs(Date.parse(x.cambios.createdAt)-Date.parse(AHORA))<6e4,'y cuándo se creó');
    const antes=JSON.stringify([tareas(a),avisos(a)].map(l=>l.map(({enNube,modificado,...q})=>q)));p.recoge();await volver(a);
    igual(JSON.stringify([tareas(a),avisos(a)].map(l=>l.map(({enNube,modificado,...q})=>({...q,area:q.area==='DIM · BM-2'?'dim · bm-2':q.area})))),antes.replace(/"area":"DIM · BM-2"/g,'"area":"dim · bm-2"'),'cuando Statistics lo recoge y regresa, no cambia ni se repite nada');
    igual([p.de('t1').status,p.de(x.id).title,p.de(y.id).machineLabel],['done','Pedir tornillos','Taller de afuera'],'y allá están los mismos datos');
    const k=pend(nube).length;await volver(a);await volver(a);ok(pend(nube).length===k&&!cola(a).length,'después ya no hay nada que mandar');
    ok(a.ev("ReglaPendientes.idFijo('maquina:DIM:BM-1')")===require('crypto').createHash('sha1').update(Buffer.concat([Buffer.from('6c734e72263e4ad2b19290c44a5304d8','hex'),Buffer.from('maquina:DIM:BM-1')])).digest('hex').slice(0,32).replace(/^(.{12})./,'$15').replace(/^(.{16})(.)/,(_,i,c)=>i+((parseInt(c,16)&3)|8).toString(16)).replace(/^(.{8})(.{4})(.{4})(.{4})/,'$1-$2-$3-$4-'),'el identificador fijo es un uuid v5 de verdad');
    ok(!a.errs.length&&!a.log.alerts.length,'sin errores ni alertas '+a.errs.join());a.close();
  });

  await caso('B. Suena: qué se programa, se mueve y se quita',async()=>{
    const nube=nueva(),d=equipo(nube),a=await abrir(d);await entrar(a,'dim@ejemplo.mx',['DIM','BSL']);limpia(a);
    const r1=nube.poner('recordatorio',V('r1')),r2=nube.poner('recordatorio',V('r2',{time:'',machine:'',machineLabel:'General'})),t1=nube.poner('tarea',T('t1',{due:'2027-01-07',machine:'B-02',machineLabel:'BSL · B-02'}));
    nube.poner('recordatorio',V('r3',{machine:'BK-1',machineLabel:'CAM · BK-1'}));nube.poner('tarea',T('t2'));nube.poner('tarea',T('t3',{due:'2027-01-07',status:'done'}));nube.poner('recordatorio',V('r4',{done:true}));nube.poner('recordatorio',V('r5',{machine:'IMP-1',machineLabel:'CAM · IMP-1'}));nube.poner('recordatorio',V('r6',{machine:'NUEVA-9',machineLabel:'Extrusión 1 · NUEVA-9'}));
    await volver(a);
    const bien={'Aviso r1':'2027-01-06T09:30','Aviso r2':'2027-01-06T08:00','Vence hoy · Tarea t1':'2027-01-07T08:00'};
    igual(Object.entries(suenan(d)).sort(),Object.entries(bien).sort(),'suena a su hora; sin hora, a las 8:00; una tarea, el día de su fecha límite a las 8:00. Lo de otra área, lo terminado y lo que no tiene fecha, no');
    ok(avisos(a).length===6&&/De otra área: no suena aquí/.test((a.ev("root('reminders')"),tarjeta(a,'reminderList','Aviso r3').textContent)),'lo de otra área se ve, y lo dice');
    igual(a.log.toasts.filter(t=>/Lleg/.test(t)),['Llegaron 7 pendientes de Statistics.'],'avisa una vez cuántos llegaron, sin contar los terminados');
    limpia(a);for(let i=0;i<3;i++)await volver(a);igual([a.log.native,a.log.toasts],[[],[]],'cada vuelta siguiente no vuelve a programar ni a avisar');
    /* Android: lo que recibe y lo que guarda para el reinicio */
    const q=d.alarmas.r1;igual([q.id,q.title,q.machine,q.when,q.status],['r1','Aviso r1','DIM · BM-1','2027-01-06T09:30:00','pending'],'Android recibe lo que BootReceiver necesita para volver a ponerla');
    const kt=fs.readFileSync(path.join(__dirname,'..','app/src/main/java/mx/chiaplast/mantenimiento/ReminderScheduler.kt'),'utf8');ok(/putString\(id, item\.toString\(\)\)/.test(kt)&&/getString\("when"\)/.test(kt)&&/NotificationManager::class\.java\)\.cancel\(id\.hashCode\(\)\)/.test(kt),'y al reiniciar las pone todas desde ahí; al quitar una, quita también su notificación');
    /* mover, atender, quitar */
    const p=pc(nube);p.cambia(r1,{time:'11:15'});await volver(a);igual([suenan(d)['Aviso r1'],nativas(a,'poner'),nativas(a,'quitar')],['2027-01-06T11:15',['r1'],[]],'si cambia de hora allá, se mueve aquí, y nada más');
    limpia(a);p.cambia(r1,{done:true});p.cambia(t1,{due:''});nube.quitar(r2);await volver(a);igual([suenan(d),nativas(a,'quitar').sort(),nativas(a,'poner')],[{},['r1','r2','tarea:t1'],[]],'atendido, sin fecha o eliminado allá: se quita la alarma');
    p.cambia(t1,{due:'2027-01-07'});p.cambia(r1,{done:false});await volver(a);igual(suenan(d),{'Aviso r1':'2027-01-06T11:15','Vence hoy · Tarea t1':'2027-01-07T08:00'},'y si se regresa a pendiente, vuelve a sonar');
    /* atender aquí */
    limpia(a);a.ev("toggleReminderStatus('r1')");a.ev("moveKanbanTask('t1','done')");await termino(a);igual([suenan(d),pend(nube).map(e=>e.registro.cambios)],[{},[{done:true},{status:'done'}]],'atender aquí la apaga y lo manda');a.ev("toggleReminderStatus('r1')");await termino(a);ok(suenan(d)['Aviso r1']==='2027-01-06T11:15','reabrirlo la vuelve a poner');
    /* áreas */
    a.ev("root('tools')");ok(/Áreas de esta tablet/.test(a.$('nubeOpciones').textContent)&&/Envía lo de estas áreas y suena lo de estas áreas y lo de toda la planta\./.test(a.$('nubeOpciones').textContent),'la tarjeta Nube dice para qué son las áreas');
    a.ev("Envios.area('CAM')");await termino(a);ok(suenan(d)['Aviso r3']==='2027-01-06T09:30'&&!suenan(d)['Aviso r5'],'al agregar un área, suena lo suyo');a.ev("Envios.area('CAM')");await termino(a);ok(!suenan(d)['Aviso r3'],'y al quitarla, deja de sonar');
    igual([...nube.tablets.values()][0].areas,['DIM','BSL'],'Statistics sabe de qué áreas es esta tablet');a.close();
  });

  await caso('C. Vencidos, permiso, límite de Android, cierre forzado y notificación',async()=>{
    const nube=nueva(),d=equipo(nube);let a=await abrir(d);await entrar(a);limpia(a);
    nube.poner('recordatorio',V('v1',{date:'2027-01-05',time:'09:00'}));nube.poner('tarea',T('v2',{due:'2027-01-04'}));nube.poner('recordatorio',V('r1'));await volver(a);
    igual([Object.keys(d.alarmas),a.log.toasts],[['r1'],['Llegaron 3 pendientes de Statistics. 2 ya vencieron.']],'el que llega con su hora pasada no suena tarde: se dice una vez');
    a.ev("root('reminders')");ok(/Vencido/.test(tarjeta(a,'reminderList','Aviso v1').textContent)&&!/Vencido/.test(tarjeta(a,'reminderList','Aviso r1').textContent),'y queda «Vencido» en Recordatorios');a.ev("root('kanban')");ok(/Vencido/.test(tarjeta(a,'kanbanTodo','Tarea v2').textContent),'y en Kanban');
    limpia(a);await volver(a);ok(!a.log.toasts.length,'no lo repite');
    /* ya sonó y sigue pendiente: su notificación se queda; al atenderlo en otra parte se quita */
    await llega(a,'2027-01-06T09:45:00-06:00');ok(!nativas(a,'quitar').length,'después de sonar, la notificación no se quita sola');pc(nube).cambia([...nube.filas.keys()][2],{done:true});await volver(a);igual(nativas(a,'quitar'),['r1'],'al atenderlo en Statistics, sí');
    /* con la app escondida no avisa hasta que vuelva */
    Object.defineProperty(a.w.document,'hidden',{value:true,configurable:true});nube.poner('tarea',T('e1'));limpia(a);await volver(a);ok(tareas(a).some(t=>t.id==='e1')&&!a.log.toasts.length,'con la app escondida no avisa');Object.defineProperty(a.w.document,'hidden',{value:false,configurable:true});a.w.document.dispatchEvent(new a.w.Event('visibilitychange'));await a.sleep(5);await termino(a);igual(a.log.toasts,['Llegó 1 pendiente de Statistics.'],'al volver, sí');
    /* cada 5 minutos a la vista */
    const pedidas=()=>nube.peticiones.filter(x=>/tablet_pendientes/.test(x.ruta)).length;const t0=Date.parse('2027-01-06T10:00:00-06:00');a.fijar(t0);await volver(a);let k=pedidas();for(let i=1;i<=15;i++){a.fijar(t0+i*6e4);a.ev('Envios.latido()');await termino(a)}ok(pedidas()-k===3,'a la vista, pide la lista cada 5 minutos: '+(pedidas()-k)+' en 15');
    Object.defineProperty(a.w.document,'hidden',{value:true,configurable:true});k=pedidas();for(let i=16;i<=30;i++){a.fijar(t0+i*6e4);a.ev('Envios.latido()');await termino(a)}ok(pedidas()===k,'escondida, no');a.close();
    /* Android olvida las alarmas al forzar el cierre */
    hora='2027-01-06T10:40:00-06:00';nube.poner('recordatorio',V('f1',{date:'2027-01-09'}));a=await abrir(d);await termino(a);a.close();d.alarmas={};a=await abrir(d);ok(!!d.alarmas.f1,'si Android olvidó las alarmas, al abrir se ponen otra vez, sin esperar a la nube');
    /* sin permiso */
    d.sinAlarmas=true;limpia(a);nube.poner('recordatorio',V('p1',{date:'2027-01-09'}));await volver(a);nube.poner('recordatorio',V('p2',{date:'2027-01-09'}));await volver(a);
    igual([nativas(a,'permiso'),a.log.toasts.filter(t=>/no van a sonar/.test(t)).length,!!d.alarmas.p1],[[false],1,false],'sin permiso de alarmas lo dice una vez y no saca a la persona a Ajustes');
    a.ev("go('reminders')");igual(nativas(a,'permiso'),[false,true],'al entrar a Recordatorios sí abre Ajustes');d.sinAlarmas=false;a.ev('syncNativeReminders()');ok(!!d.alarmas.p1&&!!d.alarmas.p2,'y al concederlo quedan puestas');
    a.close();d.alarmas={};d.sinAlarmas=true;a=await abrir(d);await termino(a);d.sinAlarmas=false;nuevoAviso(a,{text:'Otro',date:'2027-01-09',time:'10:00'});ok(!!d.alarmas.p1&&Object.keys(d.alarmas).length>=4,'si lo quitaron y lo vuelven a dar, al programar uno regresan todas');
    /* notificación: con la app abierta y con la app cerrada */
    nube.poner('tarea',T('n1',{title:'Cambiar filtro',due:'2027-01-08'}));await volver(a);a.ev("root('menu')");a.ev("openReminderFromNotification('p1')");ok(a.scr()==='reminders'&&/Aviso p1/.test(a.log.toasts.at(-1)),'tocar la notificación abre ese recordatorio');
    a.ev("root('menu')");a.ev("openReminderFromNotification('tarea:n1')");ok(a.scr()==='kanban'&&/Cambiar filtro/.test(a.log.toasts.at(-1)),'o esa tarea');a.close();
    a=await abrir(d,{wait:0,noLogin:true});ok(a.scr()==='splash','(la app todavía abriendo)');a.ev("openReminderFromNotification('tarea:n1')");for(let i=0;i<100&&a.scr()!=='kanban';i++)await a.sleep(10);await a.sleep(60);ok(a.scr()==='kanban','con la app cerrada, también');a.close();
  });

  await caso('D. Dos tablets',async()=>{
    const nube=nueva(),da=equipo(nube),db=equipo(nube,{mtto_tablet:'P2'}),p=pc(nube),a=await abrir(da),b=await abrir(db);const r=nube.poner('recordatorio',V('r1',{machine:'',machineLabel:'General'}));await entrar(a);await entrar(b,'cam@ejemplo.mx');
    ok(da.alarmas.r1&&db.alarmas.r1,'uno de toda la planta suena en las dos');a.ev("toggleReminderStatus('r1')");await termino(a);await volver(b);ok(!da.alarmas.r1&&!db.alarmas.r1&&avisos(b)[0].status==='done','atenderlo en una lo apaga en la otra, sin que haya una computadora prendida');
    p.recoge();await volver(a);await volver(b);ok(p.de('r1').done===true&&avisos(a)[0].status==='done'&&avisos(b)[0].status==='done'&&pend(nube).length===1,'y Statistics lo recoge igual, sin repetirse');
    /* uno que nace en A */
    limpia(b);nuevoAviso(a,{text:'Purgar aire',machine:'DIM · BM-3',date:'2027-01-07',time:'07:00'});await termino(a);await volver(b);const id=avisos(a).at(-1).id,enB=()=>avisos(b).find(x=>x.id===id);
    ok(enB()&&db.alarmas[id]&&/De otra tablet/.test((b.ev("root('reminders')"),tarjeta(b,'reminderList','Purgar aire').textContent))&&!b.log.toasts.some(t=>/Statistics/.test(t)),'uno puesto en una tablet llega y suena en la otra, y no dice que es de Statistics');
    b.ev(`editReminder('${id}')`);b.set('reminderTime','07:30');b.ev('addReminder()');await termino(b);await volver(a);ok(avisos(a).at(-1).time==='07:30'&&da.alarmas[id].when==='2027-01-07T07:30:00','se puede cambiar en la otra y se mueve en las dos');igual(pend(nube).at(-1).registro.cambios,{time:'07:30'},'mandando solo la hora');
    b.ev(`deleteReminder('${id}')`);await termino(b);await volver(a);ok(!avisos(a).some(x=>x.id===id)&&!da.alarmas[id]&&!db.alarmas[id],'eliminarlo en una lo quita de la otra');p.recoge();await volver(a);await volver(b);ok(!avisos(a).some(x=>x.id===id)&&!avisos(b).some(x=>x.id===id)&&nube.filas.get(pend(nube).at(-1).registro.nube).deleted,'y no revive cuando Statistics recoge');
    /* No liberada en A, liberada en B */
    const libera=async(x,st)=>{await x.prev('DIM','BM-1');x.fill();x.toRelease();x.fmt('pdf');await x.release(st);x.click('Volver al menú');await termino(x)};
    await libera(a,NO);await volver(b);const no=x=>tareas(x).find(t=>/^No liberada/.test(t.title));ok(no(a)&&no(b)&&no(b).status==='todo','«No liberada» llega a la otra tablet');
    hora='2027-01-05T12:00:00-06:00';a.setNow(hora);b.setNow(hora);await libera(b,BIEN);await volver(a);ok(no(b).status==='done'&&no(a).status==='done'&&/Liberada el 05\/01\/2027/.test(no(a).details),'al liberar la máquina en la otra, se termina en las dos');p.recoge();ok(p.de(no(a).id).status==='done','y en Statistics');a.close();b.close();
  });

  await caso('E. Cambio en los dos lados',async()=>{
    const nube=nueva(),d=equipo(nube),a=await abrir(d),p=pc(nube),t=nube.poner('tarea',T('t1')),q=nube.poner('tarea',T('t2'));await entrar(a);
    /* La tablet sin red termina; la computadora cambia otra cosa */
    nube.cortada=true;a.ev("moveKanbanTask('t1','done')");await termino(a);hora='2027-01-05T11:00:00-06:00';p.cambia(t,{title:'Título nuevo',due:'2027-01-08'});nube.cortada=false;nube.fallos.push({en:/enviar/,estado:500});
    await volver(a);ok(cola(a).length===1&&tareas(a).find(x=>x.id==='t1').status==='done','mientras no se confirma, lo de la tablet va encima');hora='2027-01-05T11:05:00-06:00';await volver(a);await volver(a);p.recoge();await volver(a);
    const x=tareas(a).find(x=>x.id==='t1');igual([x.title,x.due,x.status,p.de('t1').status,p.de('t1').title],['Título nuevo','2027-01-08','done','done','Título nuevo'],'se juntan: el estado de la tablet y el texto de la computadora');
    /* Después de llegar el envío, la computadora la regresa */
    a.ev("moveKanbanTask('t2','done')");await termino(a);hora='2027-01-05T11:20:00-06:00';p.cambia(q,{status:'doing'});p.recoge();await volver(a);ok(p.de('t2').status==='doing'&&tareas(a).find(x=>x.id==='t2').status==='doing','gana el cambio más nuevo: el de la computadora');
    /* La regla, con la misma tabla de casos que prueba a Statistics (tests/datos/envios-casos.json) */
    const R=(act,env,b)=>JSON.parse(a.ev(`JSON.stringify((()=>{const e=ReglaPendientes.leerEnvio(${JSON.stringify(env)});return e&&ReglaPendientes.aplicar(${JSON.stringify(act)},e,${!!b})})())`)||'null');
    const env=(orden,c,o={})=>({orden,recibido_en:'2027-01-05T12:00:00.000Z',registro:{v:1,tipo:'tarea',id:'z',nube:'n',modificado:'x',nuevo:false,baja:false,cambios:c,...o}}),z={id:'z',title:'Z',status:'todo',due:''},fija=a.ev("ReglaPendientes.nubeDe('tarea','z')");
    for(const c of JSON.parse(fs.readFileSync(path.join(__dirname,'datos/envios-casos.json'),'utf8')).casos){
      const sale=JSON.parse(a.ev(`JSON.stringify(ReglaPendientes.aplicar(${JSON.stringify(c.antes)},${JSON.stringify({nuevo:false,baja:false,...c.envio})},${!!c.borrado}))`)),orden=o=>o&&Object.entries(o).sort();igual(orden(sale),orden(c.queda),'regla: '+c.que)}
    igual(R(null,env(5,{title:'N',status:'rara',due:'2027-02-31'},{nuevo:true})),{id:'z',machine:'',machineLabel:'General',due:'',owner:'',details:'',status:'todo',title:'N',envio:5},'si es nuevo nace, y lo que no se entiende no entra');
    igual([R(z,env(5,{},{baja:true,nube:fija})),R(z,env(5,{},{baja:true})).id,a.ev(`ReglaPendientes.leerEnvio(${JSON.stringify(env(5,{},{v:2}))})`)],[null,'z',null],'una baja solo quita lo que nació en una tablet');a.close();
  });

  await caso('F. Sin red y cortes',async()=>{
    const nube=nueva(),d=equipo(nube);nube.poner('tarea',T('t1'));let a=await abrir(d);await entrar(a);nube.cortada=true;
    a.ev("moveKanbanTask('t1','doing')");nuevaTarea(a,{title:'Sin red',area:'DIM · BM-2'});a.ev("moveKanbanTask(loadKanban().at(-1).id,'done')");await termino(a);ok(corto(a)==='3 por enviar'&&!a.log.alerts.length,'sin red se guarda y se cuenta: '+corto(a));
    a.close();a=await abrir(d);await termino(a);ok(corto(a)==='3 por enviar'&&tareas(a).length===2,'cerrada y vuelta a abrir, sigue igual');nube.cortada=false;await volver(a);
    igual([pend(nube).map(e=>[e.registro.id==='t1'?'t1':'nueva',e.registro.cambios.status]),estado(a).slice(0,12)],[[['t1','doing'],['nueva','todo'],['nueva','done']],'Todo enviado'],'vuelve la red y llegan en orden');
    nube.peticiones.length=0;nube.perder=9;a.ev("moveKanbanTask('t1','done')");await termino(a);nube.perder=0;ok(pend(nube).length===4&&cola(a).length===1,'si se pierde la respuesta, sigue por enviar');await volver(a);ok(pend(nube).length===4&&!cola(a).length&&nube.peticiones.filter(x=>/enviar/.test(x.ruta)).length>=2,'y al repetirlo no se duplica');a.close();
    /* la app muere en cada escritura, al cambiar y al confirmar */
    const malas=[];let pasos=0;
    for(let k=1;k<=25;k++){
      const m=nueva(),e=equipo(m);m.poner('tarea',T('t1'));let b=await abrir(e,{wait:20});await entrar(b);e.paso=0;e.golpe=k;try{b.ev("moveKanbanTask('t1','done')")}catch(x){}await b.sleep(25);const murio=e.muerto;b.close();e.golpe=0;if(!murio)break;pasos=k;
      b=await abrir(e,{wait:20});await termino(b);const s=tareas(b)[0].status,l=pend(m).map(x=>x.registro.cambios.status);if(!(s==='done'&&l.length===1)&&!(s==='todo'&&!l.length))malas.push([k,s,l]);b.close();
    }
    ok(pasos>=3,'mover una tarea son '+pasos+' escrituras');igual(malas,[],'cortado en cada una: o queda y llega una vez, o no pasó');
    /* lleno */
    const m=nueva(),e=equipo(m);m.poner('tarea',T('t1'));const b=await abrir(e);await entrar(b);b.ev("(()=>{const g=Storage.prototype.setItem;window.__g=g;Storage.prototype.setItem=function(k,v){if(k==='mtto_kanban')throw new Error('QuotaExceededError');return g.call(this,k,v)}})()");b.ev("moveKanbanTask('t1','done')");m.poner('tarea',T('t9'));await volver(b);
    ok(tareas(b).length===1&&tareas(b)[0].status==='todo'&&!cola(b).length&&!pend(m).length,'si no cabe, no queda a medias ni se manda');b.ev('Storage.prototype.setItem=__g');await volver(b);ok(tareas(b).length===2,'y cuando cabe, llega');b.close();
  });

  await caso('G. Eliminado en la computadora, y respuestas raras',async()=>{
    const nube=nueva(),d=equipo(nube),p=pc(nube);let a=await abrir(d);a.ev("root('kanban')");nuevaTarea(a,{title:'Solo de aquí'});const ids=['t1','t2','t3'].map(i=>nube.poner('tarea',T(i,{due:'2027-01-08'})));await entrar(a);
    const hay=()=>tareas(a).map(t=>t.title).sort();igual(hay(),['Solo de aquí','Tarea t1','Tarea t2','Tarea t3'],'lo de la tablet se queda junto a lo que llega');
    nube.quitar(ids[0]);await volver(a);ok(!hay().includes('Tarea t1')&&!d.alarmas['tarea:t1'],'eliminada allá, se quita aquí y no suena');nube.cortada=true;a.ev("moveKanbanTask('t2','done')");await termino(a);nube.cortada=false;nube.quitar(ids[1]);nube.fallos.push({en:/enviar/,estado:500});await volver(a);
    const antes=hay();await a.ev("Nube.pendientes(null).then(f=>Pendientes.recibir(f))");ok(antes.includes('Tarea t2')&&hay().includes('Tarea t2'),'con un cambio sin enviar, todavía no se quita');await volver(a);await volver(a);p.recoge();await volver(a);ok(!hay().includes('Tarea t2'),'al confirmarse, sí, y no revive');
    nube.filas.delete(ids[2]);nube.poner('tarea',T('t4',{due:'2027-01-08'}));await volver(a);igual(hay(),['Solo de aquí','Tarea t4'],'la que dejó de venir también se quita');
    /* raras */
    const foto=JSON.stringify([tareas(a),avisos(a),d.alarmas]),H='2027-01-05T16:40:00.000Z',filas=new Map(nube.filas);
    for(const [cuerpo,m] of [[{},'vacía'],[{hora:H,pendientes:null,borrados:[],envios:[]},'sin lista'],[{hora:H,pendientes:[],borrados:[]},'incompleta'],[{pendientes:[],borrados:[],envios:[]},'sin hora'],[{hora:H,pendientes:[],borrados:[],envios:[]},'con la lista vacía y sin decir qué se eliminó'],[{hora:H,pendientes:[{nube:[...filas.keys()].at(-1),tipo:'tarea',registro:null}],borrados:[],envios:[null,{orden:1},{orden:2,registro:{v:1,tipo:'__proto__',id:'x',cambios:{}}}]},'con renglones rotos']]){
      nube.fallos.push({en:/tablet_pendientes/,estado:200,cuerpo});await volver(a);ok(JSON.stringify([tareas(a),avisos(a),d.alarmas])===foto,'una respuesta '+m+' no toca nada')}
    nube.fallos.push({en:/tablet_pendientes/,estado:500});await volver(a);ok(JSON.stringify([tareas(a),avisos(a),d.alarmas])===foto&&/No se pudieron traer los pendientes/.test(a.$('nubeNotas').textContent)&&!a.log.alerts.length,'una falla de la nube tampoco, y la tarjeta lo dice');
    a.ev("root('menu')");await a.prev('DIM','BM-4');a.fill();a.toRelease();a.fmt('pdf');nube.fallos.push({en:/tablet_pendientes/,estado:500});await a.release(BIEN);await termino(a);ok([...nube.envios.values()].some(e=>e.clase==='preventivo'),'y los preventivos se envían igual');await volver(a);ok(!/No se pudieron traer/.test(a.$('nubeNotas').textContent),'cuando vuelve, deja de decirlo');
    /* nacida aquí, eliminada allá */
    nuevaTarea(a,{title:'De aquí y enviada'});await termino(a);p.recoge();await volver(a);const suya=tareas(a).at(-1);nube.quitar(suya.nube);await volver(a);ok(!hay().includes('De aquí y enviada'),'una que nació aquí y se eliminó allá, también se quita');a.close();
  });

  await caso('H. Una nube que se quedó en la etapa 6',async()=>{
    const nube=nueva(),d=equipo(nube),a=await abrir(d);nube.sinPendientes=true;await entrar(a);nuevaTarea(a,{title:'Como siempre',area:'DIM · BM-1',due:'2027-01-08'});await termino(a);
    await a.prev('DIM','BM-2');a.fill();a.toRelease();a.fmt('pdf');await a.release(BIEN);a.click('Volver al menú');await termino(a);
    ok(/^Todo enviado/.test(estado(a))&&!a.$('nubeNotas').textContent&&a.$('nubeAntes').hidden&&nube.envios.size===1&&!pend(nube).length&&!a.log.alerts.length,'no dice nada raro: los preventivos se envían y los pendientes se quedan en la tablet');ok(!Object.keys(d.alarmas).length,'y las tareas de aquí siguen sin sonar, como antes');
    nube.sinPendientes=false;nube.poner('tarea',T('t1'));await volver(a);ok(tareas(a).length===2&&a.$('nubeAntesTexto').textContent==='1 de antes, sin enviar','cuando se prepara, llegan solos y lo de antes se ofrece');
    /* recién enviada y sin que llegue la lista */
    nube.fallos.push({en:/tablet_pendientes/,estado:500});nuevaTarea(a,{title:'Recién enviada'});await termino(a);ok(a.$('nubeAntesTexto').textContent==='1 de antes, sin enviar','lo que se acaba de enviar no cuenta como de antes');nube.fallos.push({en:/tablet_pendientes/,estado:500});a.ev('deleteKanbanTask(loadKanban().at(-1).id)');await termino(a);ok(pend(nube).at(-1).registro.baja===true,'y al eliminarla se manda la baja');
    nube.apagados=true;a.ev("moveKanbanTask('t1','done')");await termino(a);await volver(a);ok(pend(nube).length===3&&/^Todo enviado/.test(estado(a))&&!a.$('nubeNotas').textContent&&tareas(a).length===2,'si la apagan, lo que llegó se queda y no se dice nada raro');
    const e=equipo(nube,{mtto_tablet:'P2'}),b=await abrir(e);await entrar(b,'cam@ejemplo.mx');nuevaTarea(b,{title:'Con la lista apagada'});await termino(b);ok(/^Todo enviado/.test(estado(b))&&pend(nube).length===3,'una tablet que se conecta con la lista apagada, tampoco');b.close();
    /* todavía no se sabe si esta nube recibe */
    const m=nueva(),f=equipo(m),c=await abrir(f);m.fallos.push({en:/tablet_pendientes/,estado:500},{en:/tablet_pendientes/,estado:500},{en:/tablet_pendientes/,estado:500});await entrar(c);nuevaTarea(c,{title:'A ver'});await termino(c);ok(!pend(m).length&&corto(c)==='1 por enviar','mientras no se sabe si la nube los recibe, quedan por enviar');m.fallos.length=0;await volver(c);ok(pend(m).length===1,'y al saberlo, se envían');c.close();
    /* se conecta a otra nube */
    a.close();const o=await abrir(d),dos=nueva();d.nube=dos;o.ev('Envios.desconectar()');o.ev("moveKanbanTask('t1','todo')");o.otraUrl='http://localhost:54322';await entrar(o);igual([tareas(o).map(x=>x.title),o.$('nubeAntesTexto').textContent,pend(dos).length,cola(o).length],[['Como siempre'],'1 de antes, sin enviar',0,0],'en otra nube, lo de la anterior se quita y lo de aquí se ofrece; no se manda solo');o.close();
  });

  await caso('I. Respaldo: no manda ni revive nada',async()=>{
    const nube=nueva(),d=equipo(nube),p=pc(nube);let a=await abrir(d);nuevaTarea(a,{title:'Nunca enviada'});const t=nube.poner('tarea',T('t1',{due:'2027-01-08'})),r=nube.poner('recordatorio',V('r1'));await entrar(a);nuevaTarea(a,{title:'Enviada'});nuevaTarea(a,{title:'Enviada y borrada'});await termino(a);
    const ahora=JSON.stringify(avisos(a));nube.poner('recordatorio',V('r1',{title:'Cambió'}));await a.ev("(async()=>{const f=await Nube.pendientes(null);respaldoOcupado=true;Pendientes.recibir(f);respaldoOcupado=false})()");ok(JSON.stringify(avisos(a))===ahora,'mientras se respalda o restaura, lo que llega no escribe nada');nube.poner('recordatorio',V('r1'));
    const b=await respaldo(a),txt=b.toString();ok(!/mtto_nube/.test(txt)&&/Tarea t1/.test(txt),'el respaldo lleva los pendientes, no lo que falta por enviar');
    a.ev("deleteKanbanTask(loadKanban().find(x=>x.title==='Enviada y borrada').id)");a.ev("moveKanbanTask('t1','done')");await termino(a);p.recoge();nube.quitar(r);await volver(a);a.close();const k=pend(nube).length;
    a=await restaurar(d,b);await termino(a);await volver(a);
    igual([tareas(a).map(x=>[x.title,x.status]),avisos(a),pend(nube).length,cola(a).length],[[['Nunca enviada','todo'],['Tarea t1','done'],['Enviada','todo']],[],k,0],'restaurado en la misma tablet: queda como está en la nube, sin mandar nada');ok(!Object.keys(d.alarmas).length,'y no suena lo que ya se atendió o eliminó: '+Object.keys(d.alarmas));a.close();
    /* en otra, sin conectar y luego conectada */
    const e=equipo(nube,{mtto_tablet:'P2'});a=await restaurar(e,b);ok(tareas(a).length===4&&!!e.alarmas.r1,'en otra tablet sin conectar están todos, y suenan');a.ev("root('kanban')");ok([...tarjeta(a,'kanbanTodo','Tarea t1').querySelectorAll('button')].some(x=>x.textContent==='Eliminar'),'sin conexión a la nube, se pueden quitar');await entrar(a,'cam@ejemplo.mx');
    igual([tareas(a).map(x=>[x.title,x.status]),pend(nube).length,Object.keys(e.alarmas)],[[['Nunca enviada','todo'],['Tarea t1','done'],['Enviada','todo']],k,[]],'al conectarla queda igual que en la nube, sin repetir ni mandar');ok(a.$('nubeAntesTexto').textContent==='1 de antes, sin enviar','lo que nunca se envió se ofrece');a.close();
  });

  await caso('J. Reloj atrasado',async()=>{
    const nube=nueva(),d=equipo(nube);nube.poner('tarea',T('t1'));const a=await abrir(d),p=pc(nube);await entrar(a);a.ev("moveKanbanTask('t1','doing')");a.setNow('2027-01-05T08:00:00-06:00');a.ev("moveKanbanTask('t1','done')");a.setNow('2026-12-31T08:00:00-06:00');a.ev("moveKanbanTask('t1','todo')");await termino(a);
    const m=pend(nube).map(e=>e.registro.modificado);ok(m.length===3&&m[0]<m[1]&&m[1]<m[2],'cada cambio va después del anterior aunque el reloj se atrase');p.recoge();ok(p.de('t1').status==='todo','y allá queda el último');
    hora='2027-01-05T11:00:00-06:00';a.setNow('2027-01-05T07:00:00-06:00');a.ev("moveKanbanTask('t1','done')");await termino(a);await volver(a);ok(tareas(a)[0].status==='done'&&pend(nube).at(-1).registro.modificado>m[2],'también después de confirmados');
    /* dos tablets, una atrasada */
    const b=await abrir(equipo(nube,{mtto_tablet:'P2'}),{now:'2027-01-04T10:00:00-06:00'});await entrar(b,'cam@ejemplo.mx');b.ev("moveKanbanTask('t1','todo')");await termino(b);ok(pend(nube).at(-1).registro.modificado>pend(nube).at(-2).registro.modificado,'y después de lo que hizo otra tablet');a.close();b.close();
  });

  await caso('K. 500 pendientes',async()=>{
    const nube=nueva(),d=equipo(nube),a=await abrir(d);for(let i=0;i<500;i++){const dia='2027-0'+(2+i%8)+'-'+String(1+i%28).padStart(2,'0');if(i%2)nube.poner('tarea',T('t'+i,{due:dia,details:'x'.repeat(200)}));else nube.poner('recordatorio',V('r'+i,{date:dia}))}
    await entrar(a);limpia(a);let t=Date.now();const primera=suenan(d);ok(tareas(a).length+avisos(a).length===500&&Object.keys(d.alarmas).length===400,'llegan los 500 y Android recibe 400 alarmas, menos de las 500 que aguanta');
    const fechas=Object.values(primera).sort();ok(fechas.at(-1)<='2027-08-28T09:30'&&!Object.values(d.alarmas).some(x=>x.when>='2027-09'),'las más próximas');
    t=Date.now();await volver(a);const ms=Date.now()-t;ok(!a.log.native.length&&ms<1500,'otra vuelta no toca ninguna alarma ('+ms+' ms)');const ls=JSON.stringify(d.verLs());t=Date.now();a.ev("root('kanban')");a.ev("root('reminders')");ok(Date.now()-t<3000,'las pantallas abren ('+(Date.now()-t)+' ms)');ok(ls.length<1e6,'y ocupan '+Math.round(ls.length/1000)+' KB');
    a.ev("toggleReminderStatus('r0')");await termino(a);ok(Object.keys(d.alarmas).length===400&&!d.alarmas.r0,'al atender una, entra la siguiente');
    nube.filas.clear();for(let i=0;i<1005;i++)nube.poner('tarea',T('z'+i));await volver(a);ok(tareas(a).some(x=>x.id==='t1'),'si la lista viene recortada a 1000, lo que no cupo no se da por eliminado');a.close();
  });

  await caso('L. Texto con HTML e identificadores raros',async()=>{
    const nube=nueva(),d=equipo(nube),a=await abrir(d),malo='<img src=x onerror="window.__mal=1">',id='x");window.__mal=1;("',pillo="');window.__mal=1;('";
    nube.poner('tarea',T(id,{title:malo,details:malo,owner:malo,machine:'',machineLabel:malo}));nube.poner('recordatorio',V(pillo,{title:malo,details:malo,owner:malo,machine:'',machineLabel:malo}));await entrar(a);
    for(const s of ['kanban','reminders']){a.ev("root('"+s+"')");const e=a.$(s);ok(!e.querySelector('img')&&e.textContent.includes(malo),'en '+s+' se ve como texto');ok(![...e.querySelectorAll('[onclick]')].some(x=>/__mal/.test(x.getAttribute('onclick'))),'y el identificador no queda dentro de un botón')}
    a.ev("root('kanban')");a.click('Terminado',tarjeta(a,'kanbanTodo','img'));await termino(a);a.ev("root('reminders')");a.click('Completar',tarjeta(a,'reminderList','img'));await termino(a);ok(!a.w.__mal&&tareas(a)[0].status==='done'&&avisos(a)[0].status==='done'&&pend(nube).length===2&&pend(nube)[0].registro.id===id,'los botones sirven y no corre nada');a.close();
  });

  await caso('M. Interruptor, lo de antes y áreas',async()=>{
    const nube=nueva(),d=equipo(nube),a=await abrir(d);nuevaTarea(a,{title:'Vieja 1',area:'DIM · BM-1',due:'2027-01-08'});nuevaTarea(a,{title:'Vieja hecha'});a.ev("moveKanbanTask(loadKanban()[1].id,'done')");nuevaTarea(a,{title:'Vieja 3'});nuevoAviso(a,{text:'Aviso viejo',date:'2027-01-08',time:'10:00'});ok(!cola(a).length&&!d.alarmas['tarea:'+tareas(a)[0].id]&&Object.keys(d.alarmas).length===1,'sin conectar, todo es como antes');
    await entrar(a);ok(!pend(nube).length&&a.$('nubeAntesTexto').textContent==='3 de antes, sin enviar'&&corto(a)==='Todo enviado','lo de antes de conectar se cuenta aparte; lo terminado no');
    a.ev("moveKanbanTask(loadKanban()[2].id,'doing')");await termino(a);igual([pend(nube).map(e=>[e.registro.nuevo,e.registro.cambios.title,e.registro.cambios.status]),a.$('nubeAntesTexto').textContent],[[[true,'Vieja 3','doing']],'2 de antes, sin enviar'],'si se le hace algo, viaja completa');
    a.ev("root('tools')");a.click('Enviar también lo de antes');await termino(a);ok(pend(nube).length===3&&a.$('nubeAntes').hidden&&!pend(nube).some(e=>/hecha/.test(e.registro.cambios.title)),'«Enviar también lo de antes» manda los que faltan');ok(!!d.alarmas['tarea:'+tareas(a)[0].id],'y ya en la nube, su fecha límite suena');
    /* apagado */
    a.ev('Envios.encender(false)');await termino(a);const k=nube.peticiones.length;nube.poner('tarea',T('t1'));nuevaTarea(a,{title:'Con el envío apagado'});await volver(a);a.ev('Envios.latido()');await termino(a);ok(pend(nube).length===3&&!tareas(a).some(x=>x.id==='t1')&&!nube.peticiones.slice(k).some(x=>/pendientes$|enviar/.test(x.ruta))&&/^Envío apagado, 1 guardado/.test(estado(a)),'apagado no envía ni recibe, y dice cuántos guarda');
    a.ev('Envios.encender(true)');await termino(a);ok(pend(nube).length===4&&tareas(a).some(x=>x.id==='t1'),'al prenderlo, las dos cosas');
    /* áreas */
    ['CAM','IMP','BSL','EXT1','EXT2'].forEach(x=>a.ev("Envios.area('"+x+"')"));await termino(a);nube.poner('tarea',T('c1',{title:'De CAM',machine:'BK-1',machineLabel:'CAM · BK-1'}));await volver(a);nuevaTarea(a,{title:'Mía de CAM',area:'CAM · BK-2'});nuevaTarea(a,{title:'De nadie'});await termino(a);
    ok(pend(nube).at(-1).registro.cambios.title==='De nadie'&&pend(nube).length===5&&/1 de otra área, guardado en la tablet, sin enviar/.test(a.$('nubeNotas').textContent),'lo de otra área se queda; lo que no es de una máquina sí se envía');
    a.ev("moveKanbanTask('c1','done')");await termino(a);a.ev("root('kanban')");ok(pend(nube).length===5&&/El cambio se queda en esta tablet: es de otra área/.test(tarjeta(a,'kanbanDone','De CAM').textContent),'y un cambio a uno ajeno de otra área lo dice en su tarjeta');nube.fallos.push({en:/tablet_pendientes/,estado:404,cuerpo:{code:'PGRST202',message:'Could not find the function'}});await volver(a);await volver(a);ok(tareas(a).find(x=>x.id==='c1').status==='done'&&cola(a).length===2,'la lista que llega no lo regresa, y un 404 de paso no olvida lo que falta');a.ev("Envios.area('CAM')");await termino(a);ok(pend(nube).length===7,'al agregar el área se manda');
    a.ev("Envios.area('CAM')");nuevoAviso(a,{text:'Cambia de área',machine:'CAM · FLEJADORA',date:'2027-01-08',time:'10:00'});await termino(a);ok(pend(nube).length===7,'(uno de CAM se queda)');const ca=avisos(a).at(-1).id;a.ev("Envios.area('BSL')");a.ev(`editReminder('${ca}')`);a.set('reminderMachine','BSL · FLEJADORA');a.ev('addReminder()');await termino(a);
    igual(pend(nube).slice(7).map(e=>[e.registro.nuevo,e.registro.cambios.machine,e.registro.cambios.machineLabel]),[[true,'FLEJADORA','CAM · FLEJADORA'],[true,'FLEJADORA','BSL · FLEJADORA']],'si pasa a un área de esta tablet, van todos sus cambios, y la FLEJADORA siempre con su área');const ya=pend(nube).length;
    /* desconectar y volver */
    a.ev('Envios.desconectar()');nuevaTarea(a,{title:'Desconectada'});await volver(a);ok(pend(nube).length===ya,'desconectada no manda');await entrar(a);ok(pend(nube).some(e=>e.registro.cambios.title==='Desconectada')&&a.$('nubeAntes').hidden,'al volver a conectarla, sí');ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  await caso('N. Lo que hace la app sola, avisos de una tarea e identificadores repetidos',async()=>{
    const nube=nueva(),d=equipo(nube),a=await abrir(d),p=pc(nube);nube.poner('tarea',T('igual',{title:'Soy la tarea',due:'2027-01-08'}));nube.poner('recordatorio',V('igual',{title:'Soy el aviso'}));await entrar(a);
    igual([tareas(a).map(x=>x.title),avisos(a).map(x=>x.text),Object.keys(d.alarmas).sort()],[['Soy la tarea'],['Soy el aviso'],['igual','tarea:igual']],'una tarea y un recordatorio con el mismo identificador no se mezclan, tampoco sus alarmas');
    a.ev("deleteReminder('igual')");ok(avisos(a).length===1&&/Statistics/.test(a.log.toasts.at(-1)),'(el de Statistics no se elimina aquí)');a.ev("toggleReminderStatus('igual')");await termino(a);igual([tareas(a)[0].status,pend(nube).map(e=>[e.registro.tipo,e.registro.id])],['todo',[['recordatorio','igual']]],'ni al completar uno');
    /* aviso para una tarea de Statistics, que ya tenía otro puesto allá */
    nube.poner('recordatorio',V('suyo',{title:'Puesto allá',tarea:'igual',date:'2027-01-09'}));await volver(a);
    a.ev("root('kanban')");a.click('Programar aviso',tarjeta(a,'kanbanTodo','Soy la tarea'));a.set('reminderDate','2027-01-07');a.set('reminderTime','16:00');a.ev('addReminder()');await termino(a);const av=pend(nube).at(-1).registro;
    igual([av.tipo,av.nuevo,av.cambios.tarea,av.cambios.title,av.cambios.machine,av.cambios.date,av.cambios.time],['recordatorio',true,'igual','Soy la tarea','BM-1','2027-01-07','16:00'],'programar un aviso para una tarea crea un recordatorio que dice de cuál es');ok(avisos(a).find(x=>x.id==='suyo').date==='2027-01-09','y no cambia el que le pusieron en Statistics');
    nube.poner('tarea',T('sf',{title:'Sin fecha'}));await volver(a);a.ev("root('kanban')");a.click('Programar aviso',tarjeta(a,'kanbanTodo','Sin fecha'));a.ev('addReminder()');await termino(a);ok(!tareas(a).find(x=>x.id==='sf').due&&!d.alarmas['tarea:sf']&&!pend(nube).some(e=>e.registro.id==='sf'),'sin ponerle a la tarea una fecha límite que nadie le puso');
    p.cambia([...nube.filas].find(([,f])=>f.record.title==='Soy la tarea')[0],{status:'done'});await volver(a);ok(!d.alarmas[av.id]&&!d.alarmas['tarea:igual']&&!d.alarmas.suyo,'si terminan la tarea en Statistics, sus avisos ya no suenan');
    a.ev("toggleReminderStatus(loadReminders().find(r=>r.taskId==='sf').id)");await termino(a);ok(pend(nube).some(e=>e.registro.id==='sf'&&e.registro.cambios.status==='done'),'completar el aviso termina su tarea, también allá');
    /* El identificador ya lo tenía otra de aquí */
    a.ev("(()=>{const l=loadKanban();l.push({id:'rep',title:'De aquí',status:'todo',created:1});localStorage.setItem('mtto_kanban',JSON.stringify(l))})()");nube.poner('tarea',T('rep',{title:'De allá'}));await volver(a);const alla=tareas(a).find(x=>x.title==='De allá');
    ok(alla&&alla.id!=='rep'&&tareas(a).some(x=>x.title==='De aquí'),'si el identificador ya lo tenía otra tarea de aquí, quedan las dos');a.ev(`openReminderForKanbanTask('${alla.id}')`);a.ev('addReminder()');a.ev(`moveKanbanTask('${alla.id}','doing')`);await termino(a);igual(pend(nube).slice(-2).map(e=>e.registro.cambios.tarea||[e.registro.id,e.registro.cambios.status]),['rep',['rep','doing']],'y hacia la nube va con el suyo');
    /* No liberada y seguimiento */
    const libera=async(maq,st,falla)=>{await a.prev('DIM',maq);a.fill();if(falla)a.w.document.querySelectorAll('#ext .seg')[0].children[1].click();a.toRelease();a.fmt('pdf');await a.release(st);a.click('Volver al menú');await termino(a)};
    await libera('BM-2',NO);let e=pend(nube).at(-1).registro;igual([e.nuevo,e.cambios.title,e.cambios.machine],[true,'No liberada · BM-2','BM-2'],'«No liberada» se envía sola');const no=e.id;a.setNow('2027-01-05T12:00:00-06:00');await libera('BM-2',BIEN);e=pend(nube).filter(x=>x.registro.id===no).map(x=>x.registro.cambios);ok(e.at(-1).status==='done'&&/Liberada el/.test(e.at(-2).details),'y su término también');
    await libera('BM-3',BIEN,true);ok(pend(nube).at(-1).registro.cambios.title==='Seguimiento · BM-3'&&/En falla/.test(pend(nube).at(-1).registro.cambios.details),'«Seguimiento» también');p.recoge();await volver(a);ok(p.de(no).status==='done'&&tareas(a).find(x=>x.id===no).origen&&tareas(a).find(x=>x.id===no).noLiberada===true,'y al regresar conserva lo que solo usa la tablet');
    /* nacido allá: no se edita ni se elimina, aunque se llame directo */
    const k=pend(nube).length;a.ev("deleteKanbanTask('sf')");a.ev("deleteReminder('igual')");a.ev("editReminder('igual')");a.ev("(()=>{const l=loadKanban();l.find(x=>x.id==='sf').title='Otro';saveKanban(l)})()");await termino(a);await volver(a);ok(pend(nube).length===k&&tareas(a).find(x=>x.id==='sf').title==='Sin fecha'&&avisos(a).some(x=>x.id==='igual'),'lo que nació en Statistics no se edita ni se elimina desde aquí');
    const js=fs.readdirSync(path.join(__dirname,'..','www','js')).filter(f=>!/^(kanban|reminders|pendientes|keys|respaldo|respaldo-nucleo)\.js$/.test(f)).map(f=>fs.readFileSync(path.join(__dirname,'..','www','js',f),'utf8')).join('\n');ok(!/KEYS\.(kanban|reminders)\b|mtto_(kanban|reminders)/.test(js),'nadie más escribe esas dos listas');ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  await caso('O. Después de un recorrido no se ofrece volver a editar; las órdenes viejas siguen guardadas',async()=>{
    const orden={id:'vieja',title:'Lubricar chumaceras',area:'DIM',code:'DIM',machine:'BD-1',maquinaId:'DIM:BD-1',details:'',period:'day',startDate:'2026-10-20',endDate:'2026-10-20',status:'pending',createdAt:1,completedAt:null},d=new Device();d.ls={mtto_tablet:'K7',mtto_schema_version:'2',mtto_preventive_calendar:JSON.stringify([orden])};
    const a=await abrir(d),boton=()=>[...a.w.document.querySelectorAll('#done button')].find(b=>b.textContent==='Volver a editar reporte'),hist=()=>a.json('mtto_hist').map(x=>x.k+x.folio.slice(-2)+(x.revision||'')).join();
    const captura=maq=>{a.ev("startWorkflow('daily')");a.ev(`DailyBatch.area='DIM';DailyBatch.code='DIM';selectDailyMachine('${maq}','DIM')`);a.fill();a.click('Revisar reporte')};
    const preventivo=async()=>{await a.prev('DIM','BM-1');a.fill();a.toRelease();a.fmt('pdf');await a.release()};
    captura('BM-2');captura('BM-3');a.click('Terminar y guardar');await a.sleep(60);
    ok(a.scr()==='done'&&boton().hidden&&/Reporte diario generado/.test(a.$('rTitle').textContent),'el recorrido termina sin ese botón');
    a.w.history.back();await a.sleep(30);ok(a.scr()==='menu'&&a.json('mtto_hist').length===1,'con Atrás tampoco se regresa a una captura en blanco ni sale otro folio');
    await preventivo();ok(a.scr()==='done'&&!boton().hidden,'el preventivo sí lo tiene');
    a.click('Volver a editar reporte');ok(a.scr()==='form'&&a.ev('Runtime.machine')==='BM-1','y abre su formulario');a.set('obs','corregido');a.toRelease();await a.release();
    ok(a.json('mtto_hist').length===2&&a.json('mtto_hist')[0].revision===2&&!boton().hidden,'mismo folio, revisión 2: '+hist());a.click('Volver al menú');
    captura('BM-5');a.click('Terminar y guardar');await a.sleep(60);ok(a.scr()==='done'&&boton().hidden,'y el siguiente recorrido otra vez no');a.click('Volver al menú');
    igual(a.json('mtto_preventive_calendar'),[orden],'una orden del calendario anterior sigue guardada');const b=await respaldo(a);ok(b.includes('Lubricar chumaceras'),'y va en el respaldo');
    ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  console.log('\n'+n+' comprobaciones, '+mal+' fallas');process.exit(mal?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
