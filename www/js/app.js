const HELP={"menu": "Chequeo diario: elige una máquina, captura y termina; luego otra máquina o termina para generar un solo documento. Los datos se guardan en este dispositivo.", "dailyArea": "Elige el área y la máquina. Lo que dejaste a medias aparece arriba, en «Sin terminar». Puedes agregar tantas máquinas como quieras en un solo reporte.", "dailyMachine": "Toca una máquina para capturarla. ✓ indica que ya está en el reporte. Si no aparece, usa \"Otra máquina\".", "dailyBatch": "Aquí ves las máquinas del reporte. Agrega otra, edita o elimina. \"Terminar y guardar\" crea un solo documento y lo guarda en Descargas/Chiaplast.", "form": "Completa los campos en rojo y continúa.", "notes": "Las notas y fotos se conservan 30 días. Tres días antes la app avisa; con «Conservar» se quedan hasta que las elimines. Abajo está el historial: ahí se corrige un folio, se ven sus revisiones y se saca el archivo para Statistics.", "reminders": "Los avisos se programan en Android por máquina, fecha y hora. Los que ponen en Statistics llegan mientras esta app está abierta y conectada; después suenan aunque esté cerrada.", "kanban": "Organiza tareas de mantenimiento por estado. Las que dicen «De Statistics» llegaron de la computadora: aquí se mueven, se terminan y se les programa aviso. Con fecha límite, suenan ese día a las 8:00 a. m.", "preventiveBoard": "El tablero se llena solo al liberar cada preventivo. Toque una máquina para ver su folio, hacer el preventivo o marcar que ya se hizo sin formato. «No liberada» quiere decir que sigue faltando.", "preventiveDrafts": "Consulta qué preventivos siguen en captura y cuáles esperan liberación final.", "weeklyCalendar": "Arrastra una máquina a un día o tócala y luego toca «+ Agregar aquí». Una máquina puede ir en varios días, pero solo una vez por día. Al liberar su preventivo esa semana, la tarjeta se marca sola. Todo se guarda en este dispositivo.", "plano": "Toca un área para acercarte y una máquina para abrirla. En verde, las que ya tienen su preventivo del mes en el Tablero mensual. Desde ahí empiezas un preventivo o un chequeo diario.", "releaseFinal": "Comprueba la máquina trabajando en producción, registra comentarios y agrega las firmas opcionales antes de generar el reporte."};
function showHelp(){const a=document.querySelector('.screen.active');$('helpText').textContent=HELP[a&&a.id]||HELP.menu;$('helpModal').hidden=false}
document.querySelectorAll('.screen:not(.splash):not(.login) .bar').forEach(b=>{const h=document.createElement('button');h.className='iconbtn';h.style.cssText='width:38px;height:38px;font-size:17px;margin-left:auto';h.textContent='?';h.setAttribute('aria-label','Ayuda');h.onclick=showHelp;b.appendChild(h)});
const AppState={session:false,user:'',settings:{},history:[]};
const Runtime={area:'',code:'',checkType:'preventive',workflow:'preventive',rows:[],machine:'',batchMode:false,release:{status:'in_progress',machineStatus:'',comments:''}};
const LastExports=[];
/* aviso: no salió como se esperaba (no liberada); sin palomita ni verde. */
function showDone(results,title,aviso){
  $('done').classList.toggle('is-aviso',!!aviso);$('done').querySelector('.tick').textContent=aviso?'!':'✓';
  $('rFile').textContent=results.map(r=>r.name).join(' · ');
  $('rTitle').textContent=title;
  const saved=results.some(r=>r.mode==='android-saved');
  $('rMsg').textContent=saved?'Guardado en Descargas/Chiaplast':'Descargado en el dispositivo';
  $('shareBtns').innerHTML=LastExports.map((f,k)=>'<button class="btn btn-s" style="flex:none;width:100%;margin-bottom:8px" onclick="shareLast('+k+')">Compartir '+esc(f.name.split('.').pop().toUpperCase())+'</button>').join('');
}
function shareLast(k){const f=LastExports[k];if(f&&Bridge.available)Bridge.shareReport(f.name,f.mime,f.b64)}
function currentUser(){return AppState.user||store.get(KEYS.user,'')}
function syncAppState(){AppState.session=store.get(KEYS.session,'false')==='true';AppState.user=store.get(KEYS.user,'');AppState.history=getRecent()}
AppState.session=store.get(KEYS.session,'false')==='true';AppState.user=store.get(KEYS.user,'');

/* Navegación con soporte del botón Atrás de Android */
function show(id){
  const app=document.querySelector('.app');
  const showChrome=id!=='splash'&&id!=='login';
  app.classList.toggle('has-chrome',showChrome);
  const preventiveScreen=['preventiveCalendar','preventiveOrder','preventiveArea','preventiveMachine','preventiveBoard','preventiveDrafts','releaseFinal'].includes(id)||(id==='form'&&Runtime.workflow==='preventive');
  document.querySelectorAll('.app-sidebar [data-nav]').forEach(button=>button.classList.toggle('active',button.dataset.nav===id||(preventiveScreen&&button.dataset.nav==='preventive')));
  const user=currentUser()||'Técnico';$('topbarUser').textContent=user;
  $('topbarInitials').textContent=user.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w.charAt(0).toUpperCase()).join('')||'T';
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  $(id).classList.add('active');
  const b=$(id).querySelector('.body'); if(b) b.scrollTop=0;
  if(['form','confirm','releaseFinal'].includes(id))pintarCorreccion();
  if(id==='form'&&!isDaily())pintarNombres('pmHizo',true);
  if(id==='releaseFinal'){pintarNombres('releaseLibero');pintarLiberar()}
  if(id==='menu'){renderRecent();renderHomeFollowup();renderSavedPreventiveDraftCount();Envios.pintar()}
  if(id==='preventiveDrafts')renderSavedPreventiveDrafts();
  if(id==='specialWorks')specialRender();
  if(id==='tools'){renderRespaldo();renderClaveTablet();Envios.pintar()}
  if(id==='preventiveBoard')renderPmBoard();
  if(id==='weeklyCalendar')renderWeekly();
  if(id==='plano')renderPlano();
  if(id==='preventiveCalendar')renderPreventiveCalendar();
  if(id==='preventiveOrder')renderPreventiveOrder();
  if(id==='dailyArea')renderDailyDrafts();
  if(id==='dailyBatch') renderDailyBatch();
  if(id==='kanban') renderKanban();
  if(id==='notes'){pintarEnvio();renderNotes();renderRecent('notesRecent','notesHistorySearch')}
  if(id==='reminders'){
    const when=reminderDefault();$('reminderDate').min=when.date;
    if(!$('reminderDate').value)$('reminderDate').value=when.date;
    if(!$('reminderTime').value)$('reminderTime').value=when.time;
    $('browserNotificationBtn').hidden=!!(Bridge.available);
    renderReminders();syncNativeReminders();
  }
}
function go(id){history.pushState({s:id},'');show(id)}
function renderDashboardMetrics(){
  const today=new Date().toLocaleDateString('es-MX');
  const recent=getRecent(),inspections=recent.filter(report=>String(report.w||'').includes(today)).length;
  const orders=loadPreventiveCalendar().filter(order=>order.status!=='done').length;
  const tasks=loadKanban().filter(task=>(task.status||'todo')!=='done').length;
  $('metricInspections').textContent=String(inspections);
  $('metricInspectionCaption').textContent=inspections===1?'Reporte guardado hoy':'Reportes guardados hoy';
  $('metricOrders').textContent=String(orders);
  $('metricOrderCaption').textContent=orders===1?'Orden pendiente':'Órdenes pendientes';
  $('metricTasks').textContent=String(tasks);
  $('metricTaskCaption').textContent=tasks===1?'Tarea abierta':'Tareas abiertas';
}
function updateDashboardClock(){
  const now=new Date(),clock=$('dashboardClock');
  const date=$('dashboardDate');if(date){const t=now.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).replace(/,/g,'');date.textContent=t.charAt(0).toUpperCase()+t.slice(1)}
  clock.textContent=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][now.getDay()]+' '+now.getDate()+' '+['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'][now.getMonth()]+' · '+pad(now.getHours())+':'+pad(now.getMinutes());
}
updateDashboardClock();setInterval(updateDashboardClock,30000);
function openReminders(){go('reminders')}
function openPreventiveCalendar(){
  openPreventiveBoard();return;
  if(!$('calendarStartDate').value)$('calendarStartDate').value=calendarToday();
  if(!$('calendarArea').options.length||$('calendarArea').options.length===1){
    $('calendarArea').innerHTML='<option value="">Selecciona un área</option>'+Object.keys(MACHINE_DB).map(code=>'<option value="'+code+'">'+esc(MACHINE_DB[code].area)+'</option>').join('');
  }
  updateCalendarPeriodHint();go('preventiveCalendar');
}
function openNotes(area,machine){$('noteArea').value=area||'General';$('noteMachine').value=machine||'';go('notes')}
function openNoteForCurrentContext(){openNotes(Runtime.area||'General',Runtime.machine||'')}
function puntosEnFalla(){return (Runtime.rows||[]).filter(r=>!r[2]&&!/^(Observaciones|Comentarios)/.test(r[0])&&/^(FALLA|NO)$/i.test(String(r[1]||'').trim())).map(r=>r[0])}
function quiereSeguimiento(fallas){return !!fallas.length&&window.confirm('Se detectó un punto marcado como FALLA/NO. ¿Deseas crear una tarea de seguimiento en Kanban?')}
function openKanbanForCurrentContext(){
  const machine=Runtime.machine||Runtime.area||'';
  $('kanbanArea').value=[Runtime.area,machine&&machine!==Runtime.area?machine:''].filter(Boolean).join(' · ');
  $('kanbanTitle').value='Seguimiento · '+machine;
  $('kanbanDetails').value=$('obs').value.trim();
  go('kanban');$('kanbanTitle').focus();
}
function reminderDefault(){const d=new Date(Date.now()+60*60*1000),p=n=>String(n).padStart(2,'0');return{date:d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()),time:p(d.getHours())+':'+p(d.getMinutes())}}
function openReminderForCurrentContext(){
  const when=reminderDefault(),machine=[Runtime.area,Runtime.machine&&Runtime.machine!==Runtime.area?Runtime.machine:''].filter(Boolean).join(' · ');
  go('reminders');$('reminderId').value='';$('reminderTaskId').value='';$('reminderText').value='Seguimiento · '+(Runtime.machine||Runtime.area||'mantenimiento');
  $('reminderMachine').value=machine;$('reminderDate').value=when.date;$('reminderTime').value=when.time;$('reminderText').focus();
}
function openReminderForKanbanTask(id){
  const task=loadKanban().find(t=>t.id===id);if(!task)return;
  const when=reminderDefault(),existing=loadReminders().find(r=>(r.taskId===id||r.id===task.reminderId)&&!Pendientes.fijo('recordatorio',r)),future=existing&&Date.parse(existing.due)>Date.now();
  const dueDate=task.due&&task.due>=when.date?task.due:when.date;
  go('reminders');$('reminderId').value=existing?existing.id:'';$('reminderTaskId').value=task.id;
  $('reminderText').value=existing?existing.text:task.title;$('reminderMachine').value=existing&&existing.machine||task.area||'';
  $('reminderDate').value=future?existing.date:dueDate;$('reminderTime').value=future?existing.time:(dueDate===when.date?when.time:'08:00');$('reminderText').focus();
}
/* ===== Menú lateral: plegable en >= 700 px y panel deslizable en celular =====
   Escritorio/tablet: .sidebar-collapsed cambia --shell-w (248/208 → 76 px); la preferencia se guarda en
   KEYS.sidebarCollapsed y, sin preferencia, arranca expandido en >= 980 px y plegado entre 700 y 979 px.
   Celular: el mismo <nav> se abre como panel modal. Al abrirlo se agrega una entrada al historial
   ({drawer:1}) para que Atrás de Android lo cierre sin navegar; al elegir una opción, primero se retira
   esa entrada y después se navega como siempre. */
const Nav=(()=>{
  const app=document.querySelector('.app'),side=$('appSidebar'),toggle=$('navToggle'),openBtn=$('navOpen'),scrim=$('navScrim');
  const mobile=matchMedia('(max-width:699px)'),wide=matchMedia('(min-width:980px)');
  let drawer=false,pushed=false,pending=null;
  const saved=()=>{let v=null;try{v=store.get(KEYS.sidebarCollapsed,null)}catch(e){}return v==='1'?true:v==='0'?false:null};
  const focusables=()=>[...side.querySelectorAll('button')].filter(b=>b.getClientRects().length);
  function sync(){
    if(mobile.matches){toggle.setAttribute('aria-label','Cerrar menú');toggle.title='Cerrar menú';toggle.setAttribute('aria-expanded',String(drawer))}
    else{const c=app.classList.contains('sidebar-collapsed'),t=c?'Expandir menú':'Plegar menú';toggle.setAttribute('aria-label',t);toggle.title=t;toggle.setAttribute('aria-expanded',String(!c))}
    openBtn.setAttribute('aria-expanded',String(drawer));
  }
  function applySaved(){const v=saved();app.classList.toggle('sidebar-collapsed',v===null?!wide.matches:v);sync()}
  function toggleCollapsed(){const c=!app.classList.contains('sidebar-collapsed');app.classList.toggle('sidebar-collapsed',c);try{store.set(KEYS.sidebarCollapsed,c?'1':'0')}catch(e){}sync()}
  function setDrawer(open){
    drawer=open;app.classList.toggle('drawer-open',open);
    if(open){side.setAttribute('role','dialog');side.setAttribute('aria-modal','true');side.setAttribute('aria-label','Menú principal')}
    else{side.removeAttribute('role');side.removeAttribute('aria-modal');side.setAttribute('aria-label','Navegación principal')}
    sync();
  }
  function openDrawer(){
    if(drawer||!mobile.matches)return;
    setDrawer(true);history.pushState(Object.assign({},history.state||{},{drawer:1}),'');pushed=true;
    const f=focusables()[0];if(f)f.focus();
  }
  function finishClose(){pushed=false;setDrawer(false);const then=pending;pending=null;if(then)then();else if(mobile.matches)openBtn.focus()}
  function closeDrawer(then){if(!drawer){if(then)then();return}pending=then||null;if(pushed)history.back();else finishClose()}
  toggle.addEventListener('click',()=>{if(mobile.matches)closeDrawer();else toggleCollapsed()});
  openBtn.addEventListener('click',openDrawer);
  scrim.addEventListener('click',()=>closeDrawer());
  /* Elegir una opción con el panel abierto: se cierra y luego se ejecuta su onclick de siempre. */
  side.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!drawer||!b||b===toggle||typeof b.onclick!=='function')return;
    e.stopPropagation();e.preventDefault();const fn=b.onclick;closeDrawer(()=>fn.call(b,e));
  },true);
  document.addEventListener('keydown',e=>{
    if(!drawer)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeDrawer();return}
    if(e.key!=='Tab')return;
    const f=focusables();if(!f.length)return;const i=f.indexOf(document.activeElement);
    if(i<0){e.preventDefault();f[0].focus()}
    else if(e.shiftKey&&i===0){e.preventDefault();f[f.length-1].focus()}
    else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus()}
  },true);
  /* Atrás con el panel abierto: solo lo cierra (se registra antes que el popstate de la navegación). */
  addEventListener('popstate',e=>{if(drawer&&pushed){e.stopImmediatePropagation();finishClose()}});
  mobile.addEventListener('change',()=>{if(!mobile.matches&&drawer)closeDrawer();sync()});
  wide.addEventListener('change',applySaved);
  applySaved();
  return {open:openDrawer,close:closeDrawer,isOpen:()=>drawer,toggleCollapsed};
})();
function root(id){history.replaceState({s:id},'');show(id)}
addEventListener('popstate',e=>{
  if(!isIn()){root('login');return}
  const s=e.state&&e.state.s;
  if(!s||s==='splash'||s==='login'){ if(isIn()) show('menu'); return; }
  if(s==='done'){ show('menu'); return; }
  if(['form','confirm','releaseFinal'].includes(s)){
    /* Ya se agregó al recorrido o ya se terminó: no hay nada que seguir llenando. */
    if(!retomarCaptura()){root(DailyBatch.active&&DailyBatch.reports.length?'dailyBatch':'menu');return}
    if(s==='form'&&!isDaily()&&!Runtime.avisoFirmas&&!avisarFirmas()){go('releaseFinal');return}
  }
  show(s);
});
const isIn=()=>AppState.session || store.get(KEYS.session,'false')==='true';

function downtimeMinutes(){
  const sd=$('pmStartDate')?.value,st=$('pmStartTime')?.value,ed=$('pmStopDate')?.value,et=$('pmStopTime')?.value;
  if(!sd||!st||!ed||!et)return null;
  const start=new Date(sd+'T'+st),stop=new Date(ed+'T'+et),minutes=Math.round((stop-start)/60000);
  return Number.isFinite(minutes)&&minutes>=0?minutes:null;
}
function formatDowntime(minutes){
  if(minutes==null)return 'Sin calcular';
  const days=Math.floor(minutes/1440),hours=Math.floor((minutes%1440)/60),mins=minutes%60;
  return [days?days+' día(s)':'',hours?hours+' h':'',mins?mins+' min':''].filter(Boolean).join(' ')||'0 min';
}
function updateDowntimeTotal(){
  const el=$('downtimeTotal');if(!el)return;
  const minutes=downtimeMinutes();
  el.textContent=minutes==null?'Tiempo muerto total: completa inicio y término.':'Tiempo muerto total: '+formatDowntime(minutes);
}
function setNow(){const n=new Date();$('d').value=n.getFullYear()+'-'+pad(n.getMonth()+1)+'-'+pad(n.getDate());$('t').value=pad(n.getHours())+':'+pad(n.getMinutes());$('d').classList.remove('bad');$('t').classList.remove('bad')}

/* Sesión */
async function signIn(){
  const b=$('loginBtn');b.disabled=true;b.innerHTML='<span class="spin"></span>Abriendo…';$('loginErr').textContent='';
  try{
    AppState.session=true;AppState.user='Usuario local';
    store.set(KEYS.user,AppState.user);store.set(KEYS.session,'true');
    resetRuntime('preventive');
    root('menu');if(avisoPorAbrir)openReminderFromNotification(avisoPorAbrir);
  }catch(e){$('loginErr').textContent=e.message||'No se pudo abrir la app.'}
  finally{b.disabled=false;b.textContent='Continuar'}
}
function logout(){
  AppState.session=false;AppState.user='';store.del(KEYS.session);store.del(KEYS.user);tok={v:'',exp:0};
  try{const p=GA();p&&p.signOut()}catch(e){}
  history.replaceState({s:'login'},'');show('login');
}

/* Flujo */
function pick(name,code){
  resetRuntime('preventive',{area:name,code});
  if(isExt()){
    $('checkArea').textContent=name;
    go('checkType');buzz(10);return;
  }
  startCheck('preventive');
}
function startCheck(kind){
  Runtime.checkType=kind;
  $('form').dataset.mode=kind;
  $('gType').closest('.f').hidden=kind==='daily';
  $('partsCard').hidden=kind==='daily';
  $('preventiveTimesCard').hidden=kind==='daily';
  $('motorHzCard').hidden=kind==='daily'||!isExt();
  $('preventiveEvidenceCard').hidden=kind==='daily';
  setFormState(null);
  preventivePhotos={before:[],after:[]};renderPreventivePhotos();

  let evidenceReady=Promise.resolve();
  if(kind==='preventive'){loadParts();evidenceReady=Promise.all([loadPartsPhotos(),loadPreventivePhotos()]);}
  $('sigCard').hidden=kind==='daily';sigClear();try{const saved=JSON.parse(store.get(KEYS.signatureNames,'{}'));$('ccmName').value=saved.ccm||'';$('respSigName').value=saved.responsable||'';$('productionName').value=saved.production||'';Signatures.ccm.name=saved.ccm||'';Signatures.responsable.name=saved.responsable||'';Signatures.production.name=saved.production||''}catch(e){}
  const dailyMeasurements=isDaily()&&isExt();
  $('fTitle').textContent=Runtime.area+(Runtime.batchMode?' · '+Runtime.machine:'')+(isDaily()?' · Diario':'');
  setNow();$('ph').hidden=true;
  $('ext').innerHTML=dailyMeasurements?buildDaily():isExt()?buildExt():buildMq();
  $('ext').hidden=false;$('maintenanceFields').hidden=dailyMeasurements;
  if(Runtime.batchMode){
    $('obs').value='';
    $('gType').dataset.v='';$('gStatus').dataset.v='ENTREGADO';
    ['gType','gStatus'].forEach(id=>$(id).querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===$(id).dataset.v)));
    extLoad({});Runtime.retomado=loadDailyOpenDraft();Runtime.inicial=contenidoDiario();
  }else loadDraft();
  if(kind==='preventive'){const id=Runtime.captura;evidenceReady=evidenceReady.then(faltan=>Preventivos.reponerFotos(id,faltan))}
  Captura={viva:true};
  updateDowntimeTotal();
  go('form');buzz(10);
  return evidenceReady;
}
const isDaily=()=>Runtime.checkType==='daily';
/* Una máquina escrita a mano lleva además una huella de su nombre: «Bomba.1» y «Bomba 1» no comparten borrador. */
const draftStorageKey=()=>{
  const n=Runtime.machine||Runtime.area,k=KEYS.draft(isDaily(),Runtime.code,n),db=MACHINE_DB[Runtime.code];
  if(!isDaily()||(db&&db.machines.includes(n)))return k;
  let h=0;for(let i=0;i<n.length;i++)h=Math.imul(h,31)+n.charCodeAt(i)|0;return k+'_'+(h>>>0).toString(36);
};
function choose(g,btn){
  const box=$(g);
  /* Donde se puede dejar vacío, tocar otra vez lo marcado lo quita. */
  const quitar=btn.getAttribute('aria-pressed')==='true'&&!!box.closest('#ext')&&listaPorConfirmar();
  box.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===btn&&!quitar));
  box.dataset.v=quitar?'':btn.textContent.trim(); box.classList.remove('bad'); buzz(8); saveDraft();
}
function selectedSegmentValue(group){
  if(!group)return '';
  const pressed=group.querySelector('button[aria-pressed="true"]');
  const visibleValue=pressed?pressed.textContent.trim():'';
  const storedValue=String(group.dataset.v||'').trim();
  const value=visibleValue||storedValue;
  if(value)group.dataset.v=value;
  return value;
}
function isVisibleFormControl(control){
  return !!control&&!control.disabled&&!control.closest('[hidden]')&&control.getClientRects().length>0;
}
function review(){
  document.querySelectorAll('#form .bad').forEach(el=>el.classList.remove('bad'));
  const d=$('d').value,t=$('t').value;
  const type=selectedSegmentValue($('gType')),st=selectedSegmentValue($('gStatus'));
  let bad=null;
  if(!isDaily()){
    const sd=$('pmStartDate').value,stt=$('pmStartTime').value,ed=$('pmStopDate').value,ett=$('pmStopTime').value;
    if((sd&&!stt)||(!sd&&stt)){toast('Completa fecha y hora de inicio, o deja ambos vacíos.');bad=$(!sd?'pmStartDate':'pmStartTime')}
    if((ed&&!ett)||(!ed&&ett)){toast('Completa fecha y hora de parada, o deja ambos vacíos.');bad=bad||$(!ed?'pmStopDate':'pmStopTime')}
    if(sd&&ed&&(ed+'T'+ett)<(sd+'T'+stt)){toast('La parada no puede ser anterior al inicio.');bad=bad||$('pmStopDate')}
    updateDowntimeTotal();
    if(isExt()&&$('motorHz').value.trim()!==''&&(!Number.isFinite(Number($('motorHz').value))||Number($('motorHz').value)<0)){toast('Indica una frecuencia válida en Hz.');bad=bad||$('motorHz')}
  }
  if(!d||!t){toast('Indica la fecha y la hora.');bad=$(!d?'d':'t')}
  const dailyMeasurementsForValidation=isDaily()&&isExt();
  if(!dailyMeasurementsForValidation){
    if(!type&&!isDaily()){$('gType').classList.add('bad');bad=bad||$('gType')}
    if(!st){$('gStatus').classList.add('bad');bad=bad||$('gStatus')}
  }
  const puedeFaltar=listaPorConfirmar();
  if(!$('ext').hidden){
    document.querySelectorAll('#ext input').forEach(i=>{
      if(!isVisibleFormControl(i))return;
      const x=i.value.trim().replace(/\s+/g,'').replace(',','.');
      if(x===''?!puedeFaltar:!Number.isFinite(Number(x))){i.classList.add('bad');bad=bad||i}
    });
    if(!dailyMeasurementsForValidation&&!puedeFaltar)document.querySelectorAll('#ext .seg').forEach(g=>{
      if(!isVisibleFormControl(g))return;
      if(!selectedSegmentValue(g)){g.classList.add('bad');bad=bad||g}
    });
  }
  if(bad){
    const label=bad.getAttribute('aria-label')||bad.closest('.f')?.querySelector('label,.lbl,b')?.textContent.trim()||bad.id||'el campo señalado';
    toast('Revisa este campo: '+label+'.');
    bad.scrollIntoView({behavior:'smooth',block:'center'});buzz([30,40,30]);return;
  }
  if(puedeFaltar&&!hayAlgoRevisado()&&!$('obs').value.trim()&&(isDaily()||!$('pmObservations').value.trim())){
    toast('Revise al menos un punto o escriba una observación.');
    $('ext').scrollIntoView({behavior:'smooth',block:'start'});buzz([30,40,30]);return;
  }
  const dailyMeasurements=isDaily()&&isExt();
  const rows=[['Área',Runtime.area+' ('+Runtime.code+')'],['Máquina',Runtime.machine||Runtime.area],['Fecha',fmtD(d)],['Hora',t]];
  if(!isDaily()){
    rows.push(['Quién lo hizo',$('pmHizo').value.trim()||'Sin dato']);
    if($('pmStartDate').value||$('pmStartTime').value)rows.push(['Inicio de mantenimiento',($('pmStartDate').value?fmtD($('pmStartDate').value):'')+' '+$('pmStartTime').value]);
    if($('pmStopDate').value||$('pmStopTime').value)rows.push(['Parada / término de mantenimiento',($('pmStopDate').value?fmtD($('pmStopDate').value):'')+' '+$('pmStopTime').value]);
    const downtime=downtimeMinutes();if(downtime!=null)rows.push(['Tiempo muerto total',formatDowntime(downtime)]);
    if(isExt()&&$('motorHz').value.trim()!=='')rows.push(['Frecuencia del motor principal',String($('motorHz').value).replace(',','.')+' Hz']);
    rows.push(['Observaciones del mantenimiento',$('pmObservations').value.trim()||'—']);
    rows.push(['Evidencia fotográfica','',1],['Fotografías antes',preventivePhotos.before.length+' de 5'],['Fotografías después',preventivePhotos.after.length+' de 5']);
    preventivePhotos.before.forEach((photo,i)=>rows.push(['__PHOTO__ANTES '+(i+1),photo,5]));
    preventivePhotos.after.forEach((photo,i)=>rows.push(['__PHOTO__DESPUÉS '+(i+1),photo,5]));
  }
  if(dailyMeasurements)rows.push(['Tipo de chequeo','DIARIO'],...dailyRows());
  else rows.push(['Tipo',isDaily()?'DIARIO':type],['Estado',st],...(isExt()?extRows():mqRows()));
  if(!isDaily()){
    const parts=readParts();
    rows.push(['Refacciones usadas','',1],['Refacción','Cantidad',4]);
    if(parts.length)parts.forEach(p=>rows.push([p.name,p.quantity,0]));
    else rows.push(['Sin refacciones registradas','—',0]);
    if(!corrigiendo())saveParts();
    rows.push(['Evidencia fotográfica','',1],['Fotografías de refacciones',String(partsPhotosDraft.length)+' fotografía(s)',0]);
    partsPhotosDraft.forEach((photo,i)=>rows.push(['__PHOTO__REFACCIÓN '+(i+1),photo,5]));
  }
  rows.push(['Observaciones',$('obs').value.trim()||'—']);
  Runtime.rows=[['Campo','Valor']].concat(rows,[['Reportó',currentUser()||'—']]);
  if(Runtime.batchMode){
    const report={area:Runtime.area,code:Runtime.code,machine:Runtime.machine,maquinaId:maquinaId(Runtime.code,Runtime.machine),date:fmtD(d),time:t,rows:Runtime.rows.slice(1),draft:getFormState(),dailyMeasurements};
    const antes=DailyBatch.reports.slice();
    if(DailyBatch.editIndex>=0)DailyBatch.reports[DailyBatch.editIndex]=report;else DailyBatch.reports.push(report);
    if(!saveDailyBatch()){DailyBatch.reports=antes;avisarNoGuardo();return}
    DailyBatch.editIndex=-1;store.del(draftStorageKey());Captura=null;renderDailyBatch();$('obs').value='';extLoad({});
    go('dailyBatch');toast('Máquina agregada.');return;
  }
  $('sum').innerHTML=rows.map(r=>{if(r[2])return '<div class="h2">'+esc(r[0])+'</div>';const failure=/^(NO|FALLA|EN PARO)$/i.test(String(r[1]||'').trim());return '<div class="row'+(failure?' row-failure':'')+'"><span>'+esc(r[0])+'</span><b>'+esc(r[1])+'</b></div>'}).join('');
  const corrige=!isDaily()&&Preventivos.ver(Runtime.captura);
  currentReportFolio=corrige?corrige.folio:'MTTO-…';currentReportRevision=corrige?corrige.p||corrige.revision+1:1;$('fn').textContent=fileName();currentReportFolio='';currentReportRevision=1;
  $('confirmActionBtn').textContent=isDaily()?'Generar reporte':'Marcar listo para liberación';
  $('dailyExportChoice').hidden=!isDaily();
  go('confirm');
}
function confirmReportAction(){if(isDaily())send();else markReadyForRelease()}
function renderReleaseSummary(){
 const box=$('releaseSummary');if(!box)return;
 const rows=(Runtime.rows||[]).slice(1).filter(r=>r[2]!==5);
 box.innerHTML='<div class="release-summary-head"><b>'+esc(Runtime.machine||Runtime.area)+'</b><span>'+esc(Runtime.area)+' · '+esc(Runtime.code)+'</span></div>'+rows.slice(0,12).map(r=>'<div class="row"><span>'+esc(r[0])+'</span><b>'+esc(r[1]||'—')+'</b></div>').join('')+'<p class="muted">'+Math.max(0,rows.length-12)+' datos adicionales incluidos en el reporte final.</p>';
}
function syncReleaseFields(){const r=Runtime.release||{};if(!$('releaseLibero').value)$('releaseLibero').value=nombreUsuario();$('releaseMachineStatus').value=r.machineStatus||'';$('releaseComments').value=r.comments||''}
/* El resultado en línea es parte de lo que se firma. Llenarlo por primera vez no es cambiarlo. */
function cambiarResultado(){
 const antes=Runtime.release&&Runtime.release.machineStatus||'',ahora=$('releaseMachineStatus').value;
 if(antes&&antes!==ahora&&hayFirmas()){
  if(!window.confirm('Este reporte ya tiene firmas. Si cambia el resultado, se borran y hay que firmar de nuevo.\n\n¿Cambiarlo?')){$('releaseMachineStatus').value=antes;return}
  Runtime.avisoFirmas=true;borrarFirmas();
 }
 updateReleaseField();
}
function updateReleaseField(){Runtime.release=Runtime.release||{status:'awaiting_release',machineStatus:'',comments:''};Runtime.release.machineStatus=$('releaseMachineStatus').value;Runtime.release.comments=$('releaseComments').value;saveDraft();pintarLiberar()}
function markReadyForRelease(){
 if(isDaily())return send();
 Runtime.avisoFirmas=false;
 Runtime.release=Runtime.release||{};Runtime.release.status='awaiting_release';Runtime.release.machineStatus=Runtime.release.machineStatus||'';Runtime.release.comments=Runtime.release.comments||'';
 saveDraft();renderReleaseSummary();syncReleaseFields();renderSavedPreventiveDrafts();renderSavedPreventiveDraftCount();
 go('releaseFinal');toast('Preventivo listo. Quedó en espera de liberación final.');
}
function editPreventiveStageOne(){
 if(!avisarFirmas())return;
 Runtime.release=Runtime.release||{};Runtime.release.status='in_progress';saveDraft();go('form');toast('Puede continuar editando la etapa preventiva.');
}
function appendFinalReleaseRows(){
 const labels=['Visto bueno de CCM','Estado de máquina en línea','Comentarios de liberación final','Responsable de CCM','Firmante CCM','Firma CCM','Responsable','Firma Responsable','Encargado de producción','Firma Encargado de producción'];
 const base=(Runtime.rows||[]).filter((r,i)=>i===0||!labels.includes(String(r[0]||'')));
 const reporter=base[base.length-1]&&base[base.length-1][0]==='Reportó'?base.pop():null;
 const finalRows=[['Visto bueno de CCM',$('ccmApproval').value||'Pendiente'],['Estado de máquina en línea',$('releaseMachineStatus').value||'No especificado'],['Comentarios de liberación final',$('releaseComments').value.trim()||'—'],['Responsable de CCM',$('ccmName').value.trim()||'—'],['Firmante CCM',Signatures.ccm.name||'—'],['Firma CCM',Signatures.ccm.hex?'Firma manuscrita capturada':'Sin firma'],['Responsable',Signatures.responsable.name||'—'],['Firma Responsable',Signatures.responsable.hex?'Firma manuscrita capturada':'Sin firma'],['Encargado de producción',Signatures.production.name||'—'],['Firma Encargado de producción',Signatures.production.hex?'Firma manuscrita capturada':'Sin firma']];
 Runtime.rows=[...base,...finalRows,...(reporter?[reporter]:[])];
}
function finish(){
  setFormState(null);resetRuntime('preventive');DailyBatch.active=false;Captura=null;
  history.replaceState({s:'menu'},'');show('menu');
}

/* Borrador: si la app se cierra no se pierde lo escrito */
function draftIndex(){try{return JSON.parse(store.get(KEYS.preventiveDrafts,'[]'))}catch(e){return[]}}
function saveDraft(){
 if(!isDaily())revisarFirmas();
 if(Runtime.reponer){Runtime.reponer=false;savePartsPhotos().catch(()=>{});savePreventivePhotos().catch(()=>{})}
 const key=draftStorageKey(),state=getFormState();
 if(isDaily()){state.abierto=true;state.editando=DailyBatch.editIndex>=0}
 const guardado=store.set(key,JSON.stringify(state));
 if(guardado&&!isDaily()){
  const all=draftIndex().filter(x=>x.key!==key);
  all.unshift({key,area:Runtime.area,code:Runtime.code,machine:Runtime.machine||Runtime.area,maquinaId:state.maquinaId,updated:state.updated,captura:state.captura,status:(Runtime.release&&Runtime.release.status)||'in_progress'});
  return store.set(KEYS.preventiveDrafts,JSON.stringify(all.slice(0,50)));
 }
 return guardado;
}
function avisarNoGuardo(){alert('No se guardó: el dispositivo está lleno.\n\nNo cierre esta pantalla. Haga un respaldo en Herramientas y libere espacio, o anote lo capturado.')}
function loadDraft(){
  let raw=null;try{raw=JSON.parse(store.get(draftStorageKey(),'null'))}catch(e){}
  /* Un borrador del catálogo anterior (p. ej. IMP-1 guardado con code CAM) carga con su code vigente. */
  const s=normalizeDraft(raw),cur=s?machineCurrent(s.code,s.machine||''):null;
  const ok=!!s&&(s.code===Runtime.code||cur.code===Runtime.code)&&(s.flow||'preventive')===Runtime.checkType;
  if(ok&&s.code!==Runtime.code){s.code=cur.code;s.machine=cur.name;s.area=Runtime.area}
  const sinQuien=!ok||!s.fields||s.fields.pmHizo===undefined; // nuevo, o de una versión que no lo preguntaba
  const keep={d:$('d').value,t:$('t').value,ccm:$('ccmName').value,resp:$('respSigName').value,production:$('productionName').value};
  setFormState(ok?s:null);
  if(ok&&s.refacciones&&corrigiendo())renderParts(s.refacciones);
  $('d').value=$('d').value||keep.d;$('t').value=$('t').value||keep.t;
  if(!$('ccmName').value){$('ccmName').value=keep.ccm;Signatures.ccm.name=keep.ccm.trim()}
  if(!$('respSigName').value){$('respSigName').value=keep.resp;Signatures.responsable.name=keep.resp.trim()}
  if(!$('productionName').value){$('productionName').value=keep.production;Signatures.production.name=keep.production.trim()}
  $('d').classList.remove('bad');$('t').classList.remove('bad');
  if(sinQuien)$('pmHizo').value=nombreUsuario();
  if(hayFirmas()&&(!Runtime.firmado||sinQuien))Runtime.firmado=huellaFirmada(); // firmado con una versión anterior
}
function closeFormToTools(){
 if(isDaily()){
  const cambio=contenidoDiario()!==Runtime.inicial;if(cambio&&!saveDraft()){avisarNoGuardo();return}
  go('dailyArea');if(cambio||Runtime.retomado)toast('Guardado. Está en «Sin terminar».');return;
 }
 Runtime.release=Runtime.release||{};Runtime.release.status='in_progress';if(!saveDraft()){avisarNoGuardo();return}
 renderSavedPreventiveDrafts();renderSavedPreventiveDraftCount();go('preventiveDrafts');toast('Borrador guardado. Puede retomarlo desde Preventivos en curso.')}
function openPreventiveDrafts(){go('preventiveDrafts')}
function renderSavedPreventiveDraftCount(){const el=$('preventiveDraftCount');if(el){const items=draftIndex().filter(x=>store.get(x.key,'')),waiting=items.filter(x=>x.status==='awaiting_release').length;el.textContent=waiting+' por liberar';el.title=items.length+' formatos guardados'}}
function renderSavedPreventiveDrafts(){
 const box=$('savedPreventiveDrafts');if(!box)return;
 const items=draftIndex().filter(x=>store.get(x.key,''));
 box.innerHTML=items.length?items.map(x=>{const waiting=x.status==='awaiting_release',corrige=folioCorregido(x);return '<article class="card preventive-status-card" style="margin:0"><div class="preventive-status-top"><b>'+esc(x.machine||x.area)+'</b><span class="status-pill '+(waiting?'waiting':'progress')+'">'+(waiting?'En espera de liberación':'En curso')+'</span></div>'+(corrige?'<b class="preventive-status-folio">Corrección de '+esc(corrige)+'</b>':'')+'<small style="display:block;color:var(--muted);margin:5px 0 12px">'+esc(x.area)+' · '+esc(x.code)+' · '+esc(new Date(x.updated).toLocaleString('es-MX'))+'</small><div class="context-actions"><button class="btn btn-p" type="button" onclick="resumePreventiveDraft(&quot;'+esc(x.key)+'&quot;)">'+(waiting?'Continuar liberación':'Continuar llenando')+'</button>'+(waiting?'<button class="btn btn-s" type="button" onclick="editDraftPreventive(&quot;'+esc(x.key)+'&quot;)">Editar preventivo</button>':'')+'<button class="btn btn-s" type="button" onclick="deletePreventiveDraft(&quot;'+esc(x.key)+'&quot;)" style="color:#9c1c14">'+(corrige?'Descartar corrección':'Eliminar formato')+'</button></div></article>'}).join(''):'<div class="empty">No hay formatos preventivos guardados.</div>';
}
/* Folio que corrige un borrador, o '' si es un preventivo nuevo. */
const folioCorregido=x=>{const e=Preventivos.ver(x.captura);return e&&e.revision?e.folio:''};
async function deletePreventiveDraft(key){
 const item=draftIndex().find(x=>x.key===key);
 if(!item){renderSavedPreventiveDrafts();return}
 const corrige=folioCorregido(item);
 if(!window.confirm(corrige?'¿Descartar la corrección de '+corrige+'? El folio se queda como está.':'¿Eliminar definitivamente el preventivo en curso de '+(item.machine||item.area)+'? Esta acción no se puede deshacer.'))return;
 if(!corrige)try{await Preventivos.cancelar(item.captura)}catch(e){}
 store.del(key);
 store.set(KEYS.preventiveDrafts,JSON.stringify(draftIndex().filter(x=>x.key!==key)));
 try{await clearPreventiveWorkspace(item.code,item.machine||item.area,!!corrige)}catch(e){}
 renderSavedPreventiveDrafts();renderSavedPreventiveDraftCount();
 toast(corrige?'Corrección descartada. '+corrige+' se queda como estaba.':'Formato preventivo eliminado.');
}
async function editDraftPreventive(key){
 let dr=null;try{dr=normalizeDraft(JSON.parse(store.get(key,'null')))}catch(e){}
 if(!dr||!dr.code)return;
 resetRuntime('preventive',{area:dr.area||dr.code,code:dr.code,machine:dr.machine||''});await startCheck('preventive');
 if(!avisarFirmas()){go('preventiveDrafts');return}
 Runtime.release.status='in_progress';saveDraft();go('form');
}
async function resumePreventiveDraft(key){
 let dr=null;try{dr=normalizeDraft(JSON.parse(store.get(key,'null')))}catch(e){}
 if(!dr||!dr.code){toast('No se encontró el borrador.');renderSavedPreventiveDrafts();return}
 resetRuntime('preventive',{area:dr.area||dr.code,code:dr.code,machine:dr.machine||''});
 await startCheck('preventive');
 if(dr.release&&dr.release.status==='awaiting_release'){
  review();
  if($('confirm').classList.contains('active')){renderReleaseSummary();syncReleaseFields();go('releaseFinal')}
  else toast('El preventivo necesita revisión antes de continuar con la liberación.');
 }
}
function restoreSignature(who,hex){
 const item=Signatures[who],canvas=$(who==='ccm'?'ccmSigPad':who==='responsable'?'respSigPad':'productionSigPad');signatureClear(who);
 if(!hex)return;const ctx=canvas.getContext('2d'),img=ctx.createImageData(300,100);
 for(let i=0;i<300*100;i++){const n=parseInt(hex.slice(i*2,i*2+2),16),v=Number.isNaN(n)?255:n,j=i*4;/* 0 es negro (tinta): no usar ||255, que lo volvería blanco */img.data[j]=img.data[j+1]=img.data[j+2]=v;img.data[j+3]=255}
 const tmp=document.createElement('canvas');tmp.width=300;tmp.height=100;tmp.getContext('2d').putImageData(img,0,0);ctx.drawImage(tmp,0,0,canvas.width,canvas.height);item.hex=hex;item.w=300;item.h=100;
}


/* Recientes */
/* Una revisión ocupa el lugar de la anterior: un folio es un renglón. */
function guardarEnHistorial(r){
  const l=historialCrudo(),i=l.findIndex(x=>x&&x.captura===r.captura);if(i<0){addRecent(r);return}
  l[i]=r;store.set(KEYS.history,JSON.stringify(l));AppState.history=l;
}
function addRecent(r){const key=KEYS.history;if(Array.isArray(r.rows))r.rows=r.rows.filter(row=>row[2]!==5);let l=historialCrudo();if(!r.id)r.id=r.folio||('MTTO-'+Date.now());l.unshift(r);store.set(key,JSON.stringify(l.slice(0,500)));AppState.history=l.slice(0,500)}
/* Tal como está guardado: se usa para escribir, sin quitar los renglones dañados. Para leer, getRecent. */
function historialCrudo(){try{const v=JSON.parse(store.get(KEYS.history,'[]'));return Array.isArray(v)?v:[]}catch(e){return[]}}
const getRecent=()=>historialCrudo().filter(r=>r&&typeof r==='object');
function filterReportHistory(){renderRecent()}
function editGeneratedReport(){
 /* Al liberar se borró lo guardado de esta máquina. Si corrige algo, el borrador nuevo lleva otra vez refacciones y fotos. */
 if(!isDaily())Runtime.reponer=true;
 show('form');toast('Puede modificar el reporte y volver a generarlo.')}
function openHistoryReport(id){
 const r=getRecent().find(x=>x.id===id||x.folio===id);
 if(!r){const e=Preventivos.todos().find(x=>x.folio===id);if(e&&e.revision)verRevision(e.id,e.revision);else if(e)toast(e.folio+' se canceló: no tiene documento.');return}
 const nombres=Array.isArray(r.files)&&r.files.length?r.files.map(f=>String(f&&f.name||'')):String(r.n||'').split(', ');
 const archivos=nombres.filter(x=>/\.(pdf|xlsx)$/i.test(x)).sort((a,b)=>/\.pdf$/i.test(b)-/\.pdf$/i.test(a));
 if(Bridge.has('openSavedReport'))for(const x of archivos)if(Bridge.openSavedReport(x,/\.pdf$/i.test(x)?PDF_MIME:XLSX_MIME)==='ok')return;
 const rows=(Array.isArray(r.rows)?r.rows:[]).filter(Array.isArray),preview=rows.map(x=>String(x[0]||'')+': '+String(x[1]||'')).join('\n');
 if(archivos.length&&(Bridge.has('openSavedReport')||!rows.length)){toast('No se pudo abrir el archivo. Compruebe que siga en Descargas/Chiaplast.');if(!rows.length)return}
 if(window.confirm((r.folio||'Reporte')+'\n\n'+(r.a||'')+' · '+(r.w||'')+'\n\n'+preview.slice(0,1800)+'\n\n¿Deseas compartir los datos de este reporte?')){
  try{if(navigator.share)navigator.share({title:r.folio||'Reporte Chiaplast',text:preview});else if(navigator.clipboard)navigator.clipboard.writeText(preview).then(()=>toast('Datos del reporte copiados.'));else toast('No se pudo compartir el reporte.')}catch(e){toast('No se pudo compartir el reporte.')}
 }
}
function renderHomeFollowup(){
  const reminderBox=$('menuReminderCount'),taskBox=$('widgetKanbanCount'),specialBox=$('specialWorkCount'),boardBox=$('widgetBoardCount');
  const reminders=loadReminders().filter(r=>r.status!=='done').length;
  const tasks=loadKanban(),active=tasks.filter(t=>(t.status||'todo')!=='done').length;
  const special=specialAll().filter(x=>x.status!=='done').length;
  if(reminderBox)reminderBox.textContent=reminders+' '+(reminders===1?'pendiente':'pendientes');
  if(taskBox)taskBox.textContent=active+' '+(active===1?'activa':'activas');
  if(specialBox)specialBox.textContent=special+' '+(special===1?'pendiente':'pendientes');
  if(boardBox){const m=new Date().toLocaleDateString('es-MX',{month:'long'});boardBox.textContent=m.charAt(0).toUpperCase()+m.slice(1)}
}
function renderRecent(targetId='recent',searchId='historySearch'){
  const target=$(targetId),search=$(searchId);
  if(!target)return;
  const q=(search&&search.value||'').trim().toLowerCase();
  const todos=getRecent(),visto=new Set(todos.map(r=>String(r.folio||r.id)));
  /* El historial guarda los últimos 500; los preventivos más viejos siguen en el registro. Uno cancelado va en su fecha. */
  Preventivos.todos().filter(e=>(e.revision||e.cancelado)&&e.folio&&!visto.has(e.folio)).sort((a,b)=>Registro.momento(b).localeCompare(Registro.momento(a))).forEach(e=>{
    const m=MAQUINA.get(e.maquinaId),cuando=Registro.momento(e),i=e.cancelado?todos.findIndex(r=>{const f=Registro.momento(Registro.fechaDe(r.w));return f&&(f<cuando||(f===cuando&&String(r.folio)<e.folio))}):-1;
    todos.splice(i<0?todos.length:i,0,{id:e.folio,folio:e.folio,captura:e.id,a:m?MACHINE_DB[partesId(m.id).code].area:'',m:m?m.nombre:e.maquina||'',w:fmtD(e.fecha)+' '+(e.hora||''),k:'preventive'});
  });
  const l=todos.filter(r=>!q||[r.folio,r.id,r.a,r.m,r.w,r.n,r.k].join(' ').toLowerCase().includes(q));
  target.innerHTML=l.length?l.map(r=>{
    const id=esc(r.id||r.folio||''),e=r.k==='daily'?null:Preventivos.porHistorial(r),de=e?esc(e.id):'';
    const marca=e&&e.cancelado?' · Cancelado, sin documento':e?(e.revision>1?' · Revisión '+e.revision:'')+(e.estado==='no_liberada'?' · No liberada':''):'';
    return '<div class="rec-folio"><button type="button" class="rec" style="width:100%;text-align:left" data-report-id="'+id+'"><span><b>'+esc(r.folio||r.id||'Reporte anterior')+' · '+esc(r.a||'')+esc(marca)+'</b><span>'+esc(r.m||'')+' · '+esc(r.w||'')+(r.n?' · '+esc(r.n):'')+'</span></span><span>'+(r.k==='daily'?'Diario':'Preventivo')+'</span></button>'
      +(e&&e.revision?'<div class="rec-acciones"><button type="button" class="link" data-corregir="'+de+'">Corregir</button>'+Array.from({length:e.revision-1},(_,i)=>'<button type="button" class="link" data-revision="'+(i+1)+'" data-de="'+de+'">Ver revisión '+(i+1)+'</button>').join('')+'</div>':'')+'</div>';
  }).join(''):'<div class="empty">No hay reportes que coincidan con la búsqueda.</div>';
  target.querySelectorAll('[data-report-id]').forEach(btn=>btn.addEventListener('click',()=>openHistoryReport(btn.getAttribute('data-report-id'))));
  target.querySelectorAll('[data-corregir]').forEach(btn=>btn.addEventListener('click',()=>Preventivos.corregir(btn.dataset.corregir)));
  target.querySelectorAll('[data-revision]').forEach(btn=>btn.addEventListener('click',()=>verRevision(btn.dataset.de,+btn.dataset.revision)));
  const count=$('notesHistoryCount');
  if(targetId==='notesRecent'&&count)count.textContent=l.length+' FOLIOS';
}

/* Inicio: splash visible y restauración de sesión coherente */
const storageReady=recuperarRestauracion().then(runStorageMigrations).then(Preventivos.preparar).catch(()=>{});
syncAppState();
Promise.all([storageReady,new Promise(r=>setTimeout(r,1500))]).then(()=>{
  syncAppState();
  root(AppState.session?'menu':'login');
  if(avisoPorAbrir&&AppState.session)openReminderFromNotification(avisoPorAbrir);
  Pendientes.alarmas({todas:true}); // Android las olvida si se fuerza el cierre de la app
  Envios.arrancar().catch(()=>{});
  revisarRespaldoAlAbrir().catch(()=>{}).then(()=>Preventivos.avisarIlegibles()).then(()=>revisarNotas()).catch(()=>{});
});
setInterval(()=>{if(!document.hidden)revisarNotas().catch(()=>{})},60*60*1000);


