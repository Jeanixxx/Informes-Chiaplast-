/* ===== Notas técnicas con fotografías y caducidad de 30 días ===== */
const NOTES_DB=()=> KEYS.idb.notes,NOTES_STORE='notes';
let notePhotosDraft=[];
function openNotesDB(){
  return new Promise((resolve,reject)=>{
    if(!('indexedDB' in window)){reject(new Error('Este dispositivo no permite el almacenamiento local de notas.'));return}
    const req=indexedDB.open(NOTES_DB(),1);
    req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(NOTES_STORE))db.createObjectStore(NOTES_STORE,{keyPath:'id'})};
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||new Error('No se pudo abrir el almacenamiento local.'));
  });
}
async function notesAll(){
  const db=await openNotesDB();
  return new Promise((resolve,reject)=>{const tx=db.transaction(NOTES_STORE,'readonly'),req=tx.objectStore(NOTES_STORE).getAll();req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error);tx.oncomplete=()=>db.close()});
}
async function notesPut(note){
  const db=await openNotesDB();
  return new Promise((resolve,reject)=>{const tx=db.transaction(NOTES_STORE,'readwrite');tx.objectStore(NOTES_STORE).put(note);tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>{db.close();reject(tx.error||new Error('No se pudo guardar la nota.'))};tx.onabort=()=>{db.close();reject(tx.error||new Error('Se canceló el guardado.'))}});
}
async function notesDelete(id){
  const db=await openNotesDB();
  return new Promise((resolve,reject)=>{const tx=db.transaction(NOTES_STORE,'readwrite');tx.objectStore(NOTES_STORE).delete(id);tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>{db.close();reject(tx.error)}});
}
/* Una nota se borra sola a los 30 días, pero nunca sin haber avisado al menos 3 días antes y nunca si se marcó «Conservar».
   Los avisos dados se guardan por tablet: al restaurar un respaldo viejo se vuelve a avisar. */
const NOTE_DAY=24*60*60*1000;
const notesWarned=()=>{try{const v=JSON.parse(store.get(KEYS.notesWarned,'{}'));return v&&typeof v==='object'?v:{}}catch(e){return{}}};
function noteExpiry(n,warned=notesWarned()){
  if(n.conservar)return Infinity;
  const a=Number(warned[n.id])||0;return Math.max((Number(n.created)||0)+30*NOTE_DAY,(a||Date.now())+3*NOTE_DAY);
}
async function purgeExpiredNotes(){
  const all=await notesAll(),warned=notesWarned(),now=Date.now(),expired=all.filter(n=>!n.conservar&&warned[n.id]&&now>=noteExpiry(n,warned));
  for(const n of expired){deleteNoteEvidence(n);await notesDelete(n.id)}
  const quedan=new Set(all.filter(n=>!expired.includes(n)).map(n=>n.id)),olvidar=Object.keys(warned).filter(id=>!quedan.has(id));
  if(olvidar.length){olvidar.forEach(id=>delete warned[id]);store.set(KEYS.notesWarned,JSON.stringify(warned))}
  return expired.length;
}
/* Al abrir y cada hora. Solo interrumpe en el menú, nunca a media captura. */
async function revisarNotas(){
  await purgeExpiredNotes();
  const warned=notesWarned(),l=(await notesAll()).filter(n=>!n.conservar&&!warned[n.id]&&Date.now()>=(Number(n.created)||0)+27*NOTE_DAY);
  if(!l.length||!$('menu').classList.contains('active')||document.hidden)return;
  const vence=new Date(Math.min(...l.map(n=>noteExpiry(n,warned)))).toLocaleDateString('es-MX');
  l.forEach(n=>{warned[n.id]=Date.now()});if(!store.set(KEYS.notesWarned,JSON.stringify(warned)))return;
  const titulos=l.slice(0,5).map(n=>'• '+n.title).join('\n')+(l.length>5?'\n• y '+(l.length-5)+' más':'');
  if(window.confirm((l.length===1?'Una nota se borra':l.length+' notas se borran')+' con sus fotos a partir del '+vence+':\n\n'+titulos+'\n\n¿Verlas ahora? Con «Conservar» se quedan.'))go('notes');
}
async function conservarNota(id){
  try{const n=(await notesAll()).find(x=>x.id===id);if(!n)return;await notesPut({...n,conservar:true});await renderNotes();toast('La nota se queda hasta que la elimines.')}
  catch(e){toast('No se pudo conservar la nota.')}
}
function deleteNoteEvidence(note){
  try{if(Bridge.has('deleteEvidence'))(note.photos||[]).forEach(src=>{if(typeof src==='string'&&src.includes('/evidence/'))Bridge.deleteEvidence(src)})}catch(e){}
}
function captureNotePhoto(){
  if(notePhotosDraft.length>=5){toast('Se admiten hasta 5 fotografías por nota.');return}
  partsPhotoTarget='note';
  if(Bridge.has('takePhoto')){Bridge.takePhoto('note');return}
  $('notePhotos').click();
}
function pickNotePhoto(){
  if(notePhotosDraft.length>=5){toast('Se admiten hasta 5 fotografías por nota.');return}
  partsPhotoTarget='note';
  if(Bridge.has('pickPhoto')){Bridge.pickPhoto('note');return}
  $('notePhotos').removeAttribute('capture');$('notePhotos').click();
}
/* La fotografía nativa se recibe en window.onEvidenceCaptured (preventive.js), que la agrega a notePhotosDraft. */
function resizeNoteImage(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onerror=()=>reject(new Error('No se pudo leer una fotografía.'));
    reader.onload=()=>{const img=new Image();img.onerror=()=>reject(new Error('El archivo no es una imagen válida.'));img.onload=()=>{
      const scale=Math.min(1,1280/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
      const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL('image/jpeg',0.68));
    };img.src=reader.result};reader.readAsDataURL(file);
  });
}
async function previewNotePhotos(input){
  const files=Array.from(input.files||[]).slice(0,5);
  if((input.files||[]).length>5)toast('Se admiten hasta 5 fotografías por nota.');
  notePhotosDraft=[];$('notePhotoPreview').innerHTML='<span class="muted">Preparando fotografías…</span>';
  try{for(const file of files){if(file.type.startsWith('image/'))notePhotosDraft.push(await resizeNoteImage(file))}renderPhotoPreview();if(notePhotosDraft.length)toast(notePhotosDraft.length+' fotografía(s) preparadas.')}
  catch(e){notePhotosDraft=[];$('notePhotoPreview').innerHTML='';toast(e.message||'No se pudieron preparar las fotos.')}
}
function renderPhotoPreview(){$('notePhotoPreview').innerHTML=notePhotosDraft.map((src,i)=>'<figure><img src="'+src+'" alt="Vista previa '+(i+1)+'"><button type="button" aria-label="Quitar fotografía" onclick="removeDraftPhoto('+i+')">×</button></figure>').join('')}
function removeDraftPhoto(index){notePhotosDraft.splice(index,1);renderPhotoPreview();const input=$('notePhotos');if(input)input.value=''}
async function saveNote(){
  const title=$('noteTitle').value.trim(),text=$('noteText').value.trim();
  if(!title&&!text){toast('Escribe un título o una nota antes de guardar.');return}
  const now=Date.now(),note={id:now.toString(36)+Math.random().toString(36).slice(2,7),title:title||'Nota sin título',text,area:$('noteArea').value||'General',machine:$('noteMachine').value.trim(),maquinaId:maquinaId($('noteArea').value,$('noteMachine').value),created:now,expires:now+30*24*60*60*1000,photos:notePhotosDraft.slice()};
  try{
    await purgeExpiredNotes();await notesPut(note);
    $('noteTitle').value='';$('noteText').value='';$('noteMachine').value='';$('notePhotos').value='';notePhotosDraft=[];renderPhotoPreview();await renderNotes();
    alert('Nota guardada en este dispositivo.\n\nLas notas y fotografías se conservan 30 días. Tres días antes de borrarlas la app avisa. Si tocas «Conservar», se quedan hasta que las elimines.');
    toast('Nota guardada durante 30 días.');
  }catch(e){toast((e&&e.message)||'No se pudo guardar. Comprueba el espacio disponible del dispositivo.')}
}
async function renderNotes(){
  const list=$('notesList');if(!list)return;
  try{
    await purgeExpiredNotes();const all=(await notesAll()).sort((a,b)=>b.created-a.created);
    if(!all.length){list.innerHTML='<div class="empty">Sin notas.</div>';return}
    list.innerHTML=all.map(n=>'<article class="note-card"><h3>'+esc(n.title)+'</h3><div class="note-meta">'+esc(n.area)+(n.machine?' · '+esc(n.machine):'')+' · '+esc(new Date(n.created).toLocaleString())+'</div>'+(n.text?'<p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(n.text)+'</p>':'')+'<div class="note-photos">'+(n.photos||[]).map((p,i)=>'<img src="'+p+'" alt="Evidencia '+(i+1)+'">').join('')+'</div><div class="note-meta">'+(n.conservar?'Se conserva hasta que la elimines':'Caduca: '+esc(new Date(noteExpiry(n)).toLocaleDateString()))+' · '+((n.photos||[]).length)+' foto(s)</div><div class="note-actions">'+(n.conservar?'':'<button class="btn btn-s" onclick="conservarNota(\''+esc(n.id)+'\')">Conservar</button>')+'<button class="btn btn-p" onclick="printNote(\''+esc(n.id)+'\')">Generar PDF</button><button class="btn btn-s" onclick="deleteNote(\''+esc(n.id)+'\')">Eliminar</button></div></article>').join('');
  }catch(e){list.innerHTML='<div class="empty">No se pudo leer el almacenamiento.</div>'}
}
async function deleteNote(id){if(!confirm('¿Eliminar esta nota y sus fotografías? Esta acción no se puede deshacer.'))return;try{const note=(await notesAll()).find(n=>n.id===id);if(note)deleteNoteEvidence(note);await notesDelete(id);await renderNotes();toast('Nota eliminada.')}catch(e){toast('No se pudo eliminar la nota.')}}
function buildNotePrintHtml(n){
  const imgs=(n.photos||[]).map((p,i)=>'<figure><img src="'+p+'" alt="Evidencia '+(i+1)+'"><figcaption>Fotografía '+(i+1)+'</figcaption></figure>').join('');
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(n.title)+'</title><style>body{font:14px Arial,sans-serif;color:#182631;margin:28px}h1{font-size:22px}h2{font-size:15px;margin-top:22px}.meta{color:#566674;font-size:12px;border-bottom:2px solid #e0e6eb;padding-bottom:12px}p{white-space:pre-wrap;line-height:1.5}figure{margin:12px 0;page-break-inside:avoid}img{max-width:100%;max-height:520px;object-fit:contain}figcaption{font-size:11px;color:#566674}@media print{body{margin:12mm}button{display:none}}</style></head><body><h1>CHIAPLAST · Nota técnica</h1><h2>'+esc(n.title)+'</h2><div class="meta">Apartado: '+esc(n.area)+' · Máquina: '+esc(n.machine||'No especificada')+'<br>Fecha: '+esc(new Date(n.created).toLocaleString())+'<br>Conservación en la app: '+(n.conservar?'hasta que se elimine':'hasta el '+esc(new Date(noteExpiry(n)).toLocaleDateString()))+'</div><p>'+esc(n.text||'Sin observaciones adicionales.')+'</p><h2>Evidencias fotográficas</h2>'+imgs+'<p class="meta">Documento generado desde Chiaplast. Guarda este PDF fuera de la aplicación si necesitas una copia.</p></body></html>';
}
async function printNote(id){
  try{
    const n=(await notesAll()).find(x=>x.id===id);if(!n){toast('La nota ya no está disponible.');return}
    const doc=buildNotePrintHtml(n);
    if(Bridge.has('printHtmlReport')){
      const result=Bridge.printHtmlReport(doc,n.title||'Nota Chiaplast');
      if(result!=='ok')toast('No se pudo abrir la impresión del PDF.');
      return;
    }
    const w=window.open('','_blank');
    if(!w){toast('El navegador bloqueó la ventana del PDF. Permite las ventanas emergentes e inténtalo de nuevo.');return}
    w.document.open();w.document.write(doc+'<script>window.onload=function(){setTimeout(function(){window.print()},500)}<\\/script>');w.document.close();
  }catch(e){toast('No se pudo preparar el PDF de esta nota.')}
}
