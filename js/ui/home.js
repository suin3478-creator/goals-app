import { h, statusChip, fmtHours, fmtMoney, fmtKg, monthLabel } from './dom.js';
import { SLOT_IDS } from '../defaults.js';
import { allStatus, weekProgress } from '../status.js';
import { todayItems } from '../aggregate.js';
import { focusFor, isEmpty } from '../store.js';
import { diffDays, ymOf, prevYM } from '../dates.js';

// 집중 목표 카드에 보여줄 핵심 숫자 한 줄.
export function keyNumber(data, slotId, today) {
  const s = data.slots[slotId];
  if (slotId === 'exam' || slotId === 'cert') {
    const p = weekProgress(data, slotId, today);
    return `이번 주 ${fmtHours(p.done)} / ${fmtHours(p.weekTarget)}시간`;
  }
  if (slotId === 'weight') {
    const dates = Object.keys(data.days).filter(d => typeof data.days[d].weight === 'number' && d <= today).sort();
    if (!dates.length) return '';
    const w = data.days[dates[dates.length - 1]].weight;
    return s.target == null ? `${fmtKg(w)}kg` : `${fmtKg(w)}kg (목표까지 ${fmtKg(s.target - w)})`;
  }
  if (slotId === 'books') return `누적 ${data.books.length}권`;
  if (slotId === 'income') return `누적 ${fmtMoney(data.income.reduce((a, x) => a + (x.amount || 0), 0))}원`;
  if (slotId === 'money') {
    const rec = data.money[prevYM(ymOf(today))];
    if (!rec) return '';
    return s.savingTarget == null ? `지난달 저축 ${fmtMoney(rec.saving)}` : `지난달 저축 ${fmtMoney(rec.saving)} / ${fmtMoney(s.savingTarget)}`;
  }
  if (slotId === 'career') return `진행 ${data.career.filter(x => !x.done).length} · 완료 ${data.career.filter(x => x.done).length}`;
  if (slotId === 'retro') return `작성 ${Object.values(data.retros).filter(r => r.done).length}회`;
  if (slotId === 'trip') return [s.choice, s.date].filter(Boolean).join(' ');
  return '';
}

export function render(ctx) {
  const { data, today } = ctx;
  const ym = ymOf(today);
  const status = allStatus(data, today);
  const focus = focusFor(data, ym);
  const exam = data.slots.exam;

  let dday = '';
  if (exam.examDate && today <= exam.examDate) {
    const n = diffDays(today, exam.examDate);
    dday = `${exam.short || exam.name} ${n === 0 ? 'D-DAY' : 'D-' + n}`;
  }
  const header = h('header', { class: 'top' },
    h('div', { class: 'dday' }, dday),
    h('div', { class: 'month' }, `${ym.slice(0, 4)}년 ${monthLabel(ym)}`));

  // 오늘
  const items = todayItems(data, today);
  const routine = items.filter(i => i.kind === 'hours' || i.kind === 'weight');
  const allDone = routine.every(i => i.recorded);
  const rows = [];
  for (const it of items) {
    if (it.kind === 'retro') {
      rows.push(h('button', { class: 'btn primary block', onclick: () => ctx.go(`#/retro/${it.ym}/edit`) }, `${monthLabel(it.ym)} 회고 쓰기`));
    } else if (it.kind === 'deadline') {
      rows.push(h('div', { class: 'row strong' }, `${data.slots[it.slotId].name} 접수 ${it.days === 0 ? 'D-DAY' : 'D-' + it.days}`));
    } else if (it.kind === 'firstWeek') {
      rows.push(h('button', { class: 'row check' + (it.done ? ' done' : ''), 'aria-pressed': String(it.done), onclick: () => toggleFirstWeek(ctx, it.slotId) },
        h('span', { class: 'box' }), h('span', null, `${data.slots[it.slotId].name} · ${it.text}`)));
    } else if (!allDone && it.kind === 'hours') {
      rows.push(h('button', { class: 'row link wrap', onclick: () => ctx.go('#/record') },
        h('span', { class: 'strong' }, data.slots[it.slotId].name),
        h('span', { class: 'val' }, `이번 주 ${fmtHours(it.done)} / ${fmtHours(it.weekTarget)}시간 · 남은 ${fmtHours(Math.max(0, it.weekTarget - it.done))}시간`)));
    } else if (!allDone && it.kind === 'weight' && !it.recorded) {
      rows.push(h('button', { class: 'row link', onclick: () => ctx.go('#/record') }, data.slots.weight.name));
    }
  }
  if (allDone) rows.push(h('div', { class: 'row muted' }, '오늘 기록 완료'));

  // 이번 달 집중
  const drop = (data.retros[prevYM(ym)]?.drop || '').trim();
  const focusCards = focus.map(id => {
    const plan = id === 'exam' ? (exam.monthPlans?.[String(Number(ym.slice(5, 7)))] || '') : '';
    return h('button', { class: 'card focus', dataset: { slot: id }, onclick: () => ctx.go(`#/goal/${id}`) },
      h('div', { class: 'card-head' }, nameWithMark(data, status, id), statusChip(status[id])),
      h('div', { class: 'num' }, keyNumber(data, id, today)),
      plan && h('div', { class: 'sub' }, plan));
  });

  const rest = SLOT_IDS.filter(id => !focus.includes(id)).map(id =>
    h('button', { class: 'card small', dataset: { slot: id }, onclick: () => ctx.go(`#/goal/${id}`) },
      nameWithMark(data, status, id), statusChip(status[id])));

  const hasRecords = Object.keys(data.days).length || data.books.length || data.income.length || data.career.length;
  const backupDue = data.lastBackup ? diffDays(data.lastBackup, today) > 30 : !!hasRecords;

  return h('section', { dataset: { view: 'home' } },
    header,
    isEmpty(data) && h('button', { class: 'btn primary block', onclick: () => ctx.go('#/settings') }, '가져오기'),
    h('div', { class: 'section', dataset: { section: 'today' } }, h('h2', null, '오늘'), h('div', { class: 'list' }, rows)),
    h('div', { class: 'section', dataset: { section: 'focus' } }, h('h2', null, '이번 달 집중'), focusCards,
      drop && h('div', { class: 'row muted' }, `줄일 것 · ${drop}`)),
    h('div', { class: 'section', dataset: { section: 'rest' } }, h('h2', null, '나머지'), h('div', { class: 'grid' }, rest)),
    backupDue && h('button', { class: 'btn block', onclick: () => ctx.go('#/settings') }, '백업'));
}

function nameWithMark(data, status, id) {
  return h('span', { class: 'name' }, data.slots[id].name, status[id].achieved && h('span', { class: 'mark' }, '달성'));
}

function toggleFirstWeek(ctx, slotId) {
  const { data, today } = ctx;
  const ym = prevYM(ymOf(today));
  const retro = data.retros[ym];
  const fw = { ...retro.firstWeek, [slotId]: { ...retro.firstWeek[slotId], done: !retro.firstWeek[slotId].done } };
  ctx.setData({ ...data, retros: { ...data.retros, [ym]: { ...retro, firstWeek: fw } } });
}
