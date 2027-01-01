import { h, hoursPicker } from './dom.js';
import { saveDay, addItem, parseNum, focusFor } from '../store.js';
import { ymOf } from '../dates.js';

const GROUPS = ['exam', 'weight', 'books', 'income', 'money', 'cert', 'career'];
const KINDS = [['cert', '자격증'], ['course', '교육'], ['output', '산출물']];

const field = (label, control) => h('label', { class: 'field' }, h('span', null, label), control);
const text = (name, value = '', extra = {}) => h('input', { type: 'text', name, value, autocomplete: 'off', ...extra });
const num = (name, value, extra = {}) => text(name, value == null ? '' : String(value), { inputmode: 'decimal', ...extra });

// 날짜를 바꿀 때, 방금 친 값을 다음 화면으로 넘긴다.
let carry = null;

// 숫자 칸 읽기. 빈 칸은 null, 숫자가 아니거나 범위를 벗어나면 bad.
function readNum(raw, { min = 0, max = Infinity } = {}) {
  const t = typeof raw === 'number' ? String(raw) : (raw || '').trim();
  if (t === '') return { value: null, bad: false };
  const n = parseNum(t.replace(/,(?=\d{3}(\D|$))/g, ''));
  return n == null || n < min || n > max ? { value: null, bad: true } : { value: n, bad: false };
}

export function render(ctx) {
  const { data, today } = ctx;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(ctx.params.date || '') && ctx.params.date <= today ? ctx.params.date : today;
  const ym = ymOf(date);
  const day = data.days[date] || {};
  const slots = data.slots;
  const carried = carry || {};
  carry = null;
  const state = { examHours: day.examHours ?? null, certHours: day.certHours ?? null };
  const touched = new Set(Object.keys(carried));
  for (const k of ['examHours', 'certHours']) if (k in carried) state[k] = carried[k];
  let moneyTouched = false;
  let saved = false;

  const lastWeight = Object.keys(data.days).filter(d => d < date && typeof data.days[d].weight === 'number').sort().pop();
  const moneyMonth = () => data.money[el.month.value] || {};
  const el = {
    examNote: text('examNote', day.examNote || ''),
    weight: num('weight', day.weight, { 'aria-label': slots.weight.name, placeholder: lastWeight ? String(data.days[lastWeight].weight) : '' }),
    certNote: text('certNote', day.certNote || ''),
    title: text('title'),
    finished: h('input', { type: 'date', name: 'finished', value: date, max: today }),
    note: h('textarea', { name: 'note', rows: '3' }),
    amount: text('amount', '', { inputmode: 'numeric' }),
    memo: text('memo'),
    month: h('select', { name: 'month', onchange: () => fillMoney() },
      Array.from({ length: 12 }, (_, i) => { const v = `${data.year}-${String(i + 1).padStart(2, '0')}`; return h('option', { value: v }, `${i + 1}월`); })),
    spend: num('spend'),
    saving: num('saving'),
    noDebt: h('input', { type: 'checkbox', name: 'noDebt' }),
    careerTitle: text('careerTitle'),
    kind: h('select', { name: 'kind' }, KINDS.map(([v, label]) => h('option', { value: v }, label))),
    careerDone: h('input', { type: 'checkbox', name: 'careerDone' }),
  };
  el.month.value = ym.slice(0, 4) === String(data.year) ? ym : `${data.year}-01`;
  function fillMoney() {
    const rec = moneyMonth();
    el.spend.value = rec.spend ?? '';
    el.saving.value = rec.saving ?? '';
    el.noDebt.checked = !!rec.noDebt;
    moneyTouched = false;
  }
  fillMoney();
  for (const k of ['spend', 'saving', 'noDebt']) el[k].addEventListener('input', () => { moneyTouched = true; });

  // 친 값 기억하기와 오류 표시 지우기
  const SIMPLE = ['examNote', 'weight', 'certNote', 'title', 'note', 'amount', 'memo', 'careerTitle'];
  for (const k of SIMPLE) {
    if (k in carried) el[k].value = carried[k];
    el[k].addEventListener('input', () => { touched.add(k); el[k].removeAttribute('aria-invalid'); });
  }
  for (const k of ['spend', 'saving']) el[k].addEventListener('input', () => el[k].removeAttribute('aria-invalid'));

  const bodies = {
    exam: () => [h('div', { class: 'label' }, '공부한 시간'), hoursPicker(state.examHours, v => { state.examHours = v; touched.add('examHours'); }), field('진도 (선택)', el.examNote)],
    weight: () => [field('체중 (kg)', el.weight)],
    books: () => [field('다 읽은 책 제목', el.title), field('완독일', el.finished), field('독후감', el.note)],
    income: () => [field('금액 (원, 없으면 0)', el.amount), field('한 일', el.memo)],
    money: () => [field('월', el.month), h('div', { class: 'inline' }, field('지출 (만원)', el.spend), field('저축 (만원)', el.saving)),
      h('label', { class: 'checkline' }, el.noDebt, h('span', null, '할부·대출·마이너스통장 새로 안 씀'))],
    cert: () => [h('div', { class: 'label' }, '공부한 시간'), hoursPicker(state.certHours, v => { state.certHours = v; touched.add('certHours'); }), field('메모 (선택)', el.certNote)],
    career: () => [field('자격증, 교육, 산출물 이름', el.careerTitle), field('종류', el.kind), h('label', { class: 'checkline' }, el.careerDone, h('span', null, '완료'))],
  };

  const examOver = !!slots.exam.examDate && today > slots.exam.examDate;
  const available = GROUPS.filter(g => !(g === 'exam' && examOver));
  const focus = focusFor(data, ymOf(today)).filter(g => available.includes(g));
  const asked = available.includes(ctx.params.open) ? [ctx.params.open] : [];
  const open = [...new Set([...asked, ...focus, 'weight'])];
  const order = [...open, ...available.filter(g => !open.includes(g))];

  const groups = order.map(g => h('details', { class: 'group', dataset: { group: g }, open: open.includes(g) },
    h('summary', null, slots[g].name), h('div', { class: 'body' }, bodies[g]())));

  const groupEl = g => groups[order.indexOf(g)];
  const hoursInput = g => groupEl(g)?.querySelector('input[name=hours]');

  function onSave() {
    if (saved) return;
    // 먼저 숫자 칸을 모두 검사한다. 하나라도 잘못됐으면 아무것도 저장하지 않는다.
    const checks = [
      [el.weight, readNum(el.weight.value, { min: 20, max: 400 })],
      [hoursInput('exam'), readNum(available.includes('exam') ? state.examHours : null, { max: 24 })],
      [hoursInput('cert'), readNum(state.certHours, { max: 24 })],
      [el.amount, readNum(el.amount.value)],
      [el.spend, readNum(el.spend.value)],
      [el.saving, readNum(el.saving.value)],
    ];
    const bad = checks.filter(([, r]) => r.bad).map(([input]) => input).filter(Boolean);
    if (bad.length) {
      for (const input of bad) { input.setAttribute('aria-invalid', 'true'); input.closest('details').open = true; }
      bad[0].scrollIntoView({ block: 'center' });
      return;
    }
    const [weight, examHours, certHours, amount, spend, saving] = checks.map(([, r]) => r.value);

    let next = ctx.data;
    const patch = { weight, certHours, certNote: el.certNote.value.trim() };
    if (available.includes('exam')) Object.assign(patch, { examHours, examNote: el.examNote.value.trim() });
    next = saveDay(next, date, patch);

    const title = el.title.value.trim();
    if (title) next = addItem(next, 'books', { title, finished: el.finished.value || date, note: el.note.value.trim() });

    if (amount != null) next = addItem(next, 'income', { date, amount, memo: el.memo.value.trim() });

    if (moneyTouched) {
      const money = { ...next.money };
      if (spend == null && saving == null && !el.noDebt.checked) delete money[el.month.value];
      else money[el.month.value] = { spend, saving, noDebt: el.noDebt.checked };
      next = { ...next, money };
    }

    const careerTitle = el.careerTitle.value.trim();
    if (careerTitle) next = addItem(next, 'career', { title: careerTitle, kind: el.kind.value, done: el.careerDone.checked, updated: date });

    saved = true;
    ctx.saveQuiet(next);
    ctx.go('#/');
  }

  function onDate(e) {
    const v = e.target.value;
    if (!v || v > today) { e.target.value = date; return; }
    carry = {};
    for (const k of touched) carry[k] = k in state ? state[k] : el[k].value;
    ctx.go(`#/record/${v}`);
  }

  return h('section', { class: 'has-savebar', dataset: { view: 'record' } },
    h('label', { class: 'field', style: 'margin-bottom:14px' }, h('span', null, '기록할 날짜'),
      h('input', { type: 'date', name: 'date', value: date, max: today, 'aria-label': '날짜', onchange: onDate })),
    groups,
    h('div', { class: 'savebar' }, h('button', { class: 'btn primary', type: 'button', onclick: onSave }, '저장')));
}
