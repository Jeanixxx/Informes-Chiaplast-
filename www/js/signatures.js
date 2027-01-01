/* Firmas opcionales de conformidad para mantenimiento preventivo */
const Signatures={ccm:{hex:'',w:0,h:0,drawing:false,name:''},responsable:{hex:'',w:0,h:0,drawing:false,name:''},production:{hex:'',w:0,h:0,drawing:false,name:''}};
function saveSignatureNames(){store.set(KEYS.signatureNames,JSON.stringify({ccm:$('ccmName').value.trim(),responsable:$('respSigName').value.trim(),production:$('productionName').value.trim()}))}
function signatureClear(who){const item=Signatures[who],c=$(who==='ccm'?'ccmSigPad':who==='responsable'?'respSigPad':'productionSigPad');const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);item.hex='';c.classList.remove('bad')}
function signatureCapture(who){const item=Signatures[who],c=$(who==='ccm'?'ccmSigPad':who==='responsable'?'respSigPad':'productionSigPad'),W=300,H=100,t=document.createElement('canvas');t.width=W;t.height=H;const g=t.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);g.drawImage(c,0,0,W,H);const d=g.getImageData(0,0,W,H).data;let hex='',ink=0;for(let i=0;i<d.length;i+=4){const v=Math.round(d[i]*.3+d[i+1]*.59+d[i+2]*.11);if(v<200)ink++;hex+=(v<16?'0':'')+v.toString(16)}item.hex=ink>40?hex:'';item.w=W;item.h=H;if(item.hex)Runtime.firmado=huellaFirmada();if(typeof saveDraft==='function')saveDraft()}
function initSignaturePad(who){const item=Signatures[who],c=$(who==='ccm'?'ccmSigPad':who==='responsable'?'respSigPad':'productionSigPad'),x=c.getContext('2d');signatureClear(who);x.lineWidth=5;x.lineCap='round';x.lineJoin='round';x.strokeStyle='#000';const pt=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height]};c.addEventListener('pointerdown',e=>{item.drawing=true;c.setPointerCapture(e.pointerId);const[a,b]=pt(e);x.beginPath();x.moveTo(a,b);x.lineTo(a+.1,b+.1);x.stroke();c.classList.remove('bad')});c.addEventListener('pointermove',e=>{if(!item.drawing)return;const[a,b]=pt(e);x.lineTo(a,b);x.stroke()});const end=()=>{if(item.drawing){item.drawing=false;signatureCapture(who)}};c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end)}
/* Las firmas valen para lo que se firmó. Runtime.firmado guarda la huella de la etapa 1 en ese momento;
   si algo cambia después, se borran las firmas y el visto bueno (los nombres escritos se quedan). */
const hayFirmas=()=>['ccm','responsable','production'].some(w=>!!Signatures[w].hex);
function huellaFirmada(){
  const s=getFormState(),f={...s.fields};['ccmApproval','ccmName','respSigName','productionName','releaseMachineStatus','releaseComments','releaseLibero'].forEach(k=>delete f[k]);
  const t=JSON.stringify([f,s.choices,s.ext,readParts()]);let h=0x811c9dc5;for(let i=0;i<t.length;i++)h=Math.imul(h^t.charCodeAt(i),0x01000193);return (h>>>0).toString(16)+'.'+t.length;
}
function borrarFirmas(){
  sigClear();Runtime.firmado='';$('ccmApproval').value='';Runtime.ccm='';pintarLiberar();
  if(Runtime.avisoFirmas)toast('Cambió el reporte: se borraron las firmas.');
  else alert('Cambió el reporte después de firmar.\n\nSe borraron las firmas y el visto bueno de CCM. Hay que firmar de nuevo.');
  Runtime.avisoFirmas=false;
}
function revisarFirmas(){if(Runtime.firmado&&hayFirmas()&&Runtime.firmado!==huellaFirmada())borrarFirmas()}
/* Fotos: no están en la huella porque cargan después que el formulario. */
function cambioFoto(){if(isDaily())return;if(hayFirmas())borrarFirmas();else if(!Runtime.reponer)return;saveDraft()}
/* true si se puede seguir a editar. */
function avisarFirmas(){
  if(!hayFirmas())return true;
  if(!window.confirm('Este reporte ya tiene firmas. Si cambia algo, se borran junto con el visto bueno de CCM y hay que firmar de nuevo.\n\n¿Editar el preventivo?'))return false;
  return Runtime.avisoFirmas=true;
}
function sigClear(){signatureClear('ccm');signatureClear('responsable');signatureClear('production')}
initSignaturePad('ccm');initSignaturePad('responsable');initSignaturePad('production');
try{const saved=JSON.parse(store.get(KEYS.signatureNames,'{}'));$('ccmName').value=saved.ccm||'';$('respSigName').value=saved.responsable||'';$('productionName').value=saved.production||'';Signatures.ccm.name=saved.ccm||'';Signatures.responsable.name=saved.responsable||'';Signatures.production.name=saved.production||''}catch(e){}
