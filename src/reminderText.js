import { localDate, localTime } from './util.js';

export function normalizeTime(raw) {
  const m = String(raw || '').trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function normalizeReminderInput(input) {
  const time = normalizeTime(input.time);
  if (!time) return null;
  const text = String(input.text || '').trim().slice(0, 200);
  if (!text) return null;

  const repeat = input.repeat === 'once' ? 'once' : 'daily';
  let day = null;
  let weekdays = '1234567';

  if (repeat === 'once') {
    const today = localDate(0);
    const given = /^\d{4}-\d{2}-\d{2}$/.test(input.day || '') ? input.day : null;
    if (!given) {
      day = time <= localTime() ? localDate(1) : today;
    } else if (given < today || (given === today && time <= localTime())) {
      day = localDate(1);
    } else {
      day = given;
    }
  } else if (typeof input.weekdays === 'string' && /^[1-7]+$/.test(input.weekdays)) {
    weekdays = [...new Set(input.weekdays.split(''))].sort().join('');
  }

  return { text, time, repeat, day, weekdays };
}

export function parseReminderText(raw) {
  const src = String(raw || '').trim();
  const tm = src.match(/(\d{1,2})[:.](\d{2})/);
  if (!tm) return null;
  const time = normalizeTime(tm[0]);
  if (!time) return null;

  const isWeekdays = /по будням|по рабочим|в будни/i.test(src);
  const repeat =
    isWeekdays || /кажд|ежедневн|постоянн|каждый\s+(день|вечер|утро)/i.test(src) ? 'daily' : 'once';
  const weekdays = isWeekdays ? '12345' : '1234567';

  let day = localDate(0);
  if (repeat === 'once') {
    if (/завтра/i.test(src)) day = localDate(1);
    else if (time <= localTime()) day = localDate(1);
  }

  let text = src
    .replace(/(?:^|\s)в\s+(\d{1,2})[:.](\d{2})(?![0-9])/giu, ' ')
    .replace(/(?<![0-9])(\d{1,2})[:.](\d{2})(?![0-9])/gu, ' ')
    .replace(/(?<!\p{L})напом\p{L}*(?!\p{L})/giu, ' ')
    .replace(/(?<!\p{L})(?:каждый|каждую|каждое)\s+(?:день|утро|вечер|вечером)(?!\p{L})/giu, ' ')
    .replace(/(?<!\p{L})(?:ежедневно|постоянно)(?!\p{L})/giu, ' ')
    .replace(/(?<!\p{L})по\s+(?:будням|рабочим)(?!\p{L})/giu, ' ')
    .replace(/(?<!\p{L})в\s+будни(?!\p{L})/giu, ' ')
    .replace(/(?<!\p{L})(?:завтра|сегодня)(?!\p{L})/giu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:—–-]+|[\s,;:—–-]+$/g, '');
  if (!text) text = 'Напоминание';

  return normalizeReminderInput({ text, time, repeat, day, weekdays });
}
