import { h, statusChip, fmtHours, monthLabel, fmtDate } from './dom.js';
import { SLOT_IDS } from '../defaults.js';
import { allStatus, weekProgress } from '../status.js';
import { todayItems } from '../aggregate.js';
import { statusReason, slotLine, nextEvents, setupNeeds } from '../guide.js';
import { focusFor, isEmpty, saveDay, parseNum } from '../store.js';
import { diffDays, ymOf, prevYM } from '../dates.js';

const HOUR_CHOICES = [0.5, 1, 1.5, 2, 3];
const HOUR_FIELD = { exam: 'examHours', cert: 'certHours' };

const numInput = (name, value, extra = {}) => h('input', { type: 'text', inputmode: 'decimal', name, value: value ?? '', autocomplete: 'off',
  oninput: e => e.target.removeAttribute('aria-invalid'), ...extra });

// 숫자 칸을 읽는다. 잘못됐으면 칸에 표시하고 undefined.
function read(input, { min = 0, max = Infinity, required = true } = {}) {
  const t = input.value.trim();
  if (t === '' && !required) return null;
  const n = parseNum(t);
  if (n == null || n < min || n > max) { input.setAttribute('aria-invalid', 'true'); return undefined; }
  return n;
}

export function render(ctx) {
  const { data, today } = ctx;
  const ym = ymOf(today);
  const status = allStatus(data, today);
  const focus = focusFor(data, ym);
  const exam = data.slots.exam;
  const day = data.days[today] || {};

  let dday = '';
  if (exam.examDate && today <= exam.examDate) {
    const n = diffDays(today, exam.examDate);
    dday = `${exam.short || exam.name} ${n === 0 ? 'D-DAY' : 'D-' + n}`;
  }
  const header = h('header', { class: 'top' },
    h('div', { class: 'month-focus' }, `${monthLabel(ym)} 집중 · ${focus.map(id => data.slots[id].name).join(', ')}`),
    dday && h('div', { class: 'dday' }, dday));

  // ── 오늘 할 일
  const cards = [];
  const ask = (key, question, ...body) => h('div', { class: 'card ask', dataset: { ask: key } }, h('div', { class: 'q' }, question), body);

  for (const need of setupNeeds(data)) {
    if (need === 'weight') {
      const start = numInput('start', data.slots.weight.start, { 'aria-label': '지금 체중' });
      const target = numInput('target', data.slots.weight.target, { 'aria-label': '목표 체중' });
      cards.push(ask('weight', '지금 체중과 목표 체중은?',
        h('div', { class: 'inline' }, h('label', { class: 'unit' }, start, h('span', null, 'kg')), h('span', { class: 'arrow' }, '→'), h('label', { class: 'unit' }, target, h('span', null, 'kg')),
          h('button', { class: 'btn primary fit', type: 'button', onclick: () => {
            const s = read(start, { min: 20, max: 400 });
            const t = read(target, { min: 20, max: 400 });
            if (s === undefined || t === undefined) return;
            const d = ctx.data;
            const next = { ...d, slots: { ...d.slots, weight: { ...d.slots.weight, start: s, target: t } } };
            ctx.setData(d.days[today]?.weight == null ? saveDay(next, today, { weight: s }) : next);
          } }, '저장'))));
    } else {
      const saving = numInput('savingTarget', null, { 'aria-label': '월 목표 저축액' });
      cards.push(ask('saving', '한 달에 얼마를 저축할 건가요?',
        h('div', { class: 'inline' }, h('label', { class: 'unit' }, saving, h('span', null, '만원')),
          h('button', { class: 'btn primary fit', type: 'button', onclick: () => {
            const v = read(saving);
            if (v === undefined) return;
            const d = ctx.data;
            ctx.setData({ ...d, slots: { ...d.slots, money: { ...d.slots.money, savingTarget: v } } });
          } }, '저장'))));
    }
  }

  for (const it of todayItems(data, today)) {
    if (it.kind === 'retro') {
      cards.push(h('button', { class: 'btn primary block', type: 'button', onclick: () => ctx.go(`#/retro/${it.ym}/edit`) }, `${monthLabel(it.ym)} 회고 쓰기`));
    } else if (it.kind === 'deadline') {
      cards.push(h('div', { class: 'row strong' }, `${data.slots[it.slotId].name} 접수 ${it.days === 0 ? 'D-DAY' : 'D-' + it.days}`));
    } else if (it.kind === 'firstWeek') {
      cards.push(h('button', { class: 'row check' + (it.done ? ' done' : ''), type: 'button', 'aria-pressed': String(it.done), onclick: () => toggleFirstWeek(ctx, it.slotId) },
        h('span', { class: 'box' }), h('span', null, `${data.slots[it.slotId].name} · ${it.text}`)));
    } else if (it.kind === 'hours') {
      const field = HOUR_FIELD[it.slotId];
      const current = day[field] ?? null;
      const save = v => ctx.setData(saveDay(ctx.data, today, { [field]: v }));
      const custom = numInput('hours', current != null && !HOUR_CHOICES.includes(current) ? current : null, { 'aria-label': '직접 입력', placeholder: '직접',
        onchange: e => { const v = read(e.target, { max: 24, required: false }); if (v !== undefined) save(v); } });
      cards.push(ask(`hours-${it.slotId}`, `오늘 ${data.slots[it.slotId].name} 몇 시간 했나요?`,
        h('div', { class: 'seg' }, HOUR_CHOICES.map(n => h('button', { type: 'button', 'aria-pressed': String(current === n), onclick: () => save(current === n ? null : n) }, String(n))), custom)));
    } else if (it.kind === 'weight' && !setupNeeds(data).includes('weight')) {
      const input = numInput('weight', day.weight, { 'aria-label': '오늘 체중' });
      cards.push(ask('weight-today', '오늘 체중은?',
        h('div', { class: 'inline' }, h('label', { class: 'unit' }, input, h('span', null, 'kg')),
          h('button', { class: 'btn fit' + (day.weight == null ? ' primary' : ''), type: 'button', onclick: () => {
            const v = read(input, { min: 20, max: 400, required: false });
            if (v !== undefined) ctx.setData(saveDay(ctx.data, today, { weight: v }));
          } }, '저장'))));
    }
  }

  // ── 이번 달 집중
  const drop = (data.retros[prevYM(ym)]?.drop || '').trim();
  const focusCards = focus.map(id => {
    const plan = id === 'exam' ? (exam.monthPlans?.[String(Number(ym.slice(5, 7)))] || '') : '';
    const p = weekProgress(data, id, today);
    const pct = p && p.weekTarget > 0 ? Math.min(100, Math.round(p.done / p.weekTarget * 100)) : null;
    return h('button', { class: 'card focus', type: 'button', dataset: { slot: id }, onclick: () => ctx.go(`#/goal/${id}`) },
      h('div', { class: 'card-head' }, nameWithMark(data, status, id), statusLine(data, status, id, today)),
      h('div', { class: 'num' }, slotLine(data, id, today).text),
      pct != null && h('div', { class: 'bar', role: 'img', 'aria-label': `${pct}%` }, h('i', { style: `width:${pct}%` })),
      plan && h('div', { class: 'sub' }, `${monthLabel(ym)} 계획 · ${plan}`));
  });

  // ── 나머지 목표
  const rest = SLOT_IDS.filter(id => !focus.includes(id)).map(id => {
    const line = slotLine(data, id, today);
    return h('div', { class: 'goal-row', dataset: { slot: id } },
      h('button', { class: 'goal-main', type: 'button', onclick: () => ctx.go(`#/goal/${id}`) },
        h('div', { class: 'card-head' }, nameWithMark(data, status, id), statusLine(data, status, id, today)),
        h('div', { class: 'line' }, line.text)),
      line.action && h('button', { class: 'btn mini', type: 'button', dataset: { add: line.action.group }, onclick: () => ctx.go(`#/add/${line.action.group}`) }, line.action.label));
  });

  const upcoming = nextEvents(data, today, 2).map(e => h('div', { class: 'row plain' }, h('span', { class: 'val' }, fmtDate(e.date)), h('span', { class: 'grow' }, e.title)));

  const hasRecords = Object.keys(data.days).length || data.books.length || data.income.length || data.career.length;
  const backupDue = data.lastBackup ? diffDays(data.lastBackup, today) > 30 : !!hasRecords && diffDays(Object.keys(data.days).sort()[0] || today, today) > 7;

  return h('section', { dataset: { view: 'home' } },
    header,
    isEmpty(data) && h('button', { class: 'btn primary block', type: 'button', onclick: () => ctx.go('#/settings') }, '가져오기'),
    h('div', { class: 'section', dataset: { section: 'today' } }, h('h2', null, '오늘 할 일'), h('div', { class: 'list' }, cards)),
    h('div', { class: 'section', dataset: { section: 'focus' } }, h('h2', null, '이번 달 집중'), focusCards,
      drop && h('div', { class: 'row muted' }, `줄일 것 · ${drop}`)),
    h('div', { class: 'section', dataset: { section: 'rest' } }, h('h2', null, '나머지 목표'), h('div', { class: 'list' }, rest)),
    upcoming.length > 0 && h('div', { class: 'section', dataset: { section: 'next' } }, h('h2', null, '다음 일정'), h('div', { class: 'list' }, upcoming)),
    backupDue && h('button', { class: 'btn block', type: 'button', onclick: () => ctx.go('#/settings') }, '백업'));
}

function nameWithMark(data, status, id) {
  return h('span', { class: 'name' }, data.slots[id].name, status[id].achieved && h('span', { class: 'mark' }, '달성'));
}

// 상태 표식과 그 이유.
function statusLine(data, status, id, today) {
  const reason = statusReason(data, id, today);
  return h('span', { class: 'status' }, reason && h('span', { class: 'reason' }, reason), statusChip(status[id]));
}

function toggleFirstWeek(ctx, slotId) {
  const { data, today } = ctx;
  const ym = prevYM(ymOf(today));
  const retro = data.retros[ym];
  const fw = { ...retro.firstWeek, [slotId]: { ...retro.firstWeek[slotId], done: !retro.firstWeek[slotId].done } };
  ctx.setData({ ...data, retros: { ...data.retros, [ym]: { ...retro, firstWeek: fw } } });
}
