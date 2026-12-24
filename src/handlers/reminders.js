import { InlineKeyboard } from 'grammy';
import { reminders } from '../db.js';
import { esc } from '../util.js';
import { setState } from '../session.js';
import { t } from '../texts.js';
import { requireMember } from './common.js';

export function reminderScheduleLabel(r) {
  if (r.repeat === 'once') return `${r.day} в ${r.time}`;
  if (r.weekdays === '1234567') return `${r.time}, каждый день`;
  if (r.weekdays === '12345') return `${r.time}, по будням`;
  return `${r.time}, дни: ${r.weekdays}`;
}

export function remindersScreen(userId) {
  const list = reminders.listActive(userId);
  const kb = new InlineKeyboard();

  let text;
  if (!list.length) {
    text =
      '⏰ <b>Напоминания</b>\n\nПока пусто. Добавь первое — например: «выпить воды в 11:00 каждый день» или «заняться спортом в 18:30».';
  } else {
    const lines = list.map((r, i) => `${i + 1}. ${esc(r.text)} — ${reminderScheduleLabel(r)}`);
    text = `⏰ <b>Напоминания</b>\n\n${lines.join('\n')}\n\nНажми на напоминание, чтобы удалить его.`;
    for (const r of list) kb.text(`❌ ${r.text} (${r.time})`, `rem:del:${r.id}`).row();
  }

  kb.text('➕ Добавить', 'rem:add').row();
  kb.text('⬅️ В меню', 'menu:main');
  return { text, kb };
}

export function registerReminders(bot) {
  bot.callbackQuery('menu:reminders', async (ctx) => {
    if (!(await requireMember(ctx))) return;
    const { text, kb } = remindersScreen(ctx.from.id);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery('rem:add', async (ctx) => {
    if (!(await requireMember(ctx))) return;
    setState(ctx.from.id, { type: 'rem_add' });
    await ctx.answerCallbackQuery();
    await ctx.reply(t.remPrompt, { reply_markup: new InlineKeyboard().text('Отмена', 'menu:reminders') });
  });

  bot.callbackQuery(/^rem:del:(\d+)$/, async (ctx) => {
    if (!(await requireMember(ctx))) return;
    const r = reminders.get(Number(ctx.match[1]));
    if (r && r.user_id === ctx.from.id) reminders.remove(r.id);
    const { text, kb } = remindersScreen(ctx.from.id);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    await ctx.answerCallbackQuery({ text: 'Удалено' });
  });

  bot.callbackQuery(/^rem:ack:(\d+)$/, async (ctx) => {
    const r = reminders.get(Number(ctx.match[1]));
    if (r && r.user_id === ctx.from.id && r.repeat === 'once') reminders.deactivate(r.id);
    await ctx.editMessageReplyMarkup({ reply_markup: new InlineKeyboard() }).catch(() => {});
    await ctx.answerCallbackQuery({ text: 'Молодец! 💛' });
  });
}
