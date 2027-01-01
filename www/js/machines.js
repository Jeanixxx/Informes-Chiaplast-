/* Catálogo único de máquinas: lo comparten chequeo diario, mantenimiento preventivo, trabajos especiales,
   tablero mensual, calendario semanal y plano. Todo sale de CATALOGO (catalogo.js), la misma lista que usa Statistics.
   - La clave de cada área (CAM, IMP, DIM, BSL, E1, E2) es el código interno que usan los datos
     guardados; `label` es lo que se muestra en pantalla.
   - `entries` es la lista oficial (93 entradas). Un grupo ({name, units}) cuenta como UNA entrada:
     el calendario muestra una tarjeta y el chequeo/preventivo eligen la unidad.
   - `machines` se deriva de `entries` (unidades sueltas) para los flujos que eligen una máquina.
   - `board` describe la disposición del tablero mensual (zona, columnas y tamaño de los grupos).
   - La identidad de un equipo es área + nombre: hay una FLEJADORA en CAM y otra en BSL.
   - Lo marcado `fuera` en el catálogo (HORNO M, SELLADORA M6) no se ofrece; lo ya guardado se conserva. */
const areaInterna=id=>({EXT1:'E1',EXT2:'E2'}[id]||id);
const TABLERO_COLS={CAM:4,IMP:3,DIM:4,BSL:4,EXT1:7,EXT2:7};
/* El nombre del grupo está guardado en los calendarios: no se cambia. */
const GRUPOS={
  'DIM:horno':{name:'HORNOS ×5',group:'HORNOS',span:4,cols:5},
  'DIM:selladora':{name:'SELLADORAS ×5',group:'SELLADORAS',span:4,cols:5}
};
const MACHINE_DB={};
CATALOGO.areas.forEach(a=>{
  const entries=[];
  CATALOGO.maquinas.filter(m=>m.area===a.id&&!m.fuera).forEach(m=>{
    const g=GRUPOS[m.area+':'+m.tipo];
    if(!g){entries.push(m.nombre);return}
    let e=entries.find(x=>x.group===g.group);if(!e)entries.push(e={...g,units:[]});
    e.units.push(m.nombre);
  });
  MACHINE_DB[areaInterna(a.id)]={area:a.nombre,label:a.nombre,board:{zone:a.id,cols:TABLERO_COLS[a.id]},entries};
});
Object.values(MACHINE_DB).forEach(a=>{a.machines=a.entries.flatMap(e=>typeof e==='string'?[e]:e.units.slice())});
const machineEntryName=e=>typeof e==='string'?e:e.name;

/* Nombres anteriores (campo `antes` del catálogo). Los aplica STORAGE_MIGRATIONS[2] en keys.js a los
   registros por máquina y a los ids del tablero mensual. CAM:BC-1#2 no se migra: deja de mostrarse. */
const partesId=id=>{const i=id.indexOf(':');return{code:areaInterna(id.slice(0,i)),name:id.slice(i+1)}};
const MACHINE_RENAMES=CATALOGO.maquinas.flatMap(m=>m.antes.map(v=>({from:partesId(v),to:partesId(m.id)})));
const PM_BOARD_RENAMES=Object.fromEntries(CATALOGO.maquinas.flatMap(m=>m.antes.map(v=>[v,m.id])));
/* Devuelve el área/nombre vigente de un equipo guardado con el catálogo anterior. */
function machineCurrent(code,name){
  const r=MACHINE_RENAMES.find(x=>x.from.code===code&&x.from.name===name);
  return r?{code:r.to.code,name:r.to.name}:{code,name};
}

/* ===== Identificador de máquina (maquinaId = id del catálogo) =====
   Cada registro nuevo lo guarda. Los anteriores no lo traen: maquinasDe() lo busca por área y nombre al leer,
   sin reescribirlos. Si no está en la lista, o el texto puede ser de dos máquinas, queda vacío: no se adivina. */
const MAQUINA=new Map(CATALOGO.maquinas.map(m=>[m.id,m]));
const aTexto=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
const areaCatalogo=v=>{const t=aTexto(v);return CATALOGO.areas.find(x=>[x.id,areaInterna(x.id),aTexto(x.nombre)].includes(t))};
function maquinaId(area,nombre){
  const z=areaCatalogo(area),n=aTexto(nombre);
  if(!z){
    /* Texto libre de tareas, avisos y notas: «DIM · BM-1», o solo «BM-1» si nada más se llama así. */
    const p=n.split('·');if(p.length>1)return areaCatalogo(p[0])?maquinaId(p[0],p[1]):'';
    const l=CATALOGO.maquinas.filter(m=>m.nombre===n);return l.length===1?l[0].id:'';
  }
  const id=z.id+':'+n;
  return MAQUINA.has(id)?id:PM_BOARD_RENAMES[id]||'';
}
/* Lo que se agrega al guardar: {maquinaId}, o {maquinaIds} cuando la tarjeta es un grupo (HORNOS ×5). */
function marcaMaquina(area,nombre){
  const g=MACHINE_DB[area]&&MACHINE_DB[area].entries.find(e=>e.units&&e.name===nombre);
  return g?{maquinaIds:g.units.map(u=>maquinaId(area,u))}:{maquinaId:maquinaId(area,nombre)};
}
/* Las máquinas de cualquier registro guardado, nuevo o anterior. */
function maquinasDe(r){
  if(!r)return[];
  if(Array.isArray(r.maquinaIds))return r.maquinaIds.filter(Boolean);
  if(r.maquinaId)return[r.maquinaId];
  const nombre=r.machine||r.name||r.m,m=nombre?marcaMaquina(r.code||r.area||r.a,nombre):marcaMaquina('',r.area||r.a);
  return m.maquinaIds||[m.maquinaId].filter(Boolean);
}
