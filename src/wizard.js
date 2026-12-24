import { InlineKeyboard } from 'grammy';
import { config } from './config.js';
import { users, applications, habits, sos, reminders } from './db.js';
import { getState, clearState, setState } from './session.js';
import { t } from './texts.js';
import { esc } from './util.js';
import { parseReminderText } from './reminderText.js';
import { habitsScreen } from './handlers/habits.js';
import { remindersScreen } from './handlers/reminders.js';

const APPLY_STEPS = ['name', 'ageCity', 'struggle', 'goal'];

export function registerWizard(bot) {
  bot.chatType('private').on('message:text', async (ctx, next) => {
    const state = getState(ctx.from.id);
    if (!state) return next();
    const text = ctx.message.text.trim();

    if (text.startsWith('/')) {
      clearState(ctx.from.id);
      return next();
    }

    if (state.type === 'apply') {
      state.data[state.step] = text;
      const i = APPLY_STEPS.indexOf(state.step);
      if (i < APPLY_STEPS.length - 1) {
        state.step = APPLY_STEPS[i + 1];
        setState(ctx.from.id, state);
        await ctx.reply(t.applyQuestions[state.step]);
        return;
      }

      clearState(ctx.from.id);
      applications.save(ctx.from.id, state.data);
      users.setStatus(ctx.from.id, 'pending');
      await ctx.reply(t.applySent);

      const from = ctx.from;
      const app = state.data;
      const uname = from.username ? `@${from.username}` : 'без username';
      await bot.api.sendMessage(
        config.adminId,
        `🌷 <b>Новая заявка</b>\n\n👤 Имя: ${esc(app.name)}\n🎂 Возраст/город: ${esc(app.ageCity)}\n💬 Трудно: ${esc(app.struggle)}\n🎯 Хочет от клуба: ${esc(app.goal)}\n\nTelegram: ${esc(uname)} (id ${from.id})`,
        {
          parse_mode: 'HTML',
          reply_markup: new InlineKeyboard()
            .text('✅ Принять', `app:accept:${from.id}`)
            .text('❌ Отклонить', `app:reject:${from.id}`),
        }
      ).catch(() => {});
      return;
    }

    if (state.type === 'habit_add') {
      clearState(ctx.from.id);
      const title = text.slice(0, 100);
      habits.add(ctx.from.id, title);
      const { text: screenText, kb } = habitsScreen(ctx.from.id);
      await ctx.reply(`✅ Привычка добавлена!\n\n${screenText}`, { parse_mode: 'HTML', reply_markup: kb });
      return;
    }

    if (state.type === 'rem_add') {
      const parsed = parseReminderText(text);
      if (!parsed) {
        await ctx.reply(
          '🤔 Не нашла время. Напиши ещё раз с временем в формате ЧЧ:ММ, например: «выпить воды в 11:00 каждый день».\nЧтобы выйти — /menu'
        );
        return;
      }
      clearState(ctx.from.id);
      reminders.add(ctx.from.id, parsed);
      const { text: screenText, kb } = remindersScreen(ctx.from.id);
      await ctx.reply(`⏰ Напоминание добавлено!\n\n${screenText}`, { parse_mode: 'HTML', reply_markup: kb });
      return;
    }

    if (state.type === 'sos') {
      clearState(ctx.from.id);
      sos.add(ctx.from.id, text);
      const name = ctx.from.first_name || 'Участница';
      const kb = new InlineKeyboard().text('🙌 Я помогу', `sos:help:${ctx.from.id}`);

      if (config.chatId) {
        try {
          await bot.api.sendMessage(
            config.chatId,
            `🆘 <b>${esc(name)}</b> просит о помощи:\n\n${esc(text)}`,
            { parse_mode: 'HTML', reply_markup: kb }
          );
          await ctx.reply(t.sosSent);
        } catch (e) {
          await ctx.reply('😔 Не получилось отправить в чат — передала администратору.');
          await bot.api
            .sendMessage(config.adminId, `🆘 SOS от ${name} (id ${ctx.from.id}):\n${text}\n\n⚠️ В чат не отправилось: ${e.message}`)
            .catch(() => {});
        }
      } else {
        await bot.api.sendMessage(config.adminId, `🆘 SOS от ${name} (id ${ctx.from.id}):\n${text}`).catch(() => {});
        await ctx.reply('💛 Передала твой запрос администратору.');
      }
      return;
    }

    return next();
  });
}
