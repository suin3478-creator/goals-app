// 날짜는 모두 기기 현지 시간 기준의 'YYYY-MM-DD' 문자열로 다룬다.
const pad = n => String(n).padStart(2, '0');

export const toYMD = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayYMD = () => toYMD(new Date());
export function parseYMD(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(ymd, n) {
  const d = parseYMD(ymd);
  d.setDate(d.getDate() + n);
  return toYMD(d);
}
// b - a (일). 서머타임이 있는 시간대에서도 맞도록 UTC 자정끼리 뺀다.
export function diffDays(a, b) {
  const u = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((u(b) - u(a)) / 86400000);
}
export function weekStart(ymd) {
  const dow = parseYMD(ymd).getDay(); // 0 일 ~ 6 토
  return addDays(ymd, -((dow + 6) % 7));
}
export function isWeekend(ymd) {
  const dow = parseYMD(ymd).getDay();
  return dow === 0 || dow === 6;
}
export const ymOf = ymd => ymd.slice(0, 7);
export function nextYM(ym) {
  const [y, m] = ym.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
}
export function prevYM(ym) {
  const [y, m] = ym.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
}
export function monthDays(ym) {
  const [y, m] = ym.split('-').map(Number);
  const n = new Date(y, m, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${ym}-${pad(i + 1)}`);
}
export function lastSaturday(ym) {
  const days = monthDays(ym);
  for (let i = days.length - 1; i >= 0; i--) if (parseYMD(days[i]).getDay() === 6) return days[i];
}
export const dayOfYear = ymd => diffDays(`${ymd.slice(0, 4)}-01-01`, ymd) + 1;
export const daysInYear = year => diffDays(`${year}-01-01`, `${year + 1}-01-01`);
export function eachDay(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
