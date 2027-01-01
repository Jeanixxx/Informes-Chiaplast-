/* ===== Registro de preventivo: un preventivo se escribe una vez =====
   Aquí solo hay cuentas: recibe datos y devuelve datos, sin pantalla ni almacenamiento (eso es preventivos.js).
   La forma del registro y las reglas de cuenta son las mismas en Chiaplast Statistics; si cambian, cambian en las dos.
   '' y null quieren decir «sin dato». Nunca se pone 0 porque falte el dato. */
const Registro=(()=>{
  const FORMATO='chiaplast-preventivos',V=1;
  const PUNTO=['OK','Falla','N/A'],PRUEBA=['OK','NO'];
  /* Renglones del reporte que no son puntos de la lista, por si un folio anterior los trae después de ella. */
  const NO_PUNTO=/^(Observaciones|Comentarios|Visto bueno|Estado de máquina|Responsable|Firma|Encargado|Reportó|Quién|Liberó|Fotografías)/;
  /* El nombre que pone la app cuando nadie se ha identificado no dice quién fue. */
  const persona=v=>{const t=String(v||'').trim();return t==='—'||t==='Usuario local'?'':t};
  const numero=v=>{const t=String(v==null?'':v).trim().replace(',','.');return t!==''&&Number.isFinite(Number(t))?Number(t):null};
  const dos=n=>String(n).padStart(2,'0');
  const nuevo=x=>({v:V,id:'',folio:'',revision:1,maquinaId:'',fecha:'',hora:'',inicio:null,fin:null,minutos:null,estado:'liberada',resultado:'',ccm:'',hizo:'',libero:'',
    puntos:[],mediciones:[],pruebas:[],grasera:null,hz:null,fallas:0,piezas:[],observaciones:'',comentarios:'',
    firmas:{ccm:false,responsable:false,produccion:false},fotos:0,origen:'informes',creado:'',modificado:'',baja:false,...x});
  const noLiberada=(resultado,ccm)=>/^No funciona/i.test(resultado||'')||/^No aprobado/i.test(ccm||'');
  const enFalla=c=>c.pruebas.filter(p=>p.resultado==='NO').concat(c.puntos.filter(p=>p.resultado==='Falla')).map(p=>p.punto);
  const fallasDe=c=>enFalla(c).length;

  /* Puntos, lecturas, pruebas y grasera, leídos de las filas del reporte (nuevas o de un folio anterior). */
  function capturado(filas){
    const r={puntos:[],mediciones:[],pruebas:[],grasera:null};let zona='';
    (filas||[]).forEach(f=>{
      const a=String(f[0]||''),b=String(f[1]==null?'':f[1]).trim(),t=f[2];
      if(t===1){zona=a;if(/^USO DE LA GRASERA$/i.test(a))r.grasera=[];return}
      if(t||!zona||NO_PUNTO.test(a)||/^(Refacciones usadas|Evidencia fotográfica|Mediciones diarias)$/i.test(zona))return;
      if(/^Temperatura y consumo$/i.test(zona)){
        const [temp,amp]=b.split('·'),n=x=>numero(String(x||'').replace(/°\s*C|A\s*$/gi,''));r.mediciones.push({punto:a,temp:n(temp),amp:n(amp)});return;
      }
      if(r.grasera&&/^USO DE LA GRASERA$/i.test(zona)){const p=/^Punto (\d+)$/.exec(a);if(p&&/^S[IÍ]$/i.test(b))r.grasera.push(+p[1]);return}
      const de=l=>l.find(x=>x.toUpperCase()===b.toUpperCase())||'',vacio=!b||b==='—'||/^Sin revisar$/i.test(b);
      if(/^Prueba operativa$/i.test(zona)){if(de(PRUEBA)||vacio)r.pruebas.push({punto:a,resultado:de(PRUEBA)});return}
      if(!de(PUNTO)&&!vacio)return;
      /* «10. Pruebas de funcionamiento» es zona y punto a la vez: no cuelga de la zona anterior. */
      const limpio=x=>x.replace(/^\d+\.\s*/,''),solo=/^\d+\.\s/.test(a);
      r.puntos.push({zona:limpio(solo?a:zona),punto:limpio(a),resultado:de(PUNTO)});
    });
    return r;
  }
  function piezasDe(filas){
    const r=[];let dentro=false;
    (filas||[]).forEach(f=>{
      if(f[2]===1){dentro=/^Refacciones usadas$/i.test(f[0]);return}
      if(dentro&&!f[2]&&!/^Sin refacciones registradas$/i.test(f[0]))r.push({nombre:String(f[0]),cantidad:numero(f[1])});
    });
    return r;
  }
  /* «1 día(s) 2 h 30 min» → 1590. Sin texto que se entienda: null. */
  function minutosDe(t){
    const n=re=>{const m=re.exec(String(t||''));return m?+m[1]:null},d=n(/(\d+)\s*día/i),h=n(/(\d+)\s*h\b/i),m=n(/(\d+)\s*min/i);
    return d===null&&h===null&&m===null?null:(d||0)*1440+(h||0)*60+(m||0);
  }
  const fechaDe=t=>{const m=/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ ,]+(\d{1,2}):(\d{2}))?/.exec(String(t||''));return m?{fecha:m[3]+'-'+dos(m[2])+'-'+dos(m[1]),hora:m[4]?dos(m[4])+':'+m[5]:''}:{fecha:'',hora:''}};
  const instante=(fecha,hora)=>{const d=new Date(fecha+'T'+(hora||'12:00'));return fecha&&!isNaN(d)?d.toISOString():''};

  /* ---------- Folios anteriores (mtto_hist) ---------- */
  const esPreventivo=r=>!!r&&(r.k==='preventive'||(!r.k&&!/^Diario/.test(r.a||'')&&!/^LOTE-/.test(r.n||'')));
  function deHistorial(r){
    const filas=Array.isArray(r.rows)?r.rows:[],v=t=>{const f=filas.find(x=>x[0]===t&&x[2]!==1);const s=f?String(f[1]==null?'':f[1]).trim():'';return s==='—'?'':s};
    const w=fechaDe(r.w),d=fechaDe(v('Fecha')),fecha=d.fecha||w.fecha,hora=v('Hora')||w.hora,momento=t=>{const x=fechaDe(v(t));return x.fecha&&x.hora?x.fecha+'T'+x.hora:null};
    const c=capturado(filas),maquina=maquinasDe(r)[0]||'',cuantas=t=>parseInt(v(t),10)||0,firma=t=>/capturada/i.test(v(t)),hecho=instante(fecha,hora);
    const resultado=v('Estado de máquina en línea').replace(/^No especificado$/,''),ccm=v('Visto bueno de CCM').replace(/^Pendiente$/,'');
    return nuevo({id:'historial:'+[r.folio||r.id||'',maquina||r.m||r.a||'',fecha+(hora?'T'+hora:'')].join(':'),folio:String(r.folio||r.id||''),maquinaId:maquina,fecha,hora,
      inicio:momento('Inicio de mantenimiento'),fin:momento('Parada / término de mantenimiento'),minutos:minutosDe(v('Tiempo muerto total')),
      estado:noLiberada(resultado,ccm)?'no_liberada':'liberada',resultado,ccm,hizo:persona(v('Quién lo hizo')||v('Reportó')),libero:persona(v('Liberó')),
      ...c,hz:numero(v('Frecuencia del motor principal').replace(/Hz/i,'')),fallas:fallasDe(c),piezas:piezasDe(filas),
      observaciones:[v('Observaciones del mantenimiento'),v('Observaciones')].filter(Boolean).join('\n'),comentarios:v('Comentarios de liberación final'),
      firmas:{ccm:firma('Firma CCM'),responsable:firma('Firma Responsable'),produccion:firma('Firma Encargado de producción')},
      fotos:cuantas('Fotografías antes')+cuantas('Fotografías después')+cuantas('Fotografías de refacciones'),
      origen:'historial',creado:hecho,modificado:hecho,...(/^CORRECTIVO$/i.test(v('Tipo'))?{tipo:'correctivo'}:{})});
  }
  /* Todo el historial, con su identificador. Dos folios idénticos en todo siguen siendo dos. */
  function traducir(historial){
    const veces={};
    return [...historial].reverse().filter(r=>esPreventivo(r)&&!r.captura).map(r=>{
      const x=deHistorial(r);veces[x.id]=(veces[x.id]||0)+1;if(veces[x.id]>1)x.id+='#'+veces[x.id];return {registro:x,origen:r};
    });
  }

  /* ---------- Tablero anterior (mtto_pm_board_AAAA-MM) y marcas a mano ---------- */
  function deTablero(mes,hechas){
    return Object.keys(hechas||{}).map(k=>{
      const maquina=MAQUINA.has(k)?k:PM_BOARD_RENAMES[k]||'',x=hechas[k]||{};
      if(!maquina)return null;
      const t=Number(x.t)>0?new Date(Number(x.t)).toISOString():instante(x.d,'');
      return nuevo({id:'tablero:'+mes+':'+maquina,maquinaId:maquina,fecha:String(x.d||''),origen:'tablero',creado:t,modificado:t});
    }).filter(Boolean);
  }
  const aMano=(maquina,fecha,ahora)=>nuevo({id:'mano:'+fecha+':'+maquina,maquinaId:maquina,fecha,origen:'mano',creado:ahora,modificado:ahora});
  const conFolio=r=>r.origen!=='mano'&&r.origen!=='tablero';
  /* Lo guardado manda sobre la marca vieja del mismo identificador: así se quita una. */
  const conTablero=(guardados,viejos)=>{const ya=new Set(guardados.map(r=>r.id));return guardados.concat(viejos.filter(r=>!ya.has(r.id)))};

  /* ---------- Cuentas ---------- */
  const orden=(a,b)=>conFolio(a)-conFolio(b)||String(a.fecha+(a.hora||'')).localeCompare(b.fecha+(b.hora||''))||String(a.modificado||'').localeCompare(b.modificado||'');
  /* {maquinaId: {hecha, noLiberada}} entre dos fechas, las dos incluidas. Con folio y marca, manda el folio. */
  function entre(lista,desde,hasta){
    const r=new Map();
    lista.forEach(x=>{
      if(x.baja||x.tipo==='correctivo'||!x.maquinaId||!(x.fecha>=desde&&x.fecha<=hasta))return;
      const q=r.get(x.maquinaId)||{},k=x.estado==='liberada'?'hecha':'noLiberada';
      if(!q[k]||orden(q[k],x)<=0)q[k]=x;r.set(x.maquinaId,q);
    });
    return r;
  }
  const mes=(lista,m)=>entre(lista,m+'-01',m+'-31');
  function semana(lista,lunes){
    const [a,b,c]=lunes.split('-').map(Number),d=new Date(a,b-1,c+6);
    return entre(lista,lunes,d.getFullYear()+'-'+dos(d.getMonth()+1)+'-'+dos(d.getDate()));
  }

  /* ---------- Archivo para Statistics ---------- */
  /* grupos: [[revisión 1, revisión 2…], …]. Lleva la última y dentro las anteriores. */
  function archivo(grupos,{equipo,creado}){
    const registros=grupos.filter(g=>g.length&&g[0].tipo!=='correctivo').map(g=>{const s=[...g].sort((a,b)=>a.revision-b.revision),u=s.pop();return {...u,anteriores:s}})
      .sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.folio.localeCompare(b.folio)||a.id.localeCompare(b.id));
    return {formato:FORMATO,v:V,creado,equipo,total:registros.length,registros};
  }

  /* Huella de lo capturado: dice si de verdad cambió algo entre una revisión y otra. */
  function huella(registro,filas,firmas,fotos){
    const {id,folio,revision,creado,modificado,...r}=registro;
    const t=JSON.stringify([r,(filas||[]).filter(f=>f[2]!==5),firmas,fotos]);let h=0x811c9dc5;
    for(let i=0;i<t.length;i++)h=Math.imul(h^t.charCodeAt(i),0x01000193);return (h>>>0).toString(16)+'.'+t.length;
  }
  /* La firma son 30,000 puntos casi todos blancos: se guardan los tramos blancos contados. */
  function apretar(hex){let o='',n=0;const sale=()=>{o+=n>2?'('+n.toString(36)+')':'ff'.repeat(n);n=0};for(let i=0;i<hex.length;i+=2){const p=hex.slice(i,i+2);if(p==='ff')n++;else{sale();o+=p}}sale();return o}
  const soltar=t=>String(t||'').replace(/\(([0-9a-z]+)\)/g,(_,n)=>'ff'.repeat(parseInt(n,36)));

  return {FORMATO,V,nuevo,persona,numero,noLiberada,enFalla,fallasDe,capturado,piezasDe,minutosDe,esPreventivo,deHistorial,traducir,deTablero,aMano,conFolio,conTablero,entre,mes,semana,archivo,huella,apretar,soltar};
})();
