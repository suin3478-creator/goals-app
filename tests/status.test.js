import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slotStatus, allStatus, weekProgress, weightPace, STATE_LABEL } from '../js/status.js';
import { fixture } from './fixture.js';

test('labels', () => { assert.deepEqual(STATE_LABEL, { ok: '순항', warn: '주의', paused: '중단' }); });
test('exam: target counts through yesterday', () => {
  const d = fixture();                       // 2027-01-07 목. 월~수 = 6h
  assert.deepEqual(weekProgress(d, 'exam', '2027-01-07'), { done: 0, target: 6, weekTarget: 18 });
  assert.equal(slotStatus(d, 'exam', '2027-01-04').state, 'ok');   // 월요일은 target 0
  assert.equal(slotStatus(d, 'exam', '2027-01-07').state, 'warn');
  d.days['2027-01-04'] = { examHours: 2 }; d.days['2027-01-07'] = { examHours: 2.5 };
  assert.equal(slotStatus(d, 'exam', '2027-01-07').state, 'warn'); // 4.5 < 4.8
  d.days['2027-01-05'] = { examHours: 0.5 };
  assert.equal(slotStatus(d, 'exam', '2027-01-07').state, 'ok');   // 5 ≥ 4.8
});
test('exam: after exam date uses result', () => {
  const d = fixture();
  assert.deepEqual(slotStatus(d, 'exam', '2027-06-25'), { state: 'ok', achieved: false, manual: false });
  d.slots.exam.result = 'fail'; assert.equal(slotStatus(d, 'exam', '2027-06-25').state, 'warn');
  d.slots.exam.result = 'pass'; assert.equal(slotStatus(d, 'exam', '2027-06-25').achieved, true);
});
test('exam: days after exam date add no target', () => {
  const d = fixture();                       // 시험 06-20(일). 06-21 주는 target 0
  assert.equal(weekProgress(d, 'exam', '2027-06-24').weekTarget, 0);
});
test('cert: weekly hours spread evenly', () => {
  const d = fixture();                       // 7h/주 → 하루 1h. 목요일 target 3
  assert.equal(weekProgress(d, 'cert', '2027-01-07').target, 3);
  d.days['2027-01-05'] = { certHours: 2.4 };
  assert.equal(slotStatus(d, 'cert', '2027-01-07').state, 'ok');
  d.slots.cert.passed = true; assert.equal(slotStatus(d, 'cert', '2027-01-07').achieved, true);
});
test('retro', () => {
  const d = fixture();
  assert.equal(slotStatus(d, 'retro', '2027-02-07').state, 'ok');
  assert.equal(slotStatus(d, 'retro', '2027-02-08').state, 'warn');
  d.retros['2027-01'] = { done: true };
  assert.equal(slotStatus(d, 'retro', '2027-02-08').state, 'ok');
});
test('income', () => {
  const d = fixture();
  assert.equal(slotStatus(d, 'income', '2027-03-10').state, 'warn');
  d.income.push({ id: 'a', date: '2027-02-01', amount: 0, memo: 'x' });
  assert.deepEqual(slotStatus(d, 'income', '2027-03-10'), { state: 'ok', achieved: false, manual: false });
  assert.equal(slotStatus(d, 'income', '2027-04-01').state, 'warn');
  d.income.push({ id: 'b', date: '2027-04-01', amount: 1000, memo: '' });
  assert.equal(slotStatus(d, 'income', '2027-04-01').achieved, true);
});
test('career: 60 days', () => {
  const d = fixture();
  d.career.push({ id: 'a', title: 't', kind: 'course', done: false, updated: '2027-01-01' });
  assert.equal(slotStatus(d, 'career', '2027-03-02').state, 'ok');
  assert.equal(slotStatus(d, 'career', '2027-03-03').state, 'warn');
  d.career[0].done = true; assert.equal(slotStatus(d, 'career', '2027-03-03').achieved, true);
});
test('weight: pace line', () => {
  const d = fixture();
  assert.equal(weightPace(d, '2027-01-01'), 90);
  assert.equal(weightPace(d, '2027-07-02'), 87);
  assert.equal(weightPace(d, '2027-12-31'), 84);
  assert.equal(slotStatus(d, 'weight', '2027-07-02').state, 'warn'); // 기록 없음
  d.days['2027-06-30'] = { weight: 88.2 }; d.days['2027-07-02'] = { weight: 87.8 };
  assert.equal(slotStatus(d, 'weight', '2027-07-02').state, 'ok');   // 평균 88.0
  d.days['2027-07-02'] = { weight: 88.2 };
  assert.equal(slotStatus(d, 'weight', '2027-07-02').state, 'warn'); // 평균 88.2
  d.slots.weight.start = null; assert.equal(slotStatus(d, 'weight', '2027-07-02').state, 'ok');
});
test('trip', () => {
  const d = fixture();
  assert.equal(slotStatus(d, 'trip', '2027-11-30').state, 'ok');
  assert.equal(slotStatus(d, 'trip', '2027-12-01').state, 'warn');
  d.slots.trip.choice = '산'; d.slots.trip.date = '2027-12-18';
  assert.equal(slotStatus(d, 'trip', '2027-12-01').state, 'ok');
  d.slots.trip.done = true; assert.equal(slotStatus(d, 'trip', '2027-12-20').achieved, true);
});
test('books: expected count by half', () => {
  const d = fixture();                       // 03-11까지 70일 → 기대 10권
  const add = n => { for (let i = 0; i < n; i++) d.books.push({ id: 'b' + d.books.length, title: 't', finished: '2027-02-01', note: '' }); };
  add(8); assert.equal(slotStatus(d, 'books', '2027-03-11').state, 'warn');
  add(1); assert.equal(slotStatus(d, 'books', '2027-03-11').state, 'ok');
  assert.equal(slotStatus(d, 'books', '2027-01-10').state, 'ok');
});
test('money', () => {
  const d = fixture();
  assert.equal(slotStatus(d, 'money', '2027-01-20').state, 'ok');
  assert.equal(slotStatus(d, 'money', '2027-02-20').state, 'warn');
  d.money['2027-01'] = { spend: 100, saving: 50, noDebt: true };
  assert.equal(slotStatus(d, 'money', '2027-02-20').state, 'ok');
  d.money['2027-01'].saving = 49; assert.equal(slotStatus(d, 'money', '2027-02-20').state, 'warn');
  d.money['2027-01'] = { spend: 100, saving: 60, noDebt: false };
  assert.equal(slotStatus(d, 'money', '2027-02-20').state, 'warn');
});
test('manual override and pausedUntil', () => {
  const d = fixture();
  d.slots.exam.status = 'paused';
  assert.deepEqual(slotStatus(d, 'exam', '2027-01-07'), { state: 'paused', achieved: false, manual: true });
  d.slots.exam.pausedUntil = '2027-01-07';
  assert.deepEqual(slotStatus(d, 'exam', '2027-01-07'), { state: 'warn', achieved: false, manual: false });
  d.slots.exam.status = 'ok'; d.slots.exam.pausedUntil = null;
  assert.equal(slotStatus(d, 'exam', '2027-01-07').state, 'ok');
  assert.equal(Object.keys(allStatus(d, '2027-01-07')).length, 9);
});
test('exam and cert: days before the year starts add no target', () => {
  const d = fixture();                       // 2027-01-01 금. 그 주 월~목은 전년도
  assert.deepEqual(weekProgress(d, 'exam', '2027-01-01'), { done: 0, target: 0, weekTarget: 10 });
  assert.equal(slotStatus(d, 'exam', '2027-01-01').state, 'ok');
  assert.equal(weekProgress(d, 'cert', '2027-01-02').target, 1);
});
test('career: no warning during the first 60 days of the year', () => {
  const d = fixture();
  assert.equal(slotStatus(d, 'career', '2027-01-01').state, 'ok');
  assert.equal(slotStatus(d, 'career', '2027-03-01').state, 'ok');
  assert.equal(slotStatus(d, 'career', '2027-03-02').state, 'warn');
});
