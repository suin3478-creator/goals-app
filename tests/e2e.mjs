// 실제 브라우저로 화면을 확인하는 스크립트. 실행: node tests/e2e.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { fixture } from './fixture.js';
import { emptyData } from '../js/defaults.js';
import { encodeSetup } from '../js/backup.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS || '';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

// 저장소 루트를 / 와 /sub/ 두 경로로 제공한다(하위 경로 동작 확인용).
let slowMs = 0;
const server = http.createServer(async (req, res) => {
  if (slowMs) await new Promise(r => setTimeout(r, slowMs));
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.startsWith('/sub/')) p = p.slice(4);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || p.includes('/.') || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

const open = async (rel = '') => { await page.goto('about:blank'); await page.goto(base + rel); await page.waitForSelector('[data-view]'); };
const seed = async data => { await page.goto(base + 'package.json'); await page.evaluate(d => localStorage.setItem('goals-app-data', JSON.stringify(d)), data); };
const readData = () => page.evaluate(() => JSON.parse(localStorage.getItem('goals-app-data')));
const until = async (fn, what) => {
  const end = Date.now() + 4000;
  let last;
  for (;;) {
    try { last = await fn(); if (last === true) return; } catch (e) { last = e.message; }
    if (Date.now() > end) throw new Error(`${what} (마지막 값: ${JSON.stringify(last)})`);
    await new Promise(r => setTimeout(r, 50));
  }
};
const count = (sel, n) => until(async () => (await page.locator(sel).count()) === n || (await page.locator(sel).count()), `${sel} 개수 ${n}`);
const has = (sel, text) => until(async () => ((await page.locator(sel).first().innerText()).replace(/\s+/g, ' ').includes(text)) || (await page.locator(sel).first().innerText()), `${sel} 에 "${text}"`);
const hasNot = async (sel, text) => assert.equal((await page.locator(sel).first().innerText()).includes(text), false, `${sel} 에 "${text}" 없어야 함`);
const shot = async name => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); };

const sections = [];
const section = (name, fn) => sections.push([name, fn]);

section('홈', async () => {
  await seed(emptyData()); await open('?today=2027-01-07');
  await count('[data-view=home] button:has-text("가져오기")', 1);
  await count('[data-section=focus] [data-slot]', 2);
  await count('[data-section=rest] [data-slot]', 7);
  await shot('home-empty');
  // 비어 있는 값은 홈에서 먼저 묻는다
  await page.fill('[data-ask=weight] input[name=start]', '80'); await page.fill('[data-ask=weight] input[name=target]', '75');
  await page.click('[data-ask=weight] button');
  await until(async () => { const d = await readData(); return d.slots.weight.start === 80 && d.slots.weight.target === 75 && d.days['2027-01-07']?.weight === 80; }, '시작 체중 저장');
  await count('[data-ask=weight]', 0);
  await page.fill('[data-ask=saving] input', '50'); await page.click('[data-ask=saving] button');
  await until(async () => (await readData()).slots.money.savingTarget === 50, '목표 저축액 저장');
  await count('[data-ask=saving]', 0);
  // 설정 링크: 비어 있을 때만 적용된다
  await page.goto(base + 'package.json'); await page.evaluate(() => localStorage.clear());
  await page.goto('about:blank'); await page.goto(base + '?today=2027-01-07#setup=' + encodeSetup(fixture())); await page.waitForSelector('[data-view=home]');
  await has('header', 'EX D-164');
  assert.equal(await page.evaluate(() => location.hash), '');
  const other = fixture(); other.slots.exam.short = 'ZZ';
  await page.goto('about:blank'); await page.goto(base + '?today=2027-01-07#setup=' + encodeSetup(other)); await page.waitForSelector('[data-view=home]');
  await has('header', 'EX D-164');
  await seed(fixture()); await open('?today=2027-01-07');
  await has('header', 'EX D-164');
  await has('header', '1월 집중 · 시험 공부, 체중');
  await has('[data-section=focus] [data-slot=exam]', '이번 주 0 / 18시간');
  await has('[data-section=focus] [data-slot=exam] .reason', '어제까지 6시간 부족');
  await has('[data-section=rest] [data-slot=books]', '이번 달 4권 중 0권');
  await has('[data-section=next]', '1월 30일');
  await has('[data-section=next]', '월말 회고');
  // 홈에서 바로 기록: 시간은 버튼 한 번
  await has('[data-ask=hours-exam]', '오늘 시험 공부 몇 시간 했나요?');
  await page.click('[data-ask=hours-exam] button:text-is("2")');
  await until(async () => (await readData()).days['2027-01-07']?.examHours === 2, '시간 저장');
  await has('[data-section=focus] [data-slot=exam]', '이번 주 2 / 18시간');
  assert.equal(await page.getAttribute('[data-ask=hours-exam] button:text-is("2")', 'aria-pressed'), 'true');
  await page.fill('[data-ask=hours-exam] input[name=hours]', '2.5'); await page.locator('[data-ask=hours-exam] input[name=hours]').blur();
  await until(async () => (await readData()).days['2027-01-07']?.examHours === 2.5, '직접 입력 저장');
  await page.fill('[data-ask=hours-exam] input[name=hours]', '30'); await page.locator('[data-ask=hours-exam] input[name=hours]').blur();
  assert.equal(await page.getAttribute('[data-ask=hours-exam] input[name=hours]', 'aria-invalid'), 'true');
  assert.equal((await readData()).days['2027-01-07'].examHours, 2.5);
  await page.click('[data-ask=hours-exam] button:text-is("2")'); await page.click('[data-ask=hours-exam] button:text-is("2")');
  await until(async () => (await readData()).days['2027-01-07'] === undefined, '다시 누르면 취소');
  // 체중
  await has('[data-ask=weight-today]', '오늘 체중은?');
  await page.fill('[data-ask=weight-today] input', 'abc'); await page.click('[data-ask=weight-today] button');
  assert.equal(await page.getAttribute('[data-ask=weight-today] input', 'aria-invalid'), 'true');
  await page.fill('[data-ask=weight-today] input', '89,5'); await page.click('[data-ask=weight-today] button');
  await until(async () => (await readData()).days['2027-01-07']?.weight === 89.5, '체중 저장');
  await has('[data-section=focus] [data-slot=weight]', '89.5kg · 목표까지 5.5kg');
  // 나머지 목표의 추가 버튼은 그 묶음을 연 기록 화면으로 간다
  await page.click('[data-section=rest] [data-add=books]');
  await count('[data-view=record]', 1);
  assert.equal(await page.locator('details').first().getAttribute('data-group'), 'books');
  assert.equal(await page.locator('details[data-group=books]').getAttribute('open'), '');
  await open('?today=2027-01-07');
  await has('[data-section=focus] [data-slot=exam] .chip', '주의');
  await has('[data-section=focus] [data-slot=exam]', '기초');
  await count('[data-view=home] button:has-text("가져오기")', 0);
  await shot('home-light');
  for (const [label, view] of [['기록', 'record'], ['회고', 'retro'], ['설정', 'settings'], ['홈', 'home']]) {
    await page.click(`nav a:has-text("${label}")`);
    await count(`[data-view=${view}]`, 1);
    assert.equal(await page.locator('nav a[aria-current=page]').innerText(), label);
  }
  await page.click('[data-section=rest] [data-slot=books]');
  await count('[data-view=goal]', 1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '가로 스크롤 없음');
  await page.emulateMedia({ colorScheme: 'dark' }); await open('?today=2027-01-07'); await shot('home-dark');
  await page.emulateMedia({ colorScheme: 'light' });
});

section('기록', async () => {
  const SAVE = '.savebar button';
  await seed(fixture()); await open('?today=2027-01-07#/record');
  await count('details[open]', 2);
  assert.match(await page.locator('details').first().getAttribute('data-group'), /exam|weight/);
  await page.click('[data-group=exam] button:text-is("1.5")');
  await page.fill('[data-group=weight] input', '79,4');
  await shot('record');
  await page.click(SAVE);
  await count('[data-view=home]', 1);
  let d = await readData(); assert.deepEqual(d.days['2027-01-07'], { examHours: 1.5, weight: 79.4 });
  assert.equal(await page.inputValue('[data-ask=weight-today] input'), '79.4');
  assert.equal(await page.getAttribute('[data-ask=hours-exam] button:text-is("1.5")', 'aria-pressed'), 'true');
  // 다시 열면 값이 채워져 있고, 지우고 저장하면 없어진다
  await open('?today=2027-01-07#/record');
  assert.equal(await page.inputValue('[data-group=weight] input'), '79.4');
  assert.equal(await page.getAttribute('[data-group=exam] button:text-is("1.5")', 'aria-pressed'), 'true');
  await page.fill('[data-group=weight] input', ''); await page.click(SAVE);
  await count('[data-view=home]', 1);
  d = await readData(); assert.deepEqual(d.days['2027-01-07'], { examHours: 1.5 });
  // 이상한 숫자는 저장하지 않는다
  await open('?today=2027-01-07#/record');
  // 접힌 묶음: 책과 돈
  await open('?today=2027-01-07#/record');
  await page.click('[data-group=books] summary'); await page.fill('[data-group=books] input[name=title]', '책A');
  await page.click('[data-group=money] summary'); await page.fill('[data-group=money] input[name=saving]', '50');
  await page.click(SAVE);
  await count('[data-view=home]', 1);
  d = await readData(); assert.equal(d.books[0].title, '책A'); assert.equal(d.books[0].finished, '2027-01-07');
  assert.deepEqual(d.money['2027-01'], { spend: null, saving: 50, noDebt: false });
  assert.deepEqual(d.days['2027-01-07'], { examHours: 1.5 });
  // 지난 날짜 기록
  await open('?today=2027-01-07#/record/2027-01-05');
  await page.click('[data-group=exam] button:text-is("2")'); await page.click(SAVE);
  await count('[data-view=home]', 1);
  d = await readData(); assert.deepEqual(d.days['2027-01-05'], { examHours: 2 });
  // 하반기에는 cert와 money가 열리고 exam 묶음은 없다
  await open('?today=2027-07-06#/record');
  await count('[data-group=weight]', 1);
  assert.deepEqual(await page.locator('details[open]').evaluateAll(els => els.map(e => e.dataset.group).sort()), ['cert', 'money', 'weight']);
  await count('[data-group=exam]', 0);
});

section('목표 상세와 설정', async () => {
  // 상태 수동 변경
  const d0 = fixture();
  d0.days['2027-01-05'] = { examHours: 2, weight: 79.5 };
  d0.books.push({ id: 'b1', title: '책A', finished: '2027-01-06', note: '' });
  await seed(d0); await open('?today=2027-01-07#/goal/books');
  await has('[data-view=goal]', '책A');
  await shot('goal');
  await page.click('[data-status=paused]'); await open('?today=2027-01-07');
  await has('[data-slot=books] .chip', '중단');
  // 기록 삭제는 확인을 거친다
  await open('?today=2027-01-07#/goal/books');
  await page.click('[data-item=b1] button:has-text("삭제")');
  assert.equal((await readData()).books.length, 1);
  await page.click('[data-item=b1] button:has-text("취소")');
  await page.click('[data-item=b1] button:has-text("삭제")');
  await page.click('[data-item=b1] [data-confirm]');
  await count('[data-item=b1]', 0);
  assert.equal((await readData()).books.length, 0);
  // 날짜 기록은 기록 화면으로 간다
  await open('?today=2027-01-07#/goal/exam');
  await page.click('[data-day="2027-01-05"]');
  await count('[data-view=record]', 1);
  assert.equal(await page.inputValue('input[name=date]'), '2027-01-05');
  // 설정 값 저장
  await open('?today=2027-01-07#/settings');
  await shot('settings');
  await page.fill('[data-slot=weight] input[name=target]', '68'); await page.locator('[data-slot=weight] input[name=target]').blur();
  await until(async () => (await readData()).slots.weight.target === 68, '목표 체중 저장');
  await page.fill('[data-slot=exam] input[name=name]', '시험X'); await page.locator('[data-slot=exam] input[name=name]').blur();
  await until(async () => (await readData()).slots.exam.name === '시험X', '이름 저장');
  // 백업 내려받기 → 가져오기 왕복
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:text-is("백업")')]);
  assert.match(dl.suggestedFilename(), /^goals-backup-20270107\.json$/);
  const file = await dl.path();
  await until(async () => (await readData()).lastBackup === '2027-01-07', '마지막 백업일');
  await seed(emptyData()); await open('?today=2027-01-07#/settings');
  await page.setInputFiles('input[type=file]', file);
  await has('[data-view=settings]', '기록 1일');
  assert.equal((await readData()).slots.weight.target, null);
  await page.click('button:text-is("바꾸기")');
  await until(async () => (await readData()).slots.weight.target === 68, '가져오기 적용');
  // 엉뚱한 파일은 거부, 데이터 그대로
  await page.setInputFiles('input[type=file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await has('[data-view=settings]', '읽을 수 없는 파일');
  assert.equal((await readData()).slots.weight.target, 68);
  // 캘린더 파일
  const [ics] = await Promise.all([page.waitForEvent('download'), page.click('button:text-is("캘린더 파일")')]);
  assert.equal(ics.suggestedFilename(), 'goals-calendar.ics');
  assert.ok(fs.readFileSync(await ics.path(), 'utf8').includes('SUMMARY:시험X'));
  // 집중 목표 변경
  await page.click('[data-focus="2027-01"] [data-pick=books]');
  await until(async () => { const f = (await readData()).focus['2027-01']; return !!f && f.length === 2 && f.includes('books'); }, '집중 목표 저장');
});

section('월말 회고', async () => {
  const d0 = fixture(); d0.days['2027-01-04'] = { examHours: 2, weight: 79.5 };
  await seed(d0); await open('?today=2027-01-30');
  await page.click('button:has-text("1월 회고 쓰기")');
  await has('[data-view=retro-edit]', '1 / 3');
  await has('[data-view=retro-edit] [data-slot=exam]', '2 / 82시간');
  await count('[data-view=retro-edit] [data-slot]', 9);
  await shot('retro-1');
  await page.click('button:text-is("다음")'); await page.fill('textarea[name=keep]', '아침 공부');
  // 중간에 나갔다 와도 이어진다
  await open('?today=2027-01-30#/retro/2027-01/edit');
  await has('[data-view=retro-edit]', '2 / 3');
  assert.equal(await page.inputValue('textarea[name=keep]'), '아침 공부');
  await page.click('button:text-is("다음")');
  await has('[data-view=retro-edit]', '3 / 3');
  // 집중 목표는 항상 2개여야 완료할 수 있다
  assert.equal(await page.locator('[data-pick][aria-pressed=true]').count(), 2);
  await page.click('[data-pick=books]');
  assert.equal(await page.locator('[data-pick][aria-pressed=true]').count(), 2);
  await page.click('[data-pick=books]');
  assert.equal(await page.locator('button:text-is("완료")').isDisabled(), true);
  await page.click('[data-pick=books]');
  await page.fill('input[name=drop]', '야식'); await page.fill('[data-first=exam]', '교재 사기');
  await shot('retro-3');
  await page.click('button:text-is("완료")');
  await count('[data-view=retro]', 1);
  await has('[data-view=retro]', '아침 공부');
  await shot('retro-read');
  let d = await readData();
  assert.equal(d.retros['2027-01'].done, true); assert.equal(d.retros['2027-01'].frozen, false);
  assert.equal(d.focus['2027-02'].length, 2); assert.ok(d.focus['2027-02'].includes('books'));
  // 다음 달 첫 주 홈에 행동과 줄일 것이 나온다
  await open('?today=2027-02-02');
  await has('[data-section=today]', '교재 사기');
  await has('[data-section=focus]', '야식');
  await hasNot('[data-section=today]', '회고 쓰기');
  await count('[data-section=focus] [data-slot=books]', 1);
  await page.click('[data-section=today] button:has-text("교재 사기")');
  await until(async () => (await readData()).retros['2027-01'].firstWeek.exam.done === true, '첫 주 행동 완료');
  // 달이 끝난 뒤 열면 숫자가 고정된다
  await open('?today=2027-02-02#/retro/2027-01');
  await until(async () => (await readData()).retros['2027-01'].frozen === true, '숫자 고정');
  // 목록
  await open('?today=2027-02-02#/retro');
  await count('[data-view=retro] a', 2);
});

section('설치와 오프라인', async () => {
  await seed(fixture()); await open('?today=2027-01-07');
  for (const p of ['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'sw.js'])
    assert.equal((await page.request.get(base + p)).status(), 200, p);
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.start_url, './'); assert.equal(manifest.display, 'standalone');
  assert.equal(await page.locator('link[rel=manifest]').count(), 1);
  assert.equal(await page.locator('link[rel=apple-touch-icon]').count(), 1);
  // sw.js의 ASSETS가 실제 파일 목록과 같다
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const listed = [...sw.match(/ASSETS = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]).sort();
  const walk = dir => fs.readdirSync(path.join(ROOT, dir)).flatMap(f => (fs.statSync(path.join(ROOT, dir, f)).isDirectory() ? walk(`${dir}/${f}`) : [`./${dir}/${f}`]));
  const actual = ['./', './index.html', './styles.css', './manifest.webmanifest', ...walk('js'), ...walk('icons')].sort();
  assert.deepEqual(listed, actual);
  // 하위 경로에서도 홈이 뜬다
  await open('sub/?today=2027-01-07');
  await has('header', 'EX D-164');
  // 오프라인: 한 번 연 뒤에는 네트워크 없이도 열린다
  await open('?today=2027-01-07');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await until(() => page.evaluate(async () => (await caches.keys()).length > 0 && !!navigator.serviceWorker.controller), '서비스 워커 준비');
  await context.setOffline(true);
  try {
    await page.reload(); await page.waitForSelector('[data-view=home]');
    await has('header', 'EX D-164');
    await page.click('nav a:has-text("기록")'); await count('[data-view=record]', 1);
  } finally { await context.setOffline(false); }
});

section('검토 후 고친 것', async () => {
  const SAVE = '.savebar button';
  const d0 = fixture(); d0.days['2027-01-07'] = { examHours: 1, weight: 78.5 };
  d0.money['2027-01'] = { spend: 100, saving: 60, noDebt: true };
  // 잘못 친 숫자는 저장하지 않고 화면에 남는다. 기존 값은 그대로.
  await seed(d0); await open('?today=2027-01-07#/record');
  await page.fill('[data-group=weight] input', '78..5');
  await page.fill('[data-group=exam] input[name=hours]', '1시간');
  await page.click(SAVE);
  await count('[data-view=record]', 1);
  assert.equal(await page.getAttribute('[data-group=weight] input', 'aria-invalid'), 'true');
  assert.equal(await page.getAttribute('[data-group=exam] input[name=hours]', 'aria-invalid'), 'true');
  assert.deepEqual((await readData()).days['2027-01-07'], { examHours: 1, weight: 78.5 });
  await page.fill('[data-group=weight] input', '785'); await page.fill('[data-group=exam] input[name=hours]', '');
  await page.click(SAVE);
  await count('[data-view=record]', 1);
  assert.equal((await readData()).days['2027-01-07'].weight, 78.5);
  // 돈: 체크만 해도 저장되고, 비우면 지워진다
  await open('?today=2027-01-07#/record');
  await page.click('[data-group=money] summary');
  assert.equal(await page.inputValue('[data-group=money] input[name=saving]'), '60');
  await page.fill('[data-group=money] input[name=spend]', ''); await page.fill('[data-group=money] input[name=saving]', '');
  await page.click(SAVE); await count('[data-view=home]', 1);
  assert.deepEqual((await readData()).money['2027-01'], { spend: null, saving: null, noDebt: true });
  await open('?today=2027-01-07#/record');
  await page.click('[data-group=money] summary'); await page.uncheck('[data-group=money] input[name=noDebt]');
  await page.click(SAVE); await count('[data-view=home]', 1);
  assert.equal((await readData()).money['2027-01'], undefined);
  // 날짜를 바꿔도 방금 친 값은 남는다
  await open('?today=2027-01-07#/record');
  await page.fill('[data-group=weight] input', '77.7');
  await page.fill('input[name=date]', '2027-01-06');
  await until(async () => (await page.inputValue('input[name=date]')) === '2027-01-06' && (await page.inputValue('[data-group=weight] input')) === '77.7', '날짜 변경 후 입력 유지');
  await page.click(SAVE); await count('[data-view=home]', 1);
  let d = await readData(); assert.equal(d.days['2027-01-06'].weight, 77.7); assert.equal(d.days['2027-01-07'].weight, 78.5);
  // 저장을 빠르게 두 번 눌러도 한 번만 들어간다
  await open('?today=2027-01-07#/record');
  await page.click('[data-group=books] summary'); await page.fill('[data-group=books] input[name=title]', '책B');
  await page.dblclick(SAVE); await count('[data-view=home]', 1);
  assert.equal((await readData()).books.length, 1);
  // 모양이 이상한 데이터로도 홈과 설정이 열린다
  await page.goto(base + 'package.json');
  await page.evaluate(() => localStorage.setItem('goals-app-data', JSON.stringify({ version: 1, slots: { cert: { options: null } }, days: { '2027-01-07': null }, career: [{ title: 'x' }], income: [{ amount: 3 }], focus: { '2027-01': ['zzz', 'exam'] } })));
  await open('?today=2027-01-07'); await count('[data-section=rest] [data-slot]', 7);
  await open('?today=2027-01-07#/settings'); await count('[data-view=settings] [data-slot=cert]', 1);
  // 고쳐서 연 경우 원본을 내보낼 수 있다
  const [old] = await Promise.all([page.waitForEvent('download'), page.click('button:text-is("이전 기록 내보내기")')]);
  assert.ok(fs.readFileSync(await old.path(), 'utf8').includes('"zzz"'));
  // 누르는 영역은 44px 이상 (폭 360)
  await page.setViewportSize({ width: 360, height: 780 });
  const d1 = fixture(); d1.career.push({ id: 'c1', title: '항목', kind: 'course', done: false, updated: '2027-01-05' });
  d1.retros['2027-01'] = { done: true, step: 3, keep: '', stuck: '', learned: '', nextFocus: ['exam', 'weight'], drop: '', firstWeek: {}, numbers: null, frozen: false };
  await seed(d1);
  for (const route of ['', '#/record', '#/goal/career', '#/retro/2027-01', '#/settings']) {
    await open('?today=2027-02-03' + route);
    const small = await page.evaluate(() => [...document.querySelectorAll('button, a, summary, select, input:not([type=checkbox]):not([hidden]), .checkline')]
      .filter(el => el.offsetParent !== null)
      .map(el => { const r = el.getBoundingClientRect(); return { t: (el.innerText || el.name || el.tagName).slice(0, 12), w: Math.round(r.width), h: Math.round(r.height) }; })
      .filter(x => x.h < 44 || x.w < 44));
    assert.deepEqual(small, [], `작은 영역 (${route || '홈'})`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `가로 스크롤 (${route || '홈'})`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  // 다음 날 다시 열면 날짜가 오늘로 바뀐다
  await seed(fixture());
  await page.clock.install({ time: new Date(2027, 0, 7, 23, 50) });
  await open('#/record');
  assert.equal(await page.inputValue('input[name=date]'), '2027-01-07');
  await page.clock.setFixedTime(new Date(2027, 0, 8, 7, 0));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await until(async () => (await page.inputValue('input[name=date]')) === '2027-01-08', '날짜 갱신');
  await page.clock.resume?.();
});

section('느린 네트워크', async () => {
  await seed(fixture()); await open('?today=2027-01-07');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await until(() => page.evaluate(async () => (await caches.keys()).some(k => k.startsWith('goals-')) && !!navigator.serviceWorker.controller), '서비스 워커 준비');
  await page.evaluate(() => caches.open('other-site').then(c => c.put('./x', new Response('x'))));
  slowMs = 8000;
  try {
    const t = Date.now();
    await page.reload({ waitUntil: 'commit' }); await page.waitForSelector('[data-view=home]', { timeout: 6000 });
    assert.ok(Date.now() - t < 6000);
  } finally { slowMs = 0; }
  assert.equal(await page.evaluate(() => caches.has('other-site')), true, '다른 캐시는 건드리지 않는다');
});

let failed = 0;
for (const [name, fn] of sections) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) continue;
  try { await fn(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.split('\n')[0]}`); }
}
if (errors.length) { failed++; console.log('콘솔 오류:\n' + errors.join('\n')); }
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
