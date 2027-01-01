/* ===== Pendientes entre Statistics y las tablets: la regla =====
   Aquí solo hay cuentas: recibe datos y devuelve datos, sin pantalla ni almacenamiento (eso es pendientes.js).
   `leerEnvio` y `aplicar` son la misma regla en Chiaplast Statistics (src/domain/pendientes.js); si cambia, cambia en las dos.
   Un pendiente es una «tarea» (Kanban) o un «recordatorio». Cada app los guarda con sus propios nombres: aquí se traducen. */
const ReglaPendientes=(()=>{
  /* ---------- Identificador fijo (uuid v5) ----------
     El mismo texto da siempre el mismo, en cualquier equipo y sin red. El espacio no se cambia nunca. */
  const ESPACIO='6c734e72-263e-4ad2-b192-90c44a5304d8',giro=(n,b)=>(n<<b)|(n>>>(32-b)),hechos=new Map();
  function sha1(bytes){
    const largo=bytes.length,total=((largo+8>>6)+1)*64,b=new Uint8Array(total),v=new DataView(b.buffer),h=[0x67452301,0xefcdab89,0x98badcfe,0x10325476,0xc3d2e1f0];
    b.set(bytes);b[largo]=0x80;v.setUint32(total-4,largo*8);
    for(let i=0;i<total;i+=64){
      const w=Array.from({length:16},(_,j)=>v.getInt32(i+j*4));
      for(let j=16;j<80;j++)w[j]=giro(w[j-3]^w[j-8]^w[j-14]^w[j-16],1);
      let [a,x,c,d,e]=h;
      w.forEach((palabra,j)=>{
        const [f,k]=j<20?[(x&c)|(~x&d),0x5a827999]:j<40?[x^c^d,0x6ed9eba1]:j<60?[(x&c)|(x&d)|(c&d),0x8f1bbcdc]:[x^c^d,0xca62c1d6],t=(giro(a,5)+f+e+k+palabra)|0;
        e=d;d=c;c=giro(x,30);x=a;a=t;
      });
      [a,x,c,d,e].forEach((n,j)=>{h[j]=(h[j]+n)|0});
    }
    return h.flatMap(n=>[n>>>24,(n>>>16)&255,(n>>>8)&255,n&255]);
  }
  function idFijo(texto){
    if(!hechos.has(texto)){
      const b=sha1([...ESPACIO.replace(/-/g,'').match(/../g).map(x=>parseInt(x,16)),...new TextEncoder().encode(texto)]).slice(0,16);
      b[6]=(b[6]&15)|0x50;b[8]=(b[8]&63)|0x80;
      hechos.set(texto,b.map(x=>x.toString(16).padStart(2,'0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/,'$1-$2-$3-$4-'));
    }
    return hechos.get(texto);
  }
  /* En la nube, el de uno que nació en una tablet. El que no es este nació en una computadora. */
  const nubeDe=(tipo,id)=>idFijo('pendiente:'+tipo+':'+id);

  /* ---------- Lo que mandan las tablets ---------- */
  const ESTADO={tarea:'status',recordatorio:'done'},ms=t=>Date.parse(t||'')||0;
  const esDia=v=>v===''||(typeof v==='string'&&Registro.esFecha(v)),texto=tope=>v=>typeof v==='string'?v.trim().slice(0,tope):undefined,uno=bien=>v=>bien(v)?v:undefined;
  /* Cómo se lee cada campo; undefined = no se entiende y ese campo no se toma. */
  const COMUNES={title:v=>texto(300)(v)||undefined,owner:texto(200),details:texto(4000),machine:texto(200),machineLabel:texto(200),createdAt:uno(v=>typeof v==='string'&&ms(v)>0)};
  const CAMPOS={
    tarea:{...COMUNES,due:uno(esDia),status:uno(v=>['todo','doing','done'].includes(v))},
    recordatorio:{...COMUNES,date:uno(esDia),time:uno(v=>v===''||(typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v))),done:uno(v=>typeof v==='boolean'),tarea:texto(200)}
  };
  const VACIO={
    tarea:{machine:'',machineLabel:'General',due:'',owner:'',details:'',status:'todo'},
    recordatorio:{date:'',time:'',owner:'',details:'',machine:'',machineLabel:'General',done:false}
  };
  function leerCambios(tipo,cambios){
    const r={};Object.keys(CAMPOS[tipo]).forEach(k=>{const v=CAMPOS[tipo][k](cambios[k]);if(v!==undefined)r[k]=v});return r;
  }
  /* Un renglón del buzón → {orden, recibido, tipo, id, nube, nuevo, baja, cambios}, o null si no se entiende. */
  function leerEnvio(fila){
    const r=fila&&fila.registro,orden=Number(fila&&fila.orden);
    if(!r||typeof r!=='object'||r.v!==1||!Object.prototype.hasOwnProperty.call(CAMPOS,r.tipo)||typeof r.id!=='string'||!r.id||r.id.length>200||!Number.isSafeInteger(orden)||!r.cambios||typeof r.cambios!=='object')return null;
    const fijo=nubeDe(r.tipo,r.id),nuevo=r.nuevo===true;
    /* Solo se elimina desde una tablet lo que nació en una. */
    return {orden,recibido:fila.recibido_en,tipo:r.tipo,id:r.id,nube:nuevo?fijo:String(r.nube||''),nuevo,baja:r.baja===true&&(nuevo||r.nube===fijo),modificado:String(r.modificado||''),cambios:leerCambios(r.tipo,r.cambios)};
  }
  /* Un envío sobre el registro que hay (null = no existe). Devuelve el mismo si no cambia nada, uno nuevo, o null si no queda
     ninguno. borrado: alguien lo eliminó en Statistics. */
  function aplicar(actual,envio,borrado){
    if(actual&&(Number(actual.envio)||0)>=envio.orden)return actual;
    if(borrado||(!actual&&(!envio.nuevo||envio.baja||!envio.cambios.title)))return actual;
    if(envio.baja)return null;
    if(!actual)return {id:envio.id,...VACIO[envio.tipo],...envio.cambios,envio:envio.orden};
    /* Lo que se cambió en la computadora después de que llegó el envío se queda. */
    const estado=Math.max(ms(actual.estadoEn),ms(actual.updatedAt)),resto=ms(actual.editadoEn),llego=ms(envio.recibido),sale={...actual};
    Object.keys(envio.cambios).forEach(k=>{if((k===ESTADO[envio.tipo]?estado:resto)<=llego)sale[k]=envio.cambios[k]});
    sale.envio=envio.orden;return sale;
  }

  /* ---------- Traducir ----------
     La máquina viaja con su nombre del catálogo y su etiqueta «ÁREA · NOMBRE», que desempata nombres iguales (FLEJADORA).
     Lo escrito a mano que no está en la lista va completo en la etiqueta y cuenta como de toda la planta. */
  const areaVisible=id=>(CATALOGO.areas.find(a=>a.id===id)||{}).nombre||id;
  const partes=etiqueta=>{const t=String(etiqueta||'').trim(),i=t.indexOf(' · ');return i<0?['',t]:[t.slice(0,i),t.slice(i+3)]};
  function maquinaEn(r){
    const nombre=String(r.machine||'').trim(),[z]=partes(r.machineLabel);if(!nombre||/^general$/i.test(nombre))return '';
    const f=/^FLEJADORA (CAM|BSL)$/i.exec(nombre);if(f)return f[1].toUpperCase()+':FLEJADORA'; // así las nombra Statistics
    return (areaCatalogo(z)&&maquinaId(z,nombre))||maquinaId('',nombre);
  }
  /* Área de una máquina; '' = de toda la planta, o no se sabe. */
  function areaDe(r){
    const nombre=String(r.machine||'').trim();if(!nombre||/^general$/i.test(nombre))return '';
    const m=maquinaEn(r),z=areaCatalogo(partes(r.machineLabel)[0]);return m?m.split(':')[0]:z?z.id:'';
  }
  function etiqueta(r){
    const m=MAQUINA.get(maquinaEn(r)),t=String(r.machineLabel||r.machine||'').trim();
    return m?areaVisible(m.area)+' · '+m.nombre:/^general$/i.test(t)?'':t.replace(/^(Cam|Dim|Bsl)(?= · )/,x=>x.toUpperCase());
  }
  function deMaquina(id,escrito){
    const m=MAQUINA.get(id||maquinaId('',escrito)),t=String(escrito||'').trim();
    return m?{machine:m.nombre,machineLabel:areaVisible(m.area)+' · '+m.nombre}:{machine:'',machineLabel:t||'General'};
  }
  const deMs=t=>{const d=new Date(Number(t)>0?Number(t):NaN);return isNaN(d)?'':d.toISOString()};
  /* Los campos de uno de la tablet, con los nombres de Statistics. */
  const campos={
    tarea:t=>({title:String(t.title||''),...deMaquina(t.maquinaId,t.area),due:String(t.due||''),owner:String(t.owner||''),details:String(t.details||''),status:t.status||'todo'}),
    recordatorio:r=>({title:String(r.text||''),...deMaquina(r.maquinaId,r.machine),date:String(r.date||''),time:String(r.time||''),owner:String(r.owner||''),details:String(r.details||''),done:r.status==='done',tarea:String(r.taskId||'')})
  };
  const creadoEn=(tipo,x)=>deMs(tipo==='tarea'?x.created:x.createdAt)||new Date().toISOString();
  const horaDe=t=>{const m=/^(\d{1,2}):(\d{2})/.exec(String(t||''));return m&&m[1]<24&&m[2]<60?m[1].padStart(2,'0')+':'+m[2]:''};
  /* Sin hora, a las 8:00 de la mañana. '' si no tiene una fecha que se entienda. */
  const cuando=(fecha,hora)=>Registro.esFecha(fecha)?fecha+'T'+(horaDe(hora)||'08:00')+':00':'';
  const enIso=(fecha,hora)=>{const t=cuando(fecha,hora);return t?new Date(t).toISOString():''};
  /* Al revés. `antes` es el que ya estaba en la tablet: lo que solo ella usa se conserva, y su manera de escribir la máquina también. */
  const lugar=(r,antes,campo)=>{
    const id=maquinaEn(r),e=etiqueta(r),igual=antes&&deMaquina(antes.maquinaId,antes[campo]).machineLabel===deMaquina(id,e).machineLabel;
    return {[campo]:igual?antes[campo]||'':e,maquinaId:igual?antes.maquinaId||'':id,zona:id?undefined:areaDe(r)||undefined}; // zona: máquina que solo Statistics tiene
  };
  const t=v=>v==null?'':String(v);
  const aTablet={
    tarea:(r,antes)=>({...antes,title:t(r.title),...lugar(r,antes,'area'),due:Registro.esFecha(r.due)?r.due:'',owner:t(r.owner),details:t(r.details),status:['todo','doing','done'].includes(r.status)?r.status:'todo',created:antes&&antes.created||ms(r.createdAt)||Date.now()}),
    recordatorio(r,antes){
      const date=t(r.date),time=horaDe(r.time),status=r.done===true?'done':'pending',otra=!antes||antes.date!==date||(antes.time||'')!==time||(antes.status==='done'&&status!=='done');
      return {...antes,text:t(r.title),...lugar(r,antes,'machine'),date,time,due:enIso(date,time),owner:t(r.owner),details:t(r.details),status,taskId:t(r.tarea),notified:otra?false:!!antes.notified,createdAt:antes&&antes.createdAt||ms(r.createdAt)||Date.now()};
    }
  };
  const zonaDe=x=>String(x.maquinaId||'').split(':')[0]||x.zona||'';
  return {idFijo,nubeDe,leerEnvio,aplicar,VACIO,campos,creadoEn,aTablet,areaDe,zonaDe,etiqueta,horaDe,cuando};
})();
