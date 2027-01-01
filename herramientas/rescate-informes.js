/* RESCATE DE INFORMES. Solo lee: no cambia ni borra nada de la app.
   Archivo generado por arma-rescate.cjs. No editar a mano. Pasos en RESCATE.md. */
(async()=>{
/* Núcleo del respaldo: leer todo lo que guarda la app y escribirlo en un solo archivo de texto.
   No usa nada más de la app (ni KEYS, ni store, ni Bridge) porque también forma parte del guion de rescate
   que se corre dentro de versiones anteriores. Ver herramientas/arma-rescate.mjs.

   Formato (una línea JSON por renglón, solo ASCII):
     {"t":"inicio","formato":"chiaplast-informes-respaldo","v":1,"version","creado","conteo"}
     {"t":"clave","k","v"}            una por clave de localStorage
     {"t":"foto","r":{...}}           registros de la base de fotografías y de la de preventivos. Los de preventivos
                                      se distinguen por su llave («preventivo…»): así la versión 1.3.0 también abre
                                      el archivo, los guarda sin tocarlos y los devuelve en su propio respaldo
     {"t":"nota","r":{...}}           registros de la base de notas
     {"t":"evidencia","n","b"}        archivo de fotografía nativo en Base64
     {"t":"falta","n"}                fotografía mencionada cuyo archivo ya no estaba
     {"t":"fin","lineas","largo","suma"}
   Sin la línea "fin", o si la suma no coincide, el archivo está incompleto. */
const RespaldoNucleo=(()=>{
  const FORMATO='chiaplast-informes-respaldo',V=1;
  const BASES={fotos:{nombre:'chiaplast-parts-photos-v1',almacen:'photos',id:'key'},notas:{nombre:'chiaplast-notes-v1',almacen:'notes',id:'id'},preventivos:{nombre:'chiaplast-preventivos-v1',almacen:'preventivos',id:'key'}};
  const esPreventivo=r=>/^preventivo/.test(r&&r.key||'');
  /* Propias de cada equipo: no se respaldan ni se cambian al restaurar. Entre ellas, la sesión de la nube. Tampoco va la base
     chiaplast-envios-v1, lo que la nube ya recibió: lo restaurado se manda otra vez y allá no se repite. Ni los cambios de
     pendientes sin confirmar: restaurar no los manda ni los pierde. */
  const DEL_EQUIPO=['mtto_session','mtto_user','mtto_sidebar_collapsed','mtto_ultimo_respaldo','mtto_respaldo_desde','mtto_respaldo_aviso','mtto_conteo_version','mtto_restauracion_marca','mtto_tablet','mtto_notas_avisadas','mtto_nube','mtto_nube_envio','mtto_nube_pendientes'];
  /* Solo lo que es de la app. */
  const esClave=k=>typeof k==='string'&&/^(mtto_|chiaplast[_-])/.test(k)&&!DEL_EQUIPO.includes(k);
  const URL_EVIDENCIA='https://appassets.androidplatform.net/evidence/';
  const NOMBRE_EVIDENCIA=/^evidence_[A-Za-z0-9._*+-]+$/;

  const pedir=r=>new Promise((ok,mal)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>mal(r.error||new Error('Falló la lectura local.'))});
  function abrir(base){
    return new Promise((ok,mal)=>{
      if(typeof indexedDB==='undefined'||!indexedDB){mal(new Error('Este dispositivo no permite leer las fotografías guardadas.'));return}
      const r=indexedDB.open(base.nombre,1);
      r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(base.almacen))r.result.createObjectStore(base.almacen,{keyPath:base.id})};
      r.onsuccess=()=>ok(r.result);r.onerror=()=>mal(r.error||new Error('No se pudieron leer las fotografías guardadas.'));
    });
  }
  async function leerBase(base,rango){const db=await abrir(base);try{return (await pedir(db.transaction(base.almacen,'readonly').objectStore(base.almacen).getAll(rango)))||[]}finally{db.close()}}
  function leerClaves(){
    const o={};
    for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(esClave(k))o[k]=localStorage.getItem(k)}
    return o;
  }
  /* sinFotos: para contar, no hace falta cargar las fotos de los preventivos ya liberados. */
  async function leerTodo(sinFotos){
    const claves=leerClaves();
    return {claves,fotos:await leerBase(BASES.fotos),notas:await leerBase(BASES.notas),preventivos:await leerBase(BASES.preventivos,sinFotos?IDBKeyRange.bound('preventivo|','preventivo|\uffff'):undefined)};
  }

  /* Suma FNV-1a de 32 bits sobre todo el texto, renglón por renglón. */
  function sumador(){
    let h=0x811c9dc5,lineas=0,largo=0;
    return {agregar(l){for(let i=0;i<l.length;i++)h=Math.imul(h^l.charCodeAt(i),0x01000193);h=Math.imul(h^10,0x01000193);lineas++;largo+=l.length+1},
      get estado(){return {lineas,largo,suma:(h>>>0).toString(16).padStart(8,'0')}}};
  }
  const renglon=o=>JSON.stringify(o).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));

  /* Nombres de los archivos nativos mencionados en cualquier texto guardado. */
  function evidencias(datos){
    const s=new Set(),ver=t=>{let i=0;while((i=t.indexOf(URL_EVIDENCIA,i))>=0){i+=URL_EVIDENCIA.length;const m=/^[A-Za-z0-9._%*+-]+/.exec(t.slice(i,i+200));if(m){let n=m[0];try{n=decodeURIComponent(n)}catch(e){}if(NOMBRE_EVIDENCIA.test(n))s.add(n)}}};
    const andar=x=>{if(typeof x==='string')ver(x);else if(x&&typeof x==='object')Object.values(x).forEach(andar)};
    andar(datos.claves);andar(datos.fotos);andar(datos.notas);andar(datos.preventivos);return [...s].sort();
  }

  const lista=(claves,k)=>{try{const v=JSON.parse(claves[k]||'[]');return Array.isArray(v)?v.filter(Boolean):[]}catch(e){return[]}};
  const objeto=(claves,k)=>{try{const v=JSON.parse(claves[k]||'{}');return v&&typeof v==='object'?v:{}}catch(e){return{}}};
  /* Cuántas cosas hay. Se usa igual para el equipo y para el archivo, para poder compararlos. */
  function contar(d){
    const c=d.claves,ks=Object.keys(c),largo=a=>Array.isArray(a)?a.length:0;
    const borradores=ks.filter(k=>/^mtto_draft(_|$)/.test(k)).map(k=>objeto(c,k)).filter(x=>Object.keys(x).length);
    const deFoto=p=>Array.isArray(p)?p.length:p&&typeof p==='object'?largo(p.before)+largo(p.after):0;
    const especiales=lista(c,'chiaplast_special_works_v1'),semanas=objeto(c,'mtto_weekly_calendar_v1');
    const lote=lista(c,'mtto_daily_batch');
    return {
      folios:lista(c,'mtto_hist').length,
      preventivos:new Set((d.preventivos||[]).filter(r=>r.registro&&!r.registro.baja).map(r=>r.id)).size,
      borradores:borradores.length,
      firmas:borradores.reduce((n,b)=>n+[...Object.values(b.signatures||{}),b.ccmSig,b.respSig].filter(Boolean).length,0),
      recorrido:lote.length,
      especiales:especiales.length,
      calendario:Object.values(semanas).reduce((n,a)=>n+largo(a),0)+lista(c,'mtto_preventive_calendar').length,
      tablero:ks.filter(k=>k.indexOf('mtto_pm_board_')===0).reduce((n,k)=>n+Object.keys(objeto(c,k).done||{}).length,0),
      refacciones:ks.filter(k=>k.indexOf('mtto_parts_')===0).length,
      tareas:lista(c,'mtto_kanban').length,
      recordatorios:lista(c,'mtto_reminders').length,
      notas:d.notas.length,
      fotos:d.fotos.reduce((n,r)=>n+deFoto(r&&r.photos),0)+d.notas.reduce((n,r)=>n+deFoto(r&&r.photos),0)+especiales.reduce((n,x)=>n+deFoto(x.photos),0)
    };
  }
  const NOMBRES={folios:'Folios del historial',preventivos:'Preventivos registrados',borradores:'Formatos en curso',firmas:'Firmas en formatos en curso',recorrido:'Máquinas en el recorrido diario',especiales:'Trabajos especiales',calendario:'Programados en calendario',tablero:'Marcas del tablero anterior',refacciones:'Listas de refacciones',tareas:'Tareas',recordatorios:'Recordatorios',notas:'Notas',fotos:'Fotografías'};

  function aBase64(buf){
    const b=new Uint8Array(buf),paso=0x8000-(0x8000%3);let r='';
    for(let i=0;i<b.length;i+=paso)r+=btoa(String.fromCharCode.apply(null,b.subarray(i,i+paso)));
    return r;
  }
  /* null solo si el archivo de verdad no está o está vacío. Otra falla se reintenta y, si sigue, detiene el respaldo:
     es peor uno que se da por bueno y le falta una foto. */
  async function leerEvidencia(n){
    for(let intento=1;;intento++){
      try{
        const r=await fetch(URL_EVIDENCIA+encodeURIComponent(n));
        if(r.status===404)return null;
        if(!r.ok)throw new Error('HTTP '+r.status);
        const b=await (await r.blob()).arrayBuffer();return b.byteLength?aBase64(b):null;
      }catch(e){
        if(intento>=3)throw new Error('No se pudo leer la fotografía '+n+'.');
        await new Promise(ok=>setTimeout(ok,300));
      }
    }
  }

  /* Escribe el respaldo en `escribir(texto)`, que puede ser asíncrona. Si algo falla, lanza el error. */
  async function exportar(escribir,{version='',avance}={}){
    const d=await leerTodo(),conteo=contar(d),nombres=evidencias(d),s=sumador();let faltan=0;
    const poner=async o=>{const l=renglon(o);s.agregar(l);await escribir(l+'\n')};
    await poner({t:'inicio',formato:FORMATO,v:V,version,esquema:Number(d.claves.mtto_schema_version)||0,creado:new Date().toISOString(),conteo});
    for(const k of Object.keys(d.claves))await poner({t:'clave',k,v:d.claves[k]});
    for(const r of d.fotos)await poner({t:'foto',r});
    for(const r of d.preventivos)await poner({t:'foto',r});
    for(const r of d.notas)await poner({t:'nota',r});
    let i=0;
    for(const n of nombres){
      if(avance)avance(++i,nombres.length);
      const b=await leerEvidencia(n);
      if(b)await poner({t:'evidencia',n,b});else{faltan++;await poner({t:'falta',n})}
    }
    const e=s.estado;const l=renglon({t:'fin',...e});await escribir(l+'\n');
    return {conteo,faltan,evidencias:nombres.length-faltan,bytes:e.largo+l.length+1};
  }
  const sello=(f=new Date())=>{const p=n=>String(n).padStart(2,'0');return f.getFullYear()+'-'+p(f.getMonth()+1)+'-'+p(f.getDate())+'_'+p(f.getHours())+p(f.getMinutes())+p(f.getSeconds())};
  return {FORMATO,V,BASES,esPreventivo,esClave,URL_EVIDENCIA,NOMBRE_EVIDENCIA,NOMBRES,pedir,abrir,leerBase,leerClaves,leerTodo,sumador,renglon,evidencias,contar,exportar,sello};
})();

const nativo=window.ChiaplastNative,TROZO=3*1024*1024,base='Rescate_Informes_'+RespaldoNucleo.sello();
if(!nativo||typeof nativo.saveReport!=='function'){console.error('Esta app no puede guardar archivos.');return}
let cola='',parte=0;
const guardar=t=>{const nombre=base+'.parte'+String(++parte).padStart(3,'0')+'.json';if(nativo.saveReport(nombre,'application/json',btoa(t))!=='ok')throw new Error('No se pudo guardar '+nombre)};
try{
  const r=await RespaldoNucleo.exportar(t=>{cola+=t;while(cola.length>=TROZO){guardar(cola.slice(0,TROZO));cola=cola.slice(TROZO)}},{version:'rescate'});
  if(cola)guardar(cola);
  console.log('LISTO. '+parte+' archivo(s) en Descargas/Chiaplast, desde '+base+'.parte001.json');
  console.table(r.conteo);
  if(r.faltan)console.warn(r.faltan+' fotografía(s) ya no estaban en el dispositivo.');
  return r;
}catch(e){console.error('NO SE COMPLETÓ. Borra de Descargas los archivos '+base+' y vuelve a intentar.',e)}
})();
