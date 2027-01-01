// Nube de mentira que se porta como Supabase con supabase/etapa-6/1-tablets.sql y etapa-7/1-pendientes.sql de Statistics: cuentas, buzón,
// señal, versiones y la lista de pendientes. nube.poner('tarea' o 'recordatorio', registro) es lo que haría una computadora.
// Sin red: const nube=crearNube(); nube.manejar({metodo,url,cabeceras,cuerpo}) devuelve {estado,cabeceras,cuerpo} o lanza si se cortó.
// Con red: const s=await servir(nube,54321); o desde la consola: node pruebas/nube-simulada.mjs 54321
// Ganchos: cortada (sin red), perder=n (atiende, pero las siguientes n respuestas se pierden), fallos.push({en:/ruta/,estado,cuerpo}),
// lentitud (ms), vencerAccesos(), cancelarSesiones(), sinBuzon, sinPendientes (nube
// que se quedó en la etapa 6), apagados (con 2-regresar.sql), archivos (almacén de versiones).
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

export const CLAVE = 'sb_publishable_de_mentira';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-private-network': 'true' };
const PERMITIDAS = ['authorization', 'apikey', 'content-type'];
const COLECCION = { tarea: 'kanban', recordatorio: 'reminders' };
/* Los únicos campos que salen hacia una tablet. */
const SE_VEN = ['id', 'title', 'machine', 'machineLabel', 'due', 'owner', 'details', 'status', 'date', 'time', 'done', 'createdAt', 'tarea', 'estadoEn', 'editadoEn', 'updatedAt'];
const pausa = ms => new Promise(r => setTimeout(r, ms));
/* Como escribe jsonb::text: con un espacio después de cada coma y cada dos puntos. */
const jsonb = v => Array.isArray(v) ? '[' + v.map(jsonb).join(', ') + ']' : v && typeof v === 'object' ? '{' + Object.entries(v).map(([k, x]) => JSON.stringify(k) + ': ' + jsonb(x)).join(', ') + '}' : JSON.stringify(v);

export function crearNube({ clave = CLAVE, vida = 3600 } = {}) {
  let n = 0;
  const nube = {
    cortada: false, perder: 0, lentitud: 0, sinBuzon: false, sinPendientes: false, apagados: false, fallos: [], archivos: {}, peticiones: [], ahora: () => Date.now(),
    cuentas: new Map(), tablets: new Map(), envios: new Map(), filas: new Map(), accesos: new Map(), refrescos: new Map(),
    cuenta(correo, contrasena, tablet) {
      const id = '00000000-0000-4000-8000-' + String(++n).padStart(12, '0'); nube.cuentas.set(correo, { id, correo, contrasena });
      if (tablet) nube.tablets.set(id, { nombre: tablet, activa: true, equipo: '', version: '', pendientes: 0, visto_en: null, ultimo_envio: null }); return id;
    },
    vencerAccesos() { nube.accesos.forEach(a => { a.vence = 0; }); },
    cancelarSesiones() { nube.refrescos.clear(); nube.accesos.clear(); },
    llaves: () => [...nube.envios.keys()],
    /* Una fila de Statistics, como la sube una computadora. hace: días desde que se tocó. Devuelve su identificador en la nube. */
    poner(tipo, record, { id, hace = 0 } = {}) {
      id ||= [...nube.filas].find(([, f]) => f.collection === COLECCION[tipo] && f.record?.id === record.id)?.[0] || '00000000-0000-4000-9000-' + String(++n).padStart(12, '0');
      const t = nube.ahora() - hace * 864e5; nube.filas.set(id, { collection: COLECCION[tipo], record, deleted: false, clientUpdatedAt: new Date(t).toISOString(), actualizado_en: t }); return id;
    },
    quitar(id) { const t = nube.ahora(); Object.assign(nube.filas.get(id), { record: null, deleted: true, clientUpdatedAt: new Date(t).toISOString(), actualizado_en: t }); },
  };
  const ok = (d, estado = 200) => ({ estado, cabeceras: { ...CORS, 'content-type': 'application/json' }, cuerpo: JSON.stringify(d) });
  const abrir = (c, sesion, padre = null) => {
    const access = 'acceso-' + ++n, refresh = 'refresco-' + ++n;
    nube.accesos.set(access, { usuario: c.id, vence: nube.ahora() + vida * 1000 }); nube.refrescos.set(refresh, { c, sesion, padre, usadoEn: 0 });
    return respuesta(c, access, refresh);
  };
  const respuesta = (c, access, refresh) => ({ access_token: access, token_type: 'bearer', expires_in: vida, refresh_token: refresh, user: { id: c.id, email: c.correo } });

  function token(tipo, d) {
    if (tipo === 'password') {
      const c = nube.cuentas.get(String(d.email || '').toLowerCase());
      return c && c.contrasena === d.password ? ok(abrir(c, ++n)) : ok({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
    }
    const t = nube.refrescos.get(d.refresh_token); if (!t) return ok({ code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }, 400);
    const vivo = [...nube.refrescos].find(([, x]) => x.sesion === t.sesion && !x.usadoEn);
    if (!t.usadoEn) { t.usadoEn = nube.ahora(); return ok(abrir(t.c, t.sesion, d.refresh_token)); }
    /* Uno ya usado todavía sirve si el que salió de él nadie lo ha usado (se perdió la respuesta), o durante 10 segundos. */
    if (vivo && (vivo[1].padre === d.refresh_token || nube.ahora() - t.usadoEn < 10000)) {
      const access = 'acceso-' + ++n; nube.accesos.set(access, { usuario: t.c.id, vence: nube.ahora() + vida * 1000 }); return ok(respuesta(t.c, access, vivo[0]));
    }
    nube.refrescos.forEach((x, k) => { if (x.sesion === t.sesion) nube.refrescos.delete(k); });
    return ok({ code: 400, error_code: 'refresh_token_already_used', msg: 'Invalid Refresh Token: Already Used' }, 400);
  }
  const corto = (v, k) => String(v ?? '').slice(0, k);
  function senal(quien, d) {
    const t = nube.tablets.get(quien); if (!t) return ok({ tablet: false });
    const hora = new Date(nube.ahora()).toISOString();
    if (t.activa) Object.assign(t, { visto_en: hora, equipo: corto(d.p_equipo, 8), version: corto(d.p_version, 30), pendientes: Math.min(Math.max(d.p_pendientes ?? 0, 0), 1e6) });
    return ok({ tablet: true, activa: t.activa, nombre: t.nombre, hora });
  }
  function revisar(e) {
    const k = e && typeof e === 'object' && !Array.isArray(e) ? e.llave : null, mal = m => { throw new Error(m); };
    if (e?.registro !== undefined && Buffer.byteLength(jsonb(e.registro)) > 60000) mal('pesa más de lo permitido');
    const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e?.fecha ?? ''), d = f && new Date(Date.UTC(+f[1], f[2] - 1, +f[3]));
    if (e?.fecha != null && !(d && d.toISOString().slice(0, 10) === e.fecha)) mal(f ? `date/time field value out of range: "${e.fecha}"` : `invalid input syntax for type date: "${e.fecha}"`);
    for (const c of ['llave', 'clase', 'fecha', 'registro']) if (e?.[c] == null) mal(`null value in column "${c}" of relation "chiaplast_tablet_envios" violates not-null constraint`);
    const regla = (c, fin = '_check') => mal(`new row for relation "chiaplast_tablet_envios" violates check constraint "chiaplast_tablet_envios_${c}${fin}"`);
    if ([...k].length < 3 || [...k].length > 300) regla('llave'); if (!['preventivo', 'recorrido', ...(nube.sinPendientes ? [] : ['pendiente'])].includes(e.clase)) regla('clase'); if (typeof e.registro !== 'object' || Array.isArray(e.registro)) regla('registro');
    if (e.clase === 'pendiente' && Buffer.byteLength(jsonb(e.registro)) > 20000) regla('pendiente_corto', '');
  }
  function enviar(quien, d) {
    const t = nube.tablets.get(quien), lista = d.p_envios;
    if (!t?.activa) return ok({ code: '42501', message: 'Esta cuenta no es de una tablet activa.', details: null, hint: null }, 403);
    if (!Array.isArray(lista)) return ok({ code: '22023', message: 'El envío no trae una lista.' }, 400);
    if (lista.length > 100) return ok({ code: '22023', message: 'Son más de 100 renglones en un envío.' }, 400);
    const recibidas = [], rechazadas = [], hora = new Date(nube.ahora()).toISOString();
    for (const e of lista) {
      const llave = e?.llave ?? null;
      try { revisar(e); if (!nube.envios.has(llave)) nube.envios.set(llave, { orden: nube.envios.size + 1, llave, clase: e.clase, fecha: e.fecha, registro: e.registro, equipo: corto(d.p_equipo, 8), version: corto(d.p_version, 30), usuario: quien, recibido_en: hora }); recibidas.push(llave); }
      catch (x) { rechazadas.push({ llave, motivo: x.message.slice(0, 200) }); }
    }
    Object.assign(t, { visto_en: hora, equipo: corto(d.p_equipo, 8), version: corto(d.p_version, 30) }); if (recibidas.length) t.ultimo_envio = hora;
    return ok({ recibidas, rechazadas });
  }
  function pendientes(quien, d) {
    const t = nube.tablets.get(quien), ahora = nube.ahora(), dias = k => ahora - k * 864e5, hora = new Date(ahora).toISOString();
    if (!t?.activa) return ok({ code: '42501', message: 'Esta cuenta no es de una tablet activa.' }, 403);
    Object.assign(t, { pendientes_en: hora, visto_en: hora, suena: d.p_suena ?? null, areas: d.p_areas && d.p_areas.slice(0, 20).map(a => corto(a, 10)) });
    const filas = [...nube.filas].map(([id, f]) => ({ id, ...f })).filter(f => f.collection === 'kanban' || f.collection === 'reminders').sort((a, b) => b.actualizado_en - a.actualizado_en), hecho = f => f.record.status === 'done' || f.record.done === true;
    /* Lo que nadie ha recogido no caduca: hasta 400 por tablet, los más nuevos, y solo de las activas. */
    const recogido = e => { const f = nube.filas.get(e.registro.nube); return !!f && (f.deleted || (typeof f.record?.envio === 'number' && f.record.envio >= e.orden)); }, cuantos = {};
    const sueltos = [...nube.envios.values()].reverse().filter(e => e.clase === 'pendiente' && nube.tablets.get(e.usuario)?.activa && !recogido(e) && (cuantos[e.usuario] = (cuantos[e.usuario] || 0) + 1) <= 400).reverse();
    return ok({
      hora,
      pendientes: filas.filter(f => !f.deleted && f.record && typeof f.record === 'object' && !(hecho(f) && f.actualizado_en < dias(30))).slice(0, 1000)
        .map(f => ({ nube: f.id, tipo: f.collection === 'kanban' ? 'tarea' : 'recordatorio', actualizado: f.clientUpdatedAt, envio: f.record.envio ?? null, registro: Object.fromEntries(Object.entries(f.record).filter(([k]) => SE_VEN.includes(k))) })),
      borrados: filas.filter(f => f.deleted && f.actualizado_en > dias(90)).slice(0, 2000).map(f => f.id),
      envios: sueltos.map(({ orden, recibido_en, registro }) => ({ orden, recibido_en, registro })),
    });
  }
  function atender({ metodo, ruta, busca, cab, cuerpo }) {
    if (metodo === 'OPTIONS') return { estado: 204, cabeceras: CORS, cuerpo: '' };
    const fuera = Object.keys(cab).find(k => k.startsWith('x-') || (/^(prefer|range)$/.test(k) && !PERMITIDAS.includes(k))); if (fuera) throw new Error('CORS no deja pasar ' + fuera);
    if (!cab.apikey) return ok({ message: 'No API key found in request' }, 401);
    if (cab.apikey !== clave) return ok({ message: 'Invalid API key' }, 401);
    const rpc = /^\/rest\/v1\/rpc\/(\w+)$/.exec(ruta)?.[1], a = nube.accesos.get((cab.authorization || '').replace(/^Bearer /, ''));
    let d = {}; try { d = cuerpo ? JSON.parse(cuerpo) : {}; } catch { return ok({ code: 'PGRST102', message: 'Empty or invalid json' }, 400); }
    if (ruta === '/auth/v1/token' && metodo === 'POST') return token(busca.get('grant_type') === 'password' ? 'password' : 'refresh_token', d);
    if (rpc) {
      if (!a) return ok({ code: 'PGRST301', message: 'No suitable key or wrong key type' }, 401);
      if (a.vence <= nube.ahora()) return ok({ code: 'PGRST303', message: 'JWT expired' }, 401);
      const f = { chiaplast_tablet_senal: [senal, 'p_equipo,p_pendientes,p_version'], chiaplast_tablet_enviar: [enviar, 'p_envios,p_equipo,p_version'], ...(nube.sinPendientes ? {} : { chiaplast_tablet_pendientes: [pendientes, 'p_areas,p_suena'] }) }[rpc];
      if (f?.[0] === pendientes) d = { p_suena: null, ...d }; // tiene valor de fábrica: se puede omitir
      if (!f || nube.sinBuzon || Object.keys(d).sort().join() !== f[1]) return ok({ code: 'PGRST202', message: `Could not find the function public.${rpc} in the schema cache` }, 404);
      if (nube.apagados && f[0] === pendientes) return ok({ code: '42501', message: 'permission denied for function ' + rpc }, 403);
      /* jsonb no acepta el carácter nulo ni medio emoji. */
      if (/\\u0000/.test(cuerpo)) return ok({ code: '22P05', message: 'unsupported Unicode escape sequence', details: '\\u0000 cannot be converted to text.' }, 400);
      if (/\\ud[89a-f][0-9a-f]{2}/.test(JSON.stringify(d))) return ok({ code: '22P02', message: 'invalid input syntax for type json', details: 'Unicode low surrogate must follow a high surrogate.' }, 400);
      return f[0](a.usuario, d);
    }
    const v = /^\/storage\/v1\/object\/(authenticated|sign)\/chiaplast-versiones\/([\w.-]+)$/.exec(ruta);
    if (v) {
      if (!a || a.vence <= nube.ahora()) return ok({ statusCode: '403', error: 'Unauthorized', message: '"exp" claim timestamp check failed' }, 400);
      if (!(v[2] in nube.archivos)) return ok({ statusCode: '404', error: 'not_found', message: 'Object not found' }, 400);
      return v[1] === 'sign' ? ok({ signedURL: '/object/sign/chiaplast-versiones/' + v[2] + '?token=firmado' }) : { estado: 200, cabeceras: CORS, cuerpo: nube.archivos[v[2]] };
    }
    return ok({ message: 'no Route matched with those values' }, 404);
  }
  nube.manejar = async ({ metodo = 'GET', url, cabeceras = {}, cuerpo = '' }) => {
    const u = new URL(url, 'http://localhost'), cab = Object.fromEntries(Object.entries(cabeceras).map(([k, v]) => [k.toLowerCase(), v]));
    if (nube.cortada) throw new Error('sin red');
    if (metodo !== 'OPTIONS') nube.peticiones.push({ metodo, ruta: u.pathname + u.search, cuerpo });
    if (nube.lentitud) await pausa(nube.lentitud);
    const i = nube.fallos.findIndex(f => (!f.en || f.en.test(u.pathname + u.search)) && metodo !== 'OPTIONS');
    if (i >= 0) { const [f] = nube.fallos.splice(i, 1); return f.texto ? { estado: f.estado, cabeceras: CORS, cuerpo: f.texto } : ok(f.cuerpo || { message: 'falla simulada' }, f.estado); }
    const r = atender({ metodo, ruta: u.pathname, busca: u.searchParams, cab, cuerpo });
    if (nube.perder && metodo !== 'OPTIONS') { nube.perder--; throw new Error('se cortó antes de contestar'); }
    return r;
  };
  return nube;
}

/* La misma nube por HTTP, solo en este equipo. Si manejar lanza, se corta la conexión sin contestar. */
export async function servir(nube, puerto = 0) {
  const s = createServer(async (q, r) => {
    let cuerpo = ''; for await (const t of q.setEncoding('utf8')) cuerpo += t;
    try { const x = await nube.manejar({ metodo: q.method, url: q.url, cabeceras: soloNuestras(q.headers), cuerpo }); r.writeHead(x.estado, x.cabeceras).end(x.cuerpo); } catch { q.socket.destroy(); }
  });
  await new Promise((bien, mal) => s.once('error', mal).listen(puerto, '127.0.0.1', bien)); return s;
}
const soloNuestras = h => Object.fromEntries(Object.entries(h).filter(([k]) => PERMITIDAS.includes(k)));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const nube = crearNube(); nube.cuenta('tablet@ejemplo.mx', 'prueba', 'Tablet de prueba');
  const s = await servir(nube, Number(process.argv[2]) || 54321);
  console.log(`Nube simulada en http://localhost:${s.address().port}\nclave ${CLAVE}\ncorreo tablet@ejemplo.mx, contraseña prueba`);
}
