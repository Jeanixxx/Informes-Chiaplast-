// Monta www/index.html real en jsdom con un Android simulado: puente nativo, Descargas, fotos y alarmas.
// Simula también cierres de golpe: `dev.golpe` corta todas las escrituras a partir de cierto paso.
process.env.TZ=process.env.TZ||'America/Mexico_City';
const fs=require('fs'),path=require('path');
const {JSDOM,VirtualConsole}=require('jsdom');
const {IDBFactory,IDBKeyRange}=require('fake-indexeddb');
const FDBObjectStore=require('fake-indexeddb/lib/FDBObjectStore').default||require('fake-indexeddb/lib/FDBObjectStore');
const FDBDatabase=require('fake-indexeddb/lib/FDBDatabase').default||require('fake-indexeddb/lib/FDBDatabase');
const RAIZ=path.join(__dirname,'..','www')+'/',NATIVO='https://appassets.androidplatform.net/evidence/';
const FINAL=path.join(__dirname,'..','app/src/release/assets/www/js/nube-config.js'); // o.final: con la configuración de la versión final
const foto=n=>Buffer.concat([Buffer.from([0xff,0xd8,0xff]),Buffer.alloc(900+n*7,n)]);
class Device{ // lo que sobrevive a cerrar la app
  constructor(n=0){this.ls={};this.idb=new IDBFactory();this.descargas=[];this.alarmas={};this.evidencia=new Map();this.n=n;this.paso=0;this.golpe=0;this.falla=0;this.muerto=false;this.usado=0;this.espacio=Infinity}
}
/* Cada escritura pasa por aquí. golpe=k: en la k-ésima el proceso muere y ya nada escribe. falla=k: solo esa falla. */
let actual=null;const abiertas=new Set();
function toque(dev){
  if(!dev||dev.quieto)return;if(dev.muerto)throw new Error('muerto');dev.paso++;
  if(dev.golpe&&dev.paso>=dev.golpe){dev.muerto=true;dev.lsAlMorir=dev.verLs();abiertas.forEach(t=>{try{t.abort()}catch(e){}});throw new Error('muerto')}
  if(dev.falla&&(dev.paso===dev.falla||(dev.fallaSiempre&&dev.paso>dev.falla&&dev.paso<=dev.fallaSiempre)))throw new Error('sin espacio');
}
for(const m of['put','delete','clear']){const o=FDBObjectStore.prototype[m];FDBObjectStore.prototype[m]=function(...a){toque(actual);return o.apply(this,a)}}
{const o=FDBDatabase.prototype.transaction;FDBDatabase.prototype.transaction=function(...a){const t=o.apply(this,a);if(a[1]==='readwrite')abiertas.add(t);t.addEventListener('complete',()=>abiertas.delete(t));t.addEventListener('abort',()=>abiertas.delete(t));return t}}
async function boot(dev,o={}){
  const root=o.raiz||RAIZ;actual=dev;dev.muerto=false;
  let html=fs.readFileSync(root+'index.html','utf8');const srcs=[...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m=>m[1]);
  html=html.replace(/<script src="[^"]+"><\/script>/g,'').replace(/<link rel="stylesheet"[^>]*>/,'');
  const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errs.push(String(e.detail&&e.detail.stack||e.message).slice(0,300)));
  const dom=new JSDOM(html,{url:'https://appassets.androidplatform.net/assets/www/index.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,storageQuota:o.quota||10485760});
  const w=dom.window;Object.keys(dev.ls).forEach(k=>w.localStorage.setItem(k,dev.ls[k]));w.sessionStorage.setItem('restauracion_vueltas',String(o.vueltas||0));
  const log={toasts:[],confirms:[],alerts:[],native:[]};
  const app={dom,w,dev,log,errs,answers:o.answers||[]};
  w.confirm=m=>{const a=app.answers.length?app.answers.shift():true;log.confirms.push([m,a]);return a};w.alert=m=>log.alerts.push(m);
  if(o.now){const off=new Date(o.now).getTime()-Date.now();app.setNow=n=>{w.__off=new Date(n).getTime()-Date.now()};w.__off=off;
    const s=w.document.createElement('script');s.textContent='(()=>{const R=Date;class F extends R{constructor(...a){if(a.length)super(...a);else super(F.now())}static now(){return window.__fijo||R.now()+window.__off}}window.Date=F})()';w.document.head.appendChild(s)}
  app.fijar=n=>{w.__fijo=new Date(n).getTime()};
  w.indexedDB=dev.idb;w.IDBKeyRange=IDBKeyRange;
  dev.verLs=()=>{const r={};for(let i=0;i<w.localStorage.length;i++){const k=w.localStorage.key(i);r[k]=w.localStorage.getItem(k)}return r};
  const SP=w.Storage.prototype,poner=SP.setItem,quitar=SP.removeItem;
  SP.setItem=function(k,v){if(this===w.localStorage)toque(dev);return poner.call(this,k,v)};SP.removeItem=function(k){if(this===w.localStorage)toque(dev);return quitar.call(this,k)};
  app.recargas=0;
  w.matchMedia=q=>({matches:/min-width/.test(q),addEventListener(){}});w.ResizeObserver=class{observe(){}};w.CSS={escape:s=>String(s).replace(/["\\]/g,'\\$&')};
  w.TextEncoder=TextEncoder;w.structuredClone=structuredClone;w.document.elementFromPoint=()=>null;
  w.Element.prototype.scrollIntoView=function(){};w.Element.prototype.getClientRects=function(){return this.closest('[hidden]')?[]:[{}]};
  w.HTMLCanvasElement.prototype.getContext=function(){const c=this;return this.__c||(this.__c={fillRect(){c.ink=false},beginPath(){},moveTo(){},lineTo(){},stroke(){c.ink=true},drawImage(s){if(s&&s.ink)c.ink=true},
    getImageData:(x,y,W,H)=>{const d=new Uint8ClampedArray(W*H*4).fill(255);if(c.ink)for(let i=0;i<4*900;i++)if(i%4!==3)d[i+4*300*50]=0;return{data:d}},createImageData:(W,H)=>({data:new Uint8ClampedArray(W*H*4),W,H}),
    putImageData(d){for(let i=0;i<d.data.length;i+=4)if(d.data[i]<200){c.ink=true;break}}})};
  w.HTMLCanvasElement.prototype.setPointerCapture=function(){};w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/jpeg;base64,'+foto(40+trazo++).toString('base64');
  /* Nube: toda petición a internet pasa por dev.nube (nube-simulada.mjs). Sin ella, o con dev.sinRed, es como no tener internet: nada sale de aquí. */
  const aNube=async(u,op={})=>{
    if(dev.muerto||dev.sinRed||!dev.nube)throw new TypeError('Failed to fetch');
    const s=op.signal,corte=new Promise((_,mal)=>{if(s)s.addEventListener('abort',()=>mal(new Error('AbortError')))});corte.catch(()=>{});
    const r=await Promise.race([dev.nube.manejar({metodo:op.method||'GET',url:u,cabeceras:op.headers||{},cuerpo:op.body||''}),corte]);
    if(dev.muerto)return new Promise(()=>{});
    return{ok:r.estado<300,status:r.estado,text:async()=>r.cuerpo};
  };
  Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto,configurable:true});
  if(dev.candados)Object.defineProperty(w.navigator,'locks',{value:dev.candados,configurable:true});
  w.Image=class{set src(v){this.width=800;this.height=600;setTimeout(()=>this.onload&&this.onload(),0)}};
  let trazo=0;w.fetch=async(u,op)=>{u=String(u);if(/^http/.test(u)&&!u.startsWith(NATIVO))return aNube(u,op);const b=u.startsWith('data:')?Buffer.from(u.slice(u.indexOf(',')+1),'base64'):dev.evidencia.get(decodeURIComponent(String(u).replace(NATIVO,'')));if(!b)return{ok:false,status:404};return{ok:true,blob:async()=>Object.assign(new w.Blob([b]),{arrayBuffer:async()=>new Uint8Array(b).buffer})}};w.TextDecoder=TextDecoder;w.Uint8Array=Uint8Array;
  const nat=f=>(...a)=>{if(dev.muerto)throw new Error('muerto');return f(...a)};
  const guardar=(n,b)=>{if(b.length+dev.usado>dev.espacio)return false;let f=n,i=0;const d=n.lastIndexOf('.');while(dev.descargas.some(x=>x.name===f))f=n.slice(0,d)+' ('+(++i)+')'+n.slice(d);dev.descargas.push({name:f,b});dev.usado+=b.length;dev.ultimo=f;return true};
  if(!o.sinPuente){
    let sale=null,ev=null;
    const p={
      savedName:()=>dev.ultimo,saveReport:(n,m,b)=>{log.native.push(['saveReport',n]);return guardar(n,Buffer.from(b,'base64'))?'ok':'error'},
      openDownload:u=>{log.native.push(['openDownload',u]);return/^https:\/\/[a-z0-9]{20}\.supabase\.co\//.test(u)?'ok':'error'},openSavedReport:()=>'ok',shareReport:()=>'ok',printHtmlReport:()=>'ok',
      /* Como MainActivity.kt y Android: sin el permiso de alarmas exactas se pone igual, con retraso; nada del pasado y 500 como máximo. */
      scheduleReminder:j=>{const x=JSON.parse(j);if(!(w.Date.parse(x.when)>w.Date.now())||(!dev.alarmas[x.id]&&Object.keys(dev.alarmas).length>=(dev.topeAlarmas||500)))return'error';dev.alarmas[x.id]={...x,exacta:!dev.sinAlarmas};log.native.push(['poner',x.id,x.when]);return'ok'},
      cancelReminder:i=>{delete dev.alarmas[i];log.native.push(['quitar',i]);return'ok'},
      deleteEvidence:u=>{dev.evidencia.delete(decodeURIComponent(u.replace(NATIVO,'')));return'ok'},
      takePhoto:()=>{const n=++dev.n,nombre='evidence_'+(1700000000000+n)+'.jpg',b=foto(n);dev.evidencia.set(nombre,b);app.lastPhoto=w.onEvidenceCaptured(JSON.stringify({uri:NATIVO+nombre,dataUrl:'data:image/jpeg;base64,'+b.toString('base64'),name:'f',createdAt:1}));return'ok'}
    };
    if(!o.viejo)Object.assign(p,{
      /* dev.sinAvisos: sin permiso de notificaciones. dev.canalCerrado: el canal bloqueado. dev.sinAlarmas: sin alarmas exactas. */
      reminderStatus:()=>JSON.stringify({notificaciones:!dev.sinAvisos,canal:!dev.canalCerrado,exacta:!dev.sinAlarmas}),
      openReminderSettings:()=>{log.native.push(['ajustes',dev.sinAvisos?'notificaciones':dev.canalCerrado?'canal':'exacta']);return'ok'},
      appInfo:()=>JSON.stringify({version:o.version||'1.6.0',codigo:10600,...(o.otra?{otra:o.otra}:{})}),
      backupBegin:n=>{if(dev.sinDescargas)return'error';sale={n,t:[]};return'ok'},
      backupAppend:t=>{if(!sale)return'error';if(/[^\x00-\x7f]/.test(t))throw new Error('no ASCII');sale.t.push(t);if(sale.t.join('').length+dev.usado>dev.espacio){sale=null;return'error'}return'ok'},
      backupFinish:()=>{if(!sale)return'error';const b=Buffer.from(sale.t.join(''),'utf8');const s=sale;sale=null;return guardar(s.n,b)?'ok:'+b.length:'error'},backupCancel:()=>{sale=null;return'ok'},
      evidenceBegin:n=>{ev={n,t:[]};return'ok'},evidenceAppend:t=>{try{toque(dev)}catch(e){if(dev.muerto)throw e;return'error'}ev.t.push(Buffer.from(t,'base64'));return'ok'},evidenceCancel:()=>{ev=null;return'ok'},
      evidenceFinish:()=>{const b=Buffer.concat(ev.t);let n=ev.n,i=1;while(dev.evidencia.has(n)){if(dev.evidencia.get(n).equals(b))return'igual:'+n;n=ev.n.replace(/\.jpg$/,'_r'+(i++)+'.jpg')}dev.evidencia.set(n,b);return'nueva:'+n}
    });
    w.ChiaplastNative=Object.fromEntries(Object.entries(p).map(([k,f])=>[k,nat(f)]));w.ChiaplastNative.pickPhoto=w.ChiaplastNative.takePhoto;
  }
  w.__recargar=()=>{app.recargas++};
  for(const s of srcs){if(!fs.existsSync(root+s))continue;const e=w.document.createElement('script');e.textContent=fs.readFileSync(o.final&&s==='js/nube-config.js'?FINAL:root+s,'utf8').replace(/location\.reload\(\)/g,'window.__recargar()').replace('setTimeout(r,1500)','setTimeout(r,10)');w.document.body.appendChild(e)}
  w.eval('(()=>{const t=toast;toast=m=>{window.__toast(m);t(m)}})()'.replace('toast=m','window.toast=m'));w.__toast=m=>log.toasts.push(m);
  app.ev=s=>w.eval(s);app.$=id=>w.document.getElementById(id);
  app.scr=()=>w.document.querySelector('.screen.active').id;
  app.sleep=ms=>new Promise(r=>setTimeout(r,ms));
  app.click=(txt,sc)=>{const r=sc||w.document.querySelector('.screen.active');const b=[...r.querySelectorAll('button')].filter(b=>!b.closest('[hidden]')).find(b=>typeof txt==='string'?b.textContent.trim()===txt:txt.test(b.textContent.trim()));if(!b)throw new Error('no hay boton '+txt+' en '+app.scr());if(b.disabled)throw new Error('deshabilitado '+txt);b.click();return b};
  app.set=(id,v)=>{const e=app.$(id);e.value=v;e.dispatchEvent(new w.Event('input',{bubbles:true}));e.dispatchEvent(new w.Event('change',{bubbles:true}))};
  app.close=()=>{dev.ls=dev.muerto?dev.lsAlMorir:dev.verLs();dev.muerto=true;w.close()};
  app.json=k=>JSON.parse(w.localStorage.getItem(k)||'null');
  app.sign=pad=>{const c=app.$(pad);c.getBoundingClientRect=()=>({left:0,top:0,width:600,height:200});for(const t of['pointerdown','pointermove','pointerup']){const e=new w.Event(t);e.clientX=10;e.clientY=10;e.pointerId=1;c.dispatchEvent(e)}};
  await app.sleep(o.wait===undefined?200:o.wait);
  if(!o.noLogin)for(let i=0;i<150&&app.$('splash').classList.contains('active');i++)await app.sleep(10);
  if(app.$('login').classList.contains('active')&&!o.noLogin){app.click('Continuar');await app.sleep(5)}
  // flujo preventivo real por botones
  app.prev=async(area,maq)=>{app.ev("startWorkflow('preventive')");app.click(new RegExp('^'+area));app.click(maq);await app.sleep(60)};
  app.fill=(def='OK')=>{w.document.querySelectorAll('#ext input').forEach((i,k)=>{i.value=String(100+k);i.dispatchEvent(new w.Event('input'))});
    w.document.querySelectorAll('#ext .seg').forEach(g=>[...g.children].find(b=>b.textContent===def)?.click());
    if(!app.$('maintenanceFields').hidden){[...app.$('gType').children][0].click();[...app.$('gStatus').children][0].click()}};
  app.toRelease=()=>{app.click('Revisar reporte');app.click('Marcar listo para liberación')};
  app.fmt=v=>{const r=app.$('releaseFinal').querySelector('input[value="'+v+'"]');r.checked=true};
  app.release=async(st='Funcionando correctamente en línea')=>{if(st)app.set('releaseMachineStatus',st);app.click(/^(Liberar y generar reporte|Cerrar como no liberada)$/);for(let i=0;i<60&&app.$('sendBtn').disabled;i++)await app.sleep(20);await app.sleep(20)};
  return app;
}
module.exports={boot,Device,foto,fs,soltar:()=>{actual=null}};
