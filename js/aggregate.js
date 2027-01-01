import { addDays, diffDays, ymOf, nextYM, prevYM, monthDays, lastSaturday } from './dates.js';
import { allStatus, weekProgress, weightPace, dayTarget } from './status.js';
import { focusFor } from './store.js';
import { SLOT_IDS } from './defaults.js';

const round = n => Math.round(n * 1000) / 1000;

export function monthSummary(data, ym, today) {
  const days = monthDays(ym);
  const monthEnd = days[days.length - 1];
  const hours = field => round(days.reduce((a, d) => a + (data.days[d]?.[field] || 0), 0));

  const weighed = days.filter(d => typeof data.days[d]?.weight === 'number');
  const lastDay = weighed[weighed.length - 1];
  const pace = lastDay ? weightPace(data, lastDay) : null;

  const books = data.books.filter(b => b.finished && ymOf(b.finished) === ym);
  const yearStart = `${data.year}-01`;
  const incomeSum = test => data.income.filter(x => test(ymOf(x.date))).reduce((a, x) => a + (x.amount || 0), 0);
  const rec = data.money[ym];
  const trip = data.slots.trip;
  const status = allStatus(data, today < monthEnd ? today : monthEnd);

  return {
    exam: { hours: hours('examHours'), target: round(days.reduce((a, d) => a + dayTarget(data, 'exam', d), 0)) },
    cert: { hours: hours('certHours') },
    weight: {
      first: weighed.length ? data.days[weighed[0]].weight : null,
      last: lastDay ? data.days[lastDay].weight : null,
      paceDiff: lastDay && pace != null ? data.days[lastDay].weight - pace : null,
    },
    books: { count: books.length, notes: books.filter(b => (b.note || '').trim() !== '').length },
    income: { month: incomeSum(m => m === ym), year: incomeSum(m => m >= yearStart && m <= ym) },
    money: { saving: rec?.saving ?? null, target: data.slots.money.savingTarget, spend: rec?.spend ?? null, noDebt: rec?.noDebt ?? null },
    career: { open: data.career.filter(x => !x.done).length, done: data.career.filter(x => x.done).length },
    trip: { planned: !!(trip.choice && trip.date) },
    status: Object.fromEntries(SLOT_IDS.map(id => [id, status[id].state])),
  };
}

export const retroWindow = ym => ({ from: lastSaturday(ym), to: `${nextYM(ym)}-07` });

export function retroDue(data, today) {
  for (let m = 1; m <= 12; m++) {
    const ym = `${data.year}-${String(m).padStart(2, '0')}`;
    const w = retroWindow(ym);
    if (today >= w.from && today <= w.to && !data.retros[ym]?.done) return ym;
  }
  return null;
}

export function retroNumbers(data, ym, today) {
  const r = data.retros[ym];
  if (r?.frozen && r.numbers) return { numbers: r.numbers, frozen: true };
  const days = monthDays(ym);
  return { numbers: monthSummary(data, ym, today), frozen: !!r?.done && today > days[days.length - 1] };
}

const HOUR_FIELD = { exam: 'examHours', cert: 'certHours' };

export function todayItems(data, today) {
  const items = [];
  const due = retroDue(data, today);
  if (due) items.push({ kind: 'retro', ym: due });

  for (const slotId of ['exam', 'cert']) {
    const s = data.slots[slotId];
    if (!s.regDeadline || s.regDone) continue;
    const days = diffDays(today, s.regDeadline);
    if (days >= 0 && days <= 30) items.push({ kind: 'deadline', slotId, days });
  }

  if (Number(today.slice(8, 10)) <= 7) {
    const fw = data.retros[prevYM(ymOf(today))]?.firstWeek || {};
    for (const slotId of SLOT_IDS) {
      const text = (fw[slotId]?.text || '').trim();
      if (text) items.push({ kind: 'firstWeek', slotId, text, done: !!fw[slotId].done });
    }
  }

  for (const slotId of focusFor(data, ymOf(today))) {
    if (!HOUR_FIELD[slotId]) continue;
    const s = data.slots[slotId];
    if (s.examDate && today > s.examDate) continue;
    const p = weekProgress(data, slotId, today);
    items.push({ kind: 'hours', slotId, recorded: data.days[today]?.[HOUR_FIELD[slotId]] != null, done: p.done, weekTarget: p.weekTarget });
  }

  items.push({ kind: 'weight', recorded: data.days[today]?.weight != null });
  return items;
}
