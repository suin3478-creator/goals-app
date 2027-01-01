import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData, SLOT_IDS, THRESHOLDS, DATA_VERSION } from '../js/defaults.js';
import { STORAGE_KEY, BROKEN_KEY, migrate, load, save, isEmpty, parseNum, saveDay, addItem, updateItem, removeItem, focusFor } from '../js/store.js';
import { fixture } from './fixture.js';

const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test('defaults', () => {
  assert.deepEqual(SLOT_IDS, ['exam', 'retro', 'income', 'career', 'cert', 'weight', 'trip', 'books', 'money']);
  assert.deepEqual(THRESHOLDS, { pace: 0.8, careerDays: 60, weightSlack: 1, bookSlack: 1 });
  assert.equal(DATA_VERSION, 1);
  const d = emptyData();
  assert.deepEqual(Object.keys(d.slots), SLOT_IDS);
  assert.equal(d.version, 1);
  assert.notEqual(emptyData().slots, d.slots);
});
test('load returns empty data when nothing stored', () => {
  assert.deepEqual(load(mem()), emptyData());
});
test('load keeps broken text aside and still opens', () => {
  const s = mem(); s.setItem(STORAGE_KEY, '{oops');
  assert.deepEqual(load(s), emptyData());
  assert.equal(s.getItem(BROKEN_KEY), '{oops');
});
test('load survives stored non-object JSON', () => {
  const s = mem(); s.setItem(STORAGE_KEY, 'null');
  assert.deepEqual(load(s), emptyData());
});
test('migrate fills missing fields and drops unknown slots', () => {
  const d = migrate({ version: 1, slots: { weight: { start: 80 }, zzz: {} }, days: { '2027-01-05': { weight: 79 } } });
  assert.equal(d.slots.weight.start, 80);
  assert.equal(d.slots.weight.name, '체중');
  assert.equal(d.slots.zzz, undefined);
  assert.equal(d.slots.cert.weeklyHours, 7);
  assert.deepEqual(d.days, { '2027-01-05': { weight: 79 } });
  assert.deepEqual(d.calendar, emptyData().calendar);
});
test('migrate ignores fields of the wrong shape', () => {
  const d = migrate({ version: 1, slots: 'x', days: [], books: {}, calendar: null });
  assert.deepEqual(d, emptyData());
});
test('save then load round-trips', () => {
  const s = mem(); const d = fixture(); save(d, s);
  assert.deepEqual(load(s), d);
});
test('parseNum', () => {
  assert.equal(parseNum('78,5'), 78.5);
  assert.equal(parseNum(' 1.5 '), 1.5);
  assert.equal(parseNum('0'), 0);
  assert.equal(parseNum(2), 2);
  for (const bad of ['', '  ', '-1', 'abc', '1.5시간', 'Infinity', null, undefined]) assert.equal(parseNum(bad), null);
});
test('saveDay overwrites, clears fields, removes empty days, does not mutate', () => {
  const a = fixture();
  const b = saveDay(a, '2027-01-05', { examHours: 1.5, weight: 79.2 });
  const c = saveDay(b, '2027-01-05', { examHours: 2 });
  assert.deepEqual(c.days['2027-01-05'], { examHours: 2, weight: 79.2 });
  const d = saveDay(c, '2027-01-05', { examHours: null, weight: '' });
  assert.equal(d.days['2027-01-05'], undefined);
  assert.deepEqual(a.days, {});
  assert.deepEqual(b.days['2027-01-05'], { examHours: 1.5, weight: 79.2 });
});
test('list items', () => {
  const a = fixture();
  let d = addItem(a, 'books', { title: 'T', finished: '2027-01-09', note: '' });
  assert.equal(a.books.length, 0);
  const id = d.books[0].id; assert.ok(id);
  d = updateItem(d, 'books', id, { note: 'n' }); assert.equal(d.books[0].note, 'n');
  d = removeItem(d, 'books', id); assert.equal(d.books.length, 0);
});
test('focusFor', () => {
  const d = fixture();
  assert.deepEqual(focusFor(d, '2027-06'), ['exam', 'weight']);
  assert.deepEqual(focusFor(d, '2027-07'), ['cert', 'money']);
  d.focus['2027-07'] = ['books', 'trip'];
  assert.deepEqual(focusFor(d, '2027-07'), ['books', 'trip']);
});
test('isEmpty', () => {
  assert.equal(isEmpty(emptyData()), true);
  assert.equal(isEmpty(fixture()), false);
  assert.equal(isEmpty(saveDay(emptyData(), '2027-01-05', { weight: 79 })), false);
});

test('parseNum accepts a trailing dot', () => {
  assert.equal(parseNum('78.'), 78);
  assert.equal(parseNum('78..5'), null);
});
test('migrate drops or repairs malformed entries so every screen can render', () => {
  const d = migrate({
    version: 1,
    slots: { exam: { name: '', weekdayHours: 'x', monthPlans: null, status: 'zzz' }, cert: { options: null, weeklyHours: '5' }, weight: { start: '80', target: {} } },
    days: { '2027-01-07': null, '2027-01-08': { examHours: '2', weight: 'abc', examNote: 5 }, 'bad-key': { weight: 70 }, '2027-01-09': { weight: 79.5 } },
    books: [{ title: 'ok', finished: '2027-01-05' }, { title: '' }, 'x', { title: 'no date' }],
    income: [{ amount: 3 }, { date: '2027-01-05', amount: '1000' }, null],
    career: [{ title: 'x' }, { title: 'y', updated: '2027-01-05' }],
    money: { '2027-01': { saving: '50', spend: null, noDebt: 1 }, zzz: {}, '2027-02': 7 },
    focus: { '2027-01': ['zzz', 'exam'], '2027-02': ['exam', 'books'], '2027-03': ['exam', 'exam'] },
    focusDefault: { h1: ['zzz'], h2: ['cert', 'money'] },
    retros: { '2027-01': { done: true, nextFocus: ['zzz', 'exam'], firstWeek: null }, bad: {} },
    calendar: { dailyReminder: 'yes', reminderTime: '9pm' },
  });
  assert.equal(d.slots.exam.name, '시험 공부');
  assert.equal(d.slots.exam.weekdayHours, 1);
  assert.deepEqual(d.slots.exam.monthPlans, {});
  assert.equal(d.slots.exam.status, 'auto');
  assert.deepEqual(d.slots.cert.options, []);
  assert.equal(d.slots.cert.weeklyHours, 5);
  assert.equal(d.slots.weight.start, 80);
  assert.equal(d.slots.weight.target, null);
  assert.deepEqual(d.days, { '2027-01-08': { examHours: 2 }, '2027-01-09': { weight: 79.5 } });
  assert.equal(d.books.length, 1); assert.ok(d.books[0].id); assert.equal(d.books[0].note, '');
  assert.equal(d.income.length, 1); assert.equal(d.income[0].amount, 1000); assert.ok(d.income[0].id);
  assert.equal(d.career.length, 1); assert.equal(d.career[0].title, 'y'); assert.equal(d.career[0].done, false);
  assert.deepEqual(d.money, { '2027-01': { spend: null, saving: 50, noDebt: true } });
  assert.deepEqual(d.focus, { '2027-02': ['exam', 'books'] });
  assert.deepEqual(d.focusDefault, { h1: ['exam', 'weight'], h2: ['cert', 'money'] });
  assert.deepEqual(Object.keys(d.retros), ['2027-01']);
  assert.equal(d.retros['2027-01'].nextFocus, null);
  assert.deepEqual(d.retros['2027-01'].firstWeek, {});
  assert.deepEqual(d.calendar, emptyData().calendar);
});
test('load keeps the original text when stored data had to be repaired', () => {
  for (const text of ['[]', '"x"', '123', '{"version":1,"days":[1,2],"books":{"a":1}}', '{"version":1,"career":[{"title":"x"}]}']) {
    const s = mem(); s.setItem(STORAGE_KEY, text);
    load(s);
    assert.equal(s.getItem(BROKEN_KEY), text, text);
  }
});
test('load of healthy data keeps no broken copy', () => {
  const s = mem(); const d = saveDay(fixture(), '2027-01-05', { weight: 79 }); save(d, s);
  assert.deepEqual(load(s), d);
  assert.equal(s.getItem(BROKEN_KEY), null);
});
