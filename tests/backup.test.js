import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backupFileName, exportText, parseBackup } from '../js/backup.js';
import { fixture } from './fixture.js';

test('round trip', () => {
  const d = fixture(); d.days['2027-01-05'] = { weight: 79 }; d.days['2027-01-09'] = { examHours: 1 };
  const r = parseBackup(exportText(d));
  assert.equal(r.ok, true); assert.deepEqual(r.data, d);
  assert.deepEqual(r.summary, { days: 2, lastDate: '2027-01-09' });
});
test('rejects wrong files', () => {
  for (const bad of ['', 'BEGIN:VCALENDAR\r\nEND:VCALENDAR', '[]', 'null', '42', '{"a":1}', '{"version":1}',
    '{"version":99,"slots":{"exam":{}}}', '{"version":"1","slots":{"exam":{}}}', '{"version":1,"slots":{"zzz":{}}}'])
    assert.deepEqual(parseBackup(bad), { ok: false });
});
test('old backup with missing fields is filled in', () => {
  const r = parseBackup('{"version":1,"slots":{"weight":{"start":80}}}');
  assert.equal(r.ok, true); assert.equal(r.data.slots.weight.start, 80);
  assert.equal(r.data.slots.books.name, '책'); assert.deepEqual(r.summary, { days: 0, lastDate: null });
});
test('file name', () => { assert.equal(backupFileName('2027-01-31'), 'goals-backup-20270131.json'); });
test('backup with malformed items is repaired on import', () => {
  const r = parseBackup('{"version":1,"slots":{"exam":{}},"career":[{"title":"x"}],"days":{"2027-01-07":null}}');
  assert.equal(r.ok, true); assert.deepEqual(r.data.career, []); assert.deepEqual(r.data.days, {});
});
