/* ===== Plano de la planta =====
   El mismo archivo va en Informes y en Statistics, sin cambios: no usa nada de ninguna de las dos.
   Deja una sola función global:

     dibujarPlano(contenedor, {area, estado, alTocar})

   - area: id de área del catálogo (EXT1, EXT2, CAM, IMP, DIM, BSL) o '' para toda la planta. Si no se da, se queda
     en la que la persona estaba viendo. Cambia sola al tocar un área.
   - estado(id): {clase, texto} de una máquina. clase: 'bien', 'aten', 'falla' o ''. El texto se lee en voz alta
     y se escribe en el dibujo cuando hay clase y cabe.
   - alTocar(id, duda): la persona tocó una máquina. duda: lo que falta confirmar de ella en el dibujo, o ''.

   Se puede llamar otra vez sobre el mismo contenedor para refrescar. Los ids son los del catálogo (área:nombre).
   Los estilos están en plano.css. */
(()=>{
  /* El acomodo va en plano-datos.js. Sin él no hay plano y nadie ofrece el botón. */
  const PLANO=globalThis.PLANO_DATOS;
  if(!PLANO)return;
  const ZOOMS=[1,1.5,2,3],LETRA=13,TOQUE=44,MINIMO=1.2; // px; MINIMO: px por unidad para que las máquinas en fila se puedan tocar
  const esc=v=>String(v==null?'':v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const nombreDe=id=>id.slice(id.indexOf(':')+1);
  /* Ancho aproximado en negritas: mayúsculas, signos angostos y lo demás. */
  const largo=t=>[...t].reduce((n,l)=>n+(/[A-ZÁÉÍÓÚÑ]/.test(l)?.7:/[- .]/.test(l)?.36:.58),0);
  const cabe=(t,ancho,letra)=>largo(t)*letra<=ancho-2;
  const BLOQUES=PLANO.bloques.map(([x,y,w,h,corto,id,duda],i)=>{
    const a=PLANO.areas.find(([,,ax,ay,aw,ah])=>x+w/2>ax&&x+w/2<ax+aw&&y+h/2>ay&&y+h/2<ay+ah);
    return {i,x,y,w,h,corto,id,duda,area:a[0],nombre:id?nombreDe(id):corto,toca:!!(id||duda)};
  });
  const FUERA=PLANO.sinLugar.map(([id,area,duda])=>({id,area,duda}));
  const idsDe=a=>BLOQUES.concat(FUERA).filter(b=>b.id&&(!a||b.area===a)).map(b=>b.id);
  const vistas=new WeakMap();

  /* Zona que responde al dedo: 44 px donde quepan, sin encimarse con la vecina (se reparten el hueco a la mitad). */
  function zonaToque(b,lista,k,marco){
    const min=TOQUE/k,ex=Math.max(0,(min-b.w)/2),ey=Math.max(0,(min-b.h)/2);
    let x0=b.x-ex,x1=b.x+b.w+ex,y0=b.y-ey,y1=b.y+b.h+ey;
    lista.forEach(o=>{
      if(o===b)return;
      const izq=b.x-(o.x+o.w),der=o.x-(b.x+b.w),arr=b.y-(o.y+o.h),aba=o.y-(b.y+b.h);
      if(Math.max(izq,der)>=Math.max(arr,aba)){if(izq>der)x0=Math.max(x0,b.x-Math.max(0,izq)/2);else x1=Math.min(x1,b.x+b.w+Math.max(0,der)/2)}
      else if(arr>aba)y0=Math.max(y0,b.y-Math.max(0,arr)/2);else y1=Math.min(y1,b.y+b.h+Math.max(0,aba)/2);
    });
    const [mx,my,mw,mh]=marco;x0=Math.max(x0,mx);y0=Math.max(y0,my);x1=Math.min(x1,mx+mw);y1=Math.min(y1,my+mh);
    return [x0,y0,x1-x0,y1-y0];
  }

  function pintar(c,v){
    const op=v.op,ancho=c.clientWidth||640,alto=Math.max(380,(globalThis.innerHeight||800)*.68);
    const area=PLANO.areas.find(a=>a[0]===v.area),zoom=ZOOMS[v.zoom];
    const estado=id=>{const e=op.estado&&op.estado(id)||{};return{clase:/^(bien|aten|falla)$/.test(e.clase)?e.clase:'',texto:e.texto||''}};
    const voz=(id,duda)=>{const e=estado(id);return esc([nombreDe(id),e.texto,duda&&'por confirmar: '+duda].filter(Boolean).join(', '))};
    const caja=(x,y,w,h,cl)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" class="${cl}"/>`;
    const letras=(x,y,t,cl,f)=>`<text x="${x}" y="${y}" font-size="${f.toFixed(2)}" text-anchor="middle" class="${cl}">${esc(t)}</text>`;

    /* Medidas: toda la planta cabe entera; un área se ve al menos a MINIMO y, si no cabe, se desliza. */
    const cabeEn=(w,h)=>Math.min(ancho/w,alto/h);
    const k=(area?Math.max(cabeEn(area[4],area[5]),MINIMO):cabeEn(PLANO.w,PLANO.h+20))*zoom,f=LETRA/k;
    const marco=area?area.slice(2):[0,-20,PLANO.w,PLANO.h+20];
    const bloques=BLOQUES.filter(b=>!area||b.area===area[0]),tocan=bloques.filter(b=>b.toca);
    const pasos=PLANO.pasos.filter(([x,y,w,h])=>x+w>marco[0]&&y+h>marco[1]&&x<marco[0]+marco[2]&&y<marco[1]+marco[3]).map(p=>caja(...p,'plano-paso')).join('');

    /* Nombre de la lista; si no cabe en alguna de su fila, el corto en todas. De pie cuando la caja es angosta y alta. */
    const rotulo=b=>{
      const marca=b.duda?'?':'',justa=b.corto&&bloques.some(o=>o.id&&o.corto&&o.y===b.y&&!cabe(o.nombre,o.w,f));
      for(const de of [false,true])for(const t of [!justa&&b.nombre+marca,b.corto&&b.corto+marca,b.corto])if(t&&cabe(t,de?b.h:b.w,f)&&(de?b.w:b.h)>=f)return{t,de};
      return null;
    };
    const dibujar=b=>{
      const e=b.id?estado(b.id):{clase:''},cl=b.toca?'plano-maq '+e.clase+(b.duda?' plano-duda':''):'plano-espacio';
      let s=caja(b.x,b.y,b.w,b.h,cl);
      if(e.clase==='falla'){const q=Math.min(b.w,b.h)*.34;s+=`<path class="plano-esquina" d="M${b.x+b.w} ${b.y}h${-q}l${q} ${q}z"/>`}
      if(!area)return s;
      const r=rotulo(b),x=b.x+b.w/2,y=b.y+b.h/2,tl=b.toca?'plano-nombre '+e.clase:'plano-tenue';
      if(r){
        const dos=!r.de&&e.clase&&e.texto&&b.h>=f*2.6&&cabe(e.texto,b.w,f);
        s+=r.de?`<g transform="rotate(-90 ${x} ${y})">${letras(x,y+f*.35,r.t,tl,f)}</g>`:letras(x,dos?y-f*.25:y+f*.35,r.t,tl,f)+(dos?letras(x,y+f*.95,e.texto,tl,f):'');
      }
      if(!b.toca)return s;
      const z=zonaToque(b,tocan,k,marco).map(n=>+n.toFixed(2));
      return `<g role="button" tabindex="0" ${b.id?`data-maq="${esc(b.id)}" aria-label="${voz(b.id,b.duda)}"`:`data-duda="${b.i}" aria-label="${esc(b.nombre)}, por confirmar: ${esc(b.duda)}"`}>${caja(...z,'plano-toque')}${s}</g>`;
    };
    const zonas=area?'':PLANO.areas.map(([id,n,x,y,w,h])=>{
      const l=idsDe(id),cuenta=l.filter(i=>estado(i).clase==='bien').length+'/'+l.length,t=n+' '+cuenta;
      const g=Math.min(16/k,48,w/largo(t));
      return `<g role="button" tabindex="0" class="plano-zona" data-area="${id}" aria-label="Acercar ${esc(n)}, ${cuenta.replace('/',' de ')}"><rect x="${x}" y="${(y-g*1.25).toFixed(2)}" width="${w}" height="${(h+g*1.25).toFixed(2)}" rx="4"/><text x="${x+4}" y="${(y-g*.3).toFixed(2)}" font-size="${g.toFixed(2)}">${esc(n)} <tspan>${cuenta}</tspan></text></g>`;
    }).join('');
    const sueltas=FUERA.filter(m=>!area||m.area===area[0]).map(m=>`<button type="button" class="plano-suelta ${estado(m.id).clase}" data-maq="${esc(m.id)}" aria-label="${voz(m.id,m.duda)}">${esc(nombreDe(m.id))}<small>${esc(PLANO.areas.find(a=>a[0]===m.area)[1])}</small></button>`).join('');

    /* Al refrescar se conserva el foco y lo que se estaba viendo. */
    const act=document.activeElement,dato=act&&c.contains(act)&&['maq','area','zoom','duda'].find(d=>act.dataset[d]!=null),valor=dato&&act.dataset[dato];
    const antes=c.querySelector('.plano-marco'),sitio=antes&&v.visto===v.area?[(antes.scrollLeft+antes.clientWidth/2)/v.k,(antes.scrollTop+antes.clientHeight/2)/v.k]:null;
    c.innerHTML=`<div class="plano"><div class="plano-barra"><div class="plano-areas" role="group" aria-label="Acercar un área">${[['','Toda la planta'],...PLANO.areas].map(a=>`<button type="button" data-area="${a[0]}" aria-pressed="${a[0]===v.area}">${esc(a[1])}</button>`).join('')}</div>`
      +`<div class="plano-zoom"><button type="button" data-zoom="-1" aria-label="Alejar"${v.zoom?'':' disabled'}>−</button><button type="button" data-zoom="1" aria-label="Acercar"${v.zoom<ZOOMS.length-1?'':' disabled'}>+</button></div></div>`
      +`<div class="plano-marco"><svg viewBox="${marco.join(' ')}" width="${Math.round(marco[2]*k)}" height="${Math.round(marco[3]*k)}" role="group" aria-label="Plano: ${area?esc(area[1]):'toda la planta'}">${pasos}${bloques.map(dibujar).join('')}${zonas}</svg></div>`
      +`<p class="plano-aviso" role="status">${esc(v.aviso)}</p>`
      +(sueltas?`<div class="plano-sueltas"><b>Sin lugar en el dibujo</b><div>${sueltas}</div></div>`:'')
      +`<p class="plano-pie">${area?'Toca una máquina para abrirla. El signo ? marca lo que falta confirmar.'+(area[0]==='DIM'?' S es selladora y H es horno.':''):'Toca un área para acercarte.'} Dibujo sin escala; el acomodo entre áreas falta confirmarlo.</p></div>`;
    const m=c.querySelector('.plano-marco');
    if(sitio){m.scrollLeft=sitio[0]*k-m.clientWidth/2;m.scrollTop=sitio[1]*k-m.clientHeight/2}
    const fila=c.querySelector('.plano-areas'),puesta=fila.querySelector('[aria-pressed="true"]'); // el área elegida queda a la vista en la fila
    if(puesta){const f=fila.getBoundingClientRect(),b=puesta.getBoundingClientRect();fila.scrollLeft+=b.left-f.left-(f.width-b.width)/2}
    if(dato){const e=[...c.querySelectorAll('[data-'+dato+']')].find(x=>x.dataset[dato]===valor&&!x.disabled)||c.querySelector('[aria-pressed="true"]');if(e)e.focus({preventScroll:dato!=='maq'})}
    v.k=k;v.visto=v.area;v.ancho=c.clientWidth;
  }

  function tocar(c,v,e){
    const b=e.target.closest('[data-maq],[data-area],[data-zoom],[data-duda]');if(!b||!c.contains(b)||b.disabled)return false;
    const d=b.dataset;
    if(d.maq!=null){const m=BLOQUES.concat(FUERA).find(x=>x.id===d.maq);if(v.op.alTocar)v.op.alTocar(d.maq,m.duda)}
    else if(d.duda!=null){const m=BLOQUES[+d.duda];v.aviso=m.nombre+' está en el dibujo, pero no en la lista de máquinas. Por confirmar: '+m.duda+'.';c.querySelector('.plano-aviso').textContent=v.aviso}
    else{
      if(d.area!=null){v.area=d.area;v.zoom=0}else v.zoom=Math.min(ZOOMS.length-1,Math.max(0,v.zoom+ +d.zoom));
      v.aviso='';pintar(c,v);
    }
    return true;
  }

  function dibujarPlano(contenedor,opciones={}){
    const c=contenedor;let v=vistas.get(c);
    if(!v){
      vistas.set(c,v={area:'',zoom:0,aviso:''});const nueva=v;
      c.addEventListener('click',e=>tocar(c,nueva,e));
      c.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest('svg')&&tocar(c,nueva,e))e.preventDefault()});
      if(globalThis.ResizeObserver)new ResizeObserver(()=>{if(c.clientWidth&&Math.abs(c.clientWidth-nueva.ancho)>1)pintar(c,nueva)}).observe(c);
    }
    if(opciones.area!==undefined){
      const a=opciones.area==='IMP'?'CAM':opciones.area; // en la planta, las imprentas están dentro de CAM
      if(a!==v.area){v.area=PLANO.areas.some(x=>x[0]===a)?a:'';v.zoom=0;v.aviso=''}
    }
    v.op=opciones;pintar(c,v);
  }
  globalThis.dibujarPlano=dibujarPlano;
})();
