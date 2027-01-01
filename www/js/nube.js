/* ===== Nube: sesión de la tablet y peticiones =====
   Habla con el proyecto de Supabase sin librerías. Aquí no se decide qué se manda ni cuándo (eso es envios.js).
   La contraseña no se guarda nunca: solo se usa para pedir la sesión. La sesión vive en KEYS.nube, es de esta tablet
   y no va en el respaldo. Usa fetch y Date tal como estén al llamarlos: en las pruebas se cambian por otros.
   Cada falla lleva su `tipo`: red (sin internet), nube (contestó mal; se reintenta), vencida (hay que volver a entrar),
   permiso (la cuenta no es de una tablet activa), sinBuzon (la nube no está preparada) y datos (no aceptó lo que se mandó). */
const Nube=(()=>{
  const LIMITE=30000,MARGEN=60000;
  /* SHA-256 del nombre del proyecto de trabajo. La versión de prueba lo compara para no conectarse a él, sin traerlo escrito. */
  const TRABAJO='402082b1560d2dc330d9f7943f9d29f496c8bea022f321efd9ba69bf5f9cc144';
  const falla=(tipo,mensaje='')=>Object.assign(new Error(mensaje||tipo),{tipo});
  let enMemoria=null,renovando=null;const revisadas=new Map();

  /* ---------- Sesión guardada ---------- */
  const guardada=()=>{try{const s=JSON.parse(localStorage.getItem(KEYS.nube)||'null');return s&&s.url&&s.clave?s:null}catch(e){return null}};
  function guardar(s){try{localStorage.setItem(KEYS.nube,JSON.stringify(s));enMemoria=null;return true}catch(e){return false}}
  /* Si la sesión renovada no cupo, se usa desde la memoria mientras la app siga abierta. */
  function sesion(){const s=guardada();return s&&enMemoria&&enMemoria.de===s.refresh?enMemoria.s:s}
  function olvidar(){enMemoria=null;try{localStorage.removeItem(KEYS.nube)}catch(e){}}

  /* ---------- Direcciones ---------- */
  async function huella(t){
    if(!globalThis.crypto||!crypto.subtle)throw falla('direccion','Este equipo no puede comprobar la dirección.');
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].map(b=>b.toString(16).padStart(2,'0')).join('');
  }
  /* Solo para la versión de prueba. Devuelve la dirección limpia o lanza el motivo. */
  async function direccionDePrueba(texto){
    const u=String(texto||'').trim().replace(/\/+$/,'');
    if(/^http:\/\/localhost:\d{2,5}$/i.test(u))return u.toLowerCase();
    const m=/^https:\/\/([a-z0-9]{20})\.supabase\.co$/i.exec(u);
    if(!m)throw falla('direccion','La dirección debe ser como https://nombre-del-proyecto.supabase.co');
    if(await huella(m[1].toLowerCase())===TRABAJO)throw falla('direccion','Esa es la nube de trabajo. La versión de prueba no se conecta a ella.');
    return u.toLowerCase();
  }
  /* Las que dan permiso para todo nunca van en una app. */
  function esSecreta(c){
    if(/^sb_secret_/i.test(c))return true;
    try{return JSON.parse(atob(c.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='service_role'}catch(e){return false}
  }
  /* Se revisa también la que ya estaba guardada: copiar-a-prueba.bat trae los datos de la app de trabajo, con todo y su sesión. */
  async function permitida(url){
    if(!NUBE_CONFIG.prueba)return url===NUBE_CONFIG.url;
    if(!revisadas.has(url))revisadas.set(url,await direccionDePrueba(url).then(()=>true,()=>false));
    return revisadas.get(url);
  }

  /* ---------- Peticiones ---------- */
  async function pedir(s,ruta,{token=s.access,metodo='POST',cuerpo}={}){
    if(!await permitida(s.url))throw falla('direccion','Esta versión no se conecta a esa nube.');
    const corte=new AbortController(),t=setTimeout(()=>corte.abort(),LIMITE);let r,texto;
    try{
      r=await fetch(s.url+ruta,{method:metodo,headers:{apikey:s.clave,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
        ...(cuerpo===undefined?{}:{body:JSON.stringify(cuerpo)}),signal:corte.signal,cache:'no-store',credentials:'omit'});
      texto=await r.text();
    }catch(e){throw falla('red')}finally{clearTimeout(t)}
    let d=null;try{d=JSON.parse(texto)}catch(e){}
    if(r.status===408||r.status===429||r.status>=500)throw Object.assign(falla('nube'),{estado:r.status});
    /* Una página de «acepte las condiciones» de una red abierta también contesta: no es la nube. */
    if(!d||typeof d!=='object')throw falla('red');
    return {estado:r.status,d};
  }
  function motivo({estado,d}){
    const c=String(d.code||'');
    if(estado===403)return Object.assign(falla('permiso'),{detalle:String(d.message||'')});
    if(estado===404&&c==='PGRST202')return falla('sinBuzon');
    /* Solo es culpa de los datos si lo dice la base (22xxx, 23xxx) o si pesan de más. Lo demás se reintenta. */
    if(estado===413||/^2[23]/.test(c))return falla('datos',estado===413?'pesa más de lo permitido':String(d.message||''));
    return falla('nube');
  }

  /* ---------- Entrar y renovar ---------- */
  const conTokens=(s,d)=>({...s,access:d.access_token,refresh:d.refresh_token,vence:Date.now()+(Number(d.expires_in)||3600)*1000,usuario:d.user&&d.user.id||s.usuario||''});
  const traeTokens=d=>typeof d.access_token==='string'&&typeof d.refresh_token==='string';
  /* Devuelve la sesión sin guardarla: falta saber si la cuenta es de una tablet. */
  async function entrar(url,clave,correo,contrasena){
    const s={url,clave,correo},r=await pedir(s,'/auth/v1/token?grant_type=password',{token:'',cuerpo:{email:correo,password:contrasena}});
    if(r.estado===200&&traeTokens(r.d))return conTokens(s,r.d);
    throw falla('clave',r.estado===401?'La nube no reconoce la clave de esta app.':r.d.error_code&&r.d.error_code!=='invalid_credentials'?'La nube no dejó entrar a esa cuenta.':'El correo o la contraseña no son correctos.');
  }
  /* La nube da un permiso nuevo en cada renovación. Si la respuesta se pierde, el anterior todavía sirve: por eso solo se
     da por vencida la sesión cuando la nube lo dice, nunca por falta de red. `usado` es el acceso que ya no sirvió. */
  function renovar(usado){
    const s=sesion();if(!s||s.vencida)return Promise.reject(falla('vencida'));
    if(s.access!==usado)return Promise.resolve(s); // otra ventana ya la renovó
    return renovando=renovando||(async()=>{
      const r=await pedir(s,'/auth/v1/token?grant_type=refresh_token',{token:'',cuerpo:{refresh_token:s.refresh}}),hoy=sesion();
      /* Mientras tanto se desconectó, o entró otra cuenta: lo que llegó ya no es de nadie. */
      if(!hoy||hoy.refresh!==s.refresh){if(hoy&&!hoy.vencida)return hoy;throw falla('vencida')}
      if(r.estado===200&&traeTokens(r.d)){const n=conTokens(hoy,r.d);if(!guardar(n))enMemoria={de:guardada().refresh,s:n};return n}
      if(r.estado===400||r.estado===401){const v={...hoy,access:'',refresh:'',vencida:true};if(!guardar(v))enMemoria={de:guardada().refresh,s:v};throw falla('vencida')}
      throw falla('nube');
    })().finally(()=>{renovando=null});
  }
  /* Petición con la sesión guardada: la renueva antes de que venza, o una vez si la nube contesta 401. */
  async function llamar(ruta,opciones){
    let s=sesion();if(!s||s.vencida)throw falla('vencida');
    if(Date.now()>s.vence-MARGEN)s=await renovar(s.access);
    let r=await pedir(s,ruta,opciones);
    if(r.estado===401){s=await renovar(s.access);r=await pedir(s,ruta,opciones)}
    if(r.estado>=200&&r.estado<300)return r.d;
    throw motivo(r);
  }
  const deSenal=pendientes=>({p_equipo:claveTablet(),p_version:appVersion(),p_pendientes:pendientes});
  /* Primera señal, con la sesión todavía sin guardar. */
  async function probar(s){const r=await pedir(s,'/rest/v1/rpc/chiaplast_tablet_senal',{cuerpo:deSenal(0)});if(r.estado===200)return r.d;throw motivo(r)}
  const senal=pendientes=>llamar('/rest/v1/rpc/chiaplast_tablet_senal',{cuerpo:deSenal(pendientes)});
  const enviar=envios=>llamar('/rest/v1/rpc/chiaplast_tablet_enviar',{cuerpo:{p_equipo:claveTablet(),p_version:appVersion(),p_envios:envios}});

  /* Siempre la lista completa de pendientes. areas: null = todas. suena: si aquí un aviso puede sonar; null = no se sabe. */
  const pendientes=(areas,suena=null)=>llamar('/rest/v1/rpc/chiaplast_tablet_pendientes',{cuerpo:{p_areas:areas,p_suena:suena}});

  /* ---------- Versión nueva ---------- */
  const avisoVersion=()=>llamar('/storage/v1/object/authenticated/chiaplast-versiones/informes.json',{metodo:'GET'});
  async function enlaceVersion(archivo){
    const d=await llamar('/storage/v1/object/sign/chiaplast-versiones/'+encodeURIComponent(archivo),{cuerpo:{expiresIn:300}});
    if(!/^\/object\/sign\//.test(d.signedURL||''))throw falla('nube');
    return sesion().url+'/storage/v1'+d.signedURL;
  }
  return {falla,sesion,guardar,olvidar,permitida,direccionDePrueba,esSecreta,entrar,probar,senal,enviar,pendientes,avisoVersion,enlaceVersion};
})();
