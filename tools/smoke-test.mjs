// Смоук-тест: открывает index.html через file:// в headless Chrome, проходит все материалы,
// кликает по ключевым кнопкам, ловит ошибки JS и делает скриншоты (десктоп и мобильный).
// Запуск: node tools/smoke-test.mjs [путь_к_chrome]   (Node 22+, без npm-зависимостей)
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.argv[2] || 'google-chrome';
const OUT = process.env.SHOTS || '/tmp/ia-shots';
mkdirSync(OUT, { recursive: true });
const port = 9333;
import { rmSync } from 'node:fs';
rmSync('/tmp/ia-chrome', { recursive: true, force: true });
const chrome = spawn(CHROME, ['--no-first-run','--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${port}`, '--user-data-dir=/tmp/ia-chrome', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let ws, id = 0; const pending = new Map(); const errors = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json`); const t = (await r.json()).find(x => x.type === 'page'); if (t) return t.webSocketDebuggerUrl; } catch {}
    await sleep(200);
  }
  throw new Error('Chrome не запустился');
}
function send(method, params = {}) {
  return new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
}
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval error');
  return r.result?.result?.value;
}
async function shot(name, w, h) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
  await sleep(250);
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, 'base64'));
}
const go = async h => { await ev(`location.hash=${JSON.stringify(h)}`); await sleep(120); };
const click = sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; e.click(); return true})()`);

ws = new WebSocket(await connect());
await new Promise(r => ws.onopen = r);
ws.onmessage = m => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map(a => a.value || a.description).join(' '));
  if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error' && !/private\.js/.test(d.params.entry.url || d.params.entry.text)) errors.push(d.params.entry.text + ' ' + (d.params.entry.url || ''));
};
await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
await send('Page.navigate', { url: 'file://' + ROOT + '/index.html' });
await sleep(1500);
await ev(`window.confirm = () => true; localStorage.clear(); true`);

const items = await ev(`ACADEMY.items.map(i => ({id: i.id, type: i.type, n: (i.stages||i.questions||i.cards||[]).length}))`);
console.log('Материалов:', items.length);
const problems = [];
await shot('01-home-desktop', 1280, 1400);
await shot('02-home-mobile', 390, 1600);
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1400, deviceScaleFactor: 1, mobile: false });

for (const it of items) {
  await go(`#/${it.type}/${it.id}`);
  if (it.type === 'case') {
    for (let s = 0; s < it.n; s++) {
      const hasAns = await ev(`!!document.querySelector('#ans')`); if (!hasAns) { problems.push(`${it.id}: нет поля ответа на этапе ${s}: ` + await ev('location.hash + " | " + document.querySelector("#app").innerText.slice(250,900)')); break; }
      await ev(`(()=>{const t=document.querySelector('#ans'); t.value='тестовый ответ'; t.dispatchEvent(new Event('input')); return 1})()`);
      if (await ev(`!!document.querySelector('[data-tcheck]')`)) {
        await click('[data-to]'); await click('[data-tf]'); await click('[data-dn]'); await click('[data-tc]');
        await ev(`(()=>{const s=document.querySelector('[data-tm]'); if(s){s.selectedIndex=1; s.dispatchEvent(new Event('change'))} return 1})()`);
        await click('[data-tb]'); await click('[data-ts]');
        if (it.id === 'sa-fiscal' && s === 1) await shot('11-assemble', 1280, 1400);
        if (!await click('[data-tcheck]')) problems.push(`${it.id}: нет кнопки проверки задания на этапе ${s}`);
        await sleep(60);
        if (!await ev(`!!document.querySelector('.tres')`)) problems.push(`${it.id}: задание не проверилось на этапе ${s}`);
        if (it.id === 'sa-fiscal' && s === 1) await shot('12-assemble-checked', 1280, 1600);
      } else if (!await click('#reveal')) problems.push(`${it.id}: нет кнопки reveal на этапе ${s}`);
      await sleep(60);
      const ok = await ev(`!!document.querySelector('.panel.answer')`);
      if (!ok) problems.push(`${it.id}: эталон не открылся на этапе ${s}`);
      await click('[data-r="0"]'); await click('[data-fu]'); await sleep(40);
      if (!await click('#next')) problems.push(`${it.id}: нет кнопки next на этапе ${s}`);
      await sleep(80);
    }
    const score = await ev(`document.querySelector('.score')?.textContent`);
    if (!score) problems.push(`${it.id}: нет итога`);
    if (it.id === 'arch-payments') { await ev(`document.querySelectorAll('details').forEach(d=>d.open=true)`); await shot('03-case-summary', 1280, 1500); }
  }
  if (it.type === 'lesson') {
    for (let k = 0; k < 30; k++) { await click('[data-to]'); await click('[data-tf]'); const c = await click('[data-tcheck]'); if (!c) break; await sleep(40); }
    for (let k = 0; k < 80; k++) { const c = await click('[data-open],[data-lfu]'); if (!c) break; await sleep(30); }
    const done = await ev(`!!document.querySelector('.tag.done')`);
    if (!done) problems.push(`${it.id}: урок не засчитан после открытия всех ответов`);
    if (it.id === 'basics-network') await shot('10-lesson', 1280, 1600);
  }
  if (it.type === 'quiz') {
    for (let q = 0; q < it.n; q++) {
      const multi = await ev(`!!document.querySelector('.small.muted') && /Несколько/.test(document.querySelector('.panel').textContent)`);
      await click('[data-o="0"]'); if (multi) await click('#check');
      await sleep(40); await click('#fu');
      if (q === 1 && it.id === 'sa-quiz-core') await shot('04-quiz', 1280, 1200);
      if (!await click('#nextq')) problems.push(`${it.id}: нет кнопки дальше на вопросе ${q}`);
      await sleep(40);
    }
    if (!await ev(`!!document.querySelector('.score')`)) problems.push(`${it.id}: нет результата`);
  }
  if (it.type === 'deck') {
    for (let c = 0; c < it.n; c++) {
      await click('#flip'); await sleep(30); await click('#fu');
      if (c === 1 && it.id === 'ai-analyst-deck') await shot('05-flashcard-mobile', 390, 1100), await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1400, deviceScaleFactor: 1, mobile: false });
      if (!await click('[data-g="2"]')) problems.push(`${it.id}: нет оценки на карточке ${c}`);
      await sleep(30);
    }
  }
  if (it.type === 'mock') {
    await click('#go'); await sleep(50);
    if (it.id === 'arch-mock-design') await shot('06-mock', 1280, 1000);
    for (let q = 0; q < it.n; q++) {
      for (let k = 0; k < 6 && await click('#more'); k++) await sleep(30);
      if (!await click('#rev')) problems.push(`${it.id}: нет кнопки эталона на ${q}`);
      await sleep(30);
      if (!await click('[data-s="2"]')) problems.push(`${it.id}: нет самооценки на ${q}`);
      await sleep(50);
    }
    if (!await ev(`!!document.querySelector('.score')`)) problems.push(`${it.id}: нет итога мока`);
  }
}
await go('#/case/sa-loyalty/1'); await shot('07-case-stage-mobile', 390, 1800);
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1400, deviceScaleFactor: 1, mobile: false });
await go('#/'); await shot('08-home-after', 1280, 1400);
await go('#/diagrams'); await sleep(800); await shot('09-diagrams', 1280, 1600);
await go('#/search/идемпотентность'); const found = await ev(`document.querySelectorAll('.card').length`);
if (!found) problems.push('поиск ничего не нашёл');
await go('#/sources'); await go('#/progress');
const saved = await ev(`JSON.parse(localStorage.getItem('interview-academy.v1')).cases['sa-loyalty'].done`);
if (!saved) problems.push('прогресс не сохранился в localStorage');
// битые картинки схем
await go('#/diagrams'); await sleep(1000);
const broken = await ev(`[...document.images].filter(i=>!i.complete||!i.naturalWidth).map(i=>i.src)`);
broken.forEach(b => problems.push('битая схема: ' + b));
console.log('Поиск «идемпотентность»:', found, 'результатов');
console.log('Ошибки JS:', errors.length ? errors : 'нет');
console.log('Проблемы:', problems.length ? problems : 'нет');
console.log('Скриншоты:', OUT);
chrome.kill(); try { (await import('node:child_process')).execSync('pkill -f ia-chrome'); } catch {}
process.exit(errors.length || problems.length ? 1 : 0);
