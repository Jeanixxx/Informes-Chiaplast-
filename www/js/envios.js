/* ===== Envíos a la nube: qué falta, cuándo se manda y se recibe, y la tarjeta «Nube» =====
   La tablet guarda primero aquí, como siempre. Después deja una copia en el buzón de la nube, que solo crece.
   Lo que falta no se anota: se calcula. Es todo lo que hay en la tablet menos las llaves que la nube ya confirmó, así que
   cerrar la app a la mitad nunca pierde un envío; repetirlo no duplica, porque cada renglón tiene una llave única.
   Las llaves confirmadas viven en una base propia que no va en el respaldo: «ok|dirección|llave» y «mal|dirección|llave»
   (las que la nube no aceptó). KEYS.nubeEnvio guarda desde cuándo se manda, el interruptor y las áreas.
   Los cambios de pendientes son la excepción: cada uno se anota al hacerlo (pendientes.js) y se borra al confirmarse. Lo que
   llega de Statistics es siempre la lista completa y se pide con la app a la vista; aquí solo se decide cuándo.
   Un fallo de la nube nunca enseña una alerta ni detiene nada: solo cambia el texto de estado. */
const Envios=(()=>{
  const BASE={nombre:KEYS.idb.envios,almacen:'envios',id:'key'};
  const TANDA=50,PESO=1e6,MINUTO=60000,SENAL=10*MINUTO,ESPERA_MAX=15,VERSION_CADA=6*60*MINUTO,RECORRIDO_DIAS=60,LISTA=5*MINUTO;
  const PRE='preventivo-recorrido|',rango=p=>IDBKeyRange.bound(p,p+'\uffff');
  const nada=()=>({pendientes:[],antes:0,otras:0,sinFecha:0,malas:[]});
  let listo=false,cuentas=null,resumen=null,enCurso=null,otraVez=null,enviando=false,falla='',fallos=0,proximo=0,ultimaSenal=0,tanda=TANDA,limpio=false,avisado=null,conectando=false,ultimaLista=0,pedirLista=false,listaMal=false;
  const recorridos=new Map(),confirmadas=new Set();let rechazadas=[];

  /* ---------- Ajustes de esta tablet ---------- */
  const ajustes=()=>{let v=null;try{v=JSON.parse(localStorage.getItem(KEYS.nubeEnvio)||'null')}catch(e){}return v&&v.url?v:{url:'',desde:'',encendida:true,antes:false,areas:null}};
  function cambiar(x){const a={...ajustes(),...x};try{localStorage.setItem(KEYS.nubeEnvio,JSON.stringify(a));return true}catch(e){return false}}
  const enBase=(modo,hacer)=>RespaldoNucleo.abrir(BASE).then(async db=>{try{return await transaccion(db,BASE.almacen,modo,hacer)}finally{db.close()}});

  /* ---------- Recorridos ----------
     Van en la base de preventivos con una llave que empieza con «preventivo»: así las versiones 1.3 y 1.4 también los
     llevan en su respaldo. Tienen `recorrido` y no `registro`: nada de lo que cuenta preventivos los toma por uno. */
  function deInforme(r,i,todos,folio,creado){
    const filas=(Array.isArray(r.rows)?r.rows:[]).filter(f=>Array.isArray(f)&&f[2]!==5),v=t=>{const f=filas.find(x=>x[0]===t&&!x[2]),s=f?String(f[1]==null?'':f[1]).trim():'';return s==='—'?'':s};
    const d=normalizeDraft(r.draft),f=d&&d.fields&&d.fields.d,z=areaCatalogo(r.code||r.area),n=i+1;
    return {v:1,id:folio+'|'+n,folio,lugar:n,de:todos.length,fecha:Registro.esFecha(f)?f:Registro.fechaDe(r.date).fecha,hora:/^\d{2}:\d{2}$/.test(r.time||'')?r.time:'',
      maquinaId:maquinasDe(r)[0]||'',maquina:String(r.machine||r.area||''),area:z?z.id:String(r.area||''),estado:v('Estado'),
      fallas:filas.filter(x=>!x[2]&&/^(NO|FALLA|EN PARO)$/i.test(String(x[1]==null?'':x[1]).trim())).length,observaciones:v('Observaciones'),reporto:Registro.persona(v('Reportó')),
      filas:filas.map(x=>[String(x[0]==null?'':x[0]),String(x[1]==null?'':x[1]),x[2]||0]),creado};
  }
  /* Dice de qué lote salieron. Si la app se cierra antes de vaciarlo, al abrir se sabe que ese lote ya se entregó. */
  const huellaLote=lote=>{const t=JSON.stringify(lote);let h=0x811c9dc5;for(let i=0;i<t.length;i++)h=Math.imul(h^t.charCodeAt(i),0x01000193);return (h>>>0).toString(16)+'.'+t.length};
  async function guardarRecorrido(lote,folio){
    const creado=new Date().toISOString(),marca=huellaLote(lote);
    await Preventivos.pedir('readwrite',t=>{lote.forEach((r,i)=>{const x=deInforme(r,i,lote,folio,creado);t.put({key:PRE+(x.fecha||'0000-00-00')+'|'+folio+'|'+x.lugar,lote:marca,recorrido:x})})});
  }
  async function loteEntregado(lote){
    if(!lote.length)return false;const marca=huellaLote(lote);
    return (await Preventivos.pedir('readonly',t=>t.getAll(rango(PRE)))).some(r=>r.lote===marca);
  }

  /* ---------- Qué falta ---------- */
  /* Las marcas del tablero anterior no están en la base: van tal cual. Lo demás se lee al mandarlo, para no cargar todo. */
  const leerDe=({id,revision,...r})=>{const suelta=r.origen==='tablero'?{id,revision,...r}:null;return ()=>Preventivos.leer(id,revision).then(x=>x?x.registro:suelta)};
  const llaveDe=r=>'preventivo|'+r.id+'|'+r.revision+'|'+r.modificado;
  /* Un renglón ligero por revisión. Se vuelve a leer solo si el registro cambió, también desde otra ventana. */
  async function dePreventivos(){
    const sello=await Preventivos.selloEnBase();
    if(resumen&&resumen.sello===sello)return resumen.lista;
    const lista=[];
    (await Preventivos.grupos()).forEach(g=>{
      if(!g.some(r=>r.tipo!=='correctivo'))return;
      /* Una corrección nueva de un folio viejo manda también sus revisiones anteriores. */
      const cuando=g.reduce((m,r)=>r.modificado>m?r.modificado:m,'');
      g.forEach(r=>lista.push({llave:llaveDe(r),clase:'preventivo',fecha:r.fecha,area:(r.maquinaId||'').split(':')[0],cuando,orden:(r.modificado||'')+'|'+String(r.revision).padStart(4,'0'),de:r.folio||(MAQUINA.get(r.maquinaId)||{}).nombre||r.id,
        leer:leerDe(r)}));
    });
    resumen={sello,lista};return lista;
  }
  /* La llave lleva la hora en que se terminó: dos tablets con la misma clave, o una reinstalada, pueden repetir folio. */
  async function deRecorridos(){
    const llaves=await Preventivos.pedir('readonly',t=>t.getAllKeys(rango(PRE))),hay=new Set(llaves);
    const anotar=x=>{const r=x&&x.recorrido;if(r)recorridos.set(x.key,{base:x.key,llave:'recorrido|'+r.id+'|'+r.creado,clase:'recorrido',fecha:r.fecha,area:r.area,cuando:r.creado,orden:r.creado+'|'+String(r.lugar).padStart(4,'0'),de:r.folio+', '+r.maquina,leer:()=>Preventivos.pedir('readonly',t=>t.get(x.key)).then(y=>y&&y.recorrido)})};
    [...recorridos.keys()].forEach(k=>{if(!hay.has(k))recorridos.delete(k)});
    const nuevas=llaves.filter(k=>!recorridos.has(k));
    if(nuevas.length>20)(await Preventivos.pedir('readonly',t=>t.getAll(rango(PRE)))).forEach(anotar);
    else for(const k of nuevas)anotar(await Preventivos.pedir('readonly',t=>t.get(k)));
    return [...recorridos.values()];
  }
  async function contar(){
    const a=ajustes(),r=nada();if(!a.url)return r;
    const ok='ok|'+a.url+'|',ya=new Set((await enBase('readonly',t=>t.getAllKeys(rango(ok)))).map(k=>k.slice(ok.length)));
    const sueltos=Pendientes.porEnviar();
    /* Una que no se aceptó se vuelve a intentar con «Enviar ahora» o al cambiar de versión, no en cada vuelta. */
    const malas=new Map((await enBase('readonly',t=>t.getAll(rango('mal|'+a.url+'|')))).filter(x=>x.version===appVersion()).concat(rechazadas.filter(x=>x.url===a.url)).map(x=>[x.llave,x]));
    (await dePreventivos()).concat(await deRecorridos(),sueltos).forEach(x=>{
      if(ya.has(x.llave)||confirmadas.has(a.url+'|'+x.llave))return;
      const bien=Registro.esFecha(x.fecha),area=!a.areas||a.areas.includes(x.area)||(x.clase==='pendiente'&&!x.area); // sin máquina, o ya está en la nube
      if(!a.antes&&x.cuando<a.desde){if(bien&&area)r.antes++}
      else if(!bien)r.sinFecha++;
      else if(!area)r.otras++;
      else if(malas.has(x.llave))r.malas.push(malas.get(x.llave));
      else r.pendientes.push(x);
    });
    r.antes+=Pendientes.deAntes().length;
    r.pendientes.sort((p,q)=>p.orden<q.orden?-1:p.orden>q.orden?1:0);
    return r;
  }
  /* Lo enviado hace más de 60 días se quita de la tablet; lo que no se ha enviado se queda siempre. */
  async function limpiarRecorridos(){
    if(limpio||respaldoOcupado)return;limpio=true;
    const p='ok|'+ajustes().url+'|',viejas=new Set((await enBase('readonly',t=>t.getAll(rango(p+'recorrido|')))).filter(x=>x.t<Date.now()-RECORRIDO_DIAS*24*60*MINUTO).map(x=>x.llave));
    const fuera=[...recorridos.values()].filter(x=>viejas.has(x.llave));if(!fuera.length)return;
    await Preventivos.pedir('readwrite',t=>{fuera.forEach(x=>t.delete(x.base))});
  }

  /* ---------- Mandar ---------- */
  async function anotar(envios,malas){
    const {url}=ajustes(),t=Date.now();envios.forEach(k=>confirmadas.add(url+'|'+k));rechazadas.push(...malas.map(m=>({...m,url})));
    /* Si no cabe, basta con la memoria: al volver a abrir se manda otra vez y la nube no lo repite. */
    await enBase('readwrite',s=>{
      envios.forEach(llave=>{if(!/^pendiente\|/.test(llave))s.put({key:'ok|'+url+'|'+llave,llave,t});s.delete('mal|'+url+'|'+llave)});
      malas.forEach(m=>s.put({key:'mal|'+url+'|'+m.llave,...m,t,version:appVersion()}));
    }).catch(()=>{});
    Pendientes.confirmar(envios,malas);
    if(envios.length)cambiar({ultimo:t});
  }
  async function mandarParte(parte){
    const de=new Map(parte.map(x=>[x.envio.llave,x.de]));let r;
    try{r=await Nube.enviar(parte.map(x=>x.envio))}
    catch(e){
      if(e.tipo!=='datos')throw e;
      /* Algo de esta tanda no se puede ni leer allá: se parte hasta encontrarlo, para que no atore a las demás. */
      if(parte.length>1){const m=parte.length>>1;await mandarParte(parte.slice(0,m));await mandarParte(parte.slice(m));return}
      r={recibidas:[],rechazadas:[{llave:parte[0].envio.llave,motivo:e.message}]};
    }
    /* Solo cuenta como enviado lo que la nube dice que recibió. */
    const bien=[...new Set(Array.isArray(r.recibidas)?r.recibidas:[])].filter(k=>de.has(k)),mal=(Array.isArray(r.rechazadas)?r.rechazadas:[]).filter(x=>x&&de.has(x.llave)&&!bien.includes(x.llave)).map(x=>({llave:x.llave,de:de.get(x.llave),motivo:String(x.motivo||'')}));
    if(!bien.length&&!mal.length)throw Nube.falla('nube');
    await anotar(bien,mal);cuentas.malas.push(...mal);
    const fuera=new Set(bien.concat(mal.map(x=>x.llave)));cuentas.pendientes=cuentas.pendientes.filter(x=>!fuera.has(x.llave));pintar();
  }
  const sigue=()=>{const s=Nube.sesion();return !!s&&!s.vencida&&ajustes().encendida&&!respaldoOcupado};
  async function mandar(){
    /* Sin saber si esta nube recibe pendientes, se quedan por enviar. */
    const cola=cuentas.pendientes.filter(x=>x.clase!=='pendiente'||Pendientes.lista()===true);
    while(cola.length&&sigue()){
      const parte=[];let peso=0;
      while(cola.length&&parte.length<tanda&&peso<PESO){
        const x=cola.shift(),registro=await x.leer();if(!registro)continue;
        /* Una marca pudo cambiar desde que se contó: la llave sale de lo que de verdad va. */
        parte.push({de:x.de,envio:{llave:x.clase==='preventivo'?llaveDe(registro):x.llave,clase:x.clase,fecha:x.clase==='pendiente'?x.fecha:registro.fecha,registro}});peso+=JSON.stringify(registro).length;
      }
      if(!parte.length)break;
      try{await mandarParte(parte);tanda=TANDA}catch(e){if(e.tipo==='red'||e.tipo==='nube')tanda=Math.max(1,tanda>>1);throw e}
    }
  }
  /* Una falla aquí no detiene lo que se envía: se dice en la tarjeta y se vuelve a pedir. */
  async function traerLista(){
    pedirLista=false;ultimaLista=Date.now();
    try{Pendientes.recibir(await Nube.pendientes(ajustes().areas||CATALOGO.areas.map(x=>x.id),Pendientes.permisos().suena));listaMal=false}
    catch(e){
      if(e.tipo==='red'||e.tipo==='vencida'){pedirLista=true;throw e}
      /* La nube todavía no la tiene, o la apagaron: no es una falla de la tablet y no se dice. Cualquier otra, sí. */
      if(e.tipo==='sinBuzon'||/permission denied/i.test(e.detalle||'')){Pendientes.sinLista();listaMal=false}
      else listaMal=true;
    }
  }
  async function darSenal(){
    const r=await Nube.senal(cuentas.pendientes.length+cuentas.malas.length);ultimaSenal=Date.now();
    if(!r.tablet||!r.activa)throw Nube.falla('permiso');
    const s=Nube.sesion();if(s&&r.nombre&&r.nombre!==s.nombre)Nube.guardar({...s,nombre:String(r.nombre)});
  }
  /* Una ventana a la vez. Si otra está enviando, esta no hace nada: la otra ya lo está mandando. */
  const conCandado=(hacer,esperar)=>navigator.locks&&navigator.locks.request?navigator.locks.request('chiaplast-nube',esperar?{}:{ifAvailable:true},c=>c?hacer():undefined):hacer();

  /* ya: se salta la espera por fallos. Devuelve cuando terminó, pero nadie tiene que esperarla. */
  function intentar({ya=false,manual=false}={}){
    if(!listo)return Promise.resolve();
    if(enCurso){if(ya)otraVez={ya,manual:manual||!!(otraVez&&otraVez.manual)};return enCurso}
    return enCurso=(async()=>{
      let v={ya,manual};
      try{do{otraVez=null;await vuelta(v.ya,v.manual);v=otraVez}while(v)}
      catch(e){cuentas=null;falla='tablet'}
      finally{enCurso=null;enviando=false;pintar()}
    })();
  }
  async function vuelta(ya,manual){
    if(respaldoOcupado||!Nube.sesion())return;
    if(manual)await olvidarMalas();
    cuentas=await contar();pintar();
    const ahora=Date.now(),s=Nube.sesion();if(!s||s.vencida||(!ya&&ahora<proximo))return;
    const a=ajustes(),faltan=a.encendida&&cuentas.pendientes.length>0,toca=manual||(ahora-ultimaSenal>=SENAL&&!document.hidden);
    const recibe=a.encendida&&(manual||pedirLista||(ahora-ultimaLista>=LISTA&&!document.hidden));
    if(!faltan&&!toca&&!recibe)return;
    await conCandado(async()=>{
      try{
        /* Primero se sabe si esta nube recibe pendientes; después, la lista se pide ya con lo enviado. */
        const sabia=Pendientes.lista()!==undefined;if(recibe&&!sabia){await traerLista();cuentas=await contar()}
        let envio=false;if(faltan){enviando=true;pintar();cuentas=await contar();envio=cuentas.pendientes.length>0;await mandar()}
        if((recibe&&sabia)||envio&&a.encendida)await traerLista();
        if(toca||(faltan&&!cuentas.pendientes.length))await darSenal();
        falla='';fallos=0;proximo=0;
        await revisarVersion();
      }catch(e){
        falla=e.tipo||'nube';if(ahora>=proximo)fallos++;proximo=Date.now()+Math.min(ESPERA_MAX,2**(fallos-1))*MINUTO;
      }finally{enviando=false}
    },manual);
    if(!falla)await limpiarRecorridos();
    cuentas=await contar();
  }
  const olvidarMalas=()=>{rechazadas=[];return enBase('readwrite',t=>{t.delete(rango('mal|'+ajustes().url+'|'))}).catch(()=>{})};
  /* Algo se liberó, se marcó o se recorrió. Va después de lo que se está haciendo, nunca en medio. */
  const cambio=()=>{if(listo)setTimeout(()=>intentar({ya:true}),0)};
  const pedir=()=>{pedirLista=true;cambio()};
  const volvio=()=>{Pendientes.volver();Pendientes.anunciar();pedir()};
  async function arrancar(){
    const s=Nube.sesion();
    if(s&&!await Nube.permitida(s.url))Nube.olvidar(); // datos copiados de la app de trabajo a la de prueba, o de otra nube
    listo=true;pedirLista=true;addEventListener('online',volvio);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)volvio()});
    addEventListener('storage',e=>{if(e.key===KEYS.nube||e.key===KEYS.nubeEnvio)pintar()});
    setInterval(latido,MINUTO);pintar();await intentar({ya:true});
  }
  const latido=()=>intentar();

  /* ---------- Versión nueva ---------- */
  const partes=v=>/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v)?v.split('.').map(Number):null;
  /* Mismas reglas que Statistics (core/version.js): >0 si a es mayor; null si alguna no es válida. */
  function compararVersiones(a,b){const x=partes(a),y=partes(b);return x&&y?(x[0]-y[0])||(x[1]-y[1])||(x[2]-y[2]):null}
  function leerAviso(r){
    if(!r||typeof r!=='object'||typeof r.version!=='string'||!(compararVersiones(r.version,appVersion().replace(/-prueba$/,''))>0))return null;
    const a=r.android,bien=a&&typeof a==='object'&&typeof a.archivo==='string'&&/^\w[\w.-]{0,120}\.apk$/i.test(a.archivo)&&(a.sha256===undefined||/^[0-9a-f]{64}$/i.test(a.sha256));
    return bien?{version:r.version,notas:typeof r.notas==='string'?r.notas.trim().slice(0,300):'',android:{archivo:a.archivo}}:null;
  }
  async function revisarVersion(){
    const a=ajustes();if(!(Date.now()-(a.version&&a.version.t||0)>=VERSION_CADA||Date.now()<a.version.t))return;
    let aviso=null;try{aviso=leerAviso(await Nube.avisoVersion())}catch(e){if(e.tipo==='red'||e.estado)return}
    cambiar({version:{t:Date.now(),aviso}});
  }
  /* Se vuelve a revisar al enseñarlo: después de actualizar, el aviso guardado ya no es de una versión mayor. */
  const avisoNuevo=()=>{const s=Nube.sesion(),v=ajustes().version;return s?leerAviso(v&&v.aviso):null};
  async function actualizar(){
    const n=avisoNuevo();if(!n)return;
    if(!confirm('Se va a descargar la versión '+n.version+'.\n\nPrimero se hace un respaldo en Descargas/Chiaplast. Cuando termine la descarga, ábrala e instale encima. No desinstale la app.'))return;
    if(!await respaldar())return;
    try{if(Bridge.has('openDownload')&&Bridge.openDownload(await Nube.enlaceVersion(n.android.archivo))==='ok'){toast('Se abre la descarga. Instálela encima, sin desinstalar.');return}}catch(e){}
    toast('No se pudo abrir la descarga. Inténtelo más tarde.');
  }

  /* ---------- Textos ---------- */
  const cuantos=(n,uno,varios)=>n+' '+(n===1?uno:varios);
  function hora(t){const d=new Date(t),h=d.getHours(),x=(h%12||12)+':'+pad(d.getMinutes())+(h<12?' a. m.':' p. m.');return fechaLocal(t)===fechaLocal()?x:fmtD(fechaLocal(t)).slice(0,5)+', '+x}
  const PORQUE={red:'sin internet',nube:'la nube no contesta bien',permiso:'la nube no acepta a esta tablet. Pida que la activen',sinBuzon:'la nube todavía no está preparada'};
  /* Sin recibir, lo que ya llegó tiene su alarma puesta en Android. */
  const mientras=()=>'Mientras tanto no envía ni recibe'+(Pendientes.permisos().suena===false?'.':'; lo que ya llegó sigue sonando.');
  function estado(){
    const s=Nube.sesion(),a=ajustes(),n=cuentas?cuentas.pendientes.length:0;
    if(s.vencida)return {texto:'La sesión venció: escriba otra vez la contraseña'+(n?'. '+n+' por enviar':'')+'. '+mientras(),corto:n?n+' por enviar, falta entrar otra vez':'La nube pide entrar otra vez',mal:true};
    if(!cuentas&&falla==='tablet')return {texto:'No se pudo leer lo que falta por enviar. Cierre la app y vuelva a abrirla',corto:'Revise la nube',mal:true};
    /* La hora de antes de conectarse no puede ser: lo que se haga así queda con otra fecha y como «de antes». */
    if(new Date().toISOString()<a.desde)return {texto:'Revise la fecha y la hora de la tablet: están atrasadas',corto:'Revise la fecha de la tablet',mal:true};
    if(!cuentas)return {texto:'Revisando qué falta por enviar…',corto:'Revisando…'};
    if(!a.encendida){const g=n?', '+cuantos(n,'guardado','guardados'):'';return {texto:'Envío apagado'+g+(n?' en la tablet':'')+'. '+mientras(),corto:'Envío apagado'+g,mal:n>0}}
    if(enviando&&n)return {texto:'Enviando, '+(n===1?'falta 1':'faltan '+n),corto:n+' por enviar'};
    const malas=cuentas.malas.length,no=malas?cuantos(malas,'no se pudo enviar','no se pudieron enviar'):'';
    if(n)return {texto:n+' por enviar'+(falla?', '+(PORQUE[falla]||PORQUE.nube):''),corto:n+' por enviar',mal:!!falla&&falla!=='red'};
    if(no)return {texto:no,corto:no,mal:true};
    if(falla&&falla!=='red')return {texto:'Nada por enviar, pero '+(PORQUE[falla]||PORQUE.nube),corto:'Revise la nube',mal:true};
    return {texto:'Todo enviado'+(a.ultimo?', '+hora(a.ultimo):''),corto:'Todo enviado',bien:true};
  }
  const enPalabras=m=>/pendiente_corto/.test(m)?'es demasiado largo':/pesa|too large|memory/i.test(m)?'pesa demasiado':/date|fecha/i.test(m)?'su fecha no es válida':'la nube no aceptó sus datos';

  /* ---------- Pantalla ---------- */
  /* Solo si cambió: volver a hacer un botón mientras se toca pierde el toque. */
  const poner=(id,html)=>{const e=$(id);if(e.__html!==html){e.__html=html;e.innerHTML=html}};
  function pintar(){
    const s=Nube.sesion(),e=s&&estado(),nuevo=avisoNuevo(),a=ajustes();
    const corto=$('nubeCorto');corto.hidden=!s;if(s){corto.textContent=e.corto;corto.classList.toggle('mal',!!e.mal)}
    const titulo=$('sidebarEstado');titulo.textContent=s?'Conectada a la nube':'Datos locales';titulo.parentNode.title=titulo.textContent;
    document.querySelectorAll('[data-version-nueva]').forEach(x=>{x.hidden=!nuevo;if(nuevo)x.firstElementChild.textContent='Hay una versión nueva ('+nuevo.version+').'+(nuevo.notas?' '+nuevo.notas:'')});
    Pendientes.pintarFalta();
    const entrar=!s||s.vencida;$('nubeEntrar').hidden=!entrar;$('nubeConectada').hidden=!s;$('nubeOpciones').hidden=!s;
    if(entrar){
      $('nubePrueba').hidden=!NUBE_CONFIG.prueba||!!s;
      $('nubeSinConexion').hidden=!!s||!a.url;if(!s&&a.url)$('nubeSinConexion').textContent='Tablet desconectada. '+mientras();
      if(s&&!$('nubeCorreo').value)$('nubeCorreo').value=s.correo;
    }
    if(!s)return;
    $('nubeNombre').textContent=s.nombre||s.correo;
    $('nubeEstado').textContent=e.texto;$('nubeEstado').className='nube-estado'+(e.mal?' mal':e.bien?' bien':'');
    $('nubeActiva').checked=a.encendida;$('nubeAhora').disabled=!!s.vencida||!a.encendida||enviando;
    const c=cuentas||nada(),notas=[];
    if(listaMal)notas.push('No se pudieron traer los pendientes de Statistics. Se intenta otra vez en unos minutos.');
    c.malas.slice(0,5).forEach(m=>notas.push('No se pudo enviar '+m.de+': '+enPalabras(m.motivo)+'.'));
    if(c.malas.length>5)notas.push('Y '+cuantos(c.malas.length-5,'más','más')+' que no se pudieron enviar.');
    if(c.otras)notas.push(cuantos(c.otras,'de otra área, guardado','de otras áreas, guardados')+' en la tablet, sin enviar.');
    if(c.sinFecha)notas.push(cuantos(c.sinFecha,'no se envía porque no tiene','no se envían porque no tienen')+' una fecha válida.');
    poner('nubeNotas',notas.map(t=>'<p class="muted">'+esc(t)+'</p>').join(''));
    $('nubeAntes').hidden=!c.antes;$('nubeAntesTexto').textContent=c.antes+' de antes, sin enviar';
    const areas=a.areas||CATALOGO.areas.map(x=>x.id);
    poner('nubeAreas',CATALOGO.areas.map(x=>'<button type="button" aria-pressed="'+areas.includes(x.id)+'" onclick="Envios.area(\''+x.id+'\')">'+esc(x.nombre)+'</button>').join(''));
  }
  function mensaje(t){$('nubeError').textContent=t;$('nubeError').hidden=!t}

  /* ---------- Lo que toca la persona ---------- */
  const AL_ENTRAR={red:'No hay internet. Intente otra vez cuando haya.',nube:'La nube no contestó. Intente otra vez en un momento.',permiso:'Esta cuenta no es de una tablet. Pida que la den de alta.',sinBuzon:'La nube todavía no está preparada para recibir de las tablets.'};
  async function conectar(ev){
    if(ev)ev.preventDefault();if(conectando)return;
    const antes=Nube.sesion(),correo=$('nubeCorreo').value.trim(),clave=$('nubeContrasena');
    if(!correo||!clave.value){mensaje('Escriba el correo y la contraseña de la tablet.');return}
    conectando=true;mensaje('');const b=$('nubeConectar');b.disabled=true;b.textContent='Conectando…';
    try{
      let url=NUBE_CONFIG.url,publica=NUBE_CONFIG.clave;
      if(NUBE_CONFIG.prueba){
        if(antes){url=antes.url;publica=antes.clave}else{url=await Nube.direccionDePrueba($('nubeDireccion').value);publica=$('nubeClave').value.trim()}
        if(!publica)throw Nube.falla('direccion','Escriba la clave pública de la nube de prueba.');
        if(Nube.esSecreta(publica))throw Nube.falla('direccion','Esa es una clave secreta: da permiso para todo. Use la clave pública.');
      }
      const s=await Nube.entrar(url,publica,correo,clave.value),r=await Nube.probar(s);
      if(!r.tablet)throw Nube.falla('permiso');
      if(!r.activa)throw Nube.falla('permiso','Esta tablet está desactivada en la nube. Pida que la activen.');
      /* Se vuelve a la misma nube: lo que se hizo mientras tanto también es nuevo. En otra nube se empieza de cero. */
      /* Vale la hora menor, la de la tablet o la de la nube: con el reloj adelantado, lo nuevo parecería de antes al corregirlo. */
      const nueva=ajustes().url!==url,horaNube=Date.parse(r.hora||'');
      if((nueva&&!cambiar({url,desde:new Date(Math.min(Date.now(),horaNube||Infinity)).toISOString(),encendida:true,antes:false,areas:null,ultimo:0,version:null}))||!Nube.guardar({...s,nombre:String(r.nombre||'')}))throw Nube.falla('lleno','No se guardó: el dispositivo está lleno. Libere espacio e intente otra vez.');
      if(nueva)Pendientes.otraNube();
      clave.value='';pedirLista=true;falla='';fallos=0;proximo=0;ultimaSenal=0;cuentas=null;toast('Tablet conectada: '+(r.nombre||correo)+'.');
      intentar({ya:true});
    }catch(e){
      if(e.tipo!=='red'&&e.tipo!=='nube')clave.value='';
      mensaje(e.message&&e.message!==e.tipo?e.message:AL_ENTRAR[e.tipo]||'No se pudo conectar. Intente otra vez.');
    }finally{conectando=false;b.disabled=false;b.textContent='Conectar';pintar()}
  }
  function desconectar(){
    const n=cuentas?cuentas.pendientes.length:0;
    if(!confirm('¿Desconectar esta tablet de la nube?\n\nNo se borra nada de la tablet ni de la nube. Lo que haga mientras tanto se queda guardado aquí y se envía cuando la vuelva a conectar. '+mientras()+(n?'\n\nTodavía hay '+n+' por enviar.':'')))return;
    Nube.olvidar();cuentas=nada();falla='';$('nubeContrasena').value='';mensaje('');pintar();toast('Tablet desconectada de la nube.');
  }
  const noCupo=ok=>{if(!ok)toast('No se guardó el cambio: el dispositivo está lleno.');return ok};
  function encender(si){if(noCupo(cambiar({encendida:si}))){pedirLista=pedirLista||si;intentar({ya:true})}pintar()}
  function area(id){
    const todas=CATALOGO.areas.map(x=>x.id),hoy=ajustes().areas||todas,quedan=todas.filter(x=>x===id?!hoy.includes(x):hoy.includes(x));
    if(!quedan.length){toast('Deje al menos un área. Para no enviar nada, apague el envío.');return}
    if(noCupo(cambiar({areas:quedan.length===todas.length?null:quedan}))){Pendientes.alarmas();intentar({ya:true})}pintar();
  }
  function enviarAntes(){
    const n=cuentas?cuentas.antes:0;if(!n)return;
    if(!confirm('¿Enviar también lo de antes?\n\nSon '+cuantos(n,'registro','registros')+' de antes de conectar esta tablet. Una vez en la nube, desde aquí no se pueden quitar los preventivos ni los recorridos.'))return;
    if(noCupo(cambiar({antes:true})&&Pendientes.enviarAntes()))intentar({ya:true});
  }
  const ahora=()=>{const p=intentar({ya:true,manual:true});pintar();return p};
  function abrirTarjeta(){go('tools');$('nubeTarjeta').scrollIntoView({block:'start'})}

  return {ajustes,arrancar,cambio,latido,intentar,pintar,guardarRecorrido,loteEntregado,leerAviso,enPalabras,pedir,conectar,desconectar,encender,area,enviarAntes,ahora,actualizar,abrirTarjeta,cuentas:()=>cuentas};
})();
