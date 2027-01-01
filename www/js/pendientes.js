/* ===== Pendientes que van y vienen con Statistics, y sus alarmas =====
   Kanban y Recordatorios siguen en sus mismas listas (KEYS.kanban y KEYS.reminders). Uno que está en la nube lleva además:
     nube      su identificador allá; si no es el que le toca por haber nacido en una tablet, nació en una computadora
     enNube    'buzon' (se envió), 'fila' (una computadora ya lo tiene) u 'otra' (es de otra nube); sin esto, la nube no lo conoce
     deOtra    nació en otra tablet
     modificado, tarde (llegó con su hora ya pasada), idNube (si su id ya lo tenía otro de aquí)
   KEYS.nubePendientes es de esta tablet y no va en el respaldo:
     cola      un renglón por cambio sin confirmar. Se anota junto con el cambio, en `guardar`, por donde pasa todo lo que
               escribe esas listas. Restaurar un respaldo no pasa por ahí: no manda nada.
     lista     si esta nube ya tiene la lista de pendientes (undefined = todavía no se sabe)
     alarmas   qué se le pidió a Android, para no repetirlo
     avisar    cuántos llegaron sin que nadie los haya visto anunciar */
const Pendientes=(()=>{
  const R=ReglaPendientes,TIPOS={tarea:KEYS.kanban,recordatorio:KEYS.reminders},LLENA=1000;
  /* Android no acepta más de 500 alarmas de una app. Las que no entran se ponen conforme pasan las primeras. */
  const TOPE=400;
  let sinPermiso=false,alarmasAqui=null; // alarmasAqui: si no cupo lo que se le pidió a Android, se recuerda mientras la app siga abierta

  /* ---------- Lo guardado ---------- */
  function leer(){
    let v=null;try{v=JSON.parse(localStorage.getItem(KEYS.nubePendientes)||'null')}catch(e){}
    v=v&&typeof v==='object'?v:{};const {url}=Envios.ajustes(),otra=v.url!==url; // lo de otra nube no sirve en esta
    return {url,lista:otra?undefined:v.lista,cola:!otra&&Array.isArray(v.cola)?v.cola:[],avisar:!otra&&v.avisar||null,alarmas:alarmasAqui||v.alarmas||{}};
  }
  const escribir=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
  const anotar=st=>escribir(KEYS.nubePendientes,st);
  const cargar=tipo=>(tipo==='tarea'?loadKanban():loadReminders()).filter(x=>x&&typeof x==='object');
  const idAlla=x=>x.idNube||x.id,suNube=(tipo,x)=>x.nube||R.nubeDe(tipo,idAlla(x));
  const deStatistics=(tipo,x)=>!!x.nube&&x.nube!==R.nubeDe(tipo,idAlla(x));
  const abierto=x=>x.status!=='done';
  const deMisAreas=zona=>{const {areas}=Envios.ajustes();return !zona||!areas||areas.includes(zona)};
  const iguales=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  /* Los campos como viajan. El aviso dice el id que su tarea tiene en Statistics. */
  function campos(tipo,x,tareas){
    const c=R.campos[tipo](x);if(tipo==='recordatorio'&&c.tarea){const t=tareas.find(t=>t.id===c.tarea);if(t)c.tarea=idAlla(t)}return c;
  }

  /* ---------- Cada cambio, con su renglón ---------- */
  const conocido=(st,x)=>!!x.enNube||st.cola.some(f=>f.nube===x.nube); // la nube lo tiene, o ya va en camino
  function renglon(st,tipo,x,mas){
    const nube=suNube(tipo,x),id=idAlla(x),antes=st.cola.filter(f=>f.nube===nube).map(f=>f.modificado).concat(x.modificado||'').reduce((a,b)=>a>b?a:b,'');
    /* Siempre después del cambio anterior, aunque se atrase el reloj. */
    const modificado=new Date(Math.max(Date.now(),(Date.parse(antes)||0)+1)).toISOString();
    return {llave:'pendiente|'+tipo+'|'+id+'|'+modificado,fecha:fechaLocal(),zona:R.zonaDe(x),de:(tipo==='tarea'?'la tarea «':'el recordatorio «')+String(x.title||x.text||'').slice(0,60)+'»',
      tipo,id,nube,modificado,nuevo:!deStatistics(tipo,{...x,nube}),baja:false,cambios:{},...mas};
  }
  const alta=(tipo,x,tareas)=>({cambios:{...campos(tipo,x,tareas),createdAt:R.creadoEn(tipo,x)}});
  /* Guarda la lista completa y anota qué cambió. Devuelve false si no cupo: entonces no cambió nada. */
  function guardar(tipo,lista){
    const st=leer(),filas=[],viejos=new Map(cargar(tipo).map(x=>[x.id,x]));
    if(st.url&&st.lista!==false){
      const tareas=tipo==='tarea'?lista:cargar('tarea'),fila=(x,mas)=>{const f=renglon(st,tipo,x,mas);filas.push(f);Object.assign(x,{nube:f.nube,modificado:f.modificado})};
      lista.forEach(x=>{
        const a=viejos.get(x.id),hoy=campos(tipo,x,tareas);viejos.delete(x.id);
        if(!conocido(st,x)){if(!a||!iguales(campos(tipo,a,tareas),hoy))fila(x,alta(tipo,x,tareas));return}
        const de=a?campos(tipo,a,tareas):{},cambios=Object.fromEntries(Object.entries(hoy).filter(([k,v])=>v!==de[k]));
        /* Lo que nació en una computadora aquí solo se mueve o se termina. La máquina y su etiqueta van juntas. */
        if(deStatistics(tipo,x))Object.keys(cambios).forEach(k=>{if(k!=='status'&&k!=='done')delete cambios[k]});
        if('machine' in cambios||'machineLabel' in cambios)Object.assign(cambios,{machine:hoy.machine,machineLabel:hoy.machineLabel});
        if(Object.keys(cambios).length)fila(x,{cambios});
      });
      viejos.forEach(a=>{if(conocido(st,a)&&!deStatistics(tipo,a))fila(a,{baja:true})});
    }
    const antes=filas.length?localStorage.getItem(KEYS.nubePendientes):null;
    /* Primero el renglón: si la app muere aquí, el cambio se envía y regresa solo. */
    if(filas.length&&!anotar({...st,cola:st.cola.concat(filas)})){toast('No se guardó: el dispositivo está lleno.');return false}
    if(!store.set(TIPOS[tipo],JSON.stringify(lista))){
      if(filas.length)try{if(antes===null)localStorage.removeItem(KEYS.nubePendientes);else localStorage.setItem(KEYS.nubePendientes,antes)}catch(e){}
      return false;
    }
    if(filas.length)Envios.cambio();
    return true;
  }

  /* ---------- Para envios.js ---------- */
  /* Un renglón ligero por cambio. El área es la que el pendiente tiene hoy: sus cambios van todos o ninguno. */
  function porEnviar(){
    const st=leer(),zona={};
    st.cola.forEach(f=>{zona[f.nube]=f.zona});
    return st.cola.map((f,i)=>({llave:f.llave,clase:'pendiente',fecha:f.fecha,area:zona[f.nube],orden:f.modificado+'|'+String(i).padStart(6,'0'),de:f.de,
      leer:()=>({v:1,tipo:f.tipo,id:f.id,nube:f.nube,modificado:f.modificado,nuevo:f.nuevo,baja:f.baja,cambios:f.cambios})}));
  }
  /* La nube dijo que los recibió. */
  function confirmar(llaves){
    const st=leer(),ya=new Set(llaves),van=st.cola.filter(f=>ya.has(f.llave));if(!van.length)return;
    Object.keys(TIPOS).forEach(tipo=>{
      const lista=cargar(tipo),nuevos=lista.filter(x=>!x.enNube&&van.some(f=>f.tipo===tipo&&f.nube===x.nube));
      if(nuevos.length){nuevos.forEach(x=>{x.enNube='buzon'});escribir(TIPOS[tipo],lista)}
    });
    anotar({...st,cola:st.cola.filter(f=>!ya.has(f.llave))});
  }
  /* Abiertos que la nube no conoce: de antes de conectar la tablet, o de un respaldo. */
  const deAntes=()=>{const st=leer();return st.lista!==true?[]:Object.keys(TIPOS).flatMap(tipo=>cargar(tipo).filter(x=>abierto(x)&&!conocido(st,x)&&!deStatistics(tipo,x)).map(x=>({tipo,x}))).filter(({x})=>deMisAreas(R.zonaDe(x)))};
  function enviarAntes(){
    const van=new Set(deAntes().map(({tipo,x})=>tipo+x.id)),st=leer(),listas={};
    Object.keys(TIPOS).forEach(tipo=>{
      const lista=listas[tipo]=cargar(tipo);
      lista.filter(x=>van.has(tipo+x.id)).forEach(x=>{const f=renglon(st,tipo,x,alta(tipo,x,listas.tarea));st.cola.push(f);Object.assign(x,{nube:f.nube,modificado:f.modificado})});
    });
    return !van.size||(anotar(st)&&Object.keys(TIPOS).every(tipo=>escribir(TIPOS[tipo],listas[tipo])));
  }
  /* Esta nube todavía no tiene la lista: todo sigue como en la 1.5.0 y lo hecho mientras tanto queda «de antes». Si ya la
     había dado, es una falla de paso y no se olvida nada. */
  function sinLista(){const st=leer();if(st.lista===undefined)anotar({...st,lista:false,cola:[]})}
  /* Otra nube: lo de aquí vuelve a ser solo de aquí. Lo ajeno era de la anterior: si esta no lo tiene, se quita al llegar su lista. */
  function otraNube(){
    Object.keys(TIPOS).forEach(tipo=>{const lista=cargar(tipo),suyos=lista.filter(x=>x.nube);suyos.forEach(x=>{if(x.deOtra||deStatistics(tipo,x))x.enNube='otra';else{delete x.nube;delete x.enNube}});if(suyos.length)escribir(TIPOS[tipo],lista)});
  }

  /* ---------- Lo que llega ---------- */
  /* f es siempre la foto completa. Si no se entiende se lanza una falla y no se toca nada. */
  function recibir(f){
    const objeto=x=>x&&typeof x==='object'&&!Array.isArray(x);
    if(!objeto(f)||!(Date.parse(f.hora)>0)||!['pendientes','borrados','envios'].every(k=>Array.isArray(f[k])))throw Nube.falla('nube');
    if(respaldoOcupado)return;
    const st=leer(),borrados=new Set(f.borrados.map(String)),vinieron=new Set(),filas=new Map(),visto=new Map();
    f.pendientes.forEach(p=>{
      if(!objeto(p)||!p.nube)return;vinieron.add(String(p.nube));
      const r=p.registro;if(!TIPOS[p.tipo]||!objeto(r)||!r.id||!r.title)return;
      filas.set(String(p.nube),{tipo:p.tipo,fila:true,r:{...r,id:String(r.id),envio:Number(p.envio)||0}});
    });
    /* Lo que las tablets mandaron y ninguna computadora ha recogido: la misma cuenta que hará ella. */
    f.envios.map(R.leerEnvio).filter(Boolean).sort((a,b)=>a.orden-b.orden).forEach(e=>{
      const ya=filas.get(e.nube);if(ya&&ya.tipo!==e.tipo)return;
      if(!((visto.get(e.nube)||'')>e.modificado))visto.set(e.nube,e.modificado);
      const r=R.aplicar(ya?ya.r:null,e,borrados.has(e.nube));
      if(r)filas.set(e.nube,{...ya,tipo:e.tipo,r});else{filas.delete(e.nube);if(e.baja)borrados.add(e.nube)}
    });
    /* Lo de esta tablet que la nube todavía no confirma va encima de todo. */
    const propios=new Set(st.cola.map(c=>c.nube));
    st.cola.forEach(c=>{
      const ya=filas.get(c.nube);if(c.baja){filas.delete(c.nube);borrados.add(c.nube);return}
      if(ya)ya.r={...ya.r,...c.cambios};else if(c.nuevo&&c.cambios.createdAt&&!borrados.has(c.nube))filas.set(c.nube,{tipo:c.tipo,propio:true,r:{id:c.id,...R.VACIO[c.tipo],...c.cambios}});
    });

    const listas={tarea:cargar('tarea'),recordatorio:cargar('recordatorio')};
    const faltan=x=>x.enNube==='fila'&&abierto(x)&&!vinieron.has(x.nube)&&!borrados.has(x.nube);
    /* Una lista vacía que no explica por qué, o una que venía recortada, no quita nada. */
    const noQuitar=f.pendientes.length>=LLENA||(!f.pendientes.length&&Object.values(listas).some(l=>l.some(faltan)));
    const ahora=Date.now(),llegaron={n:0,tarde:0},sale={};
    const tarde=x=>x.status!=='done'&&Date.parse(x.due)<=ahora,vencida=(tipo,x)=>tipo==='tarea'?abierto(x)&&!!x.due&&x.due<fechaLocal():tarde(x);
    Object.keys(TIPOS).forEach(tipo=>{
      const ids=new Map(),tareas=sale.tarea||[];
      const poner=(n,q,antes)=>{
        const x=R.aTablet[tipo](q.r,antes);x.id=antes?antes.id:n.id;x.nube=n.nube;x.enNube=q.fila?'fila':q.propio?antes&&antes.enNube:'buzon';
        const m=visto.get(n.nube);if(m&&m>(x.modificado||''))x.modificado=m;
        if(tipo==='recordatorio'){
          const t=x.taskId&&tareas.find(t=>idAlla(t)===x.taskId);if(t)x.taskId=t.id;
          /* Si llega con su hora ya pasada no suena: se dice una vez y queda «Vencido». */
          if(!tarde(x))delete x.tarde;else if(!antes||antes.due!==x.due)x.tarde=true;
        }
        return JSON.parse(JSON.stringify(x)); // sin los campos vacíos: así se puede comparar
      };
      sale[tipo]=listas[tipo].filter(x=>{
        const k=suNube(tipo,x),q=filas.get(k);if(q&&q.tipo===tipo)return true;
        if(borrados.has(k))return propios.has(k)&&!st.cola.some(c=>c.nube===k&&c.baja);
        if(x.enNube==='otra')return false;
        if(!x.enNube||propios.has(k)||noQuitar||vinieron.has(k))return true;
        return !(x.deOtra||(x.enNube==='fila'&&(abierto(x)||deStatistics(tipo,x)))); // los terminados de aquí se quedan
      }).map(x=>{
        const k=suNube(tipo,x),q=filas.get(k);ids.set(x.id,1);
        if(!q||q.tipo!==tipo)return x;filas.delete(k);return poner({nube:k},q,x);
      });
      /* Los nuevos, al final y en el orden en que se crearon, como los que se escriben aquí. */
      [...filas].filter(([,q])=>q.tipo===tipo).sort(([,a],[,b])=>(Date.parse(a.r.createdAt)||0)-(Date.parse(b.r.createdAt)||0)).forEach(([nube,q])=>{
        const libre=!ids.has(q.r.id),x=poner({nube,id:libre?q.r.id:nube},q);if(!libre)x.idNube=q.r.id;
        if(!q.propio&&!deStatistics(tipo,x)){x.deOtra=true;if(tipo==='tarea'&&/^No liberada · /.test(x.title))x.noLiberada=true}
        ids.set(x.id,1);sale[tipo].push(x);
        if(abierto(x)){if(deStatistics(tipo,x))llegaron.n++;if(vencida(tipo,x))llegaron.tarde++}
      });
    });

    const cambian=Object.keys(TIPOS).filter(tipo=>!iguales(sale[tipo],listas[tipo]));
    const avisar=llegaron.n||llegaron.tarde?{n:(st.avisar?st.avisar.n:0)+llegaron.n,tarde:(st.avisar?st.avisar.tarde:0)+llegaron.tarde}:st.avisar;
    for(let i=0;i<cambian.length;i++)if(!escribir(TIPOS[cambian[i]],sale[cambian[i]])){
      cambian.slice(0,i).forEach(t=>escribir(TIPOS[t],listas[t])); // no cupo: se queda como estaba
      throw Nube.falla('nube');
    }
    if(st.lista!==true||!iguales(avisar,st.avisar))anotar({...st,lista:true,avisar});
    alarmas();
    if(cambian.length){renderKanban();renderReminders();renderHomeFollowup()}
    anunciar();
  }
  /* Una vez por vuelta, y solo cuando alguien lo puede ver. */
  function anunciar(){
    const st=leer(),a=st.avisar;if(!a||document.hidden||$('splash').classList.contains('active'))return;
    const vencio=a.tarde===1?'1 ya venció.':a.tarde+' ya vencieron.';
    toast([a.n?(a.n===1?'Llegó 1 pendiente':'Llegaron '+a.n+' pendientes')+' de Statistics.':'',a.tarde?(a.n?'':'De los pendientes que llegaron, ')+vencio:''].filter(Boolean).join(' '));
    anotar({...st,avisar:null});
  }

  /* ---------- Alarmas de Android ----------
     Suena: un recordatorio, a su fecha y hora (sin hora, 8:00 a. m.); una tarea de la nube con fecha límite, ese día a las
     8:00 a. m. Lo que llegó suena solo si es de las áreas de esta tablet o de toda la planta; lo que se puso aquí, siempre. */
  const suena=(tipo,x)=>!(x.deOtra||deStatistics(tipo,x))||deMisAreas(R.zonaDe(x));
  function debenSonar(){
    const tareas=cargar('tarea'),hecha=new Set(tareas.filter(t=>!abierto(t)).map(t=>t.id)),r=new Map();
    cargar('recordatorio').forEach(x=>{const when=R.cuando(x.date,x.time);if(x.id&&when&&abierto(x)&&!hecha.has(x.taskId)&&suena('recordatorio',x))r.set(x.id,{id:x.id,title:x.text,machine:x.machine||'',when})});
    tareas.forEach(x=>{const when=R.cuando(x.due);if(x.nube&&when&&abierto(x)&&suena('tarea',x))r.set('tarea:'+x.id,{id:'tarea:'+x.id,title:'Vence hoy · '+x.title,machine:x.area||'',when})});
    return r;
  }
  /* Deja en Android lo que debe sonar: pone, mueve y quita solo lo que cambió. todas: las vuelve a pedir, por si Android las
     perdió (al forzar el cierre o quitar el permiso). abrir: si falta el permiso, se enseña la pantalla de Ajustes. */
  function alarmas({todas=false,abrir=false}={}){
    if(!Bridge.has('scheduleReminder'))return null;
    const st=leer(),puestas={...st.alarmas},deben=debenSonar(),ahora=Date.now(),firma=x=>[x.when,x.title,x.machine].join('|');
    const futuras=[...deben.values()].filter(x=>Date.parse(x.when)>ahora).sort((a,b)=>a.when<b.when?-1:a.when>b.when?1:0),van=new Map(futuras.slice(0,TOPE).map(x=>[x.id,x]));let r='ok';
    if(todas)van.forEach((_,id)=>{delete puestas[id]});
    Object.keys(puestas).forEach(id=>{
      const x=deben.get(id);
      if(van.has(id)||(x&&firma(x)===puestas[id]&&Date.parse(x.when)<=ahora))return; // ya sonó y sigue pendiente: su notificación se queda
      Bridge.cancelReminder(id);delete puestas[id];
    });
    if(abrir)sinPermiso=false;
    for(const x of van.values()){
      if(sinPermiso){r='permission_required';break}
      if(!todas&&puestas[x.id]===firma(x))continue;
      const q=Bridge.scheduleReminder(JSON.stringify({...x,status:'pending',callado:!abrir}));
      if(q==='ok')puestas[x.id]=firma(x);
      else if(q==='permission_required'){
        r=q;sinPermiso=true;if(!abrir)toast('Hay avisos que no van a sonar: falta permitir las alarmas. Entre a Recordatorios.');
      }else r='error';
    }
    if(!iguales(puestas,st.alarmas)){alarmasAqui=null;if(!anotar({...leer(),alarmas:puestas}))alarmasAqui=puestas}
    return r;
  }

  /* ---------- Pantalla ---------- */
  /* Lo de Statistics no se edita ni se elimina aquí. Ya desconectada la tablet, sí se puede quitar de ella. */
  const fijo=(tipo,x)=>deStatistics(tipo,x)&&x.enNube!=='otra'&&!!Nube.sesion();
  function origen(tipo,x,st){
    const de=deStatistics(tipo,x)?'De Statistics':x.deOtra?'De otra tablet':'',sinEnviar=de&&!deMisAreas(R.zonaDe(x))&&st.cola.some(c=>c.nube===x.nube);
    return [de,x.owner?'Responsable: '+x.owner:'',sinEnviar?'El cambio se queda en esta tablet: es de otra área':''].filter(Boolean).join(' · ');
  }
  return {leer,guardar,porEnviar,confirmar,deAntes,enviarAntes,sinLista,otraNube,recibir,anunciar,alarmas,suena,deStatistics,fijo,origen,lista:()=>leer().lista};
})();
