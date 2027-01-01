import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarEvents, buildIcs } from '../js/ics.js';
import { fixture } from './fixture.js';

const NOW = new Date(Date.UTC(2027, 0, 1, 0, 0, 0));
test('default events', () => {
  const d = fixture(); d.slots.exam.name = '시험, 본';
  const ev = calendarEvents(d);
  assert.equal(ev.filter(e => e.uid.startsWith('retro-')).length, 12);
  assert.equal(ev.find(e => e.uid === 'retro-02@goals-app').date, '2027-02-27');
  assert.equal(ev.find(e => e.uid === 'exam@goals-app').alarms.length, 2);
  assert.equal(ev.find(e => e.uid === 'plan-02@goals-app').title, 'EX 심화');
  assert.equal(ev.filter(e => e.uid.startsWith('plan-')).length, 2);
  for (const k of ['trip', 'cert', 'cert-reg', 'exam-reg', 'daily', 'study-wd']) assert.equal(ev.some(e => e.uid === k + '@goals-app'), false);
});
test('optional events', () => {
  const d = fixture();
  d.calendar = { dailyReminder: true, reminderTime: '21:30', studyBlocks: true, studyTime: '20:00' };
  d.slots.trip = { ...d.slots.trip, choice: '산', date: '2027-12-18' };
  const ev = calendarEvents(d);
  assert.deepEqual(ev.find(e => e.uid === 'daily@goals-app').repeat, { byday: null, until: '2027-12-31' });
  const wd = ev.find(e => e.uid === 'study-wd@goals-app');
  assert.equal(wd.date, '2027-01-01'); assert.equal(wd.minutes, 120); assert.equal(wd.repeat.until, '2027-06-19');
  const we = ev.find(e => e.uid === 'study-we@goals-app');
  assert.equal(we.date, '2027-01-02'); assert.equal(we.minutes, 240);
  assert.equal(ev.find(e => e.uid === 'trip@goals-app').title, '산');
});
test('ics text format', () => {
  const d = fixture(); d.slots.exam.name = '시험, 본; 아주 긴 이름 '.repeat(6);
  d.calendar.dailyReminder = true;
  const text = buildIcs(d, { now: NOW });
  assert.ok(text.startsWith('BEGIN:VCALENDAR\r\n')); assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  assert.equal(text.includes('\n') && !/[^\r]\n/.test(text), true);
  for (const line of text.split('\r\n')) assert.ok(Buffer.byteLength(line, 'utf8') <= 75);
  assert.ok(text.includes('\\,') && text.includes('\\;'));
  assert.ok(text.includes('DTSTART;VALUE=DATE:20270620'));
  assert.ok(text.includes('DTEND;VALUE=DATE:20270621'));
  assert.ok(text.includes('BEGIN:VTIMEZONE'));
  assert.ok(text.includes('DTSTART;TZID=Asia/Seoul:20270101T210000'));
  assert.ok(text.includes('RRULE:FREQ=DAILY;UNTIL=20271231T145959Z'));
  assert.equal((text.match(/BEGIN:VEVENT/g) || []).length, (text.match(/END:VEVENT/g) || []).length);
  const unfolded = text.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('시험\\, 본\\; 아주 긴 이름'));
});
test('expandRepeats writes single events', () => {
  const d = fixture(); d.calendar.dailyReminder = true;
  const text = buildIcs(d, { now: NOW, expandRepeats: true });
  assert.equal(text.includes('RRULE'), false);
  assert.equal((text.match(/UID:daily-/g) || []).length, 365);
});
test('no timed events means no VTIMEZONE', () => {
  assert.equal(buildIcs(fixture(), { now: NOW }).includes('VTIMEZONE'), false);
});
test('day alarms ring at 9 in the morning, not at midnight', () => {
  const d = fixture(); d.slots.trip = { ...d.slots.trip, choice: '산', date: '2027-12-18' };
  const ev = calendarEvents(d);
  assert.deepEqual(ev.find(e => e.uid === 'exam@goals-app').alarms, ['-P6DT15H', '-PT15H']);
  assert.deepEqual(ev.find(e => e.uid === 'trip@goals-app').alarms, ['-PT15H']);
});
