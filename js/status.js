import { addDays, diffDays, weekStart, isWeekend, eachDay, ymOf, nextYM, prevYM, dayOfYear, daysInYear } from './dates.js';
import { THRESHOLDS, SLOT_IDS } from './defaults.js';

export const STATE_LABEL = { ok: '순항', warn: '주의', paused: '중단' };
const EPS = 1e-9;

const HOURS = {
  exam: { field: 'examHours', perDay: (slot, ymd) => (isWeekend(ymd) ? slot.weekendHours : slot.weekdayHours) },
  cert: { field: 'certHours', perDay: slot => slot.weeklyHours / 7 },
};

// 그날의 목표 시간. 시험일이 지난 날과 그 해가 시작되기 전은 0.
export function dayTarget(data, slotId, ymd) {
  const slot = data.slots[slotId];
  if (slot.examDate && ymd > slot.examDate) return 0;
  if (ymd < `${data.year}-01-01`) return 0;
  return Number(HOURS[slotId].perDay(slot, ymd)) || 0;
}

const sum = (days, fn) => days.reduce((a, d) => a + fn(d), 0);
const round = n => Math.round(n * 1000) / 1000;

export function weekProgress(data, slotId, today) {
  if (!HOURS[slotId]) return null;
  const start = weekStart(today);
  const week = eachDay(start, addDays(start, 6));
  const field = HOURS[slotId].field;
  return {
    done: round(sum(week, d => data.days[d]?.[field] || 0)),
    target: round(sum(eachDay(start, addDays(today, -1)), d => dayTarget(data, slotId, d))),
    weekTarget: round(sum(week, d => dayTarget(data, slotId, d))),
  };
}

export function weightPace(data, ymd) {
  const { start, target } = data.slots.weight;
  if (start == null || target == null) return null;
  const year = Number(ymd.slice(0, 4));
  return start + (target - start) * (dayOfYear(ymd) - 1) / (daysInYear(year) - 1);
}

function hoursOk(data, slotId, today) {
  const p = weekProgress(data, slotId, today);
  return p.done + EPS >= THRESHOLDS.pace * p.target;
}

const inYear = (data, ymd) => ymd.slice(0, 4) === String(data.year);

// 오늘까지 읽었어야 할 권수와 실제 완독 권수.
export function booksExpected(data, today) {
  const s = data.slots.books;
  const y = data.year;
  const span = (from, to) => (to < from ? 0 : diffDays(from, to) + 1);
  const end = today > `${y}-12-31` ? `${y}-12-31` : today;
  const d1 = span(`${y}-01-01`, end < `${y}-06-30` ? end : `${y}-06-30`);
  const d2 = span(`${y}-07-01`, end);
  return Math.floor(d1 / 7 * s.perWeekH1 + d2 / 7 * s.perWeekH2 + EPS);
}
export const booksCount = (data, today) => data.books.filter(b => b.finished && inYear(data, b.finished) && b.finished <= today).length;

// 회고 기간이 끝났는데 아직 확인할 가장 최근 달.
export function latestRetroMonth(data, today) {
  let latest = null;
  for (let m = 1; m <= 12; m++) {
    const ym = `${data.year}-${String(m).padStart(2, '0')}`;
    if (today > `${nextYM(ym)}-07`) latest = ym;
  }
  return latest;
}

const RULES = {
  exam(data, today) {
    const s = data.slots.exam;
    if (s.examDate && today > s.examDate) return { ok: s.result !== 'fail', achieved: s.result === 'pass' };
    return { ok: hoursOk(data, 'exam', today), achieved: s.result === 'pass' };
  },
  retro(data, today) {
    const latest = latestRetroMonth(data, today);
    return { ok: !latest || !!data.retros[latest]?.done, achieved: false };
  },
  income(data, today) {
    const months = [ymOf(today), prevYM(ymOf(today))];
    const total = data.income.filter(x => inYear(data, x.date)).reduce((a, x) => a + (x.amount || 0), 0);
    return { ok: data.income.some(x => months.includes(ymOf(x.date))), achieved: total > 0 };
  },
  career(data, today) {
    const recent = data.career.some(x => { const n = diffDays(x.updated, today); return n >= 0 && n <= THRESHOLDS.careerDays; });
    const early = diffDays(`${data.year}-01-01`, today) < THRESHOLDS.careerDays; // 연초에는 아직 묻지 않는다
    return { ok: recent || early, achieved: data.career.some(x => x.done) };
  },
  cert(data, today) {
    const s = data.slots.cert;
    if (s.examDate && today > s.examDate) return { ok: true, achieved: !!s.passed };
    return { ok: hoursOk(data, 'cert', today), achieved: !!s.passed };
  },
  weight(data, today) {
    const pace = weightPace(data, today);
    if (pace == null) return { ok: true, achieved: false };
    const vals = eachDay(addDays(today, -6), today).map(d => data.days[d]?.weight).filter(v => typeof v === 'number');
    if (!vals.length) return { ok: false, achieved: false };
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return { ok: avg <= pace + THRESHOLDS.weightSlack + EPS, achieved: false };
  },
  trip(data, today) {
    const s = data.slots.trip;
    const december = today >= `${data.year}-12-01`;
    return { ok: !december || !!(s.choice && s.date), achieved: !!s.done };
  },
  books(data, today) {
    return { ok: booksCount(data, today) >= booksExpected(data, today) - THRESHOLDS.bookSlack, achieved: false };
  },
  money(data, today) {
    if (ymOf(today) <= `${data.year}-01`) return { ok: true, achieved: false };
    const rec = data.money[prevYM(ymOf(today))];
    const target = data.slots.money.savingTarget;
    const ok = !!rec && rec.noDebt === true && (target == null || (rec.saving ?? 0) >= target);
    return { ok, achieved: false };
  },
};

export function slotStatus(data, slotId, today) {
  const slot = data.slots[slotId];
  const r = RULES[slotId](data, today);
  let manual = slot.status;
  if (manual === 'paused' && slot.pausedUntil && today >= slot.pausedUntil) manual = 'auto';
  if (manual === 'ok' || manual === 'warn' || manual === 'paused') return { state: manual, achieved: r.achieved, manual: true };
  return { state: r.ok ? 'ok' : 'warn', achieved: r.achieved, manual: false };
}

export function allStatus(data, today) {
  return Object.fromEntries(SLOT_IDS.map(id => [id, slotStatus(data, id, today)]));
}
