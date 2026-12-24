import { InlineKeyboard } from 'grammy';
import { challenges } from '../db.js';
import { localDate, esc } from '../util.js';
import { requireMember } from './common.js';

export function challengesScreen(userId) {
  const list = challenges.listActive();
  const today = localDate(0);
  const kb = new InlineKeyboard();

  let text = '🔥 <b>Челленджи</b>\n';
  if (!list.length) {
    text += '\nСейчас активных челленджей нет — скоро появятся!';
  }

  for (const c of list) {
    const joined = challenges.isParticipant(c.id, userId);
    const count = challenges.participantsCount(c.id);
    text += `\n<b>${esc(c.title)}</b> — ${c.days} дн., участниц: ${count}\n`;
    if (c.description) text += `${esc(c.description)}\n`;

    if (!joined) {
      text += 'Ты пока не участвуешь.\n';
      kb.text(`Участвовать: ${c.title}`, `ch:join:${c.id}`).row();
    } else {
      const done = Math.min(challenges.progress(c.id, userId), c.days);
      const doneToday = challenges.isDoneToday(c.id, userId, today);
      if (done >= c.days) {
        text += `🎉 Ты прошла челлендж (${done}/${c.days})!\n`;
      } else {
        text += `Твой прогресс: ${done}/${c.days} дн.${doneToday ? ' — сегодня отмечено ✅' : ''}\n`;
        kb.text(doneToday ? `✅ Сегодня отмечено` : `Отметиться за сегодня: ${c.title}`, `ch:done:${c.id}`).row();
      }
    }
  }

  kb.text('⬅️ В меню', 'menu:main');
  return { text, kb };
}

export function registerChallenges(bot) {
  bot.callbackQuery('menu:challenges', async (ctx) => {
    if (!(await requireMember(ctx))) return;
    const { text, kb } = challengesScreen(ctx.from.id);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery(/^ch:join:(\d+)$/, async (ctx) => {
    if (!(await requireMember(ctx))) return;
    const id = Number(ctx.match[1]);
    const exists = challenges.listActive().some((c) => c.id === id);
    if (!exists) return ctx.answerCallbackQuery({ text: 'Челлендж не найден', show_alert: true });
    challenges.join(id, ctx.from.id);
    const { text, kb } = challengesScreen(ctx.from.id);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    await ctx.answerCallbackQuery({ text: 'Ты в челлендже! Отмечайся каждый день 💪' });
  });

  bot.callbackQuery(/^ch:done:(\d+)$/, async (ctx) => {
    if (!(await requireMember(ctx))) return;
    const id = Number(ctx.match[1]);
    if (!challenges.isParticipant(id, ctx.from.id)) {
      return ctx.answerCallbackQuery({ text: 'Сначала вступи в челлендж', show_alert: true });
    }
    const today = localDate(0);
    if (challenges.isDoneToday(id, ctx.from.id, today)) {
      return ctx.answerCallbackQuery({ text: 'Сегодня уже отмечено ✅' });
    }
    challenges.markDone(id, ctx.from.id, today);
    const c = challenges.listActive().find((x) => x.id === id);
    const done = c ? Math.min(challenges.progress(id, ctx.from.id), c.days) : challenges.progress(id, ctx.from.id);
    const { text, kb } = challengesScreen(ctx.from.id);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    await ctx.answerCallbackQuery({ text: `Отмечено! ${done}/${c?.days ?? '—'} дн. 🔥` });
  });
}
