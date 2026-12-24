import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localDate } from './util.js';
import { config } from './config.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.env.DATA_DIR;
if (dataDir) fs.mkdirSync(dataDir, { recursive: true });
const dbPath = dataDir ? path.join(dataDir, 'club.db') : path.join(root, 'club.db');

export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    telegram_id INTEGER PRIMARY KEY,
    username TEXT,
    first_name TEXT,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    joined_at TEXT
  );

  CREATE TABLE IF NOT EXISTS applications (
    telegram_id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    age_city TEXT NOT NULL,
    struggle TEXT NOT NULL,
    goal TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS habit_logs (
    habit_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    day TEXT NOT NULL,
    PRIMARY KEY (habit_id, day)
  );

  CREATE TABLE IF NOT EXISTS challenges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    days INTEGER NOT NULL DEFAULT 30,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS challenge_participants (
    challenge_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    joined_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (challenge_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS challenge_logs (
    challenge_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    day TEXT NOT NULL,
    PRIMARY KEY (challenge_id, user_id, day)
  );

  CREATE TABLE IF NOT EXISTS sos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    text TEXT NOT NULL,
    time TEXT NOT NULL,
    repeat TEXT NOT NULL DEFAULT 'daily',
    day TEXT,
    weekdays TEXT NOT NULL DEFAULT '1234567',
    active INTEGER NOT NULL DEFAULT 1,
    last_sent_day TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    file_id TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '',
    day TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

export const users = {
  get: (id) => db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(id),
  upsert: (id, username, firstName) =>
    db.prepare(`
      INSERT INTO users (telegram_id, username, first_name) VALUES (?, ?, ?)
      ON CONFLICT(telegram_id) DO UPDATE SET
        username = excluded.username,
        first_name = excluded.first_name
    `).run(id, username ?? null, firstName ?? null),
  setStatus: (id, status) =>
    db.prepare('UPDATE users SET status = ? WHERE telegram_id = ?').run(status, id),
  markJoined: (id) =>
    db.prepare("UPDATE users SET status = 'member', joined_at = datetime('now') WHERE telegram_id = ?").run(id),
  members: () => db.prepare("SELECT * FROM users WHERE status = 'member' OR telegram_id = ?").all(config.adminId),
  findByUsername: (username) => db.prepare('SELECT * FROM users WHERE lower(username) = lower(?)').get(username),
  countByStatus: (status) =>
    db.prepare('SELECT COUNT(*) AS n FROM users WHERE status = ?').get(status).n,
};

export const applications = {
  save: (userId, data) =>
    db.prepare(`
      INSERT INTO applications (telegram_id, name, age_city, struggle, goal) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(telegram_id) DO UPDATE SET
        name = excluded.name,
        age_city = excluded.age_city,
        struggle = excluded.struggle,
        goal = excluded.goal,
        created_at = datetime('now')
    `).run(userId, data.name, data.ageCity, data.struggle, data.goal),
  get: (userId) => db.prepare('SELECT * FROM applications WHERE telegram_id = ?').get(userId),
  pending: () =>
    db.prepare(`
      SELECT a.*, u.username, u.first_name
      FROM applications a
      JOIN users u ON u.telegram_id = a.telegram_id
      WHERE u.status = 'pending'
      ORDER BY a.created_at
    `).all(),
};

export const habits = {
  add: (userId, title) =>
    db.prepare('INSERT INTO habits (user_id, title) VALUES (?, ?)').run(userId, title),
  list: (userId) =>
    db.prepare('SELECT * FROM habits WHERE user_id = ? AND archived = 0 ORDER BY id').all(userId),
  get: (id) => db.prepare('SELECT * FROM habits WHERE id = ?').get(id),
  remove: (id) => db.prepare('UPDATE habits SET archived = 1 WHERE id = ?').run(id),
  markDone: (habitId, userId, day) =>
    db.prepare('INSERT OR IGNORE INTO habit_logs (habit_id, user_id, day) VALUES (?, ?, ?)').run(habitId, userId, day),
  isDone: (habitId, day) =>
    !!db.prepare('SELECT 1 AS x FROM habit_logs WHERE habit_id = ? AND day = ?').get(habitId, day),
  days: (habitId) =>
    db.prepare('SELECT day FROM habit_logs WHERE habit_id = ? ORDER BY day').all(habitId).map((r) => r.day),
};

export function habitStreak(habitId) {
  const set = new Set(habits.days(habitId));
  let offset = set.has(localDate(0)) ? 0 : set.has(localDate(-1)) ? -1 : null;
  if (offset === null) return 0;
  let n = 0;
  while (set.has(localDate(offset - n))) n++;
  return n;
}

export const challenges = {
  listActive: () => db.prepare('SELECT * FROM challenges WHERE active = 1 ORDER BY id').all(),
  add: (title, description, days) =>
    db.prepare('INSERT INTO challenges (title, description, days) VALUES (?, ?, ?)').run(title, description, days),
  isParticipant: (challengeId, userId) =>
    !!db.prepare('SELECT 1 AS x FROM challenge_participants WHERE challenge_id = ? AND user_id = ?').get(challengeId, userId),
  join: (challengeId, userId) =>
    db.prepare('INSERT OR IGNORE INTO challenge_participants (challenge_id, user_id) VALUES (?, ?)').run(challengeId, userId),
  participantsCount: (challengeId) =>
    db.prepare('SELECT COUNT(*) AS n FROM challenge_participants WHERE challenge_id = ?').get(challengeId).n,
  markDone: (challengeId, userId, day) =>
    db.prepare('INSERT OR IGNORE INTO challenge_logs (challenge_id, user_id, day) VALUES (?, ?, ?)').run(challengeId, userId, day),
  isDoneToday: (challengeId, userId, day) =>
    !!db.prepare('SELECT 1 AS x FROM challenge_logs WHERE challenge_id = ? AND user_id = ? AND day = ?').get(challengeId, userId, day),
  progress: (challengeId, userId) =>
    db.prepare('SELECT COUNT(*) AS n FROM challenge_logs WHERE challenge_id = ? AND user_id = ?').get(challengeId, userId).n,
  userChallenges: (userId) =>
    db.prepare(`
      SELECT c.*, (SELECT COUNT(*) FROM challenge_logs l WHERE l.challenge_id = c.id AND l.user_id = ?) AS done
      FROM challenge_participants p
      JOIN challenges c ON c.id = p.challenge_id
      WHERE p.user_id = ? AND c.active = 1
    `).all(userId, userId),
};

export const sos = {
  add: (userId, text) => db.prepare('INSERT INTO sos (user_id, text) VALUES (?, ?)').run(userId, text),
};

export const reminders = {
  add: (userId, r) =>
    db.prepare('INSERT INTO reminders (user_id, text, time, repeat, day, weekdays) VALUES (?, ?, ?, ?, ?, ?)').run(
      userId,
      r.text,
      r.time,
      r.repeat,
      r.day,
      r.weekdays
    ),
  listActive: (userId) =>
    db.prepare('SELECT * FROM reminders WHERE user_id = ? AND active = 1 ORDER BY time, id').all(userId),
  get: (id) => db.prepare('SELECT * FROM reminders WHERE id = ?').get(id),
  remove: (id) => db.prepare('DELETE FROM reminders WHERE id = ?').run(id),
  deactivate: (id) => db.prepare('UPDATE reminders SET active = 0 WHERE id = ?').run(id),
  markSent: (id, day) => db.prepare('UPDATE reminders SET last_sent_day = ? WHERE id = ?').run(day, id),
  dueAt: (time) => db.prepare('SELECT * FROM reminders WHERE active = 1 AND time = ?').all(time),
  expireOnce: (today, time) =>
    db
      .prepare(
        `UPDATE reminders SET active = 0
         WHERE active = 1 AND repeat = 'once' AND (day < ? OR (day = ? AND time < ?))`
      )
      .run(today, today, time),
};

export const photos = {
  add: (userId, fileId, day) => db.prepare('INSERT INTO photos (user_id, file_id, day) VALUES (?, ?, ?)').run(userId, fileId, day),
  get: (id) => db.prepare('SELECT * FROM photos WHERE id = ?').get(id),
  setCategory: (id, category) => db.prepare('UPDATE photos SET category = ? WHERE id = ?').run(category, id),
  remove: (id) => db.prepare('DELETE FROM photos WHERE id = ?').run(id),
  last: (userId, category, limit = 5) =>
    db.prepare('SELECT * FROM photos WHERE user_id = ? AND category = ? ORDER BY id DESC LIMIT ?').all(userId, category, limit),
  count: (userId, category) =>
    db.prepare('SELECT COUNT(*) AS n FROM photos WHERE user_id = ? AND category = ?').get(userId, category).n,
  lastTwo: (userId, category) =>
    db.prepare('SELECT * FROM photos WHERE user_id = ? AND category = ? ORDER BY id DESC LIMIT 2').all(userId, category),
};

export function stats() {
  return {
    members: users.countByStatus('member'),
    pending: users.countByStatus('pending'),
    habits: db.prepare('SELECT COUNT(*) AS n FROM habits WHERE archived = 0').get().n,
    challenges: db.prepare('SELECT COUNT(*) AS n FROM challenges WHERE active = 1').get().n,
  };
}

if (challenges.listActive().length === 0) {
  challenges.add('30 дней воды', 'Каждый день — 8 стаканов воды. Отмечайся в боте, следи за прогрессом.', 30);
}
