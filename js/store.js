import { emptyData, SLOT_IDS, DATA_VERSION } from './defaults.js';

export const STORAGE_KEY = 'goals-app-data';
export const BROKEN_KEY = 'goals-app-broken';

const LISTS = ['books', 'income', 'career'];
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isYM = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const str = v => (typeof v === 'string' ? v : '');
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function parseNum(text) {
  if (typeof text === 'number') return Number.isFinite(text) && text >= 0 ? text : null;
  if (typeof text !== 'string') return null;
  const t = text.trim().replace(',', '.');
  if (!/^\d+(\.\d*)?$/.test(t)) return null;
  return Number(t);
}

// 칸 필드별 검사. 맞지 않으면 기본값을 쓴다.
const SLOT_FIELD = {
  name: (v, def) => (typeof v === 'string' && v.trim() ? v : def),
  short: (v, def) => (typeof v === 'string' ? v : def),
  status: (v, def) => (['auto', 'ok', 'warn', 'paused'].includes(v) ? v : def),
  result: v => (v === 'pass' || v === 'fail' ? v : null),
  choice: v => (typeof v === 'string' && v ? v : null),
  options: v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x) : []),
  monthPlans: v => (isObj(v) ? Object.fromEntries(Object.entries(v).filter(([k, x]) => /^([1-9]|1[0-2])$/.test(k) && typeof x === 'string' && x)) : {}),
};
const DATE_FIELDS = ['pausedUntil', 'examDate', 'regDeadline', 'date'];
const NUM_FIELDS = ['weekdayHours', 'weekendHours', 'weeklyHours', 'perWeekH1', 'perWeekH2'];
const NULLABLE_NUM_FIELDS = ['start', 'target', 'savingTarget'];
const BOOL_FIELDS = ['regDone', 'passed', 'done'];

function cleanSlot(def, raw) {
  const out = { ...def };
  for (const key of Object.keys(def)) {
    if (!(key in raw)) continue;
    const v = raw[key];
    if (SLOT_FIELD[key]) out[key] = SLOT_FIELD[key](v, def[key]);
    else if (DATE_FIELDS.includes(key)) out[key] = isDate(v) ? v : null;
    else if (NUM_FIELDS.includes(key)) out[key] = parseNum(v) ?? def[key];
    else if (NULLABLE_NUM_FIELDS.includes(key)) out[key] = parseNum(v);
    else if (BOOL_FIELDS.includes(key)) out[key] = typeof v === 'boolean' ? v : def[key];
  }
  return out;
}

const validFocus = v => Array.isArray(v) && v.length === 2 && v[0] !== v[1] && v.every(id => SLOT_IDS.includes(id));

// 옛 데이터나 모양이 어긋난 데이터를 현재 구조로 맞춘다.
// lossy: 읽을 수 없어서 버린 것이 있으면 true.
export function migrateReport(raw) {
  const d = emptyData();
  if (!isObj(raw)) return { data: d, lossy: true };
  let lossy = false;
  const drop = () => { lossy = true; };
  const section = (key, test) => {
    if (raw[key] === undefined) return null;
    if (!test(raw[key])) { drop(); return null; }
    return raw[key];
  };

  if (Number.isInteger(raw.year)) d.year = raw.year;

  const slots = section('slots', isObj);
  if (slots) for (const id of SLOT_IDS) if (isObj(slots[id])) d.slots[id] = cleanSlot(d.slots[id], slots[id]);

  const fd = section('focusDefault', isObj);
  if (fd) for (const half of ['h1', 'h2']) if (validFocus(fd[half])) d.focusDefault[half] = fd[half];

  const focus = section('focus', isObj);
  if (focus) for (const [ym, v] of Object.entries(focus)) { if (isYM(ym) && validFocus(v)) d.focus[ym] = v; else drop(); }

  const days = section('days', isObj);
  if (days) {
    for (const [ymd, v] of Object.entries(days)) {
      if (!isDate(ymd) || !isObj(v)) { drop(); continue; }
      const day = {};
      for (const k of ['examHours', 'certHours', 'weight']) { const n = parseNum(v[k]); if (n != null) day[k] = n; }
      for (const k of ['examNote', 'certNote']) if (typeof v[k] === 'string' && v[k]) day[k] = v[k];
      if (Object.keys(day).length) d.days[ymd] = day;
    }
  }

  const list = (key, clean) => {
    const arr = section(key, Array.isArray);
    if (!arr) return;
    for (const x of arr) {
      const item = isObj(x) ? clean(x) : null;
      if (item) d[key].push({ ...item, id: typeof x.id === 'string' && x.id ? x.id : newId() });
      else drop();
    }
  };
  list('books', x => (str(x.title).trim() && isDate(x.finished) ? { title: x.title, finished: x.finished, note: str(x.note) } : null));
  list('income', x => (isDate(x.date) && parseNum(x.amount) != null ? { date: x.date, amount: parseNum(x.amount), memo: str(x.memo) } : null));
  list('career', x => (str(x.title).trim() && isDate(x.updated)
    ? { title: x.title, kind: ['cert', 'course', 'output'].includes(x.kind) ? x.kind : 'output', done: x.done === true, updated: x.updated } : null));

  const money = section('money', isObj);
  if (money) for (const [ym, v] of Object.entries(money)) {
    if (isYM(ym) && isObj(v)) d.money[ym] = { spend: parseNum(v.spend), saving: parseNum(v.saving), noDebt: !!v.noDebt };
    else drop();
  }

  const retros = section('retros', isObj);
  if (retros) for (const [ym, v] of Object.entries(retros)) {
    if (!isYM(ym) || !isObj(v)) { drop(); continue; }
    const firstWeek = {};
    if (isObj(v.firstWeek)) for (const id of SLOT_IDS) if (isObj(v.firstWeek[id])) firstWeek[id] = { text: str(v.firstWeek[id].text), done: v.firstWeek[id].done === true };
    d.retros[ym] = {
      ...v, done: v.done === true, keep: str(v.keep), stuck: str(v.stuck), learned: str(v.learned), drop: str(v.drop),
      nextFocus: validFocus(v.nextFocus) ? v.nextFocus : null, firstWeek,
      numbers: isObj(v.numbers) && isObj(v.numbers.status) ? v.numbers : null,
      frozen: v.frozen === true && isObj(v.numbers) && isObj(v.numbers.status),
    };
  }

  const cal = section('calendar', isObj);
  if (cal) {
    for (const k of ['dailyReminder', 'studyBlocks']) if (typeof cal[k] === 'boolean') d.calendar[k] = cal[k];
    for (const k of ['reminderTime', 'studyTime']) if (typeof cal[k] === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(cal[k])) d.calendar[k] = cal[k];
  }
  if (isDate(raw.lastBackup)) d.lastBackup = raw.lastBackup;
  d.version = DATA_VERSION;
  return { data: d, lossy };
}

export const migrate = raw => migrateReport(raw).data;

// 읽다가 버린 것이 있으면 원문을 따로 남긴다.
function keepOriginal(storage, text) {
  const existing = storage.getItem(BROKEN_KEY);
  if (existing === text) return;
  storage.setItem(existing == null ? BROKEN_KEY : `${BROKEN_KEY}-${Date.now()}`, text);
}

export function load(storage = localStorage) {
  const text = storage.getItem(STORAGE_KEY);
  if (text == null) return emptyData();
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    keepOriginal(storage, text);
    return emptyData();
  }
  const { data, lossy } = migrateReport(raw);
  if (lossy) keepOriginal(storage, text);
  return data;
}

export function save(data, storage = localStorage) {
  storage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function isEmpty(data) {
  const hasRecords = LISTS.some(k => data[k].length) || ['days', 'money', 'retros'].some(k => Object.keys(data[k]).length);
  return !hasRecords && JSON.stringify(data.slots) === JSON.stringify(emptyData().slots);
}

export function saveDay(data, ymd, patch) {
  const day = { ...(data.days[ymd] || {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === undefined || v === '') delete day[k];
    else day[k] = v;
  }
  const days = { ...data.days };
  if (Object.keys(day).length) days[ymd] = day;
  else delete days[ymd];
  return { ...data, days };
}

export const addItem = (data, listName, item) => ({ ...data, [listName]: [...data[listName], { ...item, id: newId() }] });
export const updateItem = (data, listName, id, patch) => ({ ...data, [listName]: data[listName].map(x => (x.id === id ? { ...x, ...patch } : x)) });
export const removeItem = (data, listName, id) => ({ ...data, [listName]: data[listName].filter(x => x.id !== id) });

export function focusFor(data, ym) {
  if (data.focus[ym]) return data.focus[ym];
  return Number(ym.slice(5, 7)) <= 6 ? data.focusDefault.h1 : data.focusDefault.h2;
}
