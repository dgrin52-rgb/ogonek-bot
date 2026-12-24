import { InlineKeyboard } from 'grammy';
import { config } from '../config.js';
import { habits, habitStreak } from '../db.js';
import { localDate, esc } from '../util.js';
import { setState } from '../session.js';
import { t } from '../texts.js';
import { requireMember } from './common.js';

export function habitsScreen(userId) {
  const list = habits.list(userId);
  const today = localDate(0);
  const kb = new InlineKeyboard();

  let text;
  if (!list.length) {
    text = '🎯 <b>Привычки</b>\n\nПока пусто. Добавь первую привычку — и каждый день отмечай её здесь.';
  } else {
    const lines = list.map((h, i) => {
      const done = habits.isDone(h.id, today);
      const st = habitStreak(h.id);
      const fire = st >= 3 ? ' 🔥' : '';
      return `${i + 1}. ${done ? '✅' : '⬜'} ${esc(h.title)} — серия ${st} дн.${fire}`;
    });
    text = `🎯 <b>Твои привычки на сегодня</b>\n\n${lines.join('\n')}\n\nНажми на привычку, чтобы отметить её выполненной.`;
    for (const h of list) {
      const done = habits.isDone(h.id, today);
      kb.text(`${done ? '✅' : '⬜'} ${h.title}`, `habit:done:${h.id}`).row();
    }
  }

  kb.text('➕ Добавить привычку', 'habit:add').row();
  if (list.length) kb.text('🗑 Удалить привычку', 'habit:removeMenu').row();
  kb.text('⬅️ В меню', 'menu:main');

  return { text, kb };
}

export function registerHabits(bot) {
  bot.callbackQuery('menu:habits', async (ctx) => {
    if (!(await requireMember(ctx))) return;
    const { text, kb } = habitsScreen(ctx.from.id);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery('habit:add', async (ctx) => {
    if (!(await requireMember(ctx))) return;
    setState(ctx.from.id, { type: 'habit_add' });
    await ctx.answerCallbackQuery();
    await ctx.reply(t.habitPrompt, { reply_markup: new InlineKeyboard().text('Отмена', 'menu:habits') });
  });

  bot.callbackQuery(/^habit:done:(\d+)$/, async (ctx) => {
    if (!(await requireMember(ctx))) return;
    const habit = habits.get(Number(ctx.match[1]));
    if (!habit || habit.user_id !== ctx.from.id || habit.archived) {
      return ctx.answerCallbackQuery({ text: 'Привычка не найдена', show_alert: true });
    }
    const today = localDate(0);
    if (habits.isDone(habit.id, today)) {
      return ctx.answerCallbackQuery({ text: 'Уже отмечено сегодня ✅' });
    }
    habits.markDone(habit.id, ctx.from.id, today);
    const { text, kb } = habitsScreen(ctx.from.id);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    await ctx.answerCallbackQuery({ text: `Отмечено! Серия: ${habitStreak(habit.id)} дн. 🔥` });
  });

  bot.callbackQuery('habit:removeMenu', async (ctx) => {
    if (!(await requireMember(ctx))) return;
    const list = habits.list(ctx.from.id);
    const kb = new InlineKeyboard();
    for (const h of list) kb.text(`❌ ${h.title}`, `habit:del:${h.id}`).row();
    kb.text('⬅️ Назад', 'menu:habits');
    await ctx.editMessageText('🗑 Нажми на привычку, чтобы удалить её:', { reply_markup: kb });
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery(/^habit:del:(\d+)$/, async (ctx) => {
    if (!(await requireMember(ctx))) return;
    const habit = habits.get(Number(ctx.match[1]));
    if (habit && habit.user_id === ctx.from.id) habits.remove(habit.id);
    const { text, kb } = habitsScreen(ctx.from.id);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    await ctx.answerCallbackQuery({ text: 'Удалено' });
  });
}
