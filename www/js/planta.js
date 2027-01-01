/* ===== Plano de la planta: pantalla =====
   plano.js dibuja; aquí se le dice qué máquinas ya tienen su preventivo del mes, con los mismos datos del Tablero
   mensual, y qué pasa al tocar una. La hoja de la máquina va en el historial: Atrás la cierra. */
const planoEstado=()=>pmEstado(pmMonthNow());
let hojaPlano='',planoSigue=null; // máquina de la hoja abierta; lo que se hace al cerrarse
/* Sin el acomodo (plano-datos.js) no se ofrece. */
if(!globalThis.dibujarPlano)document.querySelectorAll('[data-plano]').forEach(b=>{b.hidden=true});
function openPlano(){if(globalThis.dibujarPlano)go('plano')}
function renderPlano(){
  const e=planoEstado(),mes=pmMonthName(pmMonthNow());
  $('planoMes').textContent=mes.charAt(0).toUpperCase()+mes.slice(1)+' · '+PM_ITEMS.filter(i=>(e.get(i.id)||{}).hecha).length+' de '+PM_ITEMS.length+' con preventivo';
  dibujarPlano($('planoDibujo'),{estado:id=>{const x=e.get(id)||{};return x.hecha?{clase:'bien',texto:'Hecho '+fmtD(x.hecha.fecha).slice(0,5)}:x.noLiberada?{clase:'aten',texto:'No liberada'}:{clase:'',texto:'Pendiente'}},alTocar:abrirHojaPlano});
  pintarHojaPlano(history.state||{});
  if(planoSigue){const f=planoSigue;planoSigue=null;f()}
}
function abrirHojaPlano(id,duda){
  const s={s:'plano',maq:id,duda};
  history.pushState(s,'');pintarHojaPlano(s);
}
/* Último folio de una máquina en esta tablet, también de los recorridos que la incluyen. */
const ultimoFolio=id=>getRecent().find(r=>maquinasDe(r).includes(id));
function pintarHojaPlano({maq,duda}){
  const tapa=$('planoHoja'),hoja=tapa.firstElementChild,m=MAQUINA.get(maq),antes=hojaPlano;
  hojaPlano=m?maq:'';tapa.hidden=!m;$('planoCuerpo').inert=!!m;
  if(!m){
    hoja.innerHTML='';
    if(antes){const b=[...$('planoDibujo').querySelectorAll('[data-maq]')].find(x=>x.dataset.maq===antes);if(b)b.focus()}
    return;
  }
  const {code,name}=partesId(maq),{hecha,noLiberada}=planoEstado().get(maq)||{},r=ultimoFolio(maq),mes=pmMonthName(pmMonthNow()).replace(/ de \d+$/,'');
  const enRecorrido=loadDailyBatch().some(x=>x.code===code&&x.machine===name);
  const fila=(t,v)=>'<div class="plano-dato"><span>'+t+'</span><b>'+v+'</b></div>';
  hoja.innerHTML='<div class="plano-hoja-alto"><div><h2 id="planoHojaNombre">'+esc(m.nombre)+'</h2><p>'+esc(MACHINE_DB[code].area)+'</p></div><button type="button" class="iconbtn" aria-label="Cerrar" onclick="history.back()">×</button></div>'
    +fila('Preventivo de '+esc(mes),hecha?'Hecho el '+esc(fmtD(hecha.fecha)):noLiberada?'No liberada<small>'+esc(noLiberada.folio+' · '+fmtD(noLiberada.fecha))+'</small>':'Pendiente')
    +fila('Último folio',r?esc(r.folio||r.id)+'<small>'+(r.k==='daily'?'Diario':'Preventivo')+' · '+esc(r.w||'')+'</small>':'Ninguno en esta tablet')
    +(m.porConfirmar||duda?fila('Por confirmar',esc(m.porConfirmar||duda)):'')
    +'<div class="plano-acciones"><button type="button" class="btn btn-p" onclick="iniciarDesdePlano(\'preventive\')">Preventivo</button><button type="button" class="btn btn-s" onclick="iniciarDesdePlano(\'daily\')">Chequeo diario'+(enRecorrido?' ✓':'')+'</button></div>';
  if(maq!==antes)hoja.focus();
}
/* Mismos pasos que al elegir área y máquina en las listas. Primero se cierra la hoja: así Atrás regresa al plano. */
function iniciarDesdePlano(tipo){
  if(!hojaPlano||planoSigue)return;
  const {code,name}=partesId(hojaPlano);
  planoSigue=()=>{
    if(tipo==='preventive'){choosePreventiveMachine(name,code);return}
    resetRuntime('daily');prepararRecorrido();DailyBatch.area=MACHINE_DB[code].area;DailyBatch.code=code;
    selectDailyMachine(name,code);
  };
  history.back();
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&hojaPlano&&$('plano').classList.contains('active')&&!Nav.isOpen())history.back()});
