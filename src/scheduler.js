import cron from 'node-cron';
import { InlineKeyboard } from 'grammy';
import { config } from './config.js';
import { users, habits, challenges, reminders } from './db.js';
import { localDate, localTime, isoWeekday, esc } from './util.js';

function toCron(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${m || 0} ${h || 0} * * *`;
}

async function safeSend(bot, chatId, text, kb) {
  try {
    await bot.api.sendMessage(chatId, text, kb ? { parse_mode: 'HTML', reply_markup: kb } : { parse_mode: 'HTML' });
  } catch {}
}

async function morning(bot) {
  const today = localDate(0);
  for (const u of users.members()) {
    const pendingHabits = habits.list(u.telegram_id).filter((h) => !habits.isDone(h.id, today));
    const pendingChallenges = challenges
      .userChallenges(u.telegram_id)
      .filter((c) => c.done < c.days && !challenges.isDoneToday(c.id, u.telegram_id, today));

    if (!pendingHabits.length && !pendingChallenges.length) continue;

    const lines = [];
    if (pendingHabits.length) {
      lines.push('🎯 Привычки: ' + pendingHabits.map((h) => esc(h.title)).join(', '));
    }
    if (pendingChallenges.length) {
      lines.push(
        '🔥 Челленджи: ' + pendingChallenges.map((c) => `${esc(c.title)} (${c.done}/${c.days})`).join(', ')
      );
    }
    await safeSend(
      bot,
      u.telegram_id,
      `☀️ Доброе утро!\n\nНа сегодня:\n${lines.join('\n')}\n\nЗагляни в бота, чтобы отметить выполненное 💛`,
      new InlineKeyboard().text('Открыть меню', 'menu:main')
    );
  }
}

async function evening(bot) {
  const today = localDate(0);
  for (const u of users.members()) {
    const list = habits.list(u.telegram_id);
    if (!list.length) continue;
    const done = list.filter((h) => habits.isDone(h.id, today)).length;

    if (done === list.length) {
      await safeSend(bot, u.telegram_id, `🌙 Вечерний итог: все привычки отмечены (${done}/${list.length}). Ты молодец! 💛`);
    } else {
      await safeSend(
        bot,
        u.telegram_id,
        `🌙 Вечерний итог: отмечено ${done} из ${list.length} привычек.\nЕсли ещё не успела — загляни в бота 💛`,
        new InlineKeyboard().text('Открыть привычки', 'menu:habits')
      );
    }
  }
}

const MAX_LAG_MIN = 10;

function toMin(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

async function checkReminders(bot) {
  const today = localDate(0);
  const time = localTime();
  const nowMin = toMin(time);
  const weekday = String(isoWeekday(today));

  for (const r of reminders.activeOnce()) {
    if (r.day < today || (r.day === today && nowMin - toMin(r.time) > MAX_LAG_MIN)) reminders.deactivate(r.id);
  }

  for (const r of reminders.dueBy(time)) {
    // если тик минуты напоминания пропущен (рестарт, задержка) — доставляем с опозданием до MAX_LAG_MIN
    const lag = nowMin - toMin(r.time);
    if (lag < 0 || lag > MAX_LAG_MIN) continue;
    if (r.last_sent_day === today) continue;
    if (r.repeat === 'once') {
      if (r.day !== today) continue;
    } else if (!r.weekdays.includes(weekday)) {
      continue;
    }

    const user = users.get(r.user_id);
    if (!user || (user.status !== 'member' && r.user_id !== config.adminId)) continue;

    try {
      await bot.api.sendMessage(r.user_id, `⏰ <b>Напоминание:</b> ${esc(r.text)}`, {
        parse_mode: 'HTML',
        reply_markup: new InlineKeyboard().text('✅ Готово', `rem:ack:${r.id}`),
      });
      reminders.markSent(r.id, today);
      if (r.repeat === 'once') reminders.deactivate(r.id);
    } catch {}
  }
}

export function startScheduler(bot) {
  cron.schedule(toCron(config.morningTime), () => morning(bot), { timezone: config.timezone });
  cron.schedule(toCron(config.eveningTime), () => evening(bot), { timezone: config.timezone });
  cron.schedule('* * * * *', () => checkReminders(bot), { timezone: config.timezone });
}
