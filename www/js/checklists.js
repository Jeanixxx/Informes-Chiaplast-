/* ===== Listas de revisión =====
   Puntos y lecturas de cada lista. Qué lista lleva cada equipo está en LISTA_POR_TIPO. */
/* Extrusoras (E1 y E2) */
const ZONAS=['Zona 1','Zona 2','Zona 3','Zona 4 (Porta malla)','Zona 5 (Porta malla)','Zona 6 (Porta malla)','Codo Portamalla','Cabezal','Motor Principal'];
const SOPL=['Soplador 1','Soplador 2','Soplador 3','Soplador 4','Luminaria'];
const DAILY_POINTS=['Zona 1','Zona 2','Zona 3','Zona 4 (Porta malla)','Zona 5 (Porta malla)','Motor Principal'];
const EXT_CHECK=[
  ['ZONA MECÁNICA',['ESTADO DE LOS RODILLOS','ESTADO DE LOS BALEROS DE LOS RODILLOS','ESTADO DE LAS CHUMACERAS','ESTADO DE LAS BANDAS','ESTADO DE LOS MOTORES','ESTADO DE LOS BALEROS DE LOS MOTORES','ESTADO DE LOS REDUCTORES','ESTADO DEL ACEITE DE LOS REDUCTORES DE LOS MOTORES','ESTADO DEL CABEZAL','ESTADO DEL DADO DEL CABEZAL','ESTADO DE LOS PLATOS DE AIRE','ESTADO DE LOS CONDUCTOS DE LOS PLATOS DE AIRE','ESTRUCTURA Y TORNILLERÍA','ESTADO DE HUSILLO Y CAÑON','ESTADO DEL PORTAMALLA','ESTADO DE LAS POLEAS','ESTADO DE LAS CUCHILLAS (RF)']],
  ['ZONA NEUMÁTICA E HIDRÁULICA',['ESTADO DE LOS PISTONES','ESTADO DE LAS VÁLVULAS','ESTADO DE LAS MANGUERAS','ESTADO DEL ACEITE','ESTADO DE LA UNIDAD DE MANTENIMIENTO','ESTADO DE LOS SELLOS Y CONEXIONES']],
  ['ZONA ELÉCTRICA',['ESTADO DE LOS CABLES Y TERMINALES','ESTADO DE LOS CONTACTORES','ESTADO DE LAS PASTILLAS TÉRMICAS','ESTADO DE LOS GUARDAMOTORES','ESTADO DE LOS ESTADOS SÓLIDOS','ESTADO DE LOS PIROMETROS','ESTADO DEL INVERSOR','ESTADO DE LAS PISTAS DE BRONCE','ESTADO DE LA CAJA DE ALIMENTACIÓN DEL CABEZAL','ESTADO DE LOS SOPLADORES','ESTADO DEL PLC','ESTADO DE LAS RESISTENCIAS']]
];
/* CAM, IMP, DIM y BSL */
const MQ=[
 ['Sistema neumático',['Nivel y calidad del aceite del sistema','Fugas y ajuste del sistema completo de aire','Pruebas de respuesta de electroválvulas']],
 ['Motor y transmisión',['Cables expuestos','Rodamientos y guardas funcionando bien']],
 ['Cadenas y bandas',['Levas y opresores bien sujetos','Alineación de cadenas y piñones']],
 ['Rodillos y guías',['Rótulas bien puestas','Pandeos, desgaste o golpes en los ejes']],
 ['Sistema eléctrico',['Sopleteo de tablero y módulos eléctricos','Revisión de resistencias y termopares']],
 ['Sistema electrónico',['Limpieza de la óptica','Reajuste de conectores de los módulos']],
 ['Lubricación general',['Rodamientos lineales y chumaceras','Cadenas y engranajes']],
 ['Tornillería y estructura',['Tornillos completos','Vibración o estructura mal ajustada']],
 ['Limpieza general',['Charcos de aceite, sopleteo y barrido de la zona de la máquina']],
 ['Pruebas de funcionamiento',[]]
];
const CAM_CHECK=[
  ['ZONA MECÁNICA',['ESTADO DE RODILLOS','ESTADO DE CABEZAL SUPERIOR E INFERIOR','ESTADO DE ROTULAS','ESTADO DE ESTRUCTURA Y TORNILLERÍA','ESTADO DE LA BANDA','ESTADO DE BALEROS','ESTADO DEL MOTOR','ESTADO DE LA MEDIA LUNA','ESTADO DEL CHUC','ESTADO DE LAS CUCHILLAS','ESTADO DEL PISADOR']],
  ['ZONA NEUMÁTICA E HIDRÁULICA',['ESTADO DE LOS PISTONES','ESTADO DE LAS VÁLVULAS','ESTADO DE LAS MANGUERAS','ESTADO DEL ACEITE','ESTADO DE LAS ELECTROVÁLVULAS','ESTADO DEL CHILLER']],
  ['ZONA ELÉCTRICA',['ESTADO DE LOS CABLES Y TERMINALES','ESTADO DE LOS CONTACTORES','ESTADO DE LAS PASTILLAS TÉRMICAS','ESTADO DE LOS GUARDAMOTORES','ESTADO DE LOS ESTADOS SÓLIDOS','ESTADO DE LOS PIROMETROS','ESTADO DEL INVERSOR','ESTADO DEL PLC','ESTADO DE LAS RESISTENCIAS','ESTADO DEL DISPLAY','ESTADO DE SENSORES','ESTADO FOTOCELDAS']]
];
const DIM_CHECK=[
  ['ZONA MECÁNICA',[
    'ESTADO DE RODILLOS',
    'ESTADO DE CABEZAL SUPERIOR E INFERIOR',
    'ESTADO DE ROTULAS',
    'ESTADO DE ESTRUCTURA Y TORNILLERÍA',
    'ESTADO DE LA BANDA',
    'ESTADO DE BALEROS',
    'ESTADO DEL MOTOR',
    'ESTADO DE LA MEDIA LUNA',
    'ESTADO DEL CHUC',
    'ESTADO DE LAS CUCHILLAS',
    'ESTADO DEL PISADOR'
  ]],
  ['ZONA NEUMÁTICA E HIDRÁULICA',[
    'ESTADO DE LOS PISTONES',
    'ESTADO DE LAS VÁLVULAS',
    'ESTADO DE LAS MANGUERAS',
    'ESTADO DEL ACEITE',
    'ESTADO DE LAS ELECTROVÁLVULAS',
    'ESTADO DEL CHILLER'
  ]],
  ['ZONA ELÉCTRICA',[
    'ESTADO DE LOS CABLES Y TERMINALES',
    'ESTADO DE LOS CONTACTORES',
    'ESTADO DE LAS PASTILLAS TÉRMICAS',
    'ESTADO DE LOS GUARDAMOTORES',
    'ESTADO DE LOS ESTADOS SÓLIDOS',
    'ESTADO DE LOS PIROMETROS',
    'ESTADO DEL INVERSOR',
    'ESTADO DEL PLC',
    'ESTADO DE LAS RESISTENCIAS',
    'ESTADO DEL DISPLAY',
    'ESTADO DE SENSORES',
    'ESTADO FOTOCELDAS'
  ]]
];
const GREASE_N=47;
/* medidas: renglones de temperatura y consumo. pruebas: OK o NO. grasera: cuántos puntos.
   id: nombre interno de cada punto (zona n, punto i, número corrido k). Así quedaron en los borradores guardados: no se cambia.
   numerada: títulos «1. …» y un solo botón para marcar todo. */
const LISTA_EXT={medidas:ZONAS,pruebas:SOPL,zonas:EXT_CHECK,id:(n,i)=>'e'+n+'-'+i};
const LISTA_CAM={zonas:CAM_CHECK,id:(n,i,k)=>'cm'+n+'-'+k,todo:'cm'};
const LISTA_DIM={zonas:DIM_CHECK,id:(n,i,k)=>'m'+n+'-'+k,todo:'m'};
const LISTA_DIM_GRASERA={...LISTA_DIM,grasera:GREASE_N};
const LISTA_BSL={zonas:MQ,id:(n,i,k)=>'m'+k,todo:'m',numerada:true};

/* ===== Tabla única: qué lista lleva cada tipo de equipo del catálogo, por área =====
   porConfirmar: la planta todavía no dice qué puntos lleva. Usa la lista de siempre, pero nada es obligatorio.
   Cuando la planta conteste, aquí se pone su lista y se quita porConfirmar.
   '' es una máquina escrita a mano: en Extrusión no se sabe si es extrusora, así que tampoco se le exige. */
const LISTA_POR_TIPO={
  extrusora:{E1:LISTA_EXT,E2:LISTA_EXT},
  bolseadora:{CAM:LISTA_CAM,DIM:LISTA_DIM_GRASERA,BSL:LISTA_BSL},
  imprenta:{IMP:LISTA_CAM},
  flejadora:{CAM:LISTA_CAM,DIM:LISTA_DIM,BSL:LISTA_BSL},
  selladora:{DIM:LISTA_DIM},
  horno:{DIM:LISTA_DIM,porConfirmar:true},
  elevador:{BSL:LISTA_BSL,porConfirmar:true},
  silo:{E1:LISTA_EXT,porConfirmar:true},
  refiladora:{E1:LISTA_EXT,porConfirmar:true},
  fuelladora:{E1:LISTA_EXT,porConfirmar:true},
  '':{CAM:LISTA_CAM,IMP:LISTA_CAM,DIM:LISTA_DIM,BSL:LISTA_BSL,E1:LISTA_EXT,E2:LISTA_EXT}
};
const isExt=()=>Runtime.code==='E1'||Runtime.code==='E2';
function tipoMaquina(code,name){
  const m=MAQUINA.get(maquinaId(code,name));if(m)return m.tipo;
  return code==='DIM'&&/^(BM|BD)-/i.test(name)?'bolseadora':'';
}
/* La lista de la máquina que se está capturando. El chequeo diario de Extrusión solo lleva lecturas. */
function listaActual(){
  const tipo=tipoMaquina(Runtime.code,Runtime.machine),t=LISTA_POR_TIPO[tipo],l=t[Runtime.code]||LISTA_POR_TIPO[''][Runtime.code]||LISTA_BSL;
  return {...(isExt()&&isDaily()?{diario:DAILY_POINTS,zonas:[],id:l.id}:l),porConfirmar:!!t.porConfirmar||(!tipo&&isExt())};
}
const listaPorConfirmar=()=>listaActual().porConfirmar;
/* Una zona sin puntos propios es ella misma el punto. */
function zonasDe(l){let k=0;return l.zonas.map((g,n)=>({nombre:g[0],sola:!g[1].length,puntos:(g[1].length?g[1]:[g[0]]).map((punto,i)=>({punto,id:l.id(n,i,k++)}))}))}

function pintarLista(l){
  const seg=(id,o)=>'<div class="seg" id="'+id+'" data-v="">'+o.map(x=>'<button type="button" aria-pressed="false" onclick="choose(\''+id+'\',this)">'+x+'</button>').join('')+'</div>';
  const dos=(nombre,t,a,amp)=>'<div class="zr"><b>'+nombre+'</b><div class="two"><input id="'+t+'" inputmode="decimal" placeholder="°C" aria-label="'+nombre+' temperatura" oninput="ei(this)"><input id="'+a+'" inputmode="decimal" placeholder="A" aria-label="'+nombre+' '+amp+'" oninput="ei(this)"></div></div>';
  let h=l.porConfirmar?'<p class="note-warning" id="listaPorConfirmar">Lista de este equipo por confirmar: deje vacío lo que no aplica.</p>':'';
  if(l.diario)return h+'<div class="card"><h3>Mediciones del chequeo diario</h3><div class="two hd"><span>Temperatura (°C)</span><span>Amperaje (A)</span></div>'+l.diario.map((p,i)=>dos(p,'daily'+i+'t','daily'+i+'a','amperaje')).join('')+'</div>';
  if(l.medidas)h+='<div class="card"><h3>Temperatura y consumo</h3><div class="two hd"><span>Temperatura (°C)</span><span>Consumo (A)</span></div>'+l.medidas.map((p,i)=>dos(p,'z'+i+'t','z'+i+'a','amperes')).join('')+'</div>';
  if(l.pruebas)h+='<div class="card"><h3>Prueba operativa</h3>'+l.pruebas.map((p,i)=>'<div class="zr"><b>'+p+'</b>'+seg('p'+i,['OK','NO'])+'</div>').join('')+'<button class="link" onclick="allOk(\'p\')">Marcar todo en OK</button></div>';
  if(l.grasera){
    h+='<div class="card"><h3>Uso de la grasera</h3><button class="link" style="margin:0 0 8px" onclick="greaseAll()">Marcar todos</button><div class="grease-grid" role="group" aria-label="'+l.grasera+' puntos de la grasera">';
    for(let p=1;p<=l.grasera;p++)h+='<button type="button" class="grease-point" data-grease="'+p+'" aria-pressed="false" aria-label="Punto '+p+'" onclick="toggleGrease(this)">'+p+'</button>';
    h+='</div><p class="grease-help" id="greaseProgress">0 de '+l.grasera+' puntos</p></div>';
  }
  if(l.todo)h+='<button class="link" style="margin:0 0 12px" onclick="allOk(\''+l.todo+'\')">Marcar todo en OK</button>';
  zonasDe(l).forEach((z,n)=>{
    h+='<div class="card"><h3>'+(l.numerada?(n+1)+'. ':'')+z.nombre+'</h3>'+(l.numerada?'':'<button class="link" style="margin:0 0 8px" onclick="allOk(\''+z.puntos[0].id.split('-')[0]+'-\')">Marcar zona en OK</button>')
      +z.puntos.map(x=>'<div class="zr">'+(z.sola?'':'<b>'+x.punto+'</b>')+seg(x.id,['OK','Falla','N/A'])+'</div>').join('')+'</div>';
  });
  return h;
}

/* ===== Lo capturado =====
   capturado() lee la lista con el estado del formulario (extState) y deja el texto tal como se escribió.
   De ahí salen los renglones del reporte y puntosCapturados(). Vacío es «Sin revisar» o «Sin dato», nunca 0. */
function capturado(l,o){
  const v=id=>String(o[id]||'').trim().replace(',','.'),medida=(punto,t,a)=>({punto,temp:v(t),amp:v(a)});
  return {
    mediciones:l.diario?l.diario.map((p,i)=>medida(p,'daily'+i+'t','daily'+i+'a')):(l.medidas||[]).map((p,i)=>medida(p,'z'+i+'t','z'+i+'a')),
    pruebas:(l.pruebas||[]).map((punto,i)=>({punto,resultado:v('p'+i)})),
    zonas:zonasDe(l).map(z=>({...z,puntos:z.puntos.map(x=>({punto:x.punto,resultado:v(x.id)}))})),
    grasera:l.grasera?Array.from({length:l.grasera},(_,i)=>i+1).filter(p=>String(o['grease'+p])==='true'):null
  };
}
/* Los mismos datos para el registro: números o null, '' = no revisado, grasera null = no lleva. */
function puntosCapturados(l=listaActual(),o=extState()){
  const c=capturado(l,o),n=t=>t!==''&&Number.isFinite(Number(t))?Number(t):null;
  return {
    puntos:c.zonas.flatMap(z=>z.puntos.map(x=>({zona:z.nombre,...x}))),
    mediciones:c.mediciones.map(m=>({punto:m.punto,temp:n(m.temp),amp:n(m.amp)})),
    pruebas:c.pruebas,grasera:c.grasera
  };
}
function hayAlgoRevisado(){
  const c=puntosCapturados();
  return c.puntos.some(x=>x.resultado)||c.pruebas.some(x=>x.resultado)||c.mediciones.some(m=>m.temp!==null||m.amp!==null)||!!(c.grasera&&c.grasera.length);
}
const SIN_DATO='Sin dato',conUnidad=(v,u)=>v===''?SIN_DATO:v+' '+u;
function filasLista(){
  const l=listaActual(),c=capturado(l,extState()),r=[],punto=x=>[x.punto,x.resultado||'Sin revisar'];
  if(l.diario){
    r.push(['Mediciones diarias','',1]);
    c.mediciones.forEach(m=>r.push([m.punto+' — Temperatura',conUnidad(m.temp,'°C')],[m.punto+' — Amperaje',conUnidad(m.amp,'A')]));
    return r;
  }
  if(l.medidas)r.push(['Temperatura y consumo','',1],...c.mediciones.map(m=>[m.punto,m.temp===''&&m.amp===''?SIN_DATO:conUnidad(m.temp,'°C')+' · '+conUnidad(m.amp,'A')]));
  if(l.pruebas)r.push(['Prueba operativa','',1],...c.pruebas.map(punto));
  if(l.grasera){r.push(['USO DE LA GRASERA','',1]);for(let p=1;p<=l.grasera;p++)r.push(['Punto '+p,c.grasera.includes(p)?'SÍ':'PENDIENTE'])}
  c.zonas.forEach((z,n)=>{
    const nombre=(l.numerada?(n+1)+'. ':'')+z.nombre;
    if(z.sola)r.push([nombre,z.puntos[0].resultado||'Sin revisar']);else r.push([nombre,'',1],...z.puntos.map(punto));
  });
  return r;
}
/* Los nombres que usan app.js y el registro: todos salen de la lista actual. */
const buildExt=()=>pintarLista(listaActual()),buildMq=buildExt,buildDaily=buildExt,extRows=filasLista,mqRows=filasLista,dailyRows=filasLista;

/* ===== Captura ===== */
function ei(i){i.classList.remove('bad');saveDraft()}
function allOk(pre){document.querySelectorAll('#ext .seg[id^="'+pre+'"]').forEach(g=>{if(g.dataset.v!=='OK')choose(g.id,g.children[0])})}
function extState(){const o={};document.querySelectorAll('#ext input').forEach(i=>o[i.id]=i.value);document.querySelectorAll('#ext .seg').forEach(g=>o[g.id]=g.dataset.v);document.querySelectorAll('#ext [data-grease]').forEach(b=>o['grease'+b.dataset.grease]=b.getAttribute('aria-pressed')==='true');return o}
function extLoad(o){
  document.querySelectorAll('#ext input').forEach(i=>{i.value=o[i.id]||'';i.classList.remove('bad')});
  document.querySelectorAll('#ext .seg').forEach(g=>{const v=o[g.id]||'';g.dataset.v=v;g.classList.remove('bad');g.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===v))});
  document.querySelectorAll('#ext [data-grease]').forEach(b=>{const done=o['grease'+b.dataset.grease]===true||o['grease'+b.dataset.grease]==='true';b.setAttribute('aria-pressed',String(done))});
  greaseProgress();
}
function greaseProgress(){
  const progress=$('greaseProgress');
  if(progress)progress.textContent=Array.from(document.querySelectorAll('#ext [data-grease]')).filter(b=>b.getAttribute('aria-pressed')==='true').length+' de '+GREASE_N+' puntos';
}
function toggleGrease(button){
  button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed')!=='true'));
  greaseProgress();saveDraft();buzz(8);
}
function greaseAll(){
  document.querySelectorAll('#ext [data-grease]').forEach(b=>b.setAttribute('aria-pressed','true'));
  greaseProgress();saveDraft();buzz(8);
}
