// 칸 9개의 종류와 기본값. 실제 이름과 숫자는 데이터에 들어 있고 설정에서 바꾼다.
export const SLOT_IDS = ['exam', 'retro', 'income', 'career', 'cert', 'weight', 'trip', 'books', 'money'];
export const THRESHOLDS = { pace: 0.8, careerDays: 60, weightSlack: 1, bookSlack: 1 };
export const DATA_VERSION = 1;

export function emptyData() {
  const base = name => ({ name, status: 'auto', pausedUntil: null });
  return {
    version: DATA_VERSION,
    year: 2027,
    slots: {
      exam: { ...base('시험 공부'), short: '', examDate: null, weekdayHours: 1, weekendHours: 2, monthPlans: {}, regDeadline: null, regDone: false, result: null },
      retro: base('월말 회고'),
      income: base('부수입'),
      career: base('직무'),
      cert: { ...base('자격증'), options: [], choice: null, examDate: null, weeklyHours: 7, regDeadline: null, regDone: false, passed: false },
      weight: { ...base('체중'), start: null, target: null },
      trip: { ...base('연말 일정'), options: [], choice: null, date: null, done: false },
      books: { ...base('책'), perWeekH1: 1, perWeekH2: 1 },
      money: { ...base('돈'), savingTarget: null },
    },
    focusDefault: { h1: ['exam', 'weight'], h2: ['exam', 'weight'] },
    focus: {},
    days: {},
    books: [],
    income: [],
    money: {},
    career: [],
    retros: {},
    calendar: { dailyReminder: false, reminderTime: '21:00', studyBlocks: false, studyTime: '20:00' },
    lastBackup: null,
  };
}
