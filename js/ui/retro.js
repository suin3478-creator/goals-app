import { h, fmtHours, fmtMoney, fmtKg, monthLabel } from './dom.js';
import { STATE_LABEL } from '../status.js';
import { retroNumbers } from '../aggregate.js';
import { focusFor } from '../store.js';
import { SLOT_IDS } from '../defaults.js';
import { ymOf, nextYM } from '../dates.js';

const blank = () => ({ step: 1, done: false, keep: '', stuck: '', learned: '', nextFocus: null, drop: '', firstWeek: {}, numbers: null, frozen: false });
const validYM = (data, ym) => new RegExp(`^${data.year}-(0[1-9]|1[0-2])$`).test(ym || '');
const dash = v => (v == null ? '-' : v);

// 숫자 점검 한 줄에 들어갈 글자.
function numberText(id, n) {
  if (id === 'exam') return `${fmtHours(n.exam.hours)} / ${fmtHours(n.exam.target)}시간`;
  if (id === 'weight') return n.weight.first == null ? '-' : `${fmtKg(n.weight.first)} → ${fmtKg(n.weight.last)}kg`;
  if (id === 'books') return `${n.books.count}권 · 독후감 ${n.books.notes}`;
  if (id === 'income') return `월 ${fmtMoney(n.income.month)}원 · 누적 ${fmtMoney(n.income.year)}원`;
  if (id === 'money') {
    if (n.money.saving == null && n.money.spend == null && n.money.noDebt == null) return '-';
    const saving = n.money.target == null ? fmtMoney(n.money.saving) : `${fmtMoney(n.money.saving)} / ${fmtMoney(n.money.target)}`;
    return `저축 ${saving}만원 · 지출 ${dash(n.money.spend == null ? null : fmtMoney(n.money.spend))}만원 · 할부·대출 ${n.money.noDebt ? '없음' : '있음'}`;
  }
  if (id === 'cert') return `${fmtHours(n.cert.hours)}시간`;
  if (id === 'career') return `진행 ${n.career.open} · 완료 ${n.career.done}`;
  if (id === 'trip') return `계획 ${n.trip.planned ? '있음' : '없음'}`;
  return '';
}

function numbersList(data, numbers) {
  return h('div', { class: 'list' }, SLOT_IDS.map(id => h('div', { class: 'stat', dataset: { slot: id } },
    h('div', { class: 'grow' }, h('div', null, data.slots[id].name), h('div', { class: 'n' }, numberText(id, numbers))),
    h('span', { class: `chip chip-${numbers.status[id]}` }, STATE_LABEL[numbers.status[id]]))));
}

function monthList(ctx) {
  const { data, today } = ctx;
  const last = today.slice(0, 4) > String(data.year) ? 12 : today.slice(0, 4) < String(data.year) ? 0 : Number(today.slice(5, 7));
  const rows = [];
  for (let m = last; m >= 1; m--) {
    const ym = `${data.year}-${String(m).padStart(2, '0')}`;
    const done = !!data.retros[ym]?.done;
    rows.push(h('a', { class: 'row', href: done ? `#/retro/${ym}` : `#/retro/${ym}/edit` },
      h('span', { class: 'grow' }, monthLabel(ym)), h('span', { class: 'val' }, done ? '작성' : '')));
  }
  return h('section', { dataset: { view: 'retro' } }, h('div', { class: 'top' }, h('h1', null, '회고')), h('div', { class: 'list' }, rows));
}

export function render(ctx) {
  const { data, today } = ctx;
  const ym = ctx.params.ym;
  if (!validYM(data, ym)) return monthList(ctx);
  const retro = data.retros[ym];
  if (!retro?.done) return renderEdit(ctx);

  // 달이 끝난 뒤 처음 열 때 숫자를 고정한다.
  const r = retroNumbers(data, ym, today);
  if (r.frozen && !retro.frozen) ctx.saveQuiet({ ...data, retros: { ...data.retros, [ym]: { ...retro, numbers: r.numbers, frozen: true } } });

  const block = (label, text) => h('div', { class: 'field' }, h('span', null, label), h('div', { class: 'text-block' }, text || ''));
  const focusNames = (retro.nextFocus || []).map(id => data.slots[id]?.name).filter(Boolean).join(', ');
  const firstWeek = SLOT_IDS.filter(id => (retro.firstWeek?.[id]?.text || '').trim())
    .map(id => h('tr', null, h('td', null, data.slots[id].name), h('td', null, retro.firstWeek[id].text)));

  return h('section', { dataset: { view: 'retro' } },
    h('a', { class: 'back', href: '#/retro' }, '‹ 회고'),
    h('div', { class: 'top' }, h('h1', null, `${monthLabel(ym)} 회고`),
      h('button', { class: 'btn mini', type: 'button', onclick: () => ctx.go(`#/retro/${ym}/edit`) }, '수정')),
    h('div', { class: 'section' }, h('h2', null, '숫자 점검'), numbersList(data, r.numbers)),
    h('div', { class: 'section body-gap' }, h('h2', null, '돌아보기'),
      block('계속할 것', retro.keep), block('막힌 것과 원인', retro.stuck), block('배운 것 한 줄', retro.learned)),
    h('div', { class: 'section body-gap' }, h('h2', null, '다음 달'),
      block('집중 목표', focusNames), block('줄이거나 멈출 것', retro.drop),
      firstWeek.length > 0 && h('div', { class: 'field' }, h('span', null, '첫 주 행동'), h('table', { class: 'nums' }, h('tbody', null, firstWeek)))),
    h('button', { class: 'btn block', type: 'button', onclick: () => ctx.go('#/settings') }, '백업'));
}

export function renderEdit(ctx) {
  const { data, today } = ctx;
  const ym = ctx.params.ym;
  if (!validYM(data, ym) || ym > ymOf(today)) return monthList(ctx);
  const next = nextYM(ym);
  const get = () => ctx.data.retros[ym] || blank();
  const set = patch => ctx.saveQuiet({ ...ctx.data, retros: { ...ctx.data.retros, [ym]: { ...get(), ...patch } } });
  const retro = get();
  const step = [1, 2, 3].includes(retro.step) ? retro.step : 1;
  const goStep = n => { set({ step: n }); ctx.refresh(); scrollTo(0, 0); };

  const area = (name, label, hint, rows = 3) => h('label', { class: 'field' }, h('span', null, label),
    h('textarea', { name, rows: String(rows), placeholder: hint, oninput: e => set({ [name]: e.target.value }) }, retro[name] || ''));

  let body;
  let buttons;
  if (step === 1) {
    body = numbersList(data, retroNumbers(data, ym, today).numbers);
    buttons = [h('button', { class: 'btn primary', type: 'button', onclick: () => goStep(2) }, '다음')];
  } else if (step === 2) {
    body = h('div', { class: 'body-gap' }, area('keep', '계속할 것', '다음 달에도 이어갈 것'), area('stuck', '막힌 것과 원인', '무엇이 막혔고 왜 그랬는지'), area('learned', '배운 것 한 줄', '이번 달에 알게 된 것 하나', 1));
    buttons = [h('button', { class: 'btn', type: 'button', onclick: () => goStep(1) }, '이전'), h('button', { class: 'btn primary', type: 'button', onclick: () => goStep(3) }, '다음')];
  } else {
    let picked = [...(retro.nextFocus || focusFor(data, next))];
    const finish = h('button', { class: 'btn primary', type: 'button', onclick: onFinish }, '완료');
    const picks = h('div', { class: 'seg wrap' });
    const paint = () => {
      picks.replaceChildren(...SLOT_IDS.map(id => h('button', { type: 'button', dataset: { pick: id }, 'aria-pressed': String(picked.includes(id)), onclick: () => {
        picked = picked.includes(id) ? picked.filter(x => x !== id) : [...picked, id].slice(-2);
        set({ nextFocus: picked });
        paint();
      } }, data.slots[id].name)));
      finish.disabled = picked.length !== 2;
    };
    paint();
    const first = SLOT_IDS.map(id => h('label', { class: 'field' }, h('span', null, data.slots[id].name),
      h('input', { type: 'text', autocomplete: 'off', dataset: { first: id }, value: retro.firstWeek?.[id]?.text || '',
        oninput: e => { const fw = get().firstWeek || {}; set({ firstWeek: { ...fw, [id]: { text: e.target.value, done: fw[id]?.done || false } } }); } })));
    body = h('div', { class: 'body-gap' },
      h('div', { class: 'field' }, h('span', null, `${monthLabel(next)} 집중 목표 2개`), picks),
      h('label', { class: 'field' }, h('span', null, '줄이거나 멈출 것'), h('input', { type: 'text', name: 'drop', autocomplete: 'off', placeholder: '하나만', value: retro.drop || '', oninput: e => set({ drop: e.target.value }) })),
      h('h2', { style: 'margin-top:8px' }, `${monthLabel(next)} 첫 주에 할 행동 (목표마다 하나, 비워도 됨)`), first);
    buttons = [h('button', { class: 'btn', type: 'button', onclick: () => goStep(2) }, '이전'), finish];

    function onFinish() {
      if (picked.length !== 2) return;
      set({ nextFocus: picked, done: true, step: 3 });
      const r = retroNumbers(ctx.data, ym, today);
      set({ numbers: r.numbers, frozen: r.frozen });
      if (next.slice(0, 4) === String(data.year)) ctx.saveQuiet({ ...ctx.data, focus: { ...ctx.data.focus, [next]: picked } });
      ctx.go(`#/retro/${ym}`);
    }
  }

  return h('section', { class: 'has-savebar', dataset: { view: 'retro-edit' } },
    h('a', { class: 'back', href: '#/retro' }, '‹ 회고'),
    h('div', { class: 'top' }, h('h1', null, `${monthLabel(ym)} 회고`, h('span', { class: 'step' }, `${step} / 3 ${['숫자 점검', '돌아보기', '다음 달'][step - 1]}`))),
    body,
    h('div', { class: 'savebar' }, h('div', { class: 'btn-row' }, buttons)));
}
