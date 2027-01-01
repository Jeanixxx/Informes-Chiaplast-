/* ===== Recordatorios locales: comprobados solo mientras el HTML está activo ===== */
const reminderKey=()=>KEYS.reminders;
function loadReminders(){try{const v=JSON.parse(store.get(reminderKey(),'[]'));return Array.isArray(v)?v:[]}catch(e){return[]}}
/* Anota además lo que cambió, para la nube (pendientes.js). Todo lo que escribe esta lista pasa por aquí. */
function saveReminders(items){return Pendientes.guardar('recordatorio',items)}
function renderReminders(){
  const list=$('reminderList');if(!list)return;
  const items=loadReminders().sort((a,b)=>(a.due||'').localeCompare(b.due||''));
  if(!items.length){list.innerHTML='<div class="empty">Sin avisos.</div>';return}
  const now=Date.now(),st=Pendientes.leer(),hechas=new Set(loadKanban().filter(t=>t.status==='done').map(t=>t.id));
  list.innerHTML=items.map(item=>{
    const done=item.status==='done',due=Date.parse(item.due),fijo=Pendientes.fijo('recordatorio',item),origen=Pendientes.origen('recordatorio',item,st);
    const state=done?'Completado':hechas.has(item.taskId)?'Tarea terminada':item.notified?'Aviso emitido':Number.isFinite(due)&&due<now?'Vencido · pendiente':!Number.isFinite(due)?'Sin fecha':Pendientes.suena('recordatorio',item)?'Programado':'De otra área: no suena aquí';
    const when=!Number.isFinite(due)?[item.date,item.time].filter(Boolean).join(' · '):item.time?new Date(due).toLocaleString():fmtD(item.date)+', sin hora: 8:00 a. m.';
    return '<article class="reminder-item'+(done?' is-done':'')+'" data-pendiente="'+esc(item.id)+'"><div><b>'+esc(item.text)+'</b></div><span class="chip">'+esc(state)+'</span><div class="reminder-meta">'+esc(when)+(item.machine?' · '+esc(item.machine):'')+(item.taskId?' · Vinculado al tablero':'')+'</div>'
      +(origen?'<div class="reminder-meta">'+esc(origen)+'</div>':'')+(item.details?'<div class="reminder-meta">'+esc(item.details)+'</div>':'')
      +'<div class="reminder-actions">'+(fijo?'':'<button class="btn btn-s" type="button" onclick="editReminder(pendienteDe(this))">Editar</button>')+'<button class="btn btn-s" type="button" onclick="toggleReminderStatus(pendienteDe(this))">'+(done?'Reabrir':'Completar')+'</button>'+(fijo?'':'<button class="btn btn-s" type="button" onclick="deleteReminder(pendienteDe(this))">Eliminar</button>')+'</div>'+(fijo?'<div class="reminder-meta">Se cambia y se elimina en Statistics</div>':'')+'</article>';
  }).join('');
}
/* Vuelve a pedir todas las alarmas. Sin el permiso se abre Ajustes una sola vez; al concederlo, onResume las programa todas. */
function syncNativeReminders(){
  if(Pendientes.alarmas({todas:true,abrir:true})==='permission_required')toast('Autoriza las alarmas exactas en Ajustes para recibir avisos puntuales.');
}
window.syncNativeReminders=syncNativeReminders;
/* Se tocó la notificación. Con la app cerrada, Android avisa antes de que termine de abrir: se guarda hasta entonces. */
let avisoPorAbrir='';
window.openReminderFromNotification=function(id){
  if($('splash').classList.contains('active')||!isIn()){avisoPorAbrir=id;return}
  avisoPorAbrir='';
  const items=loadReminders(),item=items.find(r=>r.id===id),tarea=!item&&/^tarea:/.test(id)&&loadKanban().find(t=>'tarea:'+t.id===id);
  if(item){item.notified=true;saveReminders(items)}
  root(tarea?'kanban':'reminders');
  const suya=[...$(tarea?'kanban':'reminderList').querySelectorAll('[data-pendiente]')].find(x=>x.dataset.pendiente===(item||tarea||{}).id);
  if(suya)suya.scrollIntoView({block:'center'});
  if(item)toast('Aviso de mantenimiento · '+item.text);else if(tarea)toast('Vence la tarea · '+tarea.title);else toast('Ese pendiente ya no está.');
};
function addReminder(event){
  if(event&&event.preventDefault)event.preventDefault();
  const text=$('reminderText').value.trim(),date=$('reminderDate').value,time=$('reminderTime').value;
  if(!text||!date||!time){toast('Completa la tarea, la fecha y la hora.');return}
  const due=new Date(date+'T'+time+':00');
  if(Number.isNaN(due.getTime())){toast('La fecha u hora no es válida.');return}
  if(due.getTime()<=Date.now()){toast('Elige una fecha y hora futuras.');return}
  const taskId=$('reminderTaskId').value.trim(),requestedId=$('reminderId').value;
  const items=loadReminders(),previous=items.find(r=>(r.id===requestedId||(taskId&&r.taskId===taskId))&&!Pendientes.fijo('recordatorio',r));
  const id=previous?previous.id:Date.now().toString(36)+Math.random().toString(36).slice(2,7);
  const item={...previous,id,text,date,time,due:due.toISOString(),machine:$('reminderMachine').value.trim(),maquinaId:maquinaId('',$('reminderMachine').value),taskId:taskId||(previous&&previous.taskId)||'',status:'pending',notified:false,updatedAt:Date.now(),createdAt:previous&&previous.createdAt||Date.now()};
  delete item.tarde;
  const index=items.findIndex(r=>r.id===id);if(index>=0)items[index]=item;else items.push(item);
  if(!saveReminders(items))return;
  /* A una tarea de la nube no se le inventa fecha límite: sonaría además a las 8:00. */
  if(item.taskId){const tasks=loadKanban(),task=tasks.find(t=>t.id===item.taskId);if(task){task.reminderId=id;if(!task.due&&!task.nube)task.due=date;saveKanban(tasks)}}
  let message='Recordatorio guardado en este dispositivo. En navegador, el aviso requiere mantener Chiaplast abierta.';
  if(Bridge.available){const result=Pendientes.alarmas({abrir:true});if(result==='permission_required')message='Guardado. Autoriza las alarmas exactas en Ajustes para recibir el aviso puntual.';else if(result==='error')message='Guardado localmente; Android no pudo programar la notificación.';else message='Recordatorio guardado y programado en Android.'}
  $('reminderId').value='';$('reminderTaskId').value='';$('reminderText').value='';$('reminderMachine').value='';
  renderReminders();renderKanban();renderHomeFollowup();toast(message);
}
function editReminder(id){
  const item=loadReminders().find(r=>r.id===id);if(!item)return;if(Pendientes.fijo('recordatorio',item)){toast('Se cambia en Statistics.');return}
  const fallback=reminderDefault(),future=Date.parse(item.due)>Date.now();
  $('reminderId').value=item.id;$('reminderTaskId').value=item.taskId||'';$('reminderText').value=item.text;
  $('reminderMachine').value=item.machine||'';$('reminderDate').value=future?item.date:fallback.date;$('reminderTime').value=future?item.time:fallback.time;
  $('remindersCard').scrollIntoView({block:'start',behavior:'smooth'});$('reminderText').focus();
}
function toggleReminderStatus(id){
  const items=loadReminders(),item=items.find(r=>r.id===id);if(!item)return;
  item.status=item.status==='done'?'pending':'done';item.updatedAt=Date.now();
  if(item.status==='pending')item.notified=false;
  if(!saveReminders(items))return;
  const tasks=loadKanban(),task=tasks.find(t=>t.id===item.taskId||t.reminderId===id);
  if(task){task.status=item.status==='done'?'done':'todo';saveKanban(tasks)}
  Pendientes.alarmas();renderReminders();renderKanban();renderHomeFollowup();
}
function deleteReminder(id){
  const items=loadReminders(),item=items.find(r=>r.id===id);if(!item)return;if(Pendientes.fijo('recordatorio',item)){toast('Se elimina en Statistics.');return}
  if(!saveReminders(items.filter(r=>r.id!==id)))return;
 
  if(item.taskId){const tasks=loadKanban(),task=tasks.find(t=>t.id===item.taskId);if(task)delete task.reminderId;saveKanban(tasks)}
  Pendientes.alarmas();renderReminders();renderKanban();renderHomeFollowup();toast('Recordatorio eliminado.');
}
async function enableReminderNotifications(){
  if(!('Notification' in window)){toast('Este entorno no permite notificaciones del navegador. Los avisos aparecerán dentro de Chiaplast mientras esté abierta.');return}
  try{const permission=await Notification.requestPermission();toast(permission==='granted'?'Notificaciones permitidas mientras el entorno las admita.':'No se concedió permiso. Los avisos aparecerán dentro de Chiaplast mientras esté abierta.')}
  catch(e){toast('No fue posible solicitar permiso de notificaciones en este entorno.')}
}
function checkReminders(){
  if(document.hidden||Bridge.available)return;
  const now=Date.now(),items=loadReminders();let changed=false;
  items.forEach(item=>{
    const due=Date.parse(item.due);
    if(item.status!=='done'&&!item.notified&&!item.tarde&&Number.isFinite(due)&&due<=now&&Pendientes.suena('recordatorio',item)){
      item.notified=true;changed=true;const msg='Mantenimiento pendiente: '+item.text;
      if('Notification' in window&&Notification.permission==='granted'){try{new Notification('Chiaplast · Recordatorio',{body:msg,tag:'chiaplast-'+item.id})}catch(e){toast(msg)}}else toast(msg);
    }
  });
  if(changed){saveReminders(items);renderReminders();renderHomeFollowup()}
}
setInterval(checkReminders,15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkReminders()});
