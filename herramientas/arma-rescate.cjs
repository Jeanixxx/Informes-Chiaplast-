// Arma rescate-informes.js: el mismo respaldo de la app, en un guion que se pega en una versión anterior.
// Uso: node herramientas/arma-rescate.cjs [--revisar]
const fs=require('fs'),path=require('path'),aqui=n=>path.join(__dirname,n);
const texto=`/* RESCATE DE INFORMES. Solo lee: no cambia ni borra nada de la app.
   Archivo generado por arma-rescate.cjs. No editar a mano. Pasos en RESCATE.md. */
(async()=>{
${fs.readFileSync(aqui('../www/js/respaldo-nucleo.js'),'utf8')}
const nativo=window.ChiaplastNative,TROZO=3*1024*1024,base='Rescate_Informes_'+RespaldoNucleo.sello();
if(!nativo||typeof nativo.saveReport!=='function'){console.error('Esta app no puede guardar archivos.');return}
let cola='',parte=0;
const guardar=t=>{const nombre=base+'.parte'+String(++parte).padStart(3,'0')+'.json';if(nativo.saveReport(nombre,'application/json',btoa(t))!=='ok')throw new Error('No se pudo guardar '+nombre)};
try{
  const r=await RespaldoNucleo.exportar(t=>{cola+=t;while(cola.length>=TROZO){guardar(cola.slice(0,TROZO));cola=cola.slice(TROZO)}},{version:'rescate'});
  if(cola)guardar(cola);
  console.log('LISTO. '+parte+' archivo(s) en Descargas/Chiaplast, desde '+base+'.parte001.json');
  console.table(r.conteo);
  if(r.faltan)console.warn(r.faltan+' fotografía(s) ya no estaban en el dispositivo.');
  return r;
}catch(e){console.error('NO SE COMPLETÓ. Borra de Descargas los archivos '+base+' y vuelve a intentar.',e)}
})();
`;
if(process.argv.includes('--revisar')){if(fs.readFileSync(aqui('rescate-informes.js'),'utf8')!==texto){console.error('rescate-informes.js no está al día: corre node herramientas/arma-rescate.cjs');process.exit(1)}console.log('rescate-informes.js al día')}
else fs.writeFileSync(aqui('rescate-informes.js'),texto);
