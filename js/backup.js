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
