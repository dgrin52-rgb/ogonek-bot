import { InlineKeyboard } from 'grammy';
import { config } from '../config.js';
import { esc } from '../util.js';

export function registerGroup(bot) {
  bot.on('chat_member', async (ctx) => {
    const upd = ctx.chatMember;
    if (config.chatId && upd.chat.id !== config.chatId) return;
    const joined = upd.new_chat_member.status === 'member' && upd.old_chat_member.status !== 'member';
    if (!joined) return;
    const u = upd.new_chat_member.user;
    if (u.is_bot) return;

    const botUsername = ctx.me.username;
    await ctx.api
      .sendMessage(
        upd.chat.id,
        `🌸 <b>${esc(u.first_name)}</b>, добро пожаловать в клуб!\n\nЗдесь можно быть собой: просить поддержки, поддерживать других и просто быть рядом. А твои привычки, челленджи и кнопка «Помощь» — в боте.`,
        {
          parse_mode: 'HTML',
          reply_markup: new InlineKeyboard().url('🎯 Открыть бота', `https://t.me/${botUsername}`),
        }
      )
      .catch(() => {});
  });
}
