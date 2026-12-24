import { InlineKeyboard } from 'grammy';
import { config } from '../config.js';
import { users, applications, challenges, stats } from '../db.js';
import { t } from '../texts.js';
import { mainMenuKb } from '../keyboards.js';
import { esc } from '../util.js';

const isAdmin = (ctx) => ctx.from?.id === config.adminId;

export function registerAdmin(bot) {
  bot.callbackQuery('admin:apps', async (ctx) => {
    if (!isAdmin(ctx)) return ctx.answerCallbackQuery({ text: 'Только для администратора', show_alert: true });
    await ctx.answerCallbackQuery();
    await sendPendingApps(ctx);
  });

  bot.callbackQuery(/^app:(accept|reject):(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx)) return ctx.answerCallbackQuery({ text: 'Только для администратора', show_alert: true });
    const action = ctx.match[1];
    const userId = Number(ctx.match[2]);
    if (!users.get(userId)) {
      return ctx.answerCallbackQuery({ text: 'Пользователь не найден', show_alert: true });
    }

    if (action === 'reject') {
      users.setStatus(userId, 'rejected');
      try {
        await ctx.api.sendMessage(userId, t.rejected);
      } catch {}
      await ctx.editMessageReplyMarkup({ reply_markup: new InlineKeyboard() }).catch(() => {});
      await ctx.answerCallbackQuery({ text: 'Отклонено' });
      return;
    }

    users.markJoined(userId);
    let link = '';
    if (config.chatId) {
      try {
        const inv = await ctx.api.createChatInviteLink(config.chatId, {
          name: `club-${userId}`,
          member_limit: 1,
        });
        link = inv.invite_link;
      } catch (e) {
        await ctx.api
          .sendMessage(
            config.adminId,
            `⚠️ Не получилось создать ссылку-приглашение: ${e.message}\nПроверь CHAT_ID и что бот — админ чата с правом «Приглашать по ссылке».`
          )
          .catch(() => {});
      }
    } else {
      await ctx.api
        .sendMessage(config.adminId, '⚠️ CHAT_ID не указан в .env — ссылка не создана. Узнай ID чата командой /chatid в группе.')
        .catch(() => {});
    }

    try {
      if (link) {
        await ctx.api.sendMessage(
          userId,
          `💛 Ты принята в клуб «${config.clubName}»!\n\nВот твоя персональная одноразовая ссылка на закрытый чат:\n${link}\n\nА в боте тебя ждут привычки, челленджи и помощь 👇`,
          { reply_markup: mainMenuKb() }
        );
      } else {
        await ctx.api.sendMessage(
          userId,
          `💛 Ты принята в клуб «${config.clubName}»! Ссылку на закрытый чат пришлю чуть позже.`,
          { reply_markup: mainMenuKb() }
        );
      }
    } catch (e) {
      await ctx.api
        .sendMessage(config.adminId, `⚠️ Не получилось написать участнице (id ${userId}): ${e.message}`)
        .catch(() => {});
    }

    await ctx.editMessageReplyMarkup({ reply_markup: new InlineKeyboard() }).catch(() => {});
    await ctx.answerCallbackQuery({ text: 'Принята ✅' });
  });

  bot.command('apps', async (ctx) => {
    if (!isAdmin(ctx)) return;
    await sendPendingApps(ctx);
  });

  bot.command('stats', async (ctx) => {
    if (!isAdmin(ctx)) return;
    const s = stats();
    await ctx.reply(
      `📊 Статистика «${config.clubName}»\n\n👭 Участниц: ${s.members}\n📋 Заявок в ожидании: ${s.pending}\n🎯 Привычек: ${s.habits}\n🔥 Активных челленджей: ${s.challenges}`
    );
  });

  bot.command('newchallenge', async (ctx) => {
    if (!isAdmin(ctx)) return;
    const raw = (ctx.match || '').trim();
    if (!raw) return ctx.reply('Формат: /newchallenge Название | Описание | 30\nДни можно не указывать — по умолчанию 30.');
    const [title, description = '', daysRaw = '30'] = raw.split('|').map((s) => s.trim());
    const days = Math.max(1, parseInt(daysRaw, 10) || 30);
    if (!title) return ctx.reply('Нужно название челленджа.');
    challenges.add(title, description, days);
    await ctx.reply(`🔥 Челлендж «${title}» на ${days} дн. добавлен.`);
  });

  bot.command('broadcast', async (ctx) => {
    if (!isAdmin(ctx)) return;
    const text = (ctx.match || '').trim();
    if (!text) return ctx.reply('Формат: /broadcast текст рассылки');
    const members = users.members();
    let ok = 0;
    let fail = 0;
    for (const u of members) {
      try {
        await ctx.api.sendMessage(u.telegram_id, `📢 ${text}`);
        ok++;
      } catch {
        fail++;
      }
    }
    await ctx.reply(`Рассылка: доставлено ${ok}, не дошло ${fail}.`);
  });

  bot.command('chatid', async (ctx) => {
    if (!isAdmin(ctx)) return;
    await ctx.reply(`Chat ID: ${ctx.chat.id}${ctx.chat.title ? `\nЧат: ${ctx.chat.title}` : ''}`);
  });

  bot.command('invite', async (ctx) => {
    if (!isAdmin(ctx)) return;
    const arg = (ctx.match || '').trim();
    if (!arg) {
      return ctx.reply('Формат: /invite <id или @username>\nНапример: /invite @Joprtt или /invite 7936538557');
    }
    const user = /^\d+$/.test(arg)
      ? users.get(Number(arg))
      : users.findByUsername(arg.replace(/^@/, ''));
    if (!user) {
      return ctx.reply('Не нашла такую участницу — пусть она сначала нажмёт /start в боте.');
    }
    if (user.status !== 'member') {
      return ctx.reply(`Эта девушка пока не в клубе (статус: ${user.status}). Сначала нажми «✅ Принять» в её заявке.`);
    }
    if (!config.chatId) {
      return ctx.reply('⚠️ CHAT_ID не указан в .env. Отправь /chatid в группе клуба и впиши ID.');
    }
    try {
      const inv = await ctx.api.createChatInviteLink(config.chatId, {
        name: `club-${user.telegram_id}`,
        member_limit: 1,
      });
      await ctx.api.sendMessage(
        user.telegram_id,
        `💛 Вот твоя персональная одноразовая ссылка на закрытый чат клуба «${config.clubName}»:\n${inv.invite_link}`
      );
      await ctx.reply(`✅ Ссылка отправлена: ${user.first_name || user.telegram_id} (@${user.username || '—'}).`);
    } catch (e) {
      await ctx.reply(
        `⚠️ Не получилось: ${e.message}\nПроверь, что бот — админ чата с правом «Приглашать по ссылке».`
      );
    }
  });
}

async function sendPendingApps(ctx) {
  const list = applications.pending();
  if (!list.length) {
    await ctx.reply('Заявок в ожидании нет 🌿');
    return;
  }
  for (const a of list) {
    const uname = a.username ? `@${a.username}` : 'без username';
    await ctx.reply(
      `🌷 <b>Заявка от ${esc(a.name)}</b>\n\n🎂 ${esc(a.age_city)}\n💬 Трудно: ${esc(a.struggle)}\n🎯 Хочет от клуба: ${esc(a.goal)}\n\nTelegram: ${esc(uname)} (id ${a.telegram_id})`,
      {
        parse_mode: 'HTML',
        reply_markup: new InlineKeyboard()
          .text('✅ Принять', `app:accept:${a.telegram_id}`)
          .text('❌ Отклонить', `app:reject:${a.telegram_id}`),
      }
    );
  }
}
