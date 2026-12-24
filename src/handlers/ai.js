import { config } from '../config.js';
import { users, habits, habitStreak, reminders } from '../db.js';
import { localDate, localTime, localDateAfter, isoWeekday } from '../util.js';
import { aiEnabled, chatCompletion } from '../ai.js';
import { normalizeReminderInput } from '../reminderText.js';
import { reminderScheduleLabel } from './reminders.js';
import { backToMenuKb } from '../keyboards.js';
import { requireMember, memberStatus } from './common.js';

const WEEKDAYS_RU = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];

export function extractJson(raw) {
  const cleaned = String(raw).replace(/```json|```/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function executeActions(userId, actions) {
  const notes = [];
  if (!Array.isArray(actions)) return notes;

  for (const a of actions.slice(0, 5)) {
    if (!a || typeof a !== 'object') continue;
    try {
      if (a.type === 'create_reminder') {
        const mins = Number(a.in_minutes);
        const input =
          Number.isFinite(mins) && mins > 0
            ? { ...a, time: localTime(mins), day: localDateAfter(mins), repeat: 'once' }
            : a;
        const r = normalizeReminderInput(input);
        if (!r) {
          notes.push('⚠️ Не получилось создать напоминание: не поняла время (нужно в формате ЧЧ:ММ).');
          continue;
        }
        reminders.add(userId, r);
        notes.push(`⏰ Напоминание создано: «${r.text}» — ${reminderScheduleLabel(r)}.`);
      } else if (a.type === 'delete_reminder') {
        const r = reminders.get(Number(a.id));
        if (r && r.user_id === userId) {
          reminders.remove(r.id);
          notes.push(`🗑 Напоминание «${r.text}» удалено.`);
        } else {
          notes.push('⚠️ Напоминание не найдено.');
        }
      } else if (a.type === 'list_reminders') {
        const list = reminders.listActive(userId);
        notes.push(
          list.length
            ? '⏰ Твои напоминания:\n' + list.map((r) => `• ${r.text} — ${reminderScheduleLabel(r)}`).join('\n')
            : '⏰ Напоминаний пока нет.'
        );
      } else if (a.type === 'add_habit') {
        const title = String(a.title || '').trim().slice(0, 100);
        if (title) {
          habits.add(userId, title);
          notes.push(`🎯 Привычка добавлена: «${title}».`);
        }
      } else if (a.type === 'mark_habit') {
        const title = String(a.title || '').trim().toLowerCase();
        const h = habits.list(userId).find((x) => x.title.toLowerCase().includes(title) && title);
        if (!h) {
          notes.push('⚠️ Привычка не найдена.');
        } else {
          const today = localDate(0);
          if (habits.isDone(h.id, today)) notes.push(`✅ «${h.title}» уже отмечена на сегодня.`);
          else {
            habits.markDone(h.id, userId, today);
            notes.push(`✅ Отмечено: «${h.title}»! Серия ${habitStreak(h.id)} дн. 🔥`);
          }
        }
      } else if (a.type === 'list_habits') {
        const list = habits.list(userId);
        notes.push(
          list.length
            ? '🎯 Твои привычки:\n' + list.map((h) => `• ${h.title} — серия ${habitStreak(h.id)} дн.`).join('\n')
            : 'Привычек пока нет.'
        );
      }
    } catch (e) {
      console.error('AI action error:', e.message);
    }
  }
  return notes;
}

function buildSystemPrompt(userId) {
  const today = localDate(0);
  const now = localTime();
  const wd = WEEKDAYS_RU[isoWeekday(today) - 1];
  const rlist = reminders.listActive(userId);
  const hlist = habits.list(userId);
  const rtext = rlist.length
    ? rlist.map((r) => `#${r.id} «${r.text}» — ${reminderScheduleLabel(r)}`).join('; ')
    : 'нет';
  const htext = hlist.length ? hlist.map((h) => `«${h.title}»`).join(', ') : 'нет';

  return `Ты — тёплый поддерживающий ассистент закрытого женского клуба «${config.clubName}». Ты помогаешь участницам с напоминаниями и привычками. Отвечай по-русски, коротко (1–3 предложения), доброжелательно, без осуждения и нравоучений.

Сейчас: ${today} (${wd}), ${now} по времени ${config.timezone}.

Ты умеешь выполнять действия. Ответь СТРОГО валидным JSON без markdown и без пояснений:
{"reply":"текст участнице","actions":[...]}

Возможные действия (actions):
- {"type":"create_reminder","text":"что напомнить","time":"HH:MM","repeat":"once","day":"YYYY-MM-DD"} — одноразовое; day указывай для конкретного дня («завтра», «в пятницу»); если не указан — сегодня или завтра, если время уже прошло.
- {"type":"create_reminder","text":"...","in_minutes":5} — когда время относительное: «через 5 минут» → in_minutes: 5, «через час» → 60, «через полчаса» → 30, «через 2 часа» → 120. time и day не указывай — их посчитает программа.
- {"type":"create_reminder","text":"...","time":"HH:MM","repeat":"daily","weekdays":"1234567"} — повторяющееся; weekdays: цифры 1=пн…7=вс, по умолчанию "1234567".
- {"type":"delete_reminder","id":123}
- {"type":"list_reminders"}
- {"type":"add_habit","title":"..."}
- {"type":"mark_habit","title":"..."}
- {"type":"list_habits"}

Не добавляй действие, если участница прямо не просит (например, не создавай напоминание на своё предложение «если хочешь» — просто предложи).

Напоминания участницы сейчас: ${rtext}.
Привычки участницы сейчас: ${htext}.
Если просят сохранить фото — скажи, что нужно просто прислать фото сюда в чат, и оно попадёт в «📸 Мой прогресс» (там можно выбрать «Фигура» или «Состояние»).
Если действий не нужно — "actions": [].
Никогда не выдумывай id напоминаний — используй только из списка выше.`;
}

function extractReplyFallback(raw) {
  const m = String(raw).match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (!m) return null;
  try {
    return JSON.parse(`"${m[1]}"`);
  } catch {
    return m[1];
  }
}

async function handleAiMessage(userId, text) {
  const raw = await chatCompletion([
    { role: 'system', content: buildSystemPrompt(userId) },
    { role: 'user', content: text },
  ]);
  const parsed = extractJson(raw);
  const reply = typeof parsed?.reply === 'string' ? parsed.reply : extractReplyFallback(raw);
  if (!reply) return raw;
  const notes = executeActions(userId, parsed?.actions);
  return [reply.trim(), ...notes].filter(Boolean).join('\n\n');
}

export function registerAi(bot) {
  bot.callbackQuery('menu:ai', async (ctx) => {
    if (!(await requireMember(ctx))) return;
    if (!aiEnabled()) {
      await ctx.answerCallbackQuery({ text: 'ИИ-помощник пока не подключён', show_alert: true });
      return;
    }
    await ctx.editMessageText(
      '🤖 <b>ИИ-ассистент</b>\n\nНапиши мне своими словами, например:\n• «напомни в 15:00 выпить воды»\n• «каждый день в 10:00 напоминай заниматься спортом»\n• «напомни завтра купить курицу в магазине»\n• «добавь привычку зарядка»\n• «покажи мои напоминания»\n\nЯ пойму и всё сделаю 💛',
      { parse_mode: 'HTML', reply_markup: backToMenuKb() }
    );
    await ctx.answerCallbackQuery();
  });

  bot.chatType('private').on('message:text', async (ctx) => {
    const userId = ctx.from.id;
    const status = memberStatus(userId);

    if (status === 'pending') {
      await ctx.reply('💌 Твоя заявка уже у меня — я скоро отвечу 🌸');
      return;
    }
    if (status !== 'member') {
      await ctx.reply('Чтобы попасть в клуб, подай заявку: /start');
      return;
    }
    if (!aiEnabled()) {
      await ctx.reply('🤖 ИИ-помощник пока не подключён. А пока можно пользоваться кнопками меню: /menu');
      return;
    }

    if (!users.get(userId)) users.upsert(userId, ctx.from.username, ctx.from.first_name);

    await ctx.api.sendChatAction(ctx.chat.id, 'typing').catch(() => {});
    try {
      const reply = await handleAiMessage(userId, ctx.message.text.trim());
      await ctx.reply(reply, { reply_markup: backToMenuKb() });
    } catch (e) {
      console.error('AI error:', e.message);
      await ctx.reply('🤖 Что-то пошло не так, попробуй ещё раз чуть позже. А пока можно пользоваться кнопками: /menu');
    }
  });
}
