import { InlineKeyboard } from 'grammy';
import { t } from '../texts.js';
import { setState } from '../session.js';
import { esc } from '../util.js';
import { mainMenuKb } from '../keyboards.js';
import { requireMember } from './common.js';

export function registerSos(bot) {
  bot.callbackQuery('menu:sos', async (ctx) => {
    if (!(await requireMember(ctx))) return;
    setState(ctx.from.id, { type: 'sos' });
    await ctx.answerCallbackQuery();
    await ctx.reply(t.sosPrompt, { reply_markup: new InlineKeyboard().text('Отмена', 'sos:cancel') });
  });

  bot.callbackQuery('sos:cancel', async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.editMessageText(t.memberHello, { parse_mode: 'HTML', reply_markup: mainMenuKb() }).catch(() => {});
  });

  bot.callbackQuery(/^sos:help:(\d+)$/, async (ctx) => {
    const requesterId = Number(ctx.match[1]);
    if (requesterId === ctx.from.id) {
      return ctx.answerCallbackQuery({ text: 'Это твоя просьба 🙂', show_alert: true });
    }
    await ctx.answerCallbackQuery({ text: 'Спасибо, что откликнулась! 💛' });
    const responder = ctx.from;
    const who = responder.username
      ? `@${responder.username}`
      : `<a href="tg://user?id=${responder.id}">${esc(responder.first_name)}</a>`;
    try {
      await ctx.api.sendMessage(
        requesterId,
        `🙌 <b>${esc(responder.first_name)}</b> откликнулась на твою просьбу о помощи! Напиши ей: ${who}`,
        { parse_mode: 'HTML' }
      );
    } catch {}
    try {
      await ctx.reply(`🙌 ${esc(responder.first_name)} откликнулась`, { parse_mode: 'HTML' });
    } catch {}
  });
}
