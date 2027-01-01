import { load, save, isEmpty } from './store.js';
import { decodeSetup } from './backup.js';
import { todayYMD } from './dates.js';
import * as home from './ui/home.js';
import * as record from './ui/record.js';
import * as goal from './ui/goal.js';
import * as retro from './ui/retro.js';
import * as settings from './ui/settings.js';

let data = load();

// 설정 링크(#setup=...)로 열었고 아직 비어 있으면 그 설정으로 시작한다.
if (location.hash.startsWith('#setup=')) {
  const setup = decodeSetup(location.hash.slice(7));
  if (setup && isEmpty(data)) { data = setup; save(data); }
  history.replaceState(null, '', location.pathname + location.search);
}
const query = new URLSearchParams(location.search);
// 확인용: 주소에 ?today=YYYY-MM-DD 를 붙이면 그 날짜로 본다.
const today = () => (/^\d{4}-\d{2}-\d{2}$/.test(query.get('today') || '') ? query.get('today') : todayYMD());

function route() {
  const parts = (location.hash.replace(/^#\/?/, '') || '').split('/').filter(Boolean);
  const [a, b, c] = parts;
  if (!a) return { tab: 'home', view: home.render, params: {} };
  if (a === 'record') return { tab: 'record', view: record.render, params: { date: b } };
  if (a === 'add') return { tab: 'record', view: record.render, params: { open: b } };
  if (a === 'goal') return { tab: 'home', view: goal.render, params: { slotId: b } };
  if (a === 'retro' && b && c === 'edit') return { tab: 'retro', view: retro.renderEdit, params: { ym: b } };
  if (a === 'retro') return { tab: 'retro', view: retro.render, params: { ym: b } };
  if (a === 'settings') return { tab: 'settings', view: settings.render, params: {} };
  return { tab: 'home', view: home.render, params: {} };
}

const ctx = {
  get data() { return data; },
  get today() { return today(); },
  params: {},
  // 저장하고 화면을 다시 그린다.
  setData(next) { data = next; save(data); render(); },
  // 저장만 한다(입력 중인 칸의 포커스를 지키기 위해).
  saveQuiet(next) { data = next; save(data); },
  go(hash) { if (location.hash === hash) render(); else location.hash = hash; },
  refresh() { render(); },
};

let renderedDay = '';

function render() {
  renderedDay = today();
  const r = route();
  ctx.params = r.params;
  document.getElementById('view').replaceChildren(r.view(ctx));
  for (const a of document.querySelectorAll('nav a')) {
    if (a.dataset.tab === r.tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

// 화면을 켜 둔 채 날짜가 바뀌었으면 다시 그린다.
const onResume = () => { if (!document.hidden && today() !== renderedDay) render(); };
document.addEventListener('visibilitychange', onResume);
addEventListener('pageshow', onResume);
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
render();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
// 브라우저가 저장 공간을 임의로 비우지 않도록 요청한다.
navigator.storage?.persist?.().catch(() => {});
