// 홈 화면에 쓸 안내 문장: 왜 뒤처졌는지, 지금 상황, 다음 일정.
import { addDays, diffDays, eachDay, ymOf, prevYM, nextYM, monthDays, lastSaturday } from './dates.js';
import { slotStatus, weekProgress, weightPace, booksExpected, booksCount, latestRetroMonth } from './status.js';
import { calendarEvents } from './ics.js';

const num = n => String(Math.round(n * 10) / 10);
const money = n => Math.round(n || 0).toLocaleString('ko-KR');
const monthOf = ym => `${Number(ym.slice(5, 7))}월`;
const dateText = ymd => `${Number(ymd.slice(5, 7))}월 ${Number(ymd.slice(8, 10))}일`;

// '주의'인 이유 한 줄. 순항이거나 손으로 정한 상태면 빈 문자열.
export function statusReason(data, id, today) {
  const st = slotStatus(data, id, today);
  if (st.manual || st.state !== 'warn') return '';
  const ym = ymOf(today);
  if (id === 'exam' || id === 'cert') {
    const p = weekProgress(data, id, today);
    return p.target > p.done ? `어제까지 ${num(p.target - p.done)}시간 부족` : '';
  }
  if (id === 'weight') {
    const vals = eachDay(addDays(today, -6), today).map(d => data.days[d]?.weight).filter(v => typeof v === 'number');
    if (!vals.length) return '최근 7일 기록 없음';
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return `페이스보다 ${num(avg - weightPace(data, today))}kg 위`;
  }
  if (id === 'books') return `${booksExpected(data, today) - booksCount(data, today)}권 밀림`;
  if (id === 'money') {
    const prev = prevYM(ym);
    const rec = data.money[prev];
    if (!rec) return `${monthOf(prev)} 저축 기록 없음`;
    if (data.slots.money.savingTarget != null && (rec.saving ?? 0) < data.slots.money.savingTarget) return `${monthOf(prev)} 저축 목표 미달`;
    return `${monthOf(prev)} 할부·대출 체크 없음`;
  }
  if (id === 'retro') return `${monthOf(latestRetroMonth(data, today))} 회고 미작성`;
  if (id === 'career') return '60일간 진행 없음';
  if (id === 'income') return '두 달간 기록 없음';
  if (id === 'trip') return '종류와 날짜 미정';
  return '';
}

// 목표의 지금 상황 한 줄과, 바로 할 수 있는 행동.
export function slotLine(data, id, today) {
  const s = data.slots[id];
  const ym = ymOf(today);
  const paused = slotStatus(data, id, today).state === 'paused' && s.status === 'paused' && s.pausedUntil;
  const line = (text, label, group) => ({ text, action: label ? { label, group } : null });

  if (id === 'exam' || id === 'cert') {
    if (paused) return line(`${monthOf(s.pausedUntil)}부터`);
    const p = weekProgress(data, id, today);
    return line(`이번 주 ${num(p.done)} / ${num(p.weekTarget)}시간`);
  }
  if (id === 'weight') {
    const dates = Object.keys(data.days).filter(d => typeof data.days[d].weight === 'number' && d <= today).sort();
    if (!dates.length) return line('기록 없음');
    const w = data.days[dates[dates.length - 1]].weight;
    return line(s.target == null ? `${num(w)}kg` : `${num(w)}kg · 목표까지 ${num(Math.max(0, w - s.target))}kg`);
  }
  if (id === 'books') {
    const perWeek = Number(ym.slice(5, 7)) <= 6 ? s.perWeekH1 : s.perWeekH2;
    const goal = Math.round(monthDays(ym).length / 7 * perWeek);
    const done = data.books.filter(b => ymOf(b.finished) === ym).length;
    return line(`이번 달 ${goal}권 중 ${done}권`, '책 추가', 'books');
  }
  if (id === 'income') {
    if (paused) return line(`${monthOf(s.pausedUntil)}부터`, '수익 추가', 'income');
    return line(`누적 ${money(data.income.reduce((a, x) => a + (x.amount || 0), 0))}원`, '수익 추가', 'income');
  }
  if (id === 'money') {
    const rec = data.money[ym];
    if (rec) return line(`${monthOf(ym)} 저축 ${money(rec.saving)}${s.savingTarget == null ? '' : ` / ${money(s.savingTarget)}`}만원`, '기록', 'money');
    const prev = prevYM(ym);
    if (prev.slice(0, 4) === String(data.year) && !data.money[prev]) return line(`${monthOf(prev)} 저축 기록 필요`, '기록', 'money');
    return line(`${monthOf(ym)} 저축은 월말에 기록`, '기록', 'money');
  }
  if (id === 'career') {
    const open = data.career.filter(x => !x.done).length;
    const done = data.career.filter(x => x.done).length;
    return line(open + done === 0 ? '진행 중인 항목 없음' : `진행 ${open}개 · 완료 ${done}개`, '항목 추가', 'career');
  }
  if (id === 'retro') {
    const sat = lastSaturday(ym);
    return line(`다음 회고 ${dateText(today <= sat ? sat : lastSaturday(nextYM(ym)))}`);
  }
  if (id === 'trip') return line(s.choice ? [s.choice, s.date ? dateText(s.date) : ''].filter(Boolean).join(' · ') : '미정');
  return line('');
}

// 오늘 이후의 가까운 일정 n개.
export function nextEvents(data, today, n = 2) {
  return calendarEvents(data)
    .filter(e => !e.repeat && !e.uid.startsWith('plan-') && e.date >= today)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(0, n)
    .map(e => ({ date: e.date, title: e.title }));
}

// 홈에서 먼저 물어봐야 하는 비어 있는 값.
export function setupNeeds(data) {
  const needs = [];
  if (data.slots.weight.start == null || data.slots.weight.target == null) needs.push('weight');
  if (data.slots.money.savingTarget == null) needs.push('saving');
  return needs;
}
