import { h, statusChip, fmtHours, fmtMoney, fmtKg, fmtDate, monthLabel } from './dom.js';
import { slotStatus } from '../status.js';
import { monthSummary } from '../aggregate.js';
import { updateItem, removeItem } from '../store.js';
import { SLOT_IDS } from '../defaults.js';
import { ymOf } from '../dates.js';

const STATUS_CHOICES = [['auto', '자동'], ['ok', '순항'], ['warn', '주의'], ['paused', '중단']];
const DAY_FIELD = { exam: ['examHours', 'examNote', v => `${fmtHours(v)}시간`], cert: ['certHours', 'certNote', v => `${fmtHours(v)}시간`], weight: ['weight', null, v => `${fmtKg(v)}kg`] };
const KIND_LABEL = { cert: '자격증', course: '교육', output: '산출물' };

// 월별 표에 넣을 값 한 칸.
function monthValue(slotId, s, data, ym) {
  if (slotId === 'exam') return `${fmtHours(s.exam.hours)} / ${fmtHours(s.exam.target)}시간`;
  if (slotId === 'cert') return `${fmtHours(s.cert.hours)}시간`;
  if (slotId === 'weight') return s.weight.first == null ? '-' : `${fmtKg(s.weight.first)} → ${fmtKg(s.weight.last)}`;
  if (slotId === 'books') return `${s.books.count}권`;
  if (slotId === 'income') return `${fmtMoney(s.income.month)}원`;
  if (slotId === 'money') return s.money.saving == null ? '-' : `저축 ${fmtMoney(s.money.saving)}만원 · 지출 ${fmtMoney(s.money.spend)}만원`;
  if (slotId === 'retro') return data.retros[ym]?.done ? '작성' : '-';
  return null;
}

// 삭제 버튼: 한 번 누르면 삭제/취소 두 개로 바뀐다.
function deleteControl(onDelete) {
  const box = h('span', { class: 'btn-row' });
  const idle = () => box.replaceChildren(h('button', { class: 'btn mini', type: 'button', onclick: ask }, '삭제'));
  const ask = () => box.replaceChildren(
    h('button', { class: 'btn mini danger', type: 'button', dataset: { confirm: '' }, onclick: onDelete }, '삭제'),
    h('button', { class: 'btn mini', type: 'button', onclick: idle }, '취소'));
  idle();
  return box;
}

export function render(ctx) {
  const { data, today } = ctx;
  const slotId = SLOT_IDS.includes(ctx.params.slotId) ? ctx.params.slotId : 'exam';
  const slot = data.slots[slotId];
  const st = slotStatus(data, slotId, today);
  const current = st.manual ? slot.status : 'auto';
  const setSlot = patch => ctx.setData({ ...ctx.data, slots: { ...ctx.data.slots, [slotId]: { ...slot, ...patch } } });

  const statusSeg = h('div', { class: 'seg' }, STATUS_CHOICES.map(([v, label]) =>
    h('button', { type: 'button', dataset: { status: v }, 'aria-pressed': String(current === v), onclick: () => setSlot({ status: v, pausedUntil: null }) }, label)));

  const toggles = [];
  if (slotId === 'trip') toggles.push(h('label', { class: 'checkline' }, h('input', { type: 'checkbox', checked: slot.done, onchange: e => setSlot({ done: e.target.checked }) }), h('span', null, '완료')));
  if (slotId === 'cert') toggles.push(h('label', { class: 'checkline' }, h('input', { type: 'checkbox', checked: slot.passed, onchange: e => setSlot({ passed: e.target.checked }) }), h('span', null, '합격')));

  // 월별 숫자
  const months = [];
  for (let m = 1; m <= 12; m++) {
    const ym = `${data.year}-${String(m).padStart(2, '0')}`;
    if (ym > ymOf(today)) break;
    const v = monthValue(slotId, monthSummary(data, ym, today), data, ym);
    if (v != null) months.push(h('tr', null, h('td', null, monthLabel(ym)), h('td', null, v)));
  }

  // 기록 목록
  const rows = [];
  if (DAY_FIELD[slotId]) {
    const [key, noteKey, fmt] = DAY_FIELD[slotId];
    for (const d of Object.keys(data.days).filter(d => data.days[d][key] != null).sort().reverse()) {
      rows.push(h('button', { class: 'row', type: 'button', dataset: { day: d }, onclick: () => ctx.go(`#/record/${d}`) },
        h('span', { class: 'grow' }, fmtDate(d), noteKey && data.days[d][noteKey] ? ` · ${data.days[d][noteKey]}` : ''),
        h('span', { class: 'val' }, fmt(data.days[d][key]))));
    }
  }
  const item = (listName, x, main, sub, extra) => h('div', { class: 'stat', dataset: { item: x.id } },
    h('div', { class: 'grow' }, h('div', null, main), sub && h('div', { class: 'n' }, sub)),
    extra, deleteControl(() => ctx.setData(removeItem(ctx.data, listName, x.id))));
  if (slotId === 'books') {
    for (const b of [...data.books].sort((a, b) => (a.finished < b.finished ? 1 : -1))) {
      rows.push(item('books', b, b.title, [fmtDate(b.finished), b.note].filter(Boolean).join(' · ')));
    }
  }
  if (slotId === 'income') {
    for (const x of [...data.income].sort((a, b) => (a.date < b.date ? 1 : -1))) {
      rows.push(item('income', x, `${fmtMoney(x.amount)}원`, [fmtDate(x.date), x.memo].filter(Boolean).join(' · ')));
    }
  }
  if (slotId === 'career') {
    for (const x of [...data.career].sort((a, b) => (a.updated < b.updated ? 1 : -1))) {
      rows.push(item('career', x, x.title, `${KIND_LABEL[x.kind] || ''} · ${fmtDate(x.updated)}`,
        h('label', { class: 'checkline' }, h('input', { type: 'checkbox', checked: x.done, 'aria-label': '완료',
          onchange: e => ctx.setData(updateItem(ctx.data, 'career', x.id, { done: e.target.checked, updated: today })) }), h('span', null, '완료'))));
    }
  }

  return h('section', { dataset: { view: 'goal' } },
    h('a', { class: 'back', href: '#/' }, '‹ 홈'),
    h('div', { class: 'top' }, h('h1', null, slot.name, st.achieved && h('span', { class: 'mark' }, '달성')), statusChip(st)),
    h('div', { class: 'section' }, h('h2', null, '상태'), statusSeg, toggles),
    months.length > 0 && h('div', { class: 'section' }, h('h2', null, '월별'), h('table', { class: 'nums' }, h('tbody', null, months))),
    h('div', { class: 'section' }, h('h2', null, '기록'), h('div', { class: 'list' }, rows),
      h('button', { class: 'btn block', type: 'button', style: 'margin-top:8px', onclick: () => ctx.go('#/record') }, '기록')));
}
