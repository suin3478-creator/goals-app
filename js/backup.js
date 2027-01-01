import { migrate } from './store.js';
import { DATA_VERSION, SLOT_IDS } from './defaults.js';

export const backupFileName = today => `goals-backup-${today.replace(/-/g, '')}.json`;
export const exportText = data => JSON.stringify(data, null, 1);

// 백업 파일 내용을 검사한다. 맞지 않으면 { ok: false }.
export function parseBackup(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false };
  }
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!isObj(raw) || !Number.isInteger(raw.version) || raw.version < 1 || raw.version > DATA_VERSION) return { ok: false };
  if (!isObj(raw.slots) || !SLOT_IDS.some(id => id in raw.slots)) return { ok: false };
  const data = migrate(raw);
  const dates = Object.keys(data.days).sort();
  return { ok: true, data, summary: { days: dates.length, lastDate: dates[dates.length - 1] ?? null } };
}

// 설정 링크: 데이터를 주소의 # 뒤에 넣을 수 있는 글자로 바꾼다. (# 뒤는 서버로 전송되지 않는다)
export function encodeSetup(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSetup(code) {
  if (!code || !/^[A-Za-z0-9_-]+$/.test(code)) return null;
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const text = new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
    const r = parseBackup(text);
    return r.ok ? r.data : null;
  } catch {
    return null;
  }
}
