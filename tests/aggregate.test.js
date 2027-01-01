import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthSummary, retroWindow, retroDue, retroNumbers, todayItems } from '../js/aggregate.js';
import { weightPace } from '../js/status.js';
import { fixture } from './fixture.js';

test('monthSummary numbers', () => {
  const d = fixture();
  d.days['2027-01-04'] = { examHours: 2, weight: 79.5 };
  d.days['2027-01-20'] = { examHours: 1.5, certHours: 1, weight: 79 };
  d.books.push({ id: 'a', title: 't', finished: '2027-01-15', note: 'n' }, { id: 'b', title: 'u', finished: '2027-01-28', note: '' }, { id: 'c', title: 'v', finished: '2027-02-02', note: 'n' });
  d.income.push({ id: 'i', date: '2027-01-10', amount: 3000, memo: '' });
  d.money['2027-01'] = { spend: 120, saving: 50, noDebt: true };
  d.career.push({ id: 'k', title: 't', kind: 'output', done: false, updated: '2027-01-02' });
  const s = monthSummary(d, '2027-01', '2027-02-03');
  assert.deepEqual(s.exam, { hours: 3.5, target: 82 });     // 평일 21 × 2 + 주말 10 × 4
  assert.deepEqual(s.cert, { hours: 1 });
  assert.equal(s.weight.first, 79.5); assert.equal(s.weight.last, 79);
  assert.ok(Math.abs(s.weight.paceDiff - (79 - weightPace(d, '2027-01-20'))) < 1e-9);
  assert.deepEqual(s.books, { count: 2, notes: 1 });
  assert.deepEqual(s.income, { month: 3000, year: 3000 });
  assert.deepEqual(s.money, { saving: 50, target: 50, spend: 120, noDebt: true });
  assert.deepEqual(s.career, { open: 1, done: 0 });
  assert.equal(s.trip.planned, false);
  assert.equal(Object.keys(s.status).length, 9);
});
test('monthSummary on an empty month', () => {
  const s = monthSummary(fixture(), '2027-03', '2027-03-31');
  assert.equal(s.exam.hours, 0); assert.equal(s.weight.first, null); assert.equal(s.weight.paceDiff, null);
  assert.equal(s.money.saving, null);
});
test('exam month target stops at exam date', () => {
  assert.equal(monthSummary(fixture(), '2027-07', '2027-07-31').exam.target, 0);
});
test('retro window and due', () => {
  assert.deepEqual(retroWindow('2027-01'), { from: '2027-01-30', to: '2027-02-07' });
  const d = fixture();
  assert.equal(retroDue(d, '2027-01-29'), null);
  assert.equal(retroDue(d, '2027-01-30'), '2027-01');
  assert.equal(retroDue(d, '2027-02-07'), '2027-01');
  assert.equal(retroDue(d, '2027-02-08'), null);
  d.retros['2027-01'] = { done: true };
  assert.equal(retroDue(d, '2027-02-01'), null);
  assert.equal(retroDue(d, '2027-01-03'), null);            // 전년 12월은 보지 않는다
});
test('retro numbers freeze after month end', () => {
  const d = fixture();
  d.retros['2027-01'] = { done: true, numbers: null, frozen: false };
  assert.equal(retroNumbers(d, '2027-01', '2027-01-31').frozen, false);
  const r = retroNumbers(d, '2027-01', '2027-02-01'); assert.equal(r.frozen, true);
  d.retros['2027-01'] = { done: true, numbers: r.numbers, frozen: true };
  d.days['2027-01-10'] = { examHours: 9 };
  assert.equal(retroNumbers(d, '2027-01', '2027-03-01').numbers.exam.hours, 0);
});
test('todayItems order and content', () => {
  const d = fixture();
  d.slots.exam.regDeadline = '2027-03-01';
  d.retros['2027-01'] = { done: true, firstWeek: { exam: { text: '교재 사기', done: false }, books: { text: '', done: false } } };
  const items = todayItems(d, '2027-02-03');
  assert.deepEqual(items.map(i => i.kind), ['deadline', 'firstWeek', 'hours', 'weight']);
  assert.equal(items[0].days, 26);
  assert.equal(items[1].text, '교재 사기');
  assert.deepEqual(items[2], { kind: 'hours', slotId: 'exam', recorded: false, done: 0, weekTarget: 18 });
  assert.equal(todayItems(d, '2027-02-08').some(i => i.kind === 'firstWeek'), false);
  d.slots.exam.regDone = true;
  assert.equal(todayItems(d, '2027-02-03').some(i => i.kind === 'deadline'), false);
  assert.equal(todayItems(d, '2027-07-05')[0].kind, 'retro');                        // 6월 회고 창 안
  d.retros['2027-06'] = { done: true };
  assert.deepEqual(todayItems(d, '2027-07-05').map(i => i.kind), ['hours', 'weight']); // 하반기 집중: cert
  assert.equal(todayItems(d, '2027-07-05')[0].slotId, 'cert');
  d.slots.cert.examDate = '2027-07-01';
  assert.deepEqual(todayItems(d, '2027-07-05').map(i => i.kind), ['weight']);
});
