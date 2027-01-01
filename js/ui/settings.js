import { h, monthLabel } from './dom.js';
import { parseNum, focusFor, BROKEN_KEY } from '../store.js';
import { backupFileName, exportText, parseBackup } from '../backup.js';
import { buildIcs } from '../ics.js';
import { SLOT_IDS } from '../defaults.js';
import { ymOf, nextYM } from '../dates.js';

// 휴대폰에서는 공유 창으로, 안 되면 내려받기로 파일을 내보낸다.
export async function shareOrDownload(fileName, text, mime) {
  const file = new File([text], fileName, { type: mime });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: fileName });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const field = (label, control) => h('label', { class: 'field' }, h('span', null, label), control);

export function render(ctx) {
  const { today } = ctx;
  const data = ctx.data;
  const setSlot = (id, patch) => ctx.saveQuiet({ ...ctx.data, slots: { ...ctx.data.slots, [id]: { ...ctx.data.slots[id], ...patch } } });

  // 칸 하나의 값에 묶인 입력.
  const input = (id, key, kind) => {
    const v = data.slots[id][key];
    if (kind === 'check') return h('input', { type: 'checkbox', name: key, checked: !!v, onchange: e => setSlot(id, { [key]: e.target.checked }) });
    if (kind === 'date') return h('input', { type: 'date', name: key, value: v || '', onchange: e => setSlot(id, { [key]: e.target.value || null }) });
    if (kind === 'num') return h('input', { type: 'text', inputmode: 'decimal', name: key, value: v ?? '', autocomplete: 'off',
      onchange: e => { const n = parseNum(e.target.value.replace(/,(?=\d{3})/g, '')); setSlot(id, { [key]: n }); e.target.value = n ?? ''; } });
    if (kind === 'list') return h('input', { type: 'text', name: key, value: (v || []).join(', '), autocomplete: 'off',
      onchange: e => { setSlot(id, { [key]: e.target.value.split(',').map(s => s.trim()).filter(Boolean) }); ctx.refresh(); } });
    return h('input', { type: 'text', name: key, value: v || '', autocomplete: 'off', onchange: e => setSlot(id, { [key]: e.target.value.trim() || (key === 'name' ? data.slots[id].name : '') }) });
  };
  const choice = id => h('select', { name: 'choice', onchange: e => setSlot(id, { choice: e.target.value || null }) },
    h('option', { value: '' }, '미정'),
    data.slots[id].options.map(o => h('option', { value: o, selected: data.slots[id].choice === o }, o)));
  const check = (id, key, label) => h('label', { class: 'checkline' }, input(id, key, 'check'), h('span', null, label));
  const pair = (...fields) => h('div', { class: 'inline' }, fields);

  const exam = data.slots.exam;
  const extra = {
    exam: () => [
      pair(field('짧은 이름', input('exam', 'short')), field('시험일', input('exam', 'examDate', 'date'))),
      pair(field('평일 시간', input('exam', 'weekdayHours', 'num')), field('주말 시간', input('exam', 'weekendHours', 'num'))),
      field('접수 마감', input('exam', 'regDeadline', 'date')), check('exam', 'regDone', '접수 완료'),
      exam.examDate && today > exam.examDate && field('결과', h('div', { class: 'seg' }, [['pass', '합격'], ['fail', '불합격']].map(([v, label]) =>
        h('button', { type: 'button', 'aria-pressed': String(exam.result === v), onclick: () => { setSlot('exam', { result: ctx.data.slots.exam.result === v ? null : v }); ctx.refresh(); } }, label)))),
      h('details', { class: 'group' }, h('summary', null, '월별 계획'), h('div', { class: 'body' },
        Array.from({ length: 12 }, (_, i) => field(`${i + 1}월`, h('input', { type: 'text', name: `plan-${i + 1}`, value: exam.monthPlans?.[String(i + 1)] || '', autocomplete: 'off',
          onchange: e => { const plans = { ...ctx.data.slots.exam.monthPlans }; const t = e.target.value.trim(); if (t) plans[String(i + 1)] = t; else delete plans[String(i + 1)]; setSlot('exam', { monthPlans: plans }); } }))))),
    ],
    cert: () => [
      pair(field('종목', choice('cert')), field('시험일', input('cert', 'examDate', 'date'))),
      field('선택지', input('cert', 'options', 'list')),
      pair(field('주간 시간', input('cert', 'weeklyHours', 'num')), field('접수 마감', input('cert', 'regDeadline', 'date'))),
      check('cert', 'regDone', '접수 완료'),
    ],
    weight: () => [pair(field('시작 (kg)', input('weight', 'start', 'num')), field('목표 (kg)', input('weight', 'target', 'num')))],
    trip: () => [pair(field('종류', choice('trip')), field('날짜', input('trip', 'date', 'date'))), field('선택지', input('trip', 'options', 'list'))],
    books: () => [pair(field('상반기 주당 권수', input('books', 'perWeekH1', 'num')), field('하반기 주당 권수', input('books', 'perWeekH2', 'num')))],
    money: () => [field('월 목표 저축액 (만원)', input('money', 'savingTarget', 'num'))],
  };
  const slotCards = SLOT_IDS.map(id => h('div', { class: 'card', dataset: { slot: id } },
    h('div', { class: 'body-gap' }, field('이름', input(id, 'name')), extra[id]?.())));

  // 가져오기와 백업
  const importBox = h('div', { class: 'import-box' });
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const r = parseBackup(await file.text());
    if (!r.ok) { importBox.replaceChildren(h('div', { class: 'err' }, '읽을 수 없는 파일')); return; }
    importBox.replaceChildren(
      h('div', { class: 'note' }, `기록 ${r.summary.days}일 · 마지막 ${r.summary.lastDate || '-'}`),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => ctx.setData(r.data) }, '바꾸기'),
        h('button', { class: 'btn', type: 'button', onclick: () => importBox.replaceChildren() }, '취소')));
  } });
  const onBackup = async () => {
    ctx.saveQuiet({ ...ctx.data, lastBackup: today });
    await shareOrDownload(backupFileName(today), exportText(ctx.data), 'application/json');
  };

  // 집중 목표
  const focusBlock = ym => {
    let picked = [...focusFor(ctx.data, ym)];
    const box = h('div', { class: 'seg wrap', dataset: { focus: ym } });
    const paint = () => box.replaceChildren(...SLOT_IDS.map(id => h('button', { type: 'button', dataset: { pick: id }, 'aria-pressed': String(picked.includes(id)), onclick: () => {
      if (picked.includes(id)) picked = picked.filter(x => x !== id);
      else picked = [...picked, id].slice(-2);
      if (picked.length === 2) ctx.saveQuiet({ ...ctx.data, focus: { ...ctx.data.focus, [ym]: picked } });
      paint();
    } }, ctx.data.slots[id].name)));
    paint();
    return field(monthLabel(ym), box);
  };
  const ym = ymOf(today);
  const focusMonths = [ym, nextYM(ym)].filter(m => m.slice(0, 4) === String(data.year));

  // 캘린더
  const cal = data.calendar;
  const setCal = patch => ctx.saveQuiet({ ...ctx.data, calendar: { ...ctx.data.calendar, ...patch } });
  const calCheck = (key, label) => h('label', { class: 'checkline' }, h('input', { type: 'checkbox', name: key, checked: cal[key], onchange: e => setCal({ [key]: e.target.checked }) }), h('span', null, label));
  const calTime = (key, label) => h('input', { type: 'time', name: key, value: cal[key], 'aria-label': label, onchange: e => { if (e.target.value) setCal({ [key]: e.target.value }); } });
  const expand = h('input', { type: 'checkbox', name: 'expand' });

  return h('section', { dataset: { view: 'settings' } },
    h('div', { class: 'btn-row', style: 'margin-bottom:8px' },
      h('button', { class: 'btn', type: 'button', onclick: () => fileInput.click() }, '가져오기'),
      h('button', { class: 'btn', type: 'button', onclick: onBackup }, '백업')),
    fileInput, importBox,
    localStorage.getItem(BROKEN_KEY) != null && h('button', { class: 'btn block', type: 'button', style: 'margin-top:8px',
      onclick: () => shareOrDownload('goals-old.txt', localStorage.getItem(BROKEN_KEY), 'text/plain') }, '이전 기록 내보내기'),
    focusMonths.length > 0 && h('div', { class: 'section', style: 'margin-top:18px' }, h('h2', null, '집중 목표 (달마다 2개)'), h('div', { class: 'card' }, h('div', { class: 'body-gap' }, focusMonths.map(focusBlock)))),
    h('div', { class: 'section' }, h('h2', null, '캘린더로 보내기'), h('div', { class: 'card' }, h('div', { class: 'body-gap' },
      h('div', { class: 'note' }, '시험일, 월말 회고, 접수 마감이 들어갑니다. 받은 파일을 PC 네이버 캘린더에서 가져옵니다.'),
      h('div', { class: 'inline' }, calCheck('dailyReminder', '매일 기록 알림'), calTime('reminderTime', '알림 시각')),
      h('div', { class: 'inline' }, calCheck('studyBlocks', '공부 시간'), calTime('studyTime', '시작 시각')),
      h('label', { class: 'checkline' }, expand, h('span', null, '반복을 낱개로')),
      h('button', { class: 'btn', type: 'button', onclick: () => shareOrDownload('goals-calendar.ics', buildIcs(ctx.data, { now: new Date(), expandRepeats: expand.checked }), 'text/calendar') }, '캘린더 파일')))),
    h('div', { class: 'section' }, h('h2', null, '목표별 이름과 기준'), slotCards));
}
