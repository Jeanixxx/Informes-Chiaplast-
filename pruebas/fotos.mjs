// Fotos de las pantallas con datos inventados, para revisar el aspecto. Uso: node pruebas/fotos.mjs <carpeta www> <prefijo>
// La foto sale en el registro como texto (base64). Necesita Playwright.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
const [, , www, prefijo] = process.argv, TIPO = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const s = createServer(async (q, r) => { try { const n = q.url.split('?')[0], x = await readFile(join(www, n)); r.writeHead(200, { 'content-type': TIPO[extname(n)] || 'application/octet-stream' }); r.end(x); } catch { r.writeHead(404).end(); } }).listen(0);
await new Promise(r => s.once('listening', r));
const b = await chromium.launch({ args: ['--no-sandbox'] });
for (const [tam, width, height, colorScheme] of [['tel', 412, 892, 'light'], ['tab', 1280, 800, 'light'], ['oscuro', 412, 892, 'dark']]) {
  const c = await b.newContext({ viewport: { width, height }, colorScheme, timezoneId: 'America/Mexico_City', locale: 'es-MX' }), p = await c.newPage();
  p.on('dialog', d => d.accept()); p.on('pageerror', e => console.log('error de la página: ' + e.message));
  await p.goto(`http://localhost:${s.address().port}/index.html`); await p.waitForTimeout(2200);
  const foto = async n => { await p.waitForTimeout(700); const x = await p.screenshot({ type: 'jpeg', quality: 62 }); console.log(`FOTO ${prefijo}-${tam}-${n} ${x.toString('base64')}`); };
  const ya = f => p.evaluate(t => (0, eval)(t), f).catch(e => console.log('no se pudo: ' + f + ' ' + e.message));
  await foto('entrada'); await ya('signIn()'); await p.waitForTimeout(300);
  await foto('inicio');
  await ya("startWorkflow('preventive')"); await foto('areas');
  await ya("choosePreventiveMachine('BM-1','DIM')"); await p.waitForTimeout(400); await foto('formato');
  await ya("(()=>{const b=document.querySelectorAll('#ext .seg button');[0,4,6,9,12].forEach(i=>b[i]&&b[i].click());document.querySelector('#ext').scrollIntoView()})()"); await foto('puntos');
  await ya('openPreventiveBoard()'); await foto('tablero');
  await ya('openWeeklyCalendar()'); await foto('semana');
  await ya("root('tools')"); await foto('ajustes');
  if (await p.evaluate(() => !!globalThis.dibujarPlano)) { await ya('openPlano()'); await foto('plano'); await ya("[...document.querySelectorAll('.plano-areas button')].find(b=>/^CAM/.test(b.textContent)).click()"); await foto('plano-area'); }
  await c.close();
}
process.exit(0);
