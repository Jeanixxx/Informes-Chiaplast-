// Pruebas de la etapa 4, documentos: firmas y fotos dentro del Excel y el PDF, y lista de puntos por tipo de equipo.
// Uso: node pruebas/etapa4-doc.test.cjs   (necesita jsdom y fake-indexeddb)
// Con CARPETA=/ruta deja ahí los documentos que generó, para abrirlos con otro programa.
const fs=require('fs'),path=require('path'),zlib=require('zlib');
const {boot,Device}=require('./arnes.cjs'),{listas}=require('./listas.cjs');
const WWW=path.join(__dirname,'..','www')+'/',AHORA='2026-12-31T10:00:00-06:00';
let n=0,mal=0;const ok=(c,m)=>{n++;if(!c)mal++;console.log((c?'ok   ':'FALLA ')+m)};
const igual=(a,b,m)=>{const x=JSON.stringify(a),y=JSON.stringify(b);ok(x===y,m+(x===y?'':': '+String(x).slice(0,200)+' ≠ '+String(y).slice(0,200)))};
const caso=async(nombre,f)=>{console.log('\n'+nombre);try{await f()}catch(e){n++;mal++;console.log('FALLA '+nombre+': '+String(e&&e.stack||e).slice(0,500))}};
const guardar=(d,f)=>{if(process.env.CARPETA)fs.writeFileSync(path.join(process.env.CARPETA,f.name),f.b)};
const ultimo=(d,ext)=>{const f=d.descargas.filter(x=>x.name.endsWith(ext)).at(-1);guardar(d,f);return f.b};

/* Lector de ZIP por su índice; revisa tamaños y sumas. */
function abrirZip(b){
  const fin=b.lastIndexOf(Buffer.from([0x50,0x4b,5,6])),r={};let p=b.readUInt32LE(fin+16);
  for(let i=b.readUInt16LE(fin+10);i>0;i--){
    const t=b.readUInt32LE(p+24),l=b.readUInt16LE(p+28),off=b.readUInt32LE(p+42),name=b.subarray(p+46,p+46+l).toString(),ini=off+30+b.readUInt16LE(off+26),d=b.subarray(ini,ini+t);
    if(name in r)throw new Error('repetido '+name);if(zlib.crc32&&zlib.crc32(d)!==b.readUInt32LE(p+16))throw new Error('suma de '+name);
    r[name]=d;p+=46+l;
  }
  return r;
}
/* Abre el Excel como lo abriría otro programa: cada parte con su tipo y cada relación con su destino. */
function abrirXlsx(b){
  const z=abrirZip(b),t=k=>z[k]?z[k].toString('utf8'):'',tipos=t('[Content_Types].xml'),problemas=[];
  const ext=new Map([...tipos.matchAll(/<Default Extension="([^"]+)" ContentType="([^"]+)"/g)].map(m=>[m[1],m[2]])),over=new Map([...tipos.matchAll(/<Override PartName="([^"]+)" ContentType="([^"]+)"/g)].map(m=>[m[1],m[2]]));
  Object.keys(z).filter(k=>k!=='[Content_Types].xml').forEach(k=>{if(!over.has('/'+k)&&!ext.has(k.split('.').pop()))problemas.push('sin tipo '+k)});
  over.forEach((v,k)=>{if(!z[k.slice(1)])problemas.push('tipo sin parte '+k)});
  const rels=k=>Object.fromEntries([...t(k).matchAll(/<Relationship Id="([^"]+)" Type="[^"]+" Target="([^"]+)"/g)].map(m=>[m[1],m[2]]));
  Object.keys(z).filter(k=>k.endsWith('.rels')).forEach(k=>{const base=path.posix.dirname(path.posix.dirname(k));Object.values(rels(k)).forEach(d=>{if(!z[path.posix.join(base,d)])problemas.push(k+' → '+d)})});
  const hoja=t('xl/worksheets/sheet1.xml'),celdas={},altos={};
  [...hoja.matchAll(/<row r="(\d+)"(?: ht="([\d.]+)")?[^>]*>([^]*?)<\/row>/g)].forEach(m=>{altos[m[1]]=+m[2]||0;[...m[3].matchAll(/<c r="([A-Z]+\d+)"[^>]*><is><t[^>]*>([^]*?)<\/t>/g)].forEach(c=>{celdas[c[1]]=c[2]})});
  const dr=rels('xl/drawings/_rels/drawing1.xml.rels');
  const imgs=[...t('xl/drawings/drawing1.xml').matchAll(/<xdr:oneCellAnchor>[^]*?<\/xdr:oneCellAnchor>/g)].map(([a])=>{const g=e=>(a.match(e)||[])[1];return{col:+g(/<xdr:col>(\d+)/),fila:+g(/<xdr:row>(\d+)/)+1,cx:+g(/<xdr:ext cx="(\d+)/),cy:+g(/<xdr:ext cx="\d+" cy="(\d+)/),que:g(/descr="([^"]+)"/),b:z['xl/drawings/'+dr[g(/r:embed="([^"]+)"/)]]||z[path.posix.join('xl/drawings',dr[g(/r:embed="([^"]+)"/)])]}});
  const fila=txt=>+(Object.keys(celdas).findLast(k=>k[0]==='A'&&celdas[k]===txt)||'A0').slice(1);
  return {z,problemas,celdas,altos,imgs,fila,texto:Object.values(celdas).join('\n'),ext};
}
function leerPng(b){
  if(b.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw new Error('no es PNG');let p=8,w,h,d=[];
  while(p<b.length){const l=b.readUInt32BE(p),t=b.subarray(p+4,p+8).toString(),c=b.subarray(p+8,p+8+l);if(zlib.crc32&&zlib.crc32(b.subarray(p+4,p+8+l))!==b.readUInt32BE(p+8+l))throw new Error('suma de '+t);if(t==='IHDR'){w=c.readUInt32BE(0);h=c.readUInt32BE(4);if(c[8]!==8||c[9]!==0)throw new Error('no es gris')}if(t==='IDAT')d.push(c);p+=12+l}
  const x=zlib.inflateSync(Buffer.concat(d));let hex='';for(let y=0;y<h;y++){if(x[y*(w+1)]!==0)throw new Error('filtro');hex+=x.subarray(y*(w+1)+1,(y+1)*(w+1)).toString('hex')}return{w,h,hex};
}
/* JPEG solo con su medida: alcanza para la proporción. */
const jpeg=(w,h)=>'data:image/jpeg;base64,'+Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xc0,0,17,8,h>>8,h&255,w>>8,w&255,3,1,0x22,0,2,0x11,1,3,0x11,1]),Buffer.alloc(40)]).toString('base64');
const PDF=b=>b.toString('latin1').replace(/\\(\d{3})/g,(m,o)=>String.fromCharCode(parseInt(o,8))).replace(/\\([()\\])/g,'$1');
const cat=JSON.parse(fs.readFileSync(WWW+'js/catalogo.js','utf8').slice('const CATALOGO='.length,-1)).maquinas;
const PENDIENTES=['horno','elevador','silo','refiladora','fuelladora'],pend=m=>PENDIENTES.includes(m.tipo);
const js=(a,e)=>JSON.parse(a.ev('JSON.stringify('+e+')'));
const revisar=a=>a.click('Revisar reporte');
const tipoEstado=a=>{[...a.$('gType').children][0].click();[...a.$('gStatus').children][0].click()};
const diario=(a,area,maq)=>{a.ev("startWorkflow('daily')");a.click(new RegExp('^'+area));a.click(new RegExp('^'+maq+'( |$)'))};
const seg=(a,i)=>a.w.document.querySelectorAll('#ext .seg')[i];
const aviso='Lista de este equipo por confirmar: deje vacío lo que no aplica.';

(async()=>{
  await caso('1. Las listas salen de una sola tabla y nadie pierde ni gana puntos',async()=>{
    const antes=JSON.parse(fs.readFileSync(path.join(__dirname,'datos','listas-1.3.0.json'))),hoy=await listas(WWW);
    const vivas=cat.filter(m=>!m.fuera),fijas=vivas.filter(m=>!pend(m));
    igual(vivas.filter(m=>JSON.stringify(antes.maquinas[m.id])!==JSON.stringify(hoy.maquinas[m.id])).map(m=>m.id),[],vivas.length+' máquinas: misma pantalla y mismos renglones que en la 1.3.0, en preventivo y en diario');
    ok(vivas.length===101&&fijas.length===88,'101 máquinas; '+fijas.length+' con lista confirmada y '+(101-fijas.length)+' por confirmar');
    igual(Object.keys(antes.filas).sort(),Object.keys(hoy.filas).sort(),'y son las mismas '+Object.keys(antes.filas).length+' listas');
    const a=await boot(new Device(),{now:AHORA}),con=[];
    for(const m of cat){const c={EXT1:'E1',EXT2:'E2'}[m.area]||m.area;for(const k of ['preventive','daily']){a.ev(`resetRuntime('${k}',{area:'x',code:'${c}',machine:${JSON.stringify(m.nombre)}});Runtime.checkType='${k}'`);if(a.ev("pintarLista(listaActual()).includes("+JSON.stringify(aviso)+")"))con.push(k[0]+m.id)}}
    igual(con,cat.filter(pend).flatMap(m=>['p'+m.id,'d'+m.id]),'el aviso «por confirmar» sale en silo, refiladora, fuelladora, horno y elevador, y en nadie más');
    igual(js(a,"Object.keys(LISTA_POR_TIPO).filter(Boolean).sort()"),[...new Set(cat.map(m=>m.tipo))].sort(),'la tabla tiene todos los tipos del catálogo');
    a.close();
  });

  await caso('2. Silo: se puede dejar vacío y el reporte lo dice',async()=>{
    const d=new Device(),a=await boot(d,{now:AHORA});await a.prev('E1','SILO 1');
    ok(a.$('ext').firstElementChild.textContent===aviso,'el aviso va arriba de la lista');tipoEstado(a);
    revisar(a);ok(a.scr()==='form'&&a.log.toasts.at(-1)==='Revise al menos un punto o escriba una observación.'&&!a.w.document.querySelector('#form .bad'),'todo vacío no cierra, sin pintar nada de rojo');
    a.set('z0t','abc');revisar(a);ok(a.scr()==='form'&&a.$('z0t').classList.contains('bad'),'una lectura mal escrita se sigue rechazando');
    a.set('z0t','');a.set('z1t','180,5');a.set('z2a','0');
    const ultima=a.$('e0-0');ultima.children[1].click();ultima.children[1].click();ok(ultima.dataset.v===''&&!ultima.querySelector('[aria-pressed=true]'),'tocar otra vez lo marcado lo quita');
    ultima.children[1].click();a.$('e1-0').children[0].click();a.ev("allOk('e1-')");ok([...a.w.document.querySelectorAll('#ext .seg[id^="e1-"]')].every(g=>g.dataset.v==='OK'),'«Marcar zona en OK» no quita lo que ya estaba en OK');
    const datos=js(a,'puntosCapturados()');
    igual([datos.mediciones.slice(0,3),datos.grasera,datos.pruebas[0],datos.puntos.length],[[{punto:'Zona 1',temp:null,amp:null},{punto:'Zona 2',temp:180.5,amp:null},{punto:'Zona 3',temp:null,amp:0}],null,{punto:'Soplador 1',resultado:''},35],'como datos: null sin lectura, 0 solo si se escribió 0, grasera null');
    igual([datos.puntos[0],datos.puntos[1]],[{zona:'ZONA MECÁNICA',punto:'ESTADO DE LOS RODILLOS',resultado:'Falla'},{zona:'ZONA MECÁNICA',punto:'ESTADO DE LOS BALEROS DE LOS RODILLOS',resultado:''}],'cada punto con su zona');
    a.toRelease();a.fmt('both');await a.release();
    const x=abrirXlsx(ultimo(d,'.xlsx')),p=PDF(ultimo(d,'.pdf')),v=t=>x.celdas['B'+x.fila(t)];
    igual([v('Zona 1'),v('Zona 2'),v('Zona 3'),v('Soplador 1'),v('ESTADO DE LOS RODILLOS'),v('ESTADO DE LAS CHUMACERAS'),v('ESTADO DE LOS SELLOS Y CONEXIONES')],['Sin dato','180.5 °C · Sin dato','Sin dato · 0 A','Sin revisar','Falla','Sin revisar','OK'],'Excel: «Sin dato» y «Sin revisar»');
    ok(!/(^|\n) °C|·  A/.test(x.texto)&&p.includes('Sin revisar')&&p.includes('Sin dato')&&!p.includes('( \xb0C'),'ni Excel ni PDF llevan unidades sin número');
    ok(a.log.confirms.some(c=>/FALLA/.test(c[0]))&&a.json('mtto_kanban').length===1,'la falla marcada sigue ofreciendo su tarea');
    igual(a.json('mtto_kanban')[0].details.split('\n').filter(x=>/^En falla/.test(x)),['En falla: ESTADO DE LOS RODILLOS'],'y lo vacío no cuenta como falla');ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  await caso('3. Una observación basta; una extrusora no cambia',async()=>{
    const d=new Device(),a=await boot(d,{now:AHORA});
    for(const [area,m] of [['E1','RF-1'],['E1','FUELLADORA 2'],['DIM','HORNO-3'],['BSL','ELEVADOR']]){await a.prev(area,m);tipoEstado(a);revisar(a);const antes=a.scr();a.set(m==='RF-1'?'pmObservations':'obs','Se engrasó');revisar(a);ok(antes==='form'&&a.scr()==='confirm',m+': cierra con la pura observación')}
    for(const [area,m] of [['E1','EXT-20'],['DIM','SELLADORA M1'],['CAM','FLEJADORA'],['IMP','IMP-1'],['BSL','BN-1'],['DIM','BM-1']]){
      await a.prev(area,m);a.fill();const s=seg(a,0),b=s.querySelector('[aria-pressed=true]');b.click();const sigue=!!s.dataset.v;
      s.dataset.v='';s.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed','false'));a.set('obs','algo');revisar(a);ok(sigue&&a.scr()==='form'&&s.classList.contains('bad'),m+': sigue pidiendo todos sus puntos')}
    await a.prev('E1','EXT-21');a.fill();a.set('z3a','');revisar(a);ok(a.scr()==='form'&&a.$('z3a').classList.contains('bad'),'EXT-21: sigue pidiendo sus lecturas');
    await a.prev('DIM','BM-2');a.fill();a.w.document.querySelectorAll('#ext [data-grease]').forEach((b,i)=>{if(i<3)b.click()});
    const p=js(a,'puntosCapturados()');igual([p.grasera,p.mediciones,p.pruebas,p.puntos.length],[[1,2,3],[],[],29],'dimensionadora: grasera con sus puntos hechos y sin lecturas');
    igual(js(a,"puntosCapturados(LISTA_BSL,{m0:'OK',m18:'Falla'})").puntos.filter(x=>x.resultado),[{zona:'Sistema neumático',punto:'Nivel y calidad del aceite del sistema',resultado:'OK'},{zona:'Pruebas de funcionamiento',punto:'Pruebas de funcionamiento',resultado:'Falla'}],'y sirve con cualquier captura guardada, sin la pantalla');
    ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
    const b=await boot(d,{now:AHORA});b.ev('openPreventiveDrafts()');ok(/HORNO-3/.test(b.$('savedPreventiveDrafts').textContent),'los borradores a medias siguen ahí');b.close();
  });

  await caso('4. Chequeo diario',async()=>{
    const d=new Device(),a=await boot(d,{now:AHORA});
    diario(a,'E1','SILO 2');ok(a.$('ext').textContent.startsWith(aviso)&&a.w.document.querySelectorAll('#ext input').length===12,'silo: aviso y las mismas 12 lecturas');
    revisar(a);ok(a.scr()==='form','vacío no cierra');a.set('daily2a','7.5');revisar(a);ok(a.scr()==='dailyBatch','con una lectura, sí');
    diario(a,'DIM','HORNO-1');[...a.$('gStatus').children][0].click();seg(a,3).children[0].click();revisar(a);
    diario(a,'E1','EXT-20');a.fill();a.set('daily5t','');revisar(a);ok(a.scr()==='form'&&a.$('daily5t').classList.contains('bad'),'la extrusora sigue pidiendo las 12');a.set('daily5t','99');revisar(a);
    a.ev("startWorkflow('daily')");a.click(/^E2/);a.set('customMachine','Bomba 1');a.ev('chooseCustomDailyMachine()');ok(a.$('ext').textContent.startsWith(aviso),'una escrita a mano en Extrusión tampoco se da por extrusora');a.set('daily0t','40');revisar(a);
    const f=i=>Object.fromEntries(a.json('mtto_daily_batch')[i].rows.map(r=>[r[0],r[1]]));
    igual([f(0)['Zona 1 — Temperatura'],f(0)['Zona 3 — Amperaje'],f(1)['ESTADO DE RODILLOS'],f(1)['ESTADO DE ESTRUCTURA Y TORNILLERÍA'],f(2)['Motor Principal — Temperatura'],f(3)['Zona 1 — Temperatura'],f(3)['Zona 1 — Amperaje']],['Sin dato','7.5 A','Sin revisar','OK','99 °C','40 °C','Sin dato'],'renglones');
    a.ev('editDailyReport(0)');ok(a.$('daily2a').value==='7.5'&&a.$('daily0t').value==='','al editar vuelve lo escrito y lo vacío sigue vacío');
    ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  await caso('5. Firmas dibujadas en el Excel',async()=>{
    const d=new Device(),a=await boot(d,{now:AHORA});await a.prev('DIM','BM-1');a.fill();a.ev("capturePreventivePhoto('before')");await a.sleep(40);a.toRelease();
    a.set('ccmName','Persona A');a.set('respSigName','Técnico 1');a.set('productionName','Persona B');a.sign('ccmSigPad');a.sign('productionSigPad');
    const hex=js(a,'[Signatures.ccm.hex,Signatures.production.hex]');a.fmt('both');await a.release();
    const x=abrirXlsx(ultimo(d,'.xlsx')),pdf=PDF(ultimo(d,'.pdf')),en=t=>x.imgs.find(g=>g.fila===x.fila(t)&&g.col===1);
    igual(x.problemas,[],'cada parte del archivo tiene su tipo y cada relación su destino');
    igual(['CCM · Nombre','Responsable · Nombre','Encargado de producción · Nombre'].map(t=>x.celdas['B'+x.fila(t)]),['Persona A','Técnico 1','Persona B'],'los tres nombres');
    const c=leerPng(en('Firma CCM').b),q=leerPng(en('Firma Encargado de producción').b);
    ok(c.w===300&&c.h===100&&c.hex===hex[0]&&q.hex===hex[1]&&/00/.test(c.hex),'las firmas son el mismo dibujo, punto por punto');
    igual([en('Firma CCM').que,en('Firma Encargado de producción').que,x.celdas['B'+x.fila('Firma CCM')]],['Firma CCM','Firma Encargado de producción',''],'cada una en su renglón, en lugar de la raya');
    ok(!en('Firma Responsable')&&/^_+$/.test(x.celdas['B'+x.fila('Firma Responsable')]),'la que no se firmó sigue con raya');
    ok(x.altos[x.fila('Firma CCM')]*12700>=en('Firma CCM').cy+50800&&Math.abs(en('Firma CCM').cx/en('Firma CCM').cy-3)<.01,'cabe en su renglón y no se deforma');
    igual(x.imgs.map(g=>g.que),['Firma CCM','Firma Encargado de producción','EVIDENCIA FOTOGRÁFICA · ANTES 1'],'la foto sigue saliendo');
    ok(x.ext.get('png')==='image/png'&&x.ext.get('jpg')==='image/jpeg','los dos tipos de imagen declarados');
    ok(pdf.includes('/SigCCM')&&pdf.includes('/SigProduction')&&!pdf.includes('/SigResp '),'el PDF sigue con las suyas');
    /* sin firmas ni fotos */
    await a.prev('DIM','BM-3');a.fill();a.toRelease();a.fmt('excel');await a.release();const y=abrirXlsx(ultimo(d,'.xlsx'));
    ok(!y.imgs.length&&!y.problemas.length&&!Object.keys(y.z).some(k=>/drawing|media/.test(k))&&(y.texto.match(/_{20}/g)||[]).length>=3,'sin firmas ni fotos no lleva dibujos y quedan las tres rayas');
    ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  await caso('6. Fotos del Excel: rótulo y proporción',async()=>{
    const a=await boot(new Device(),{now:AHORA}),filas=[['T','',3],['__PHOTO__ANTES 1',jpeg(1280,720),5],['__PHOTO__ANTES 2',jpeg(720,1280),5]];
    a.w.__f=filas;const b=Buffer.from(await a.ev("blobBase64(buildXlsx(__f.filter(r=>r[2]!==5),fotosDe(__f)))"),'base64'),x=abrirXlsx(b);
    igual(x.imgs.map(g=>[g.cx,g.cy]),[[3048000,1714500],[1285875,2286000]],'la acostada y la parada conservan su forma');
    ok(x.imgs.every(g=>x.celdas['A'+g.fila]===g.que&&x.altos[g.fila]*12700>=g.cy+279400),'cada una en el renglón de su rótulo, y cabe');
    ok(x.fila(Object.values(x.celdas).find(t=>/^Documento generado/.test(t)))>x.imgs.at(-1).fila,'el pie queda al final');a.close();
  });

  await caso('7. Trabajos especiales con sus fotos',async()=>{
    const d=new Device(),a=await boot(d,{now:AHORA});
    a.ev('openSpecialWorks()');a.set('specialArea','BSL');a.ev('specialAreaChanged()');a.set('specialMachine','ELEVADOR');a.w.document.querySelector('[data-special-key="activitiesToDo"]').value='Cambiar guía';
    for(const e of ['before','before','after']){a.ev(`specialCapture('${e}')`);await a.sleep(20)}
    const reducidas=[];const r0=a.w.resizeNoteImage;a.w.resizeNoteImage=f=>{reducidas.push(f.size);return r0(f)};
    a.ev('specialSavePending()');await a.sleep(200);
    let x=abrirXlsx(ultimo(d,'.xlsx')),p=PDF(ultimo(d,'.pdf'));
    igual(x.imgs.map(g=>g.que),['ANTES 1','ANTES 2','DESPUÉS 1'].map(t=>'EVIDENCIA FOTOGRÁFICA · '+t),'Excel: las tres fotos con su rótulo');igual(x.problemas,[],'y el archivo está completo');
    ok((p.match(/\/Subtype \/Image/g)||[]).length===3&&['ANTES 1','ANTES 2','DESPU\xc9S 1'].every(t=>p.includes('EVIDENCIA FOTOGR\xc1FICA \xb7 '+t)),'PDF: las tres fotos con su rótulo');
    ok(reducidas.length===3,'pasan por el mismo camino que reduce y endereza');
    ok(!/https?:|appassets|evidence_/.test(x.texto+p)&&!/almacenada/.test(x.texto),'ya no sale ninguna dirección interna');ok(!a.log.alerts.length,'sin avisos de más');
    /* una foto que ya no está */
    d.evidencia.delete([...d.evidencia.keys()][1]);a.set('specialStop','2026-12-31T12:00');a.w.document.querySelector('[data-special-key="activitiesDone"]').value='Listo';await a.ev('specialComplete()');
    x=abrirXlsx(ultimo(d,'.xlsx'));p=PDF(ultimo(d,'.pdf'));
    ok(/TERMINO/.test(d.descargas.at(-1).name)&&x.imgs.length===2&&(p.match(/\/Subtype \/Image/g)||[]).length===2,'si falta una, el reporte sale con las otras dos');
    ok(x.celdas['B'+x.fila('Foto antes 2')]==='No se pudo leer. No va en este reporte.'&&p.includes('Foto antes 2')&&!/https?:|evidence_/.test(x.texto+p),'y dice cuál faltó, sin dirección');
    ok(a.log.alerts.length===1&&/Foto antes 2$/.test(a.log.alerts[0]),'también lo avisa en pantalla');
    igual(a.json('chiaplast_special_works_v1')[0].photos.before.length,2,'lo guardado no se toca');
    ok(!a.errs.length,'sin errores '+a.errs.join());a.close();
  });

  console.log('\n'+n+' comprobaciones, '+mal+' fallas');process.exit(mal?1:0);
})();
