import { config } from './config.js';

export function localDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('sv-SE', { timeZone: config.timezone }).format(d);
}

export function localDateAfter(minutes = 0) {
  const d = new Date(Date.now() + minutes * 60000);
  return new Intl.DateTimeFormat('sv-SE', { timeZone: config.timezone }).format(d);
}

export function localTime(offsetMinutes = 0) {
  const d = new Date(Date.now() + offsetMinutes * 60000);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: config.timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function isoWeekday(dayStr) {
  const d = new Date(`${dayStr}T00:00:00Z`).getUTCDay();
  return ((d + 6) % 7) + 1;
}

export function formatDay(day) {
  const [y, m, d] = String(day).split('-');
  return `${d}.${m}.${y}`;
}

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
