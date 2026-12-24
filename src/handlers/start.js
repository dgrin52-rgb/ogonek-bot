import { InlineKeyboard } from 'grammy';
import { config } from '../config.js';
import { users, applications } from '../db.js';
import { t } from '../texts.js';
import { mainMenuKb, backToMenuKb } from '../keyboards.js';
import { setState, clearState } from '../session.js';

export function adminPanelText() {
  const pending = users.countByStatus('pending');
  const members = users.countByStatus('member');
  return `👑 Панель администратора «${config.clubName}»\n\nУчастниц: ${members}\nЗаявок в ожидании: ${pending}\n\nКоманды:\n/stats — статистика\n/apps — заявки\n/invite @username или ID — выдать участнице ссылку в чат\n/newchallenge Название | Описание | 30 — добавить челлендж\n/broadcast текст — рассылка участницам\n/chatid — узнать ID чата (отправь в группе)`;
}

export function adminPanelKb() {
  const pending = users.countByStatus('pending');
  const kb = new InlineKeyboard();
  if (pending) kb.text(`📋 Заявки (${pending})`, 'admin:apps');
  return kb;
}

export function registerStart(bot) {
  bot.command('start', async (ctx) => {
    if (ctx.chat.type !== 'private') return;
    const from = ctx.from;
    users.upsert(from.id, from.username, from.first_name);

    if (!config.adminId) {
      await ctx.reply(
        `⚙️ Бот запущен, но ADMIN_ID не указан в .env.\nТвой Telegram ID: ${from.id}\nВпиши его в .env как ADMIN_ID и перезапусти бота.`
      );
      return;
    }

    if (from.id === config.adminId) {
      clearState(from.id);
      await ctx.reply(adminPanelText(), { reply_markup: adminPanelKb() });
      return;
    }

    const user = users.get(from.id);
    if (user.status === 'member') {
      clearState(from.id);
      await ctx.reply(t.memberHello, { parse_mode: 'HTML', reply_markup: mainMenuKb() });
      return;
    }
    if (user.status === 'pending') {
      await ctx.reply(t.applicationPending);
      return;
    }

    clearState(from.id);
    setState(from.id, { type: 'apply', step: 'name', data: {} });
    await ctx.reply(t.applyIntro);
    await ctx.reply(t.applyQuestions.name);
  });

  bot.command('menu', async (ctx) => {
    if (ctx.chat.type !== 'private') return;
    const from = ctx.from;
    users.upsert(from.id, from.username, from.first_name);
    if (from.id === config.adminId) {
      await ctx.reply(adminPanelText(), { reply_markup: adminPanelKb() });
      return;
    }
    const user = users.get(from.id);
    if (user?.status === 'member') {
      await ctx.reply(t.memberHello, { parse_mode: 'HTML', reply_markup: mainMenuKb() });
    } else {
      await ctx.reply('Чтобы попасть в клуб, подай заявку: /start');
    }
  });

  bot.callbackQuery('menu:main', async (ctx) => {
    await ctx.editMessageText(t.memberHello, { parse_mode: 'HTML', reply_markup: mainMenuKb() });
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery('menu:rules', async (ctx) => {
    await ctx.editMessageText(t.rules, { parse_mode: 'HTML', reply_markup: backToMenuKb() });
    await ctx.answerCallbackQuery();
  });
}
