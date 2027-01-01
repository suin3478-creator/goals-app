import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toYMD, parseYMD, addDays, diffDays, weekStart, isWeekend, ymOf, nextYM, prevYM, monthDays, lastSaturday, dayOfYear, daysInYear, eachDay } from '../js/dates.js';

test('toYMD uses local time, not UTC', () => {
  assert.equal(toYMD(new Date(2027, 0, 5, 0, 30)), '2027-01-05');
  assert.equal(toYMD(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
});
test('parseYMD gives local midnight', () => {
  const d = parseYMD('2027-03-09');
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()], [2027, 2, 9, 0]);
});
test('weekStart', () => {
  assert.equal(weekStart('2027-01-07'), '2027-01-04');
  assert.equal(weekStart('2027-01-03'), '2026-12-28');
  assert.equal(weekStart('2027-01-04'), '2027-01-04');
});
test('lastSaturday', () => {
  assert.equal(lastSaturday('2027-01'), '2027-01-30');
  assert.equal(lastSaturday('2027-02'), '2027-02-27');
  assert.equal(lastSaturday('2027-07'), '2027-07-31');
  assert.equal(lastSaturday('2027-12'), '2027-12-25');
});
test('month and year math', () => {
  assert.equal(monthDays('2027-02').length, 28);
  assert.equal(monthDays('2027-02')[27], '2027-02-28');
  assert.equal(ymOf('2027-02-28'), '2027-02');
  assert.equal(nextYM('2027-12'), '2028-01');
  assert.equal(prevYM('2027-01'), '2026-12');
  assert.equal(dayOfYear('2027-07-02'), 183);
  assert.equal(daysInYear(2027), 365);
  assert.equal(daysInYear(2028), 366);
  assert.equal(diffDays('2027-01-01', '2027-03-02'), 60);
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(isWeekend('2027-01-02'), true);
  assert.equal(isWeekend('2027-01-01'), false);
  assert.deepEqual(eachDay('2027-01-04', '2027-01-03'), []);
  assert.deepEqual(eachDay('2027-01-30', '2027-02-01'), ['2027-01-30', '2027-01-31', '2027-02-01']);
});
