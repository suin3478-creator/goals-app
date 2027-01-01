// 테스트용으로 지어낸 예시 데이터.
import { emptyData } from '../js/defaults.js';

export function fixture() {
  const d = emptyData();
  Object.assign(d.slots.exam, { short: 'EX', examDate: '2027-06-20', weekdayHours: 2, weekendHours: 4, monthPlans: { '1': '기초', '2': '심화' } });
  Object.assign(d.slots.cert, { options: ['A', 'B'], weeklyHours: 7 });
  Object.assign(d.slots.weight, { start: 90, target: 84 });
  Object.assign(d.slots.books, { perWeekH1: 1, perWeekH2: 2 });
  Object.assign(d.slots.money, { savingTarget: 50 });
  Object.assign(d.slots.trip, { options: ['산', '바다'] });
  d.focusDefault = { h1: ['exam', 'weight'], h2: ['cert', 'money'] };
  return d;
}
