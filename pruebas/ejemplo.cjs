// Arma, con las pantallas reales, el archivo «Enviar archivo a Statistics» de ejemplo. Lo usan las dos apps en sus pruebas.
// Uso: node pruebas/ejemplo.cjs            lo compara con pruebas/datos/preventivos-ejemplo.json
//      node pruebas/ejemplo.cjs --escribir lo vuelve a escribir
const fs=require('fs'),path=require('path'),{boot,Device}=require('./arnes.cjs');
const RUTA=path.join(__dirname,'datos','preventivos-ejemplo.json');
/* Un folio de la versión anterior, sin tiempo capturado. */
const VIEJO={id:'MTTO-2026-K7-00011',folio:'MTTO-2026-K7-00011',n:'BD1-DIM-20261218-MTTO-2026-K7-00011.pdf',files:[{name:'BD1-DIM-20261218-MTTO-2026-K7-00011.pdf',format:'pdf',mime:'application/pdf'}],a:'DIM',m:'BD-1',maquinaId:'DIM:BD-1',w:'18/12/2026 09:15',k:'preventive',
  rows:[['REPORTE DE MANTENIMIENTO PREVENTIVO','',3],['Folio','MTTO-2026-K7-00011',2],['Área','DIM (DIM)',2],['Máquina','BD-1',2],['Fecha','18/12/2026',2],['Hora','09:15',2],['Campo / componente','Resultado / valor',4],['Observaciones del mantenimiento','—'],['Evidencia fotográfica','—',1],['Fotografías antes','0 de 5'],['Fotografías después','0 de 5'],['Tipo','PREVENTIVO'],['Estado','ENTREGADO'],
    ['USO DE LA GRASERA','—',1],['Punto 1','SÍ'],['Punto 2','PENDIENTE'],['ZONA MECÁNICA','—',1],['ESTADO DE RODILLOS','OK'],['ESTADO DE LA BANDA','Falla'],['Refacciones usadas','—',1],['Refacción','Cantidad',4],['Banda','1'],['Evidencia fotográfica','—',1],['Fotografías de refacciones','0 fotografía(s)'],['Observaciones','Se ajustó la banda'],
    ['Visto bueno de CCM','Pendiente'],['Estado de máquina en línea','Funciona con observaciones'],['Comentarios de liberación final','—'],['Responsable de CCM','—'],['Firmante CCM','—'],['Firma CCM','Sin firma'],['Responsable','Persona B'],['Firma Responsable','Firma manuscrita capturada'],['Encargado de producción','—'],['Firma Encargado de producción','Sin firma']]};
/* Otro anterior, de una máquina que no está en la lista. */
const RARO={...VIEJO,id:'MTTO-2026-K7-00010',folio:'MTTO-2026-K7-00010',n:'BOMBADEAGUA-DIM-20261217-MTTO-2026-K7-00010.pdf',files:[{name:'BOMBADEAGUA-DIM-20261217-MTTO-2026-K7-00010.pdf',format:'pdf',mime:'application/pdf'}],m:'BOMBA DE AGUA',maquinaId:'',w:'17/12/2026 16:00',
  rows:VIEJO.rows.map(r=>({'Folio':['Folio','MTTO-2026-K7-00010',2],'Máquina':['Máquina','BOMBA DE AGUA',2],'Fecha':['Fecha','17/12/2026',2],'Hora':['Hora','16:00',2],'ESTADO DE LA BANDA':['ESTADO DE LA BANDA','OK']}[r[0]]||r))};
const pieza=(a,nombre,cantidad)=>{const q=a.w.document.querySelector('.parts-row');q.children[0].value=nombre;q.children[1].value=String(cantidad);q.children[1].dispatchEvent(new a.w.Event('input'))};
const tiempo=(a,d,de,h)=>{a.set('pmStartDate',d);a.set('pmStartTime',de);a.set('pmStopDate',d);a.set('pmStopTime',h)};
const punto=(a,texto,v)=>{const z=[...a.w.document.querySelectorAll('#ext .zr')].find(x=>x.querySelector('b')&&x.querySelector('b').textContent===texto);[...z.querySelectorAll('button')].find(b=>b.textContent===v).click()};
/* Revisa aunque falten lecturas. Mientras la pantalla las pida, se llenan para pasar y se vacían en lo que se guarda. */
function revisarSinLecturas(a){
  a.click('Revisar reporte');if(a.scr()==='confirm'){a.click('Marcar listo para liberación');return}
  const c=[...a.w.document.querySelectorAll('#ext input')];c.forEach(i=>{i.value='1'});a.click('Revisar reporte');a.click('Marcar listo para liberación');
  c.forEach(i=>{i.value=''});a.ev("Runtime.rows.forEach(r=>{if(/°C · .*A$/.test(r[1]))r[1]=' °C ·  A'});saveDraft()");
}
async function armar(){
  const d=new Device();d.ls={mtto_tablet:'K7',mtto_hist:JSON.stringify([VIEJO,RARO]),mtto_schema_version:'2',mtto_pm_board_2027_x:'no es un mes',
    'mtto_pm_board_2027-01':JSON.stringify({v:1,month:'2027-01',savedAt:1799200000000,done:{'CAM:BK-5':{d:'2027-01-04',t:1799080000000}}})};
  const a=await boot(d,{now:'2027-01-05T10:40:00-06:00'}),en=(t)=>a.fijar('2027-01-'+t+':00-06:00');en('05T10:40');
  const empezar=async(area,maq,id,quien)=>{await a.prev(area,maq);a.ev('Runtime.captura='+JSON.stringify(id));a.set('pmHizo',quien)};
  const cerrar=async(st,libero)=>{a.set('releaseLibero',libero);a.fmt('pdf');await a.release(st);a.click('Volver al menú')};
  /* BM-1: 2 h 30 min, 1 falla y 2 rodamientos */
  await empezar('DIM','BM-1','ejemplobm1','Técnico 1, Técnico 2');a.fill();punto(a,'ESTADO DE BALEROS','Falla');tiempo(a,'2027-01-05','08:00','10:30');pieza(a,'Rodamiento',2);a.set('pmObservations','Se cambiaron dos rodamientos del rodillo de arrastre');
  a.w.document.querySelectorAll('#ext [data-grease]').forEach((b,i)=>{if(i<3)b.click()});a.toRelease();a.set('ccmApproval','Aprobado');a.sign('ccmSigPad');await cerrar('Funcionando correctamente en línea','Persona A');
  /* SILO 2 sin lecturas */
  en('05T12:00');await empezar('E1','SILO 2','ejemplosilo2','Técnico 3');a.w.document.querySelectorAll('#ext .seg').forEach(g=>[...g.children].find(b=>/^(OK|N\/A)$/.test(b.textContent)).click());[...a.$('gType').children][0].click();[...a.$('gStatus').children][0].click();a.set('obs','Solo limpieza y revisión del motor');
  revisarSinLecturas(a);await cerrar('Funcionando correctamente en línea','Persona A');
  /* BSL-3 no liberada */
  en('06T09:20');await empezar('BSL','BSL-3','ejemplobsl3','Técnico 1');a.fill();tiempo(a,'2027-01-06','07:00','09:00');a.toRelease();a.set('releaseComments','No sella parejo');a.set('ccmApproval','No aprobado');await cerrar('No funciona / requiere ajuste','Persona B');
  /* BK-2, corregido: revisión 2 */
  en('07T11:00');await empezar('CAM','BK-2','ejemplobk2','Técnico 2');a.fill();tiempo(a,'2027-01-07','09:00','10:00');a.toRelease();await cerrar('Funcionando correctamente en línea','Persona A');
  en('07T11:30');await a.ev("Preventivos.corregir('ejemplobk2')");tiempo(a,'2027-01-07','09:00','10:45');pieza(a,'Cuchilla',1);a.toRelease();await cerrar('Funcionando correctamente en línea','Persona A');
  /* BK-3: se liberó como preventivo y al corregirlo quedó como correctivo */
  en('07T12:00');await empezar('CAM','BK-3','ejemplobk3','Técnico 3');a.fill();a.toRelease();await cerrar('Funcionando correctamente en línea','Persona A');
  en('07T12:20');await a.ev("Preventivos.corregir('ejemplobk3')");[...a.$('gType').children].find(b=>/^CORRECTIVO$/.test(b.textContent.trim())).click();a.set('obs','Era una falla, no el preventivo del mes');a.toRelease();await cerrar('Funcionando correctamente en línea','Persona A');
  /* IMP-1 a mano, y una marca vieja que se quita */
  en('08T08:00');await a.ev("Preventivos.marcarAMano('IMP:IMP-1','2027-01-08')");await a.ev("Preventivos.quitarMarcas([{id:'tablero:2027-01:CAM:BK-5',origen:'tablero'}])");
  en('08T18:05');await a.ev('enviarPreventivos()');
  const f=d.descargas.find(x=>/^Preventivos-Informes-/.test(x.name));if(a.errs.length)throw new Error(a.errs.join());
  const r={nombre:f&&f.name,archivo:f&&JSON.parse(f.b.toString()),app:a,dev:d};return r;
}
module.exports={armar,RUTA,VIEJO,pieza,tiempo,punto};
if(require.main===module)armar().then(r=>{
  const t=JSON.stringify(r.archivo,null,1)+'\n';
  if(process.argv.includes('--escribir')){fs.writeFileSync(RUTA,t);console.log(RUTA+': '+r.archivo.total+' preventivos')}
  else if(fs.readFileSync(RUTA,'utf8')!==t){console.error('El ejemplo no está al día: corre node pruebas/ejemplo.cjs --escribir');process.exit(1)}else console.log('ejemplo al día');
  process.exit(0);
}).catch(e=>{console.error(e);process.exit(1)});
