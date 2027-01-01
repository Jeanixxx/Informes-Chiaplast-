// Pruebas de la etapa 6: lo liberado, marcado y recorrido llega solo a la nube, una vez y sin detener a nadie.
// Uso: node pruebas/etapa6.test.cjs [partes]   (necesita jsdom y fake-indexeddb). partes: letras de los casos, p. ej. AB
// La nube es pruebas/nube-simulada.mjs, dentro del mismo proceso: nada de esto sale a internet.
const fs=require('fs'),path=require('path'),{createHash}=require('crypto');
const {boot,Device}=require('./arnes.cjs'),{punto}=require('./ejemplo.cjs');
const AHORA='2027-01-05T10:40:00-06:00',URL_PRUEBA='http://localhost:54321',partes=process.argv[2]||'';
const BIEN='Funcionando correctamente en línea';
let crearNube,CLAVE,n=0,mal=0;const ok=(c,m)=>{n++;if(!c)mal++;console.log((c?'ok   ':'FALLA ')+m)};
const igual=(a,b,m)=>{const x=JSON.stringify(a),y=JSON.stringify(b);ok(x===y,m+(x===y?'':': '+String(x).slice(0,400)+' ≠ '+String(y).slice(0,400)))};
const caso=async(nombre,f)=>{if(partes&&!partes.includes(nombre[0]))return;console.log('\n'+nombre);try{await f()}catch(e){n++;mal++;console.log('FALLA '+nombre+': '+String(e&&e.stack||e).slice(0,700))}};
const abrir=(d,o={})=>boot(d,{now:AHORA,...o});
/* La nube tiene la hora buena, aunque la tablet no. */
const nueva=(o={})=>{const nube=crearNube(o);nube.ahora=()=>Date.parse(AHORA);nube.cuenta('dim@ejemplo.mx','clave-inventada','Tablet DIM');nube.cuenta('persona@ejemplo.mx','clave-inventada');return nube};
const equipo=(nube,ls={})=>{const d=new Device();d.ls={mtto_tablet:'K7',...ls};d.nube=nube;return d};
const espera=async(a,f,ms=3000)=>{for(let i=0;i<ms/5&&!f();i++)await a.sleep(5);return f()};
const estado=a=>a.$('nubeEstado').textContent,corto=a=>a.$('nubeCorto').textContent,notas=a=>a.$('nubeNotas').textContent;
const entrar=async(a,o={})=>{
  a.ev("root('tools')");a.set('nubeDireccion',o.url||URL_PRUEBA);a.set('nubeClave',o.clave||CLAVE);a.set('nubeCorreo',o.correo||'dim@ejemplo.mx');a.set('nubeContrasena',o.contrasena||'clave-inventada');
  await a.ev('Envios.conectar()');await termino(a);a.ev("root('menu')");
};
const liberar=async(a,maq,o={})=>{await a.prev(o.area||'DIM',maq);a.fill();if(o.falla)punto(a,'ESTADO DE BALEROS','Falla');if(o.fecha)a.set('d',o.fecha);if(o.tipo)[...a.$('gType').children].find(b=>b.textContent.trim()===o.tipo).click();a.toRelease();a.fmt('pdf');const id=a.ev('Runtime.captura');await a.release(o.st||BIEN);a.click('Volver al menú');return id};
const corregir=async(a,id,obs,tipo)=>{await a.ev('Preventivos.corregir('+JSON.stringify(id)+')');a.set('obs',obs);if(tipo)[...a.$('gType').children].find(b=>b.textContent.trim()===tipo).click();a.toRelease();a.fmt('pdf');await a.release(null);a.click('Volver al menú')};
const diario=async(a,area,maq,o={})=>{a.ev('startWorkflow("daily")');a.ev(`DailyBatch.area=MACHINE_DB['${area}'].area;DailyBatch.code='${area}';selectDailyMachine('${maq}','${area}')`);a.fill(o.todo||'OK');if(o.obs)a.set('obs',o.obs);a.click('Revisar reporte');await a.sleep(5)};
const recorridos=async a=>JSON.parse(JSON.stringify((await a.ev("Preventivos.pedir('readonly',t=>t.getAll(IDBKeyRange.bound('preventivo-recorrido|','preventivo-recorrido|\\uffff')))"))));
const envios=nube=>[...nube.envios.values()],prev=nube=>envios(nube).filter(e=>e.clase==='preventivo'),rec=nube=>envios(nube).filter(e=>e.clase==='recorrido');
const mandados=nube=>nube.peticiones.filter(p=>/tablet_enviar/.test(p.ruta));
const archivo=(b,name)=>({name,size:b.length,slice:(i,j)=>({arrayBuffer:async()=>new Uint8Array(b.subarray(i,j)).buffer})});
/* Vuelve la red: salta la espera por fallos y vuelve a intentar. */
const volver=async a=>{a.w.dispatchEvent(new a.w.Event('online'));await a.sleep(10);await a.ev('Envios.intentar()')};
/* Espera a que termine lo que se esté mandando. */
const termino=a=>a.ev('Envios.intentar()');
/* navigator.locks compartido por las ventanas de un mismo equipo. */
const candados=()=>{let cola=Promise.resolve(),ocupado=0;return{request(_,o,f){if(o.ifAvailable&&ocupado)return Promise.resolve(f(null));ocupado++;const r=cola.then(()=>f({}));cola=r.catch(()=>{}).then(()=>{ocupado--});return r}}};

(async()=>{
  ({crearNube,CLAVE}=await import('./nube-simulada.mjs'));

  await caso('A. Conectar',async()=>{
    const nube=nueva(),d=equipo(nube),a=await abrir(d);
    ok(a.$('nubeCorto').hidden&&a.$('sidebarEstado').textContent==='Datos locales'&&!nube.peticiones.length,'sin conectar, la pantalla principal queda igual y no se pide nada');
    a.ev("root('tools')");ok(!a.$('nubeEntrar').hidden&&a.$('nubeConectada').hidden&&!a.$('nubePrueba').hidden,'la tarjeta pide correo y contraseña; en la versión de prueba, también la nube');
    await entrar(a,{contrasena:'otra'});ok(/contraseña no son correctos/.test(a.$('nubeError').textContent)&&!d.verLs().mtto_nube&&a.$('nubeContrasena').value==='','con otra contraseña no entra y lo dice');
    await entrar(a,{correo:'persona@ejemplo.mx'});ok(a.$('nubeError').textContent==='Esta cuenta no es de una tablet. Pida que la den de alta.'&&!d.verLs().mtto_nube,'una cuenta que no es de tablet: lo dice y no guarda la sesión');
    nube.cortada=true;await entrar(a);ok(/No hay internet/.test(a.$('nubeError').textContent)&&a.$('nubeContrasena').value==='clave-inventada','sin red lo dice y no hace escribir otra vez');nube.cortada=false;
    nube.sinBuzon=true;await entrar(a);ok(/todavía no está preparada/.test(a.$('nubeError').textContent)&&!d.verLs().mtto_nube,'si la nube no tiene el buzón, lo dice');nube.sinBuzon=false;
    [...nube.tablets.values()][0].activa=false;await entrar(a);ok(/desactivada/.test(a.$('nubeError').textContent)&&!d.verLs().mtto_nube,'una tablet desactivada no se conecta');[...nube.tablets.values()][0].activa=true;
    await entrar(a);const s=JSON.parse(d.verLs().mtto_nube);ok(s.nombre==='Tablet DIM'&&a.$('nubeNombre').textContent==='Tablet DIM'&&estado(a)==='Todo enviado'&&corto(a)==='Todo enviado'&&!a.$('nubeCorto').hidden,'conectada: dice su nombre y que no falta nada');
    ok(!/clave-inventada/.test(JSON.stringify(d.verLs()))&&a.$('nubeContrasena').value==='','la contraseña no queda en ningún lado');
    const t=[...nube.tablets.values()][0];igual([t.equipo,t.version,t.pendientes],['K7','1.6.0',0],'la señal lleva la clave de la tablet, la versión y cuántos faltan');
    a.$('nubeCorto').click();ok(a.scr()==='tools','el renglón del Centro de Control lleva a la tarjeta');ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  await caso('B. Sin red: 3 preventivos, se cierra, se abre, vuelve la red',async()=>{
    const nube=nueva(),d=equipo(nube);let a=await abrir(d);await entrar(a);nube.cortada=true;const alertas=a.log.alerts.length;
    const ids=[];for(const m of ['BM-1','BM-2','BM-3'])ids.push(await liberar(a,m));await termino(a);
    ok(corto(a)==='3 por enviar'&&estado(a)==='3 por enviar, sin internet'&&a.log.alerts.length===alertas,'liberar sin red funciona igual: 3 por enviar, sin alertas');
    a.close();a=await abrir(d);await termino(a);ok(corto(a)==='3 por enviar'&&!nube.envios.size,'cerrada y vuelta a abrir, siguen siendo 3');
    nube.cortada=false;await volver(a);const e=prev(nube);
    igual([e.length,e.map(x=>x.registro.id).sort()],[3,ids.slice().sort()],'vuelve la red: llegan 3, ni 2 ni 4');
    const deArchivo=JSON.parse(JSON.stringify((await a.ev('Preventivos.armarArchivo()')).registros)).map(({anteriores,...r})=>r);
    igual(e.map(x=>x.registro).sort((p,q)=>p.folio<q.folio?-1:1),deArchivo,'cada uno es el mismo registro que lleva el archivo para Statistics, sin «anteriores»');
    igual(e.map(x=>[x.llave,x.fecha,x.equipo,x.version]),e.map(x=>['preventivo|'+x.registro.id+'|1|'+x.registro.modificado,'2027-01-05','K7','1.6.0']),'con su llave, fecha, clave de tablet y versión');
    ok(/^Todo enviado, 10:4\d a\. m\.$/.test(estado(a)),'y lo dice con la hora: '+estado(a));
    const k=mandados(nube).length;await volver(a);a.ev('Envios.latido()');await termino(a);ok(mandados(nube).length===k,'después ya no manda nada');
    a.close();a=await abrir(d);await termino(a);ok(mandados(nube).length===k&&nube.envios.size===3,'ni al volver a abrir');ok([...nube.tablets.values()][0].pendientes===0,'al quedar en cero avisó 0');a.close();
  });

  await caso('C. La nube guarda, pero la respuesta se pierde',async()=>{
    const nube=nueva(),d=equipo(nube);let a=await abrir(d);await entrar(a);nube.cortada=true;await liberar(a,'BM-1');await termino(a);nube.cortada=false;nube.perder=1;await volver(a);
    ok(nube.envios.size===1&&corto(a)==='1 por enviar','llegó, pero la tablet no lo sabe: sigue por enviar');await volver(a);ok(nube.envios.size===1&&corto(a)==='Todo enviado'&&mandados(nube).length===2,'al repetirlo no se duplica y queda enviado');a.close();
    /* La nube contesta bien, pero sin decir que lo recibió */
    const m=nueva(),e=equipo(m);a=await abrir(e);await entrar(a);m.fallos.push({en:/enviar/,estado:200,cuerpo:{recibidas:[],rechazadas:[]}});await liberar(a,'BM-1');await termino(a);ok(corto(a)==='1 por enviar','sin estar en «recibidas» no cuenta como enviado');await volver(a);ok(m.envios.size===1,'y se vuelve a mandar');
    /* Una red abierta que contesta con su propia página */
    m.fallos.push({en:/enviar/,estado:200,texto:'<html>Acepte las condiciones</html>'});await liberar(a,'BM-2');await termino(a);ok(estado(a)==='1 por enviar, sin internet'&&a.ev('!!Nube.sesion()'),'la página de una red abierta no es la nube: sigue por enviar');a.close();
  });

  await caso('D. Cortar la app en cada punto, al liberar y al enviar',async()=>{
    /* enviar: la app muere en cada escritura */
    let malas=[],pasos=0;
    for(let k=1;k<=40;k++){
      const nube=nueva(),d=equipo(nube);let a=await abrir(d,{wait:30});await entrar(a);nube.cortada=true;await liberar(a,'BM-1');await diario(a,'CAM','BK-1');await a.ev('finishDailyBatch(true)');await termino(a);nube.cortada=false;
      d.paso=0;d.golpe=k;a.w.dispatchEvent(new a.w.Event('online'));await a.sleep(60);const murio=d.muerto;a.close();d.golpe=0;if(!murio)break;pasos=k;
      a=await abrir(d,{wait:30});await termino(a);if(nube.envios.size!==2||corto(a)!=='Todo enviado')malas.push([k,nube.llaves(),corto(a)]);a.close();
    }
    ok(pasos>=2,'enviar son '+pasos+' escrituras');igual(malas,[],'cortado en cada una: al volver, llegan los 2, sin repetir');
    /* la nube falla en cada petición */
    malas=[];let pet=0;
    for(let k=0;k<20;k++){
      const nube=nueva(),d=equipo(nube),a=await abrir(d,{wait:30});await entrar(a);nube.cortada=true;await liberar(a,'BM-1');await liberar(a,'BM-2');await termino(a);nube.cortada=false;
      const antes=nube.peticiones.length,m=nube.manejar;let i=0,corto_=false;nube.manejar=async q=>{if(i++===k){corto_=true;if(k%2)await m(q);throw new Error('corte')}return m(q)};
      await volver(a);nube.manejar=m;if(!corto_){a.close();break}pet=k+1;await volver(a);if(nube.envios.size!==2||corto(a)!=='Todo enviado')malas.push([k,nube.envios.size,corto(a)]);a.close();
    }
    ok(pet>=2,pet+' peticiones');igual(malas,[],'cortada la red en cada petición, antes o después de atenderla: llegan los 2');
  });

  await caso('E. Corrección, marca puesta y quitada, correctivos',async()=>{
    const nube=nueva(),d=equipo(nube),a=await abrir(d);await entrar(a);
    /* Aquí nadie empuja el envío: sale solo de cada acción. */
    const solo=async(k,m)=>{ok(await espera(a,()=>nube.envios.size===k),m);await termino(a)};
    const id=await liberar(a,'BM-1');await solo(1,'al liberar se envía solo');await corregir(a,id,'otra cosa');await solo(2,'al corregir también');
    igual(prev(nube).map(x=>[x.registro.folio,x.registro.revision,x.registro.observaciones]),[['MTTO-2027-K7-00001',1,''],['MTTO-2027-K7-00001',2,'otra cosa']],'la corrección llega como revisión 2 y la 1 se queda');
    await a.ev("Preventivos.marcarAMano('DIM:BM-5','2027-01-04')");await solo(3,'y al marcar a mano');a.setNow('2027-01-05T10:50:00-06:00');await a.ev("Preventivos.quitarMarcas([Preventivos.ver('mano:2027-01-04:DIM:BM-5')])");await solo(4,'y al quitar la marca');
    igual(prev(nube).filter(x=>x.registro.origen==='mano').map(x=>[x.registro.id,x.registro.baja]),[['mano:2027-01-04:DIM:BM-5',false],['mano:2027-01-04:DIM:BM-5',true]],'la marca llega, y al quitarla llega la baja');
    const k=nube.envios.size,c=await liberar(a,'BM-2',{tipo:'CORRECTIVO'});await termino(a);ok(nube.envios.size===k&&corto(a)==='Todo enviado','un correctivo no se envía ni queda pendiente');
    const p=await liberar(a,'BM-3');await termino(a);await corregir(a,p,'era correctivo','CORRECTIVO');await termino(a);igual(prev(nube).filter(x=>x.registro.id===p).map(x=>x.registro.tipo||''),['','correctivo'],'el que dejó de ser preventivo sí, para que allá deje de contar');
    await liberar(a,'BM-4',{st:'No funciona / requiere ajuste'});await termino(a);ok(prev(nube).some(x=>x.registro.maquinaId==='DIM:BM-4'&&x.registro.estado==='no_liberada'),'una no liberada llega como no liberada');
    ok(!/data:image|signatures/.test(JSON.stringify(envios(nube))),'sin fotos ni firmas');ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  await caso('F. Recorrido',async()=>{
    const nube=nueva(),d=equipo(nube);let a=await abrir(d);await entrar(a);const sello=await a.ev('Preventivos.selloEnBase()');
    await diario(a,'E1','EXT-19',{obs:'Ruido en el motor'});await diario(a,'CAM','BK-1',{todo:'Falla'});a.ev("DailyBatch.reports[0].rows.push(['__PHOTO__ANTES 1','data:image/jpeg;base64,AAAA',5])");await a.ev('finishDailyBatch(true)');ok(await espera(a,()=>nube.envios.size===2),'al terminar se envía solo');await termino(a);
    const r=rec(nube),x=r.map(e=>e.registro);ok(a.scr()==='done'&&d.descargas.length===1,'el reporte sale como siempre');
    igual(r.map(e=>[e.llave,e.fecha]),r.map(e=>['recorrido|MTTO-2027-K7-00001|'+e.registro.lugar+'|'+e.registro.creado,'2027-01-05']),'un envío por máquina, con el folio del recorrido');
    igual(Object.keys(x[0]),['v','id','folio','lugar','de','fecha','hora','maquinaId','maquina','area','estado','fallas','observaciones','reporto','filas','creado'],'con los campos acordados');
    igual(x.map(y=>[y.v,y.id,y.lugar,y.de,y.hora,y.maquinaId,y.maquina,y.area,y.estado,y.observaciones,y.reporto]),[[1,'MTTO-2027-K7-00001|1',1,2,'10:40','EXT1:EXT-19','EXT-19','EXT1','','Ruido en el motor',''],[1,'MTTO-2027-K7-00001|2',2,2,'10:40','CAM:BK-1','BK-1','CAM','ENTREGADO','','']],'y sus datos; «Usuario local» no es nadie');
    const fallas=x[1].filas.filter(f=>f[1]==='Falla').length;ok(x[0].fallas===0&&fallas>3&&x[1].fallas===fallas,'cuenta las fallas: '+x[1].fallas);ok(x.every(y=>y.filas.every(f=>f.length===3&&typeof f[1]==='string'&&f[2]!==5))&&x[1].filas.some(f=>f[2]===1),'lleva sus renglones por sección, sin fotos');
    /* No se confunden con preventivos */
    const t=await a.ev('N.leerTodo()');igual([await a.ev('Preventivos.selloEnBase()')===sello,a.ev('Preventivos.lista().length'),(await a.ev('Preventivos.armarArchivo()')).total,a.ev('N').contar(t).preventivos,(await recorridos(a)).length],[true,0,0,0,2],'guardados en la tablet sin contar como preventivos en ningún lado');
    /* Cuando no cabe */
    await diario(a,'CAM','BK-2');const abre=a.ev('RespaldoNucleo.abrir');a.ev("window.__o=RespaldoNucleo.abrir;RespaldoNucleo.abrir=b=>b.almacen==='preventivos'?Promise.reject(new Error('lleno')):__o(b)");await a.ev('finishDailyBatch(true)');a.ev('RespaldoNucleo.abrir=__o');
    ok(a.scr()==='done'&&d.descargas.length===2&&/el recorrido no se guardó/.test(a.log.alerts.at(-1))&&!a.ev('loadDailyBatch().length'),'si no se pudo guardar, el reporte sale igual y se avisa');
    /* 60 días después de enviado */
    await diario(a,'CAM','BK-3');nube.cortada=true;await a.ev('finishDailyBatch(true)');await termino(a);a.close();
    a=await abrir(d,{now:'2027-03-02T10:00:00-06:00'});await termino(a);ok((await recorridos(a)).length===3,'a los 56 días siguen');a.close();
    a=await abrir(d,{now:'2027-04-20T10:00:00-06:00'});await termino(a);ok((await recorridos(a)).length===3,'sin red no se quita nada');nube.cortada=false;await volver(a);const quedan=await recorridos(a);
    igual(quedan.map(y=>y.recorrido.maquina),['BK-3'],'a los 60 días de enviados se quitan de la tablet; el que se acaba de enviar se queda');ok(rec(nube).length===3,'y en la nube están los 3');a.close();
    /* Cortar al terminar */
    const malas=[];let pasos=0;
    for(let k=1;k<=30;k++){
      const m=nueva(),e=equipo(m);let b=await abrir(e,{wait:30});await entrar(b);await diario(b,'CAM','BK-1');await diario(b,'CAM','BK-2');e.paso=0;e.golpe=k;b.ev('finishDailyBatch(true)');for(let i=0;i<60&&!e.muerto&&b.scr()!=='done';i++)await b.sleep(5);await b.sleep(20);const murio=e.muerto;b.close();e.golpe=0;if(!murio)break;pasos=k;
      b=await abrir(e,{wait:40,now:'2027-01-05T11:00:00-06:00'});b.ev('startWorkflow("daily")');if(b.ev('DailyBatch.reports.length'))await b.ev('finishDailyBatch(true)');await termino(b);
      const q=[rec(m).length,new Set(rec(m).map(y=>y.registro.folio)).size,corto(b)];if(JSON.stringify(q)!=='[2,1,"Todo enviado"]')malas.push([k,q]);b.close();
    }
    ok(pasos>4,'terminar son '+pasos+' escrituras');igual(malas,[],'cortado en cada una: el recorrido llega una sola vez, con un solo folio');
  });

  await caso('G. La sesión se renueva sola',async()=>{
    const nube=nueva(),d=equipo(nube);let a=await abrir(d);await entrar(a);const s=()=>JSON.parse(d.verLs().mtto_nube),uno=s();
    nube.vencerAccesos();await liberar(a,'BM-1');await termino(a);ok(nube.envios.size===1&&s().refresh!==uno.refresh&&s().access!==uno.access,'401: renueva una vez, guarda el permiso nuevo y repite');
    /* Antes de que venza, sin esperar el 401 */
    a.setNow('2027-01-05T12:30:00-06:00');const k=nube.peticiones.length;await liberar(a,'BM-2');await termino(a);ok(/refresh_token/.test(nube.peticiones[k].ruta)&&nube.envios.size===2,'si ya pasó su hora, renueva primero');
    /* La respuesta de la renovación se pierde */
    nube.vencerAccesos();const de=s().refresh,m=nube.manejar;let perdida=0;nube.manejar=async q=>{const r=await m(q);if(!perdida&&/refresh_token/.test(q.url)){perdida++;throw new Error('corte')}return r};
    await liberar(a,'BM-3');await termino(a);ok(perdida===1&&nube.envios.size===2&&s().refresh===de&&!s().vencida&&/sin internet/.test(estado(a)),'si se pierde la respuesta, no se da por perdida la sesión');
    nube.ahora=()=>Date.now()+3600e3;a.close();a=await abrir(d,{now:'2027-01-05T14:00:00-06:00'});await termino(a);ok(nube.envios.size===3&&s().refresh!==de,'con el permiso anterior, aun una hora después y con la app vuelta a abrir, se recupera sola');nube.ahora=()=>Date.now();
    /* 500 al renovar tampoco la pierde */
    nube.vencerAccesos();nube.fallos.push({en:/refresh_token/,estado:503});await liberar(a,'BM-4');await termino(a);ok(!s().vencida&&/no contesta bien/.test(estado(a)),'una falla de la nube al renovar se reintenta');await volver(a);ok(nube.envios.size===4,'y sigue');
    nube.vencerAccesos();nube.fallos.push({en:/refresh_token/,estado:403,cuerpo:{message:'algo en medio'}});await a.ev("Preventivos.marcarAMano('CAM:BK-1','2027-01-04')");await a.sleep(5);await termino(a);ok(!s().vencida,'un 403 de otra cosa tampoco');await volver(a);ok(nube.envios.size===5,'y sigue');
    /* Ahora sí venció */
    nube.cancelarSesiones();await liberar(a,'BM-5');await termino(a);ok(s().vencida&&!s().access&&/La sesión venció.*1 por enviar/.test(estado(a))&&!a.$('nubeEntrar').hidden&&a.$('nubePrueba').hidden&&a.$('nubeCorreo').value==='dim@ejemplo.mx','si la nube la da por terminada, pide la contraseña y dice cuántos faltan');
    const q=nube.peticiones.length;await volver(a);a.ev('Envios.latido()');await termino(a);ok(nube.peticiones.length===q,'y no insiste sola');
    a.ev("root('tools')");a.set('nubeContrasena','clave-inventada');await a.ev('Envios.conectar()');await a.sleep(20);await termino(a);ok(nube.envios.size===6&&corto(a)==='Todo enviado'&&a.$('nubeAntes').hidden,'al entrar otra vez se manda lo que faltaba; nada pasa a «de antes»');ok(!a.log.alerts.length,'sin una sola alerta');a.close();
  });

  await caso('H. Fallas de la nube: espera creciente, permisos y buzón',async()=>{
    const nube=nueva(),d=equipo(nube),a=await abrir(d);await entrar(a);a.fijar('2027-01-05T11:00:00-06:00');nube.cortada=false;
    const m=nube.manejar;let van=0;nube.manejar=async()=>{van++;throw new Error('sin red')};await liberar(a,'BM-1');await termino(a);const t0=new Date('2027-01-05T11:00:00-06:00').getTime(),tiempos=[];van=0;
    for(let i=1;i<=60;i++){a.fijar(t0+i*60000);a.ev('Envios.latido()');await termino(a);if(van){tiempos.push(i);van=0}}
    igual(tiempos,[1,3,7,15,30,45,60],'un latido por minuto, pero espera 1, 2, 4, 8 y luego cada 15');nube.manejar=m;
    ok(!nube.envios.size,'todavía nada');a.fijar(t0+61*60000);await a.ev('Envios.ahora()');ok(nube.envios.size===1,'«Enviar ahora» se salta la espera');
    nube.fallos.push({en:/enviar/,estado:500});await liberar(a,'BM-2');await termino(a);ok(estado(a)==='1 por enviar, la nube no contesta bien'&&!a.log.alerts.length,'un 500 solo cambia el texto');await volver(a);
    [...nube.tablets.values()][0].activa=false;await liberar(a,'BM-3');await termino(a);ok(/1 por enviar, la nube no acepta a esta tablet/.test(estado(a))&&a.ev('!!Nube.sesion()'),'403: lo dice y guarda todo');[...nube.tablets.values()][0].activa=true;await volver(a);ok(nube.envios.size===3,'al activarla otra vez, llega');
    nube.sinBuzon=true;await liberar(a,'BM-4');await termino(a);ok(/todavía no está preparada/.test(estado(a)),'sin buzón, también');nube.sinBuzon=false;await volver(a);ok(nube.envios.size===4,'y llega cuando está');
    /* Lentitud: liberar no espera */
    nube.lentitud=900;const t=Date.now();await liberar(a,'BM-5');ok(a.scr()==='menu'&&nube.envios.size===4,'con la nube lenta, liberar termina sin esperarla ('+(Date.now()-t)+' ms)');nube.lentitud=0;await espera(a,()=>nube.envios.size===5);ok(nube.envios.size===5,'y llega después');await termino(a);
    /* señal cada 10 minutos */
    const sen=()=>nube.peticiones.filter(p=>/senal/.test(p.ruta)).length;let b=sen(),t1=t0+90*60000;a.fijar(t1);await volver(a);b=sen();for(let i=1;i<=20;i++){a.fijar(t1+i*60000);a.ev('Envios.latido()');await termino(a)}ok(sen()-b===2,'sin nada que mandar, avisa que está viva cada 10 minutos');
    Object.defineProperty(a.w.document,'hidden',{value:true,configurable:true});b=sen();a.fijar(t1+50*60000);a.ev('Envios.latido()');await termino(a);ok(sen()===b,'pero no con la app escondida');a.close();
  });

  await caso('I. Interruptor, lo de antes y áreas',async()=>{
    const nube=nueva(),d=equipo(nube,{mtto_schema_version:'2','mtto_pm_board_2026-12':JSON.stringify({v:1,done:{'DIM:BM-3':{d:'2026-12-03',t:1797000000000}}})});let a=await abrir(d,{now:'2027-01-04T10:00:00-06:00'});
    const viejo=await liberar(a,'BM-1');await diario(a,'CAM','BK-1');await a.ev('finishDailyBatch(true)');a.click('Volver al menú');a.setNow(AHORA);await entrar(a);
    ok(!nube.envios.size&&a.$('nubeAntesTexto').textContent==='3 de antes, sin enviar'&&!a.$('nubeAntes').hidden&&corto(a)==='Todo enviado','lo de antes de conectar se cuenta aparte y no se manda solo');
    await liberar(a,'BM-2');await termino(a);ok(nube.envios.size===1,'lo nuevo sí');a.setNow('2027-01-05T11:00:00-06:00');await corregir(a,viejo,'corregido');await termino(a);
    igual(prev(nube).filter(x=>x.registro.id===viejo).map(x=>x.registro.revision),[1,2],'corregir un folio viejo manda también su revisión 1');ok(/^2 de antes/.test(a.$('nubeAntesTexto').textContent),'y ya no cuenta como de antes');
    /* apagado */
    a.ev("root('tools')");a.$('nubeActiva').checked=false;a.$('nubeActiva').dispatchEvent(new a.w.Event('change'));await termino(a);const k=nube.envios.size;a.ev("root('menu')");for(const m of ['BM-3','BM-4','BM-5'])await liberar(a,m);await termino(a);
    ok(nube.envios.size===k&&estado(a)==='Envío apagado, 3 guardados en la tablet. Mientras tanto no envía ni recibe; lo que ya llegó sigue sonando.'&&a.$('nubeAhora').disabled,'apagado: guarda y no manda');a.close();a=await abrir(d,{now:'2027-01-05T12:00:00-06:00'});await termino(a);ok(nube.envios.size===k,'ni al abrir otra vez');
    a.ev("root('tools');Envios.encender(true)");await termino(a);ok(nube.envios.size===k+3&&/^Todo enviado/.test(estado(a)),'al prenderlo, llega todo');
    /* lo de antes */
    a.answers=[false];a.click('Enviar también lo de antes');await termino(a);ok(nube.envios.size===k+3&&/Son 2 registros/.test(a.log.confirms.at(-1)[0]),'«Enviar también lo de antes» dice cuántos y pregunta');
    a.click('Enviar también lo de antes');await termino(a);ok(nube.envios.size===k+5&&a.$('nubeAntes').hidden&&prev(nube).some(x=>x.registro.origen==='tablero')&&rec(nube).length===1,'si sí, llegan: la marca vieja y el recorrido');
    /* una sola área */
    ['CAM','IMP','BSL','Extrusión 1','Extrusión 2'].forEach(x=>a.click(x,a.$('nubeAreas')));await termino(a);const z=nube.envios.size;a.ev("root('menu')");await liberar(a,'BK-2',{area:'CAM'});await diario(a,'BSL','BSL-1');await a.ev('finishDailyBatch(true)');a.click('Volver al menú');await liberar(a,'BD-1');await termino(a);
    ok(nube.envios.size===z+1&&envios(nube).at(-1).registro.maquinaId==='DIM:BD-1'&&/2 de otras áreas, guardados en la tablet, sin enviar/.test(notas(a)),'con solo DIM: lo de otra área se queda guardado y contado aparte');
    a.ev("root('tools')");a.click('DIM',a.$('nubeAreas'));ok(/al menos un área/.test(a.log.toasts.at(-1))&&JSON.parse(d.verLs().mtto_nube_envio).areas.length===1,'no deja quitar la última');a.click('CAM',a.$('nubeAreas'));await termino(a);ok(nube.envios.size===z+2&&/1 de otra área/.test(notas(a)),'al agregar un área se manda lo suyo');
    /* desconectar y volver */
    a.click('Desconectar');ok(/No se borra nada/.test(a.log.confirms.at(-1)[0])&&a.$('nubeCorto').hidden&&!d.verLs().mtto_nube,'desconectar pregunta, y la pantalla principal queda como antes');const y=nube.peticiones.length;a.ev("root('menu')");await liberar(a,'BD-2');await volver(a);ok(nube.peticiones.length===y,'desconectada no manda nada');
    await entrar(a);ok(envios(nube).some(x=>x.registro.maquinaId==='DIM:BD-2')&&a.$('nubeAntes').hidden,'al volver a conectarla se envía lo que se hizo mientras tanto');ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
    /* fecha de la tablet corregida */
    const m=nueva(),e=equipo(m),b=await abrir(e,{now:'2027-06-01T10:00:00-06:00'});await entrar(b);b.setNow(AHORA);b.ev('Envios.latido()');await termino(b);b.setNow('2027-01-05T10:41:00-06:00');await liberar(b,'BM-1');await termino(b);ok(m.envios.size===1&&b.$('nubeAntes').hidden,'si se conectó con la fecha adelantada y luego se corrige, lo nuevo sigue siendo nuevo');b.close();
  });

  await caso('R. Folios repetidos y reloj cambiado',async()=>{
    /* Dos tablets con la misma clave sacan el mismo folio. */
    const nube=nueva();nube.cuenta('cam@ejemplo.mx','clave-inventada','Tablet CAM');
    const a=await abrir(equipo(nube)),b=await abrir(equipo(nube),{now:'2027-01-05T10:45:00-06:00'});await entrar(a);await entrar(b,{correo:'cam@ejemplo.mx'});
    for(const [x,area,m] of [[a,'DIM','BM-1'],[b,'CAM','BK-1']]){await diario(x,area,m);await x.ev('finishDailyBatch(true)');x.click('Volver al menú');await termino(x)}
    ok(new Set(rec(nube).map(x=>x.registro.folio)).size===1&&rec(nube).map(x=>x.registro.maquinaId).sort().join()==='CAM:BK-1,DIM:BM-1','dos tablets con la misma clave repiten folio, pero llegan los dos recorridos');a.close();b.close();
    /* Reloj atrasado entre poner y quitar una marca */
    const m=nueva(),d=equipo(m),c=await abrir(d);await entrar(c);c.setNow('2027-01-05T12:00:00-06:00');await c.ev("Preventivos.marcarAMano('DIM:BM-5','2027-01-05')");await termino(c);c.setNow('2027-01-05T11:00:00-06:00');
    await c.ev("Preventivos.quitarMarcas(Preventivos.lista().filter(r=>r.maquinaId==='DIM:BM-5'))");await termino(c);const e=prev(m);ok(e.length===2&&e[1].registro.baja&&e[1].registro.modificado>e[0].registro.modificado,'quitar una marca con el reloj atrasado va después de ponerla');
    await c.ev("Preventivos.marcarAMano('DIM:BM-5','2027-01-05')");await termino(c);ok(prev(m).length===3&&prev(m)[2].registro.modificado>e[1].registro.modificado,'y volver a ponerla, después de quitarla');
    /* La fecha de la tablet se fue al pasado: no cambia desde cuándo manda */
    c.close();const v=nueva(),h=equipo(v);let t=await abrir(h,{now:'2027-01-04T10:00:00-06:00'});await liberar(t,'BM-1');t.setNow(AHORA);await entrar(t);t.close();
    t=await abrir(h,{now:'2020-01-01T00:00:00-06:00'});await termino(t);ok(/^Revise la fecha/.test(estado(t))&&/fecha/.test(corto(t)),'con la fecha en el pasado lo dice: '+estado(t));t.close();
    t=await abrir(h,{now:'2027-01-05T13:00:00-06:00'});await termino(t);ok(!v.envios.size&&t.$('nubeAntesTexto').textContent==='1 de antes, sin enviar','y al corregirla no manda lo de antes sin preguntar');
    /* No se puede leer lo guardado */
    await t.ev("(()=>{const o=indexedDB.open.bind(indexedDB);indexedDB.open=function(n,v){if(/envios/.test(n))throw new Error('no abre');return v===undefined?o(n):o(n,v)}})()");
    await liberar(t,'BM-2');await termino(t);ok(/^No se pudo leer/.test(estado(t))&&corto(t)==='Revise la nube','si no se puede leer lo que falta, no dice «Todo enviado»: '+estado(t));
    await t.ev('delete indexedDB.open');t.ev('Envios.ahora()');await termino(t);ok(v.envios.size===1,'y cuando se puede, llega');t.close();
  });

  await caso('J. Una que la nube no acepta no atora a las demás',async()=>{
    const nube=nueva(),d=equipo(nube);let a=await abrir(d);await entrar(a);nube.cortada=true;await liberar(a,'BM-1');const gorda=await liberar(a,'BM-2');await liberar(a,'BM-3');await termino(a);
    await a.ev(`(async()=>{const r=await Preventivos.leer('${gorda}',1);r.registro.observaciones='x'.repeat(310000);await Preventivos.pedir('readwrite',t=>{t.put(r)})})()`);a.close();a=await abrir(d);nube.cortada=false;await volver(a);
    ok(nube.envios.size===2&&estado(a)==='1 no se pudo enviar'&&/No se pudo enviar MTTO-2027-K7-00002: pesa demasiado\./.test(notas(a)),'llegan las otras 2 y dice cuál no y por qué: '+notas(a));
    const k=mandados(nube).length;await volver(a);a.ev('Envios.latido()');await termino(a);a.close();a=await abrir(d);await termino(a);ok(mandados(nube).length===k&&corto(a)==='1 no se pudo enviar','no la reintenta en bucle, ni al abrir');ok([...nube.tablets.values()][0].pendientes===1,'y la señal la cuenta como pendiente');
    await a.ev('Envios.ahora()');ok(mandados(nube).length===k+1,'«Enviar ahora» sí la intenta una vez');a.close();a=await abrir(d,{version:'1.6.1'});await termino(a);ok(mandados(nube).length===k+2,'y una versión nueva de la app también');a.close();
    /* Un carácter que la base no puede leer tira la petición completa */
    const m=nueva(),e=equipo(m);a=await abrir(e);await entrar(a);m.cortada=true;for(const x of ['BM-1','BM-2','BM-3','BM-4','BM-5'])await liberar(a,x);await termino(a);
    await a.ev(`(async()=>{const r=await Preventivos.leer(Preventivos.todos().find(x=>x.maquinaId==='DIM:BM-3').id,1);r.registro.comentarios='a\\u0000b';await Preventivos.pedir('readwrite',t=>{t.put(r)})})()`);m.cortada=false;await volver(a);
    ok(m.envios.size===4&&/MTTO-2027-K7-00003: la nube no aceptó sus datos/.test(notas(a)),'si una sola echa a perder la petición, se encuentra y las otras 4 llegan');
    /* Un 400 que no es de los datos no culpa a nadie */
    m.fallos.push({en:/enviar/,estado:400,cuerpo:{message:'algo del servidor'}});await liberar(a,'BD-1');await termino(a);ok(corto(a)==='1 por enviar','un 400 que no viene de la base se reintenta');await volver(a);ok(m.envios.size===5,'y llega');a.close();
    /* Sin fecha válida */
    const f=nueva(),g=equipo(f,{mtto_hist:JSON.stringify([{id:'MTTO-1',folio:'MTTO-1',a:'DIM',m:'BM-4',w:'45/13/2026',k:'preventive',rows:[['x','y']]}])});a=await abrir(g);await entrar(a);a.ev('Envios.cuentas()');a.log.alerts.length=0;const aj=JSON.parse(g.verLs().mtto_nube_envio);a.w.localStorage.setItem('mtto_nube_envio',JSON.stringify({...aj,antes:true}));await volver(a);await liberar(a,'BM-1');await termino(a);
    ok(f.envios.size===1&&/1 no se envía porque no tiene una fecha válida/.test(notas(a)),'uno sin fecha válida no se manda, se dice y no atora');a.close();
  });

  await caso('K. Muchos: tandas de 50',async()=>{
    const nube=nueva(),d=equipo(nube),a=await abrir(d);await entrar(a);nube.cortada=true;
    await a.ev("Preventivos.guardar(Array.from({length:120},(_,i)=>{const r=Registro.nuevo({id:'m'+i,folio:'F-'+i,maquinaId:'DIM:BM-1',fecha:'2027-01-05',creado:new Date().toISOString(),modificado:new Date().toISOString()});return {key:'preventivo|m'+i+'|0001',id:'m'+i,revision:1,documento:true,registro:r}}))");
    await volver(a);ok(corto(a)==='120 por enviar','120 por enviar');nube.cortada=false;nube.peticiones.length=0;
    for(let i=0;i<4;i++)await volver(a);ok(nube.envios.size===120&&mandados(nube).every(p=>JSON.parse(p.cuerpo).p_envios.length<=50),'llegan los 120, nunca más de 50 a la vez: '+mandados(nube).map(p=>JSON.parse(p.cuerpo).p_envios.length).join(', '));a.close();
  });

  await caso('L. Dos ventanas',async()=>{
    for(const con of [true,false]){
      const nube=nueva(),d=equipo(nube);if(con)d.candados=candados();let x=await abrir(d);await entrar(x);nube.cortada=true;await liberar(x,'BM-1');await liberar(x,'BM-2');await termino(x);d.ls=x.dev.verLs();
      const y=await abrir(d);await termino(y);nube.cortada=false;nube.vencerAccesos();nube.lentitud=20;nube.peticiones.length=0;
      const pasar=()=>{const l=x.ev("localStorage.getItem('mtto_nube')");y.w.localStorage.setItem('mtto_nube',l)};const g=x.ev('Nube').guardar;
      x.w.dispatchEvent(new x.w.Event('online'));y.w.dispatchEvent(new y.w.Event('online'));await x.sleep(150);await termino(x);pasar();await termino(y);nube.lentitud=0;await volver(y);
      ok(nube.envios.size===2&&corto(x)==='Todo enviado'&&corto(y)==='Todo enviado',(con?'con':'sin')+' candado del navegador: llegan 2, sin repetir, y las dos lo dicen');
      if(con)ok(mandados(nube).filter(p=>JSON.parse(p.cuerpo).p_envios.length).length<=2&&nube.peticiones.filter(p=>/refresh_token/.test(p.ruta)).length===1,'y solo una de las dos envía y renueva');
      await liberar(x,'BM-3');await termino(x);await liberar(y,'BM-4',{fecha:'2027-01-04'});await termino(y);ok(nube.envios.size===4,'cada una sigue mandando lo suyo');x.close();y.close();d.muerto=false;
    }
  });

  await caso('M. Respaldo: sin sesión, y restaurar no la cambia',async()=>{
    const nube=nueva(),d=equipo(nube);let a=await abrir(d);await entrar(a);await liberar(a,'BM-1');await diario(a,'CAM','BK-1');await a.ev('finishDailyBatch(true)');a.click('Volver al menú');await termino(a);ok(nube.envios.size===2,'2 enviados');
    a.ev("root('tools')");a.click('Respaldar');await espera(a,()=>!a.ev('respaldoOcupado'));const b=d.descargas.at(-1).b,t=b.toString(),s=JSON.parse(d.verLs().mtto_nube);
    ok(!t.includes(s.access)&&!t.includes(s.refresh)&&!/mtto_nube|dim@ejemplo|ok\|http/.test(t),'el respaldo no lleva la sesión, el correo ni lo confirmado');ok(/preventivo-recorrido\|2027-01-05/.test(t),'pero sí los recorridos');a.close();
    /* en la misma tablet */
    const restaurar=async(e,o={})=>{let c=await abrir(e,o);c.ev("root('tools')");await c.ev('elegirRespaldo')({files:[archivo(b,'r.json')],value:''});c.click('Restaurar este respaldo');await espera(c,()=>c.recargas);c.close();c=await abrir(e,{wait:150,...o});await c.sleep(60);await termino(c);return c};
    const k=mandados(nube).length;a=await restaurar(d);ok(a.ev('Nube.sesion().refresh')===s.refresh||!!a.ev('Nube.sesion()'),'restaurar no toca la sesión de esta tablet');ok(a.ev('!!Nube.sesion()')&&mandados(nube).length===k&&corto(a)==='Todo enviado','ni manda otra vez lo que ya estaba confirmado');a.close();
    /* en otra: se vuelve a mandar y no duplica */
    nube.ahora=()=>Date.parse('2027-01-06T10:00:00-06:00');const e=equipo(nube,{mtto_tablet:'P2'});a=await restaurar(e,{now:'2027-01-06T10:00:00-06:00'});ok(!a.ev('Nube.sesion()')&&(await recorridos(a)).length===1,'en otra tablet llegan los datos, sin sesión');await entrar(a);a.ev("root('tools')");a.click('Enviar también lo de antes');await termino(a);ok(mandados(nube).length>k&&nube.envios.size===2,'y al mandarlo desde ahí, la nube no lo repite');a.close();
  });

  await caso('N. La versión de prueba no toca la nube de trabajo, y la final solo la suya',async()=>{
    const final=fs.readFileSync(path.join(__dirname,'..','app/src/release/assets/www/js/nube-config.js'),'utf8'),trabajo=/https:\/\/[a-z0-9]{20}\.supabase\.co/.exec(final)[0],proyecto=/\/\/(\w+)\./.exec(trabajo)[1];
    const www=path.join(__dirname,'..','www'),todos=f=>fs.readdirSync(f,{withFileTypes:true}).flatMap(x=>x.isDirectory()?todos(path.join(f,x.name)):[path.join(f,x.name)]);ok(!todos(www).some(f=>fs.readFileSync(f).includes(proyecto)),'la dirección de trabajo no está escrita en nada de lo que lleva la versión de prueba');
    ok(createHash('sha256').update(proyecto).digest('hex')==='402082b1560d2dc330d9f7943f9d29f496c8bea022f321efd9ba69bf5f9cc144','la huella que se compara es la de esa dirección');
    const nube=nueva(),d=equipo(nube);let a=await abrir(d);for(const u of [trabajo,trabajo.toUpperCase().replace('HTTPS','https')+'/',' '+trabajo+' ']){await entrar(a,{url:u});ok(/Esa es la nube de trabajo/.test(a.$('nubeError').textContent)&&!nube.peticiones.length,'rechaza la de trabajo sin pedirle nada: '+u.trim().replace(new RegExp(proyecto,'i'),'…'))}
    for(const u of ['http://abcdefghijklmnopqrst.supabase.co','https://abcdefghijklmnopqrst.supabase.co.otro.mx','https://otro.mx/abcdefghijklmnopqrst.supabase.co','http://localhost.otro.mx:80','']){a.ev("root('tools')");await entrar(a,{url:u||' '});ok(/La dirección debe ser/.test(a.$('nubeError').textContent)&&!nube.peticiones.length,'no acepta «'+u+'»')}
    for(const c of ['sb_secret_inventada','a.'+Buffer.from('{"role":"service_role"}').toString('base64')+'.b']){await entrar(a,{clave:c});ok(/clave secreta/.test(a.$('nubeError').textContent)&&!nube.peticiones.length,'no acepta una clave secreta')}
    await entrar(a,{url:'https://abcdefghijklmnopqrst.supabase.co'});ok(!!d.verLs().mtto_nube&&a.$('nubeNombre').textContent==='Tablet DIM','acepta un proyecto de prueba');a.close();
    /* copiar-a-prueba.bat trae los datos de la app de trabajo, con su sesión */
    const e=equipo(nube),s={url:trabajo,clave:'x',correo:'dim@ejemplo.mx',access:'a',refresh:'r',vence:9e12,nombre:'Tablet DIM'};e.ls.mtto_nube=JSON.stringify(s);e.ls.mtto_nube_envio=JSON.stringify({url:trabajo,desde:'2026-01-01T00:00:00.000Z',encendida:true});nube.peticiones.length=0;a=await abrir(e);await liberar(a,'BM-1');await volver(a);ok(!nube.peticiones.length&&!e.verLs().mtto_nube&&a.$('nubeCorto').hidden,'una sesión de trabajo copiada a la app de prueba se quita sin usarla');a.close();
    /* final */
    const clave=/clave:'([^']+)'/.exec(final)[1],w=crearNube({clave});w.cuenta('dim@ejemplo.mx','clave-inventada','Tablet DIM');const urls=[],m=w.manejar;w.manejar=q=>{urls.push(new URL(q.url).origin);return m(q)};const f=equipo(w);a=await abrir(f,{final:true});a.ev("root('tools')");ok(a.$('nubePrueba').hidden,'la final no pide dirección');await entrar(a,{url:'http://localhost:1'});await liberar(a,'BM-1');await termino(a);ok(w.envios.size===1&&urls.every(u=>u===trabajo),'y solo habla con la suya');a.close();
  });

  await caso('O. Memoria llena',async()=>{
    const nube=nueva(),d=equipo(nube);let a=await abrir(d);await entrar(a);nube.cortada=true;await liberar(a,'BM-1');await termino(a);nube.cortada=false;
    a.ev("window.__o=RespaldoNucleo.abrir;RespaldoNucleo.abrir=async b=>{const db=await __o(b);if(b.almacen!=='envios')return db;const t=db.transaction.bind(db);db.transaction=(s,m,...r)=>{if(m==='readwrite')throw new Error('QuotaExceededError');return t(s,m,...r)};return db}");
    await volver(a);ok(nube.envios.size===1&&/^Todo enviado/.test(estado(a)),'si no cabe la confirmación, lo enviado está enviado');const k=mandados(nube).length;await volver(a);a.ev('Envios.latido()');await termino(a);ok(mandados(nube).length===k,'y no lo manda una y otra vez');a.close();
    a=await abrir(d);await termino(a);ok(nube.envios.size===1&&/^Todo enviado/.test(estado(a)),'al volver a abrir lo repite, la nube no lo duplica y queda anotado');
    /* no cabe el permiso nuevo */
    a.ev("(()=>{const p=Storage.prototype,g=p.setItem;window.__g=g;p.setItem=function(k,v){if(/^mtto_nube/.test(k))throw new Error('QuotaExceededError');return g.call(this,k,v)}})()");nube.vencerAccesos();await liberar(a,'BM-2');await termino(a);ok(nube.envios.size===2,'si no cabe el permiso renovado, lo usa desde la memoria');await liberar(a,'BM-3');await termino(a);ok(nube.envios.size===3&&nube.peticiones.filter(p=>/refresh_token/.test(p.ruta)).length===1,'y no lo renueva de más');a.close();
    a=await abrir(d);await liberar(a,'BM-4');await termino(a);ok(nube.envios.size===4,'al volver a abrir, la nube acepta el anterior');a.close();
    const b=await abrir(equipo(nube));b.ev("Storage.prototype.setItem=(g=>function(k,v){if(/^mtto_nube/.test(k))throw new Error('QuotaExceededError');return g.call(this,k,v)})(Storage.prototype.setItem)");await entrar(b);ok(/el dispositivo está lleno/.test(b.$('nubeError').textContent)&&!b.ev('Nube.sesion()'),'sin espacio para la sesión, no dice que se conectó');b.close();
  });

  await caso('P. Versión nueva',async()=>{
    const abrir=(d,o={})=>boot(d,{now:AHORA,version:'1.5.0',...o});
    const nube=nueva(),d=equipo(nube),pub=(v,x={})=>{nube.archivos['informes-'+v+'.apk']='apk';nube.archivos['informes.json']=JSON.stringify({version:v,notas:'Trae mejoras',android:{archivo:'informes-'+v+'.apk'},...x})},pide=()=>nube.peticiones.filter(p=>/informes\.json/.test(p.ruta)).length,ve=a=>[...a.w.document.querySelectorAll('[data-version-nueva]')].map(x=>x.hidden?'':x.firstElementChild.textContent);
    let a=await abrir(d);await entrar(a);igual([ve(a),pide(),a.log.toasts.filter(x=>/versión/.test(x)).length],[['',''],1,0],'sin nada publicado, silencio');
    pub('1.6.0');await volver(a);ok(pide()===1,'no pregunta otra vez antes de 6 horas');a.close();a=await abrir(d,{now:'2027-01-05T17:00:00-06:00'});await termino(a);igual([pide(),ve(a)],[2,['Hay una versión nueva (1.6.0). Trae mejoras','Hay una versión nueva (1.6.0). Trae mejoras']],'a las 6 horas sí: lo dice en el Centro de Control y en Herramientas');a.close();
    a=await abrir(d,{now:'2027-01-05T18:00:00-06:00'});await termino(a);ok(pide()===2&&ve(a)[0]!=='','y lo sigue diciendo sin volver a preguntar');
    const k=d.descargas.length;a.answers=[false];await a.ev('Envios.actualizar()');ok(d.descargas.length===k&&!a.log.native.some(x=>x[0]==='openDownload'),'si dice que no, no pasa nada');
    a.w.ChiaplastNative.openDownload=u=>{a.log.native.push(['openDownload',u]);return 'ok'};await a.ev('Envios.actualizar()');const u=a.log.native.filter(x=>x[0]==='openDownload').map(x=>x[1]);
    ok(d.descargas.length===k+1&&/^Respaldo_Informes/.test(d.descargas.at(-1).name),'primero hace un respaldo');igual(u,[URL_PRUEBA+'/storage/v1/object/sign/chiaplast-versiones/informes-1.6.0.apk?token=firmado'],'y abre el enlace firmado');
    a.w.ChiaplastNative.backupBegin=()=>'error';await a.ev('Envios.actualizar()');ok(a.log.native.filter(x=>x[0]==='openDownload').length===1,'si el respaldo falla, no sigue');a.close();
    a=await abrir(d,{version:'1.6.0',now:'2027-01-05T18:30:00-06:00'});await termino(a);igual(ve(a),['',''],'ya actualizada, el aviso se quita');
    const L=x=>!!a.ev('Envios.leerAviso('+JSON.stringify(x)+')'),z='a'.repeat(64);igual([{version:'1.7.0',android:{archivo:'i.apk'}},{version:'1.7.0',android:{archivo:'i.apk',sha256:z}},{version:'1.6.0',android:{archivo:'i.apk'}},{version:'1.5.9',android:{archivo:'i.apk'}},{version:'1.7',android:{archivo:'i.apk'}},{version:'1.7.0'},{version:'1.7.0',android:{archivo:'../i.apk'}},{version:'1.7.0',android:{archivo:'i.exe'}},{version:'1.7.0',android:{archivo:'i.apk',sha256:'x'}},null,'1.7.0'].map(L),[true,true,false,false,false,false,false,false,false,false,false],'valida igual que Statistics: versión mayor y un .apk sin rutas');a.close();
  });

  await caso('Q. La página solo carga lo suyo',async()=>{
    const html=fs.readFileSync(path.join(__dirname,'..','www','index.html'),'utf8'),csp=(/Content-Security-Policy" content="([^"]+)"/.exec(html)||[])[1]||'',regla=n=>(csp.split(';').map(x=>x.trim()).find(x=>x.startsWith(n+' '))||'').split(' ').slice(1);
    igual([regla('default-src'),regla('connect-src'),regla('img-src'),regla('object-src'),regla('frame-src')],[["'self'"],["'self'",'data:','https://*.supabase.co','http://localhost:*'],["'self'",'data:','blob:'],["'none'"],["'none'"]],'la regla de contenido');
    ok(html.indexOf('Content-Security-Policy')<html.indexOf('<link')&&!/(?:src|href)="(?:https?:)?\/\//.test(html),'va antes que todo y la página no pide nada de fuera');
    const js=fs.readdirSync(path.join(__dirname,'..','www','js')).map(f=>fs.readFileSync(path.join(__dirname,'..','www','js',f),'utf8')).join('\n');ok(!/\beval\(|new Function\(|<iframe|new Worker\(/.test(js),'nada usa lo que la regla prohíbe');
    const kt=fs.readFileSync(path.join(__dirname,'..','app/src/main/java/mx/chiaplast/mantenimiento/MainActivity.kt'),'utf8'),man=fs.readFileSync(path.join(__dirname,'..','app/src/main/AndroidManifest.xml'),'utf8');
    const re=new RegExp(/DOWNLOAD_URL = Regex\("([^"]+)"\)/.exec(kt)[1].replace(/\\\\/g,'\\'));igual(['https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/sign/chiaplast-versiones/informes-1.6.0.apk?token=eyJ0.a-b_c','http://abcdefghijklmnopqrst.supabase.co/storage/v1/object/sign/x','https://abcdefghijklmnopqrst.supabase.co.otro.mx/storage/v1/object/sign/x','https://otro.mx\\@abcdefghijklmnopqrst.supabase.co/storage/v1/object/sign/x','https://a@abcdefghijklmnopqrst.supabase.co/storage/v1/object/sign/x','https://corto.supabase.co/storage/v1/object/sign/x','intent://x#Intent;end'].map(x=>re.test(x)),[true,false,false,false,false,false,false],'Android solo abre descargas de un proyecto de Supabase');
    ok(/usesCleartextTraffic="false"/.test(man)&&/permission\.INTERNET"/.test(man)&&!/networkSecurityConfig/.test(man),'la final tiene internet, sin http');
    const red=fs.readFileSync(path.join(__dirname,'..','app/src/debug/res/xml/red_de_prueba.xml'),'utf8');igual([...red.matchAll(/<domain [^>]*>([^<]+)</g)].map(x=>x[1]),['localhost'],'la de prueba permite http solo a localhost');
  });

  console.log('\n'+n+' comprobaciones, '+mal+' fallas');process.exit(mal?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
