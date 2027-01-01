/* ===== Tablero Kanban local ===== */
const kanbanKey=()=>KEYS.kanban;
function loadKanban(){try{const a=JSON.parse(store.get(kanbanKey(),'[]'));return Array.isArray(a)?a:[]}catch(e){return[]}}
function saveKanban(a){return store.set(kanbanKey(),JSON.stringify(a))}
const nuevaTarea=x=>({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),due:'',status:'todo',created:Date.now(),...x});
const tareaAbierta=(tasks,origen)=>tasks.find(t=>t.origen===origen&&(t.status||'todo')!=='done');
function guardarTarea(tasks,machine,details,aviso){
  if(saveKanban(tasks))toast(aviso);
  else alert('No se guardó la tarea de seguimiento de '+machine+'. El dispositivo está lleno.\n\nAnótela antes de salir:\n'+details);
}
/* Tarea que nace de una falla al liberar. `origen` evita repetirla si el reporte se corrige y se genera otra vez, aunque
   ya esté terminada: esa solo se vuelve a abrir si las fallas son otras. */
function crearSeguimiento(origen,fallas,folio,nota,de={area:Runtime.area,code:Runtime.code,machine:Runtime.machine}){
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
  const suyos=tasks.filter(t=>t.noLiberada&&(t.status||'todo')!=='done'&&(t===suya||(r.maquinaId&&t.maquinaId===r.maquinaId&&Registro.momento(Preventivos.ver(t.origen)||{})<=Registro.momento(r))));
  if(suyos.length){
    suyos.forEach(t=>{t.details+='\nLiberada el '+fmtD(r.fecha)+(r.revision>1?', revisión '+r.revision+' de ':', con ')+r.folio+'.'});
    saveKanban(tasks);suyos.forEach(t=>moveKanbanTask(t.id,'done'));
  }
  if(rec.tarea)crearSeguimiento(r.id,fallas,r.folio,(de.fields&&de.fields.obs||'').trim(),de);
}
function addKanbanTask(){
  const title=$('kanbanTitle').value.trim();if(!title){toast('Escribe el nombre de la tarea.');$('kanbanTitle').focus();return}
  const tasks=loadKanban();tasks.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),title,area:$('kanbanArea').value.trim(),maquinaId:maquinaId('',$('kanbanArea').value),due:$('kanbanDue').value,details:$('kanbanDetails').value.trim(),status:'todo',created:Date.now()});
  saveKanban(tasks);$('kanbanTitle').value='';$('kanbanArea').value='';$('kanbanDue').value='';$('kanbanDetails').value='';renderKanban();toast('Tarea agregada al tablero.');
}
function moveKanbanTask(id,status){
  const tasks=loadKanban(),task=tasks.find(x=>x.id===id);if(!task)return;
  task.status=status;saveKanban(tasks);
  const reminders=loadReminders(),linked=reminders.find(r=>r.taskId===id||r.id===task.reminderId);
  if(linked){
    linked.status=status==='done'?'done':'pending';
    saveReminders(reminders);
    if(Bridge.has('cancelReminder')&&linked.status==='done')Bridge.cancelReminder(linked.id);
    else if(linked.status!=='done'&&Date.parse(linked.due)>Date.now())scheduleNativeReminder(linked);
  }
  renderKanban();renderReminders();renderHomeFollowup();
}
function deleteKanbanTask(id){
  const tasks=loadKanban(),task=tasks.find(x=>x.id===id);saveKanban(tasks.filter(t=>t.id!==id));
  const reminders=loadReminders(),linked=reminders.find(r=>r.taskId===id||r.id===task?.reminderId);
  if(linked){delete linked.taskId;saveReminders(reminders)}
  renderKanban();renderReminders();renderHomeFollowup();toast('Tarea eliminada; sus avisos se conservaron.');
}
function renderKanban(){
  const tasks=loadKanban(),cols={todo:$('kanbanTodo'),doing:$('kanbanDoing'),done:$('kanbanDone')};if(!cols.todo)return;
  const openCount=tasks.filter(task=>(task.status||'todo')!=='done').length;
  const countLabel=$('kanbanOpenCount');
  if(countLabel)countLabel.textContent=openCount+' '+(openCount===1?'ORDEN ACTIVA':'ÓRDENES ACTIVAS');
  Object.keys(cols).forEach(k=>{
    const subset=tasks.filter(t=>(t.status||'todo')===k);
    cols[k].innerHTML=subset.length?subset.map(t=>'<div class="kanban-item"><b>'+esc(t.title)+'</b>'+(t.area?'<small>'+esc(t.area)+'</small>':'')+(t.due?'<small>Fecha límite: '+esc(fmtD(t.due))+'</small>':'')+(t.details?'<small>'+esc(t.details)+'</small>':'')+'<div class="kanban-actions">'+(k!=='todo'?'<button type="button" onclick="moveKanbanTask(&quot;'+esc(t.id)+'&quot;,&quot;todo&quot;)">← Por hacer</button>':'')+(k!=='doing'?'<button type="button" onclick="moveKanbanTask(&quot;'+esc(t.id)+'&quot;,&quot;doing&quot;)">En proceso</button>':'')+(k!=='done'?'<button type="button" onclick="moveKanbanTask(&quot;'+esc(t.id)+'&quot;,&quot;done&quot;)">Terminado</button><button type="button" onclick="openReminderForKanbanTask(&quot;'+esc(t.id)+'&quot;)">Programar aviso</button>':'')+'<button type="button" onclick="openNotes(&quot;Kanban&quot;,&quot;'+esc(t.area||'')+'&quot;)">Nota técnica</button><button type="button" onclick="deleteKanbanTask(&quot;'+esc(t.id)+'&quot;)">Eliminar</button></div></div>').join(''):'<div class="empty" style="font-size:12px;padding:10px 4px">Sin tareas</div>';
  });
}
