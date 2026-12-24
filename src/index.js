import { Bot } from 'grammy';
import { config } from './config.js';
import { getState, clearState } from './session.js';
import { registerWizard } from './wizard.js';
import { registerStart } from './handlers/start.js';
import { registerAdmin } from './handlers/admin.js';
import { registerHabits } from './handlers/habits.js';
import { registerChallenges } from './handlers/challenges.js';
import { registerSos } from './handlers/sos.js';
import { registerReminders } from './handlers/reminders.js';
import { registerPhotos } from './handlers/photos.js';
import { registerAi } from './handlers/ai.js';
import { registerGroup } from './handlers/group.js';
import { startScheduler } from './scheduler.js';

if (!config.botToken) {
  console.error('BOT_TOKEN не задан. Скопируй .env.example в .env и впиши токен от @BotFather.');
  process.exit(1);
}

const bot = new Bot(config.botToken);

bot.on('callback_query', async (ctx, next) => {
  if (getState(ctx.from.id)) clearState(ctx.from.id);
  await next();
});

registerWizard(bot);
registerStart(bot);
registerAdmin(bot);
registerHabits(bot);
registerChallenges(bot);
registerSos(bot);
registerReminders(bot);
registerPhotos(bot);
registerGroup(bot);
registerAi(bot);

bot.catch((err) => {
  console.error('Ошибка бота:', err.error);
});

process.once('SIGINT', () => bot.stop());
process.once('SIGTERM', () => bot.stop());

try {
  await bot.api.setMyCommands([
    { command: 'start', description: 'Главное меню' },
    { command: 'menu', description: 'Меню' },
  ]);
  startScheduler(bot);
  console.log(`Бот «${config.clubName}» запущен`);
  await bot.start({ allowed_updates: ['message', 'callback_query', 'chat_member'] });
} catch (e) {
  console.error('Не удалось запустить бота:', e.message);
  process.exit(1);
}
