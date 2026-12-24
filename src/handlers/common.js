import { users } from '../db.js';
import { config } from '../config.js';

export function memberStatus(userId) {
  if (userId === config.adminId) return 'member';
  return users.get(userId)?.status || 'new';
}

export async function requireMember(ctx) {
  const id = ctx.from.id;
  if (memberStatus(id) === 'member') return true;
  await ctx.answerCallbackQuery({ text: 'Это доступно участницам клуба. Подай заявку: /start', show_alert: true });
  return false;
}

export async function requireMemberText(ctx) {
  const status = memberStatus(ctx.from.id);
  if (status === 'member') return true;
  if (status === 'pending') await ctx.reply('💌 Твоя заявка уже у меня — я скоро отвечу 🌸');
  else await ctx.reply('Чтобы пользоваться клубом, подай заявку: /start');
  return false;
}
