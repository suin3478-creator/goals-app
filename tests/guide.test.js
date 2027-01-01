import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statusReason, slotLine, nextEvents, setupNeeds } from '../js/guide.js';
import { encodeSetup, decodeSetup } from '../js/backup.js';
import { emptyData } from '../js/defaults.js';
import { fixture } from './fixture.js';

test('statusReason says why a goal is behind', () => {
  const d = fixture();
  assert.equal(statusReason(d, 'exam', '2027-01-07'), '어제까지 6시간 부족');
  d.days['2027-01-05'] = { examHours: 2.5 };
  assert.equal(statusReason(d, 'exam', '2027-01-07'), '어제까지 3.5시간 부족');
  assert.equal(statusReason(d, 'weight', '2027-01-07'), '최근 7일 기록 없음');
  d.days['2027-01-07'] = { weight: 92.5 };
  assert.equal(statusReason(d, 'weight', '2027-01-07'), '페이스보다 2.6kg 위');
  assert.equal(statusReason(d, 'money', '2027-02-10'), '1월 저축 기록 없음');
  d.money['2027-01'] = { spend: 100, saving: 30, noDebt: true };
  assert.equal(statusReason(d, 'money', '2027-02-10'), '1월 저축 목표 미달');
  assert.equal(statusReason(d, 'retro', '2027-02-10'), '1월 회고 미작성');
  assert.equal(statusReason(d, 'books', '2027-03-11'), '10권 밀림');
  assert.equal(statusReason(d, 'career', '2027-03-05'), '60일간 진행 없음');
  assert.equal(statusReason(d, 'income', '2027-03-05'), '두 달간 기록 없음');
  assert.equal(statusReason(d, 'trip', '2027-12-02'), '종류와 날짜 미정');
});
test('statusReason is empty when on track or set by hand', () => {
  const d = fixture();
  assert.equal(statusReason(d, 'books', '2027-01-07'), '');
  d.slots.exam.status = 'warn';
  assert.equal(statusReason(d, 'exam', '2027-01-07'), '');
});
test('slotLine gives one line and an action per goal', () => {
  const d = fixture();
  assert.deepEqual(slotLine(d, 'books', '2027-01-07'), { text: '이번 달 4권 중 0권', action: { label: '책 추가', group: 'books' } });
  assert.deepEqual(slotLine(d, 'career', '2027-01-07'), { text: '진행 중인 항목 없음', action: { label: '항목 추가', group: 'career' } });
  assert.deepEqual(slotLine(d, 'money', '2027-01-07'), { text: '1월 저축은 월말에 기록', action: { label: '기록', group: 'money' } });
  assert.deepEqual(slotLine(d, 'money', '2027-02-03'), { text: '1월 저축 기록 필요', action: { label: '기록', group: 'money' } });
  assert.deepEqual(slotLine(d, 'income', '2027-01-07'), { text: '누적 0원', action: { label: '수익 추가', group: 'income' } });
  assert.deepEqual(slotLine(d, 'retro', '2027-01-07'), { text: '다음 회고 1월 30일', action: null });
  assert.deepEqual(slotLine(d, 'trip', '2027-01-07'), { text: '미정', action: null });
  assert.deepEqual(slotLine(d, 'cert', '2027-01-07'), { text: '이번 주 0 / 7시간', action: null });
  d.slots.cert.status = 'paused'; d.slots.cert.pausedUntil = '2027-07-01';
  assert.deepEqual(slotLine(d, 'cert', '2027-01-07'), { text: '7월부터', action: null });
  d.money['2027-01'] = { spend: 100, saving: 50, noDebt: true };
  assert.equal(slotLine(d, 'money', '2027-01-20').text, '1월 저축 50 / 50만원');
  d.books.push({ id: 'a', title: 't', finished: '2027-01-05', note: '' });
  assert.equal(slotLine(d, 'books', '2027-01-07').text, '이번 달 4권 중 1권');
});
test('nextEvents lists the nearest dated events', () => {
  const d = fixture();
  assert.deepEqual(nextEvents(d, '2027-01-07', 2), [{ date: '2027-01-30', title: '월말 회고' }, { date: '2027-02-27', title: '월말 회고' }]);
  d.slots.exam.regDeadline = '2027-01-20';
  assert.deepEqual(nextEvents(d, '2027-01-07', 1), [{ date: '2027-01-20', title: '시험 공부 접수 마감' }]);
  assert.equal(nextEvents(d, '2027-06-19', 1)[0].title, '시험 공부');
});
test('setupNeeds lists values the home screen should ask for', () => {
  assert.deepEqual(setupNeeds(emptyData()), ['weight', 'saving']);
  assert.deepEqual(setupNeeds(fixture()), []);
});
test('setup link round-trips and rejects garbage', () => {
  const d = fixture();
  const code = encodeSetup(d);
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodeSetup(code), d);
  assert.equal(decodeSetup('not-a-setup'), null);
  assert.equal(decodeSetup(''), null);
});
