import { STATE_LABEL } from '../status.js';

// 작은 DOM 헬퍼. h('div', { class: 'a', onclick: fn }, '글자', 자식...)
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  el.append(...children.flat(Infinity).filter(c => c != null && c !== false));
  return el;
}

export const statusChip = st => h('span', { class: `chip chip-${st.state}` }, STATE_LABEL[st.state]);

export const fmtHours = n => String(Math.round((n || 0) * 10) / 10);
export const fmtMoney = n => Math.round(n || 0).toLocaleString('ko-KR');
export const fmtKg = n => (Math.round(n * 10) / 10).toFixed(1);
export const fmtDate = ymd => `${Number(ymd.slice(5, 7))}월 ${Number(ymd.slice(8, 10))}일`;
export const monthLabel = ym => `${Number(ym.slice(5, 7))}월`;

// 시간 고르기: 버튼 0.5 / 1 / 1.5 / 2 / 3 과 직접 입력 칸. onChange(숫자 또는 null)
const HOUR_CHOICES = [0.5, 1, 1.5, 2, 3];
export function hoursPicker(value, onChange) {
  let current = value ?? null;
  const buttons = HOUR_CHOICES.map(n => h('button', { type: 'button', onclick: () => set(current === n ? null : n, true) }, String(n)));
  const input = h('input', { type: 'text', inputmode: 'decimal', name: 'hours', 'aria-label': '시간', placeholder: '직접', autocomplete: 'off',
    oninput: () => set(input.value.trim() === '' ? null : input.value, false) });
  function paint(fillInput) {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(current === HOUR_CHOICES[i])));
    if (fillInput) input.value = typeof current === 'number' && !HOUR_CHOICES.includes(current) ? String(current) : '';
  }
  function set(v, fillInput) {
    current = v;
    input.removeAttribute('aria-invalid');
    paint(fillInput);
    onChange(current);
  }
  paint(true);
  return h('div', { class: 'seg' }, buttons, input);
}
