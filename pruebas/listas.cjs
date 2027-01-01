// Saca la pantalla y los renglones de cada máquina del catálogo, con todo lleno, para comparar dos versiones de la app.
// Uso: node pruebas/listas.cjs <carpeta www de la versión anterior> > pruebas/datos/listas-1.3.0.json
const path=require('path'),{createHash}=require('crypto');
const {boot,Device}=require('./arnes.cjs');
const huella=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex').slice(0,16);
async function listas(raiz){
  const a=await boot(new Device(),{raiz,now:'2026-12-31T10:00:00-06:00'}),w=a.w,r={filas:{},maquinas:{}};
  const ms=JSON.parse(a.ev('JSON.stringify(CATALOGO.maquinas)'));
  for(const m of ms){
    const c={EXT1:'E1',EXT2:'E2'}[m.area]||m.area,l=r.maquinas[m.id]=[];
    for(const tipo of ['preventive','daily']){
      a.ev(`resetRuntime(${JSON.stringify(tipo)},{area:MACHINE_DB[${JSON.stringify(c)}].area,code:${JSON.stringify(c)},machine:${JSON.stringify(m.nombre)},batchMode:${tipo==='daily'}})`);
      await a.ev(`startCheck(${JSON.stringify(tipo)})`);
      const ext=a.$('ext'),html=ext.innerHTML.replace(/<p class="note-warning"[^]*?<\/p>/,'');
      ext.querySelectorAll('input').forEach((i,k)=>{i.value=k%3?' '+(100+k)+' ':(100+k)+',50'});
      ext.querySelectorAll('.seg').forEach((g,k)=>g.children[k%g.children.length].click());
      ext.querySelectorAll('[data-grease]').forEach((b,k)=>{if(k%3)b.click()});
      const f=JSON.parse(a.ev(`JSON.stringify(${tipo==='daily'&&/^E/.test(c)?'dailyRows()':/^E/.test(c)?'extRows()':'mqRows()'})`)),h=huella(f);
      r.filas[h]=f;l.push(huella(html),h);
      a.ev('store.del(draftStorageKey())');
    }
  }
  if(a.errs.length)throw new Error(a.errs.join());
  a.close();return r;
}
module.exports={listas};
if(require.main===module)listas(path.resolve(process.argv[2])+'/').then(r=>process.stdout.write(JSON.stringify({filas:r.filas,maquinas:r.maquinas}).replace(/("[A-Z0-9]+:[^"]+":\[)/g,'\n$1').replace('"maquinas"','\n"maquinas"')+'\n'));
