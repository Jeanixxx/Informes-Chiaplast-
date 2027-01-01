/* ===== Tablero Kanban local ===== */
const kanbanKey=()=>KEYS.kanban;
function loadKanban(){try{const a=JSON.parse(store.get(kanbanKey(),'[]'));return Array.isArray(a)?a:[]}catch(e){return[]}}
/* Anota además lo que cambió, para la nube (pendientes.js). Todo lo que escribe esta lista pasa por aquí. */
function saveKanban(a){return Pendientes.guardar('tarea',a)}
const nuevaTarea=x=>({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),due:'',status:'todo',created:Date.now(),...x});
const tareaAbierta=(tasks,origen)=>tasks.find(t=>t.origen===origen&&(t.status||'todo')!=='done');
function guardarTarea(tasks,machine,details,aviso){
  if(saveKanban(tasks)){Pendientes.alarmas();toast(aviso)}
  else alert('No se guardó la tarea de seguimiento de '+machine+'. El dispositivo está lleno.\n\nAnótela antes de salir:\n'+details);
}
/* Tarea que nace de una falla al liberar. `origen` evita repetirla si el reporte se corrige y se genera otra vez, aunque
   ya esté terminada: esa solo se vuelve a abrir si las fallas son otras. */
function crearSeguimiento(origen,fallas,folio,nota,de){
  const tasks=loadKanban(),machine=de.machine||de.area||'',ya=tareaAbierta(tasks,origen)||tasks.find(t=>t.origen===origen&&!t.noLiberada);
  const enFalla='En falla: '+fallas.join(', '),details=['Folio '+folio,enFalla,nota].filter(Boolean).join('\n');
  if(ya&&ya.status==='done'&&String(ya.details||'').split('\n').includes(enFalla)){toast('La tarea de seguimiento de esa falla ya está terminada.');return}
  if(ya){ya.details=details;if(ya.status==='done')ya.status='todo'}
  else tasks.push(nuevaTarea({title:'Seguimiento · '+machine,area:[de.area,machine&&machine!==de.area?machine:''].filter(Boolean).join(' · '),maquinaId:maquinaId(de.code,de.machine),details,origen}));
  guardarTarea(tasks,machine,details,ya?'La tarea de seguimiento quedó al día.':'Tarea creada en el tablero Kanban.');
}
const pendienteNoLiberada=origen=>loadKanban().some(t=>t.noLiberada&&t.origen===origen&&(t.status||'todo')!=='done');
/* Un preventivo no liberado deja un solo pendiente, el mismo aunque se corrija. Se termina solo al quedar liberada la
   máquina, con ese folio o con otro. Uno de fecha anterior no cuenta: después de él se supo que no funcionaba. */
function tareasDelPreventivo(rec){
  const r=rec.registro,de=rec.estado||{},machine=de.machine||de.area||'',fallas=Registro.enFalla(r);
  const tasks=loadKanban(),suya=tasks.find(t=>t.origen===r.id&&t.noLiberada);
  if(r.estado==='no_liberada'){
    const ya=suya||tareaAbierta(tasks,r.id);
    const details=['Folio '+r.folio,[r.resultado,r.ccm==='No aprobado'?'CCM no aprobó':''].filter(Boolean).join('. '),fallas.length?'En falla: '+fallas.join(', '):'',r.comentarios,r.observaciones].filter(Boolean).join('\n'),title='No liberada · '+machine;
    if(ya){Object.assign(ya,{title,details,noLiberada:true});if(ya.status==='done')ya.status='todo'}
    else tasks.push(nuevaTarea({title,area:[de.area,machine&&machine!==de.area?machine:''].filter(Boolean).join(' · '),maquinaId:r.maquinaId,details,origen:r.id,noLiberada:true}));
    guardarTarea(tasks,machine,details,ya?'El pendiente de Kanban quedó al día.':'Quedó un pendiente en Kanban.');
    return;
  }
  /* Uno que llegó de otra tablet no trae su folio: vale la hora en que se creó. */
  const momento=t=>t.origen?Registro.momento(Preventivos.ver(t.origen)||{}):fechaLocal(t.created)+new Date(t.created).toTimeString().slice(0,5);
  const suyos=tasks.filter(t=>t.noLiberada&&(t.status||'todo')!=='done'&&(t===suya||(r.maquinaId&&t.maquinaId===r.maquinaId&&momento(t)<=Registro.momento(r))));
  if(suyos.length){
    suyos.forEach(t=>{t.details+='\nLiberada el '+fmtD(r.fecha)+(r.revision>1?', revisión '+r.revision+' de ':', con ')+r.folio+'.'});
    saveKanban(tasks);suyos.forEach(t=>moveKanbanTask(t.id,'done'));
  }
  if(rec.tarea)crearSeguimiento(r.id,fallas,r.folio,(de.fields&&de.fields.obs||'').trim(),de);
}
function addKanbanTask(){
  const title=$('kanbanTitle').value.trim();if(!title){toast('Escribe el nombre de la tarea.');$('kanbanTitle').focus();return}
  const tasks=loadKanban();tasks.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),title,area:$('kanbanArea').value.trim(),maquinaId:maquinaId('',$('kanbanArea').value),due:$('kanbanDue').value,details:$('kanbanDetails').value.trim(),status:'todo',created:Date.now()});
  if(!saveKanban(tasks))return;
  $('kanbanTitle').value='';$('kanbanArea').value='';$('kanbanDue').value='';$('kanbanDetails').value='';Pendientes.alarmas();renderKanban();toast('Tarea agregada al tablero.');
}
const avisosDe=(reminders,task)=>reminders.filter(r=>r.taskId===task.id||r.id===task.reminderId);
function moveKanbanTask(id,status){
  const tasks=loadKanban(),task=tasks.find(x=>x.id===id);if(!task)return;
  const terminada=task.status==='done';task.status=status;if(!saveKanban(tasks))return;
  /* Terminarla da por atendidos sus avisos abiertos y los marca. Al reabrirla regresan solo esos, no los que ya estaban atendidos. */
  const reminders=loadReminders(),suyos=avisosDe(reminders,task),cambian=status==='done'?suyos.filter(r=>r.status!=='done'):terminada?suyos.filter(r=>r.status==='done'&&r.conTarea):[];
  if(cambian.length){cambian.forEach(r=>{if(status==='done')Object.assign(r,{status:'done',conTarea:true});else{r.status='pending';delete r.conTarea}});saveReminders(reminders)}
  Pendientes.alarmas();renderKanban();renderReminders();renderHomeFollowup();
}
function deleteKanbanTask(id){
  const tasks=loadKanban(),task=tasks.find(x=>x.id===id);if(!task)return;
  if(Pendientes.fijo('tarea',task)){toast('Se elimina en Statistics.');return}
  if(!saveKanban(tasks.filter(t=>t.id!==id)))return;
  const reminders=loadReminders(),linked=avisosDe(reminders,task);
  if(linked.length){linked.forEach(r=>{delete r.taskId});saveReminders(reminders)}
  Pendientes.alarmas();renderKanban();renderReminders();renderHomeFollowup();toast('Tarea eliminada; sus avisos se conservaron.');
}
/* El identificador puede venir de la nube: se lee de la tarjeta, nunca se escribe dentro de un onclick. */
const pendienteDe=boton=>boton.closest('[data-pendiente]').dataset.pendiente;
function renderKanban(){
  const tasks=loadKanban(),cols={todo:$('kanbanTodo'),doing:$('kanbanDoing'),done:$('kanbanDone')};if(!cols.todo)return;
  const openCount=tasks.filter(task=>(task.status||'todo')!=='done').length;
  const countLabel=$('kanbanOpenCount');
  if(countLabel)countLabel.textContent=openCount+' '+(openCount===1?'ORDEN ACTIVA':'ÓRDENES ACTIVAS');
  const st=Pendientes.leer(),hoy=fechaLocal();
  const tarjeta=(t,k)=>{
    const origen=Pendientes.origen('tarea',t,st),fijo=Pendientes.fijo('tarea',t),mover=(a,texto)=>'<button type="button" onclick="moveKanbanTask(pendienteDe(this),&quot;'+a+'&quot;)">'+texto+'</button>';
    return '<div class="kanban-item" data-pendiente="'+esc(t.id)+'" data-area="'+esc(t.area||'')+'"><b>'+esc(t.title)+'</b>'+(t.area?'<small>'+esc(t.area)+'</small>':'')+(origen?'<small>'+esc(origen)+'</small>':'')
      +(t.due?'<small>Fecha límite: '+esc(fmtD(t.due))+(k!=='done'&&t.due<hoy?' · <span class="vencido">Vencido</span>':'')+'</small>':'')+(t.details?'<small>'+esc(t.details)+'</small>':'')
      +'<div class="kanban-actions">'+(k!=='todo'?mover('todo','← Por hacer'):'')+(k!=='doing'?mover('doing','En proceso'):'')+(k!=='done'?mover('done','Terminado')+'<button type="button" onclick="openReminderForKanbanTask(pendienteDe(this))">Programar aviso</button>':'')
      +'<button type="button" onclick="openNotes(&quot;Kanban&quot;,this.closest(&quot;[data-area]&quot;).dataset.area)">Nota técnica</button>'+(fijo?'':'<button type="button" onclick="deleteKanbanTask(pendienteDe(this))">Eliminar</button>')+'</div>'+(fijo?'<small>Se elimina en Statistics</small>':'')+'</div>';
  };
  Object.keys(cols).forEach(k=>{
    const subset=tasks.filter(t=>(t.status||'todo')===k);
    cols[k].innerHTML=subset.length?subset.map(t=>tarjeta(t,k)).join(''):'<div class="empty" style="font-size:12px;padding:10px 4px">Sin tareas</div>';
  });
}
