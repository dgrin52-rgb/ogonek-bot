import { InlineKeyboard } from 'grammy';
import { photos } from '../db.js';
import { localDate, formatDay } from '../util.js';
import { aiEnabled, visionCompletion, fileAsDataUrl } from '../ai.js';
import { requireMember, requireMemberText } from './common.js';

export const CATS = {
  fig: { label: 'Фигура', emoji: '👗' },
  state: { label: 'Состояние', emoji: '🌿' },
};

function progressScreen(userId) {
  const fig = photos.count(userId, 'fig');
  const state = photos.count(userId, 'state');
  const kb = new InlineKeyboard();
  if (fig) kb.text(`👗 Фигура (${fig})`, 'photo:view:fig').row();
  if (state) kb.text(`🌿 Состояние (${state})`, 'photo:view:state').row();
  kb.text('⬅️ В меню', 'menu:main');

  const text =
    '📸 <b>Мой прогресс</b>\n\n' +
    'Здесь хранятся твои фото — фигура и состояние. Так видно путь, а не только последнюю точку.\n\n' +
    `👗 Фигура: ${fig} фото\n🌿 Состояние: ${state} фото\n\n` +
    'Чтобы добавить фото — просто пришли его сюда в личку боту.';
  return { text, kb };
}

export function registerPhotos(bot) {
  bot.callbackQuery('menu:progress', async (ctx) => {
    if (!(await requireMember(ctx))) return;
    const { text, kb } = progressScreen(ctx.from.id);
    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: kb });
    await ctx.answerCallbackQuery();
  });

  bot.chatType('private').on('message:photo', async (ctx) => {
    if (!(await requireMemberText(ctx))) return;
    const fileId = ctx.message.photo.at(-1).file_id;
    const res = photos.add(ctx.from.id, fileId, localDate(0));
    const id = res.lastInsertRowid;
    await ctx.reply('📸 Сохранила фото! Что это за категория?', {
      reply_markup: new InlineKeyboard()
        .text('👗 Фигура', `photo:set:${id}:fig`)
        .text('🌿 Состояние', `photo:set:${id}:state`)
        .row()
        .text('🗑 Удалить', `photo:del:${id}`),
    });
  });

  bot.callbackQuery(/^photo:set:(\d+):(fig|state)$/, async (ctx) => {
    if (!(await requireMember(ctx))) return;
    const photo = photos.get(Number(ctx.match[1]));
    if (!photo || photo.user_id !== ctx.from.id) {
      return ctx.answerCallbackQuery({ text: 'Фото не найдено', show_alert: true });
    }
    const cat = ctx.match[2];
    photos.setCategory(photo.id, cat);
    const c = CATS[cat];
    await ctx.editMessageText(`📸 Сохранено в «${c.emoji} ${c.label}» · ${formatDay(photo.day)}`, {
      reply_markup: new InlineKeyboard().text('📸 Мой прогресс', 'menu:progress'),
    });
    await ctx.answerCallbackQuery({ text: 'Готово!' });
  });

  bot.callbackQuery(/^photo:del:(\d+)$/, async (ctx) => {
    if (!(await requireMember(ctx))) return;
    const photo = photos.get(Number(ctx.match[1]));
    if (photo && photo.user_id === ctx.from.id) photos.remove(photo.id);
    await ctx.editMessageText('🗑 Фото удалено');
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery(/^photo:view:(fig|state)$/, async (ctx) => {
    if (!(await requireMember(ctx))) return;
    const cat = ctx.match[1];
    const c = CATS[cat];
    const count = photos.count(ctx.from.id, cat);
    await ctx.answerCallbackQuery();
    if (!count) return ctx.reply(`Фото в категории «${c.label}» пока нет.`);

    const last = photos.last(ctx.from.id, cat, 5);
    for (const p of [...last].reverse()) {
      await ctx.api
        .sendPhoto(ctx.from.id, p.file_id, { caption: `${c.emoji} ${c.label} · ${formatDay(p.day)}` })
        .catch(() => {});
    }

    const kb = new InlineKeyboard();
    if (count >= 2 && aiEnabled()) kb.text('🤖 Что изменилось? Сравнить', `photo:cmp:${cat}`).row();
    kb.text('⬅️ Назад', 'menu:progress');
    await ctx.reply(
      `⬆️ Последние фото — «${c.label}»${count > 5 ? ` (показаны 5 из ${count})` : ''}`,
      { reply_markup: kb }
    );
  });

  bot.callbackQuery(/^photo:cmp:(fig|state)$/, async (ctx) => {
    if (!(await requireMember(ctx))) return;
    if (!aiEnabled()) {
      return ctx.answerCallbackQuery({ text: 'ИИ-помощник пока не подключён', show_alert: true });
    }
    const cat = ctx.match[1];
    const c = CATS[cat];
    const [newer, older] = photos.lastTwo(ctx.from.id, cat);
    if (!newer || !older) {
      return ctx.answerCallbackQuery({ text: 'Нужно минимум два фото в этой категории', show_alert: true });
    }
    await ctx.answerCallbackQuery({ text: 'Смотрю фото…' });
    await ctx.api.sendChatAction(ctx.from.id, 'typing').catch(() => {});

    try {
      const [olderUrl, newerUrl] = await Promise.all([
        fileAsDataUrl(ctx.api, older.file_id),
        fileAsDataUrl(ctx.api, newer.file_id),
      ]);
      const prompt =
        `Ты — бережный ассистент закрытого женского клуба. Сравни два фото категории «${c.label}»: ` +
        `первое сделано ${formatDay(older.day)}, второе — ${formatDay(newer.day)} (новее). ` +
        `Опиши коротко (2–3 предложения), мягко и поддерживающе, что изменилось: осанка, взгляд, настроение, энергия, тон, общее состояние. ` +
        `Никогда не оценивай вес и внешность критически и не ставь оценок. Если сравнивать нечего — скажи об этом мягко. Отвечай по-русски, без markdown.`;
      const reply = await visionCompletion(prompt, [olderUrl, newerUrl]);
      await ctx.reply(`🤖 ${reply}`, {
        reply_markup: new InlineKeyboard().text('⬅️ Назад', 'menu:progress'),
      });
    } catch (e) {
      console.error('Photo compare error:', e.message);
      await ctx.reply('😔 Не получилось сравнить фото — попробуй чуть позже.');
    }
  });
}
