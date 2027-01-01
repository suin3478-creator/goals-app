import { addDays, eachDay, isWeekend, lastSaturday, parseYMD } from './dates.js';

const DOMAIN = '@goals-app';
const TZID = 'Asia/Seoul';
const pad = n => String(n).padStart(2, '0');
// 종일 일정은 00시 기준이라, 7일 전과 하루 전 오전 9시에 울리도록 맞춘다.
const DAY_ALARMS = ['-P6DT15H', '-PT15H'];
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

// 데이터에서 캘린더에 넣을 일정 목록을 만든다. 값이 없는 것은 만들지 않는다.
export function calendarEvents(data) {
  const { exam, cert, retro, trip } = data.slots;
  const y = data.year;
  const out = [];
  const allDay = (key, title, date, alarms) => {
    if (date) out.push({ uid: key + DOMAIN, title, date, time: null, minutes: null, alarms, repeat: null });
  };
  const certTitle = cert.choice || cert.name;

  allDay('exam', exam.name, exam.examDate, DAY_ALARMS);
  allDay('exam-reg', `${exam.name} 접수 마감`, exam.regDeadline, DAY_ALARMS);
  allDay('cert', certTitle, cert.examDate, DAY_ALARMS);
  allDay('cert-reg', `${certTitle} 접수 마감`, cert.regDeadline, DAY_ALARMS);
  for (let m = 1; m <= 12; m++) {
    allDay(`retro-${pad(m)}`, retro.name, lastSaturday(`${y}-${pad(m)}`), ['PT10H']);
  }
  for (let m = 1; m <= 12; m++) {
    const plan = (exam.monthPlans?.[String(m)] || '').trim();
    if (plan) allDay(`plan-${pad(m)}`, `${exam.short || exam.name} ${plan}`, `${y}-${pad(m)}-01`, []);
  }
  allDay('trip', trip.choice || trip.name, trip.date, ['-PT15H']);

  const cal = data.calendar;
  if (cal.dailyReminder) {
    out.push({ uid: 'daily' + DOMAIN, title: '기록', date: `${y}-01-01`, time: cal.reminderTime, minutes: 0, alarms: ['PT0M'], repeat: { byday: null, until: `${y}-12-31` } });
  }
  if (cal.studyBlocks && exam.examDate) {
    const until = addDays(exam.examDate, -1);
    const first = weekend => eachDay(`${y}-01-01`, `${y}-01-07`).find(d => isWeekend(d) === weekend);
    const block = (key, weekend, hours, byday) => {
      const date = first(weekend);
      if (hours > 0 && date <= until) out.push({ uid: key + DOMAIN, title: exam.name, date, time: cal.studyTime, minutes: Math.round(hours * 60), alarms: [], repeat: { byday, until } });
    };
    block('study-wd', false, exam.weekdayHours, ['MO', 'TU', 'WE', 'TH', 'FR']);
    block('study-we', true, exam.weekendHours, ['SA', 'SU']);
  }
  return out;
}

const esc = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const compact = ymd => ymd.replace(/-/g, '');

// 한 줄을 UTF-8 75바이트 이하로 접는다. 글자 중간은 자르지 않는다.
function fold(line) {
  const enc = new TextEncoder();
  const out = [];
  let cur = '';
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > limit) {
      out.push(cur);
      cur = ' ';
      bytes = 1;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out;
}

function addMinutes(date, time, minutes) {
  const [h, m] = time.split(':').map(Number);
  const d = parseYMD(date);
  d.setHours(h, m + minutes, 0, 0);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

// 그 날 23:59:59 (한국 시간)을 UTC로.
const untilUtc = ymd => `${compact(ymd)}T145959Z`;

function expand(ev) {
  if (!ev.repeat) return [ev];
  return eachDay(ev.date, ev.repeat.until)
    .filter(d => !ev.repeat.byday || ev.repeat.byday.includes(BYDAY[parseYMD(d).getDay()]))
    .map(d => ({ ...ev, uid: ev.uid.replace('@', `-${compact(d)}@`), date: d, repeat: null }));
}

export function buildIcs(data, { now = new Date(), expandRepeats = false } = {}) {
  let events = calendarEvents(data);
  if (expandRepeats) events = events.flatMap(expand);
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//goals-app//KO', 'CALSCALE:GREGORIAN'];
  if (events.some(e => e.time)) {
    lines.push('BEGIN:VTIMEZONE', `TZID:${TZID}`, 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0900', 'TZOFFSETTO:+0900', 'TZNAME:KST', 'END:STANDARD', 'END:VTIMEZONE');
  }
  for (const ev of events) {
    lines.push('BEGIN:VEVENT', `UID:${ev.uid}`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(ev.title)}`);
    if (ev.time) {
      lines.push(`DTSTART;TZID=${TZID}:${addMinutes(ev.date, ev.time, 0)}`);
      if (ev.minutes > 0) lines.push(`DTEND;TZID=${TZID}:${addMinutes(ev.date, ev.time, ev.minutes)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compact(ev.date)}`, `DTEND;VALUE=DATE:${compact(addDays(ev.date, 1))}`);
    }
    if (ev.repeat) {
      const freq = ev.repeat.byday ? `FREQ=WEEKLY;BYDAY=${ev.repeat.byday.join(',')}` : 'FREQ=DAILY';
      lines.push(`RRULE:${freq};UNTIL=${untilUtc(ev.repeat.until)}`);
    }
    for (const trigger of ev.alarms) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(ev.title)}`, `TRIGGER:${trigger}`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.flatMap(fold).join('\r\n') + '\r\n';
}
