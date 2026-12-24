import dotenv from 'dotenv';
import path from 'node:path';

// Локально: .env в корне проекта. На хостинге без панели env (BotHost Starter):
// bot.env в папке данных или в корне. Уже заданные переменные (BOT_TOKEN от платформы) не перезаписываются.
dotenv.config();
if (process.env.DATA_DIR) dotenv.config({ path: path.join(process.env.DATA_DIR, 'bot.env') });
dotenv.config({ path: 'bot.env' });

export const config = {
  botToken: process.env.BOT_TOKEN || '',
  adminId: Number(process.env.ADMIN_ID || 0),
  chatId: Number(process.env.CHAT_ID || 0),
  clubName: process.env.CLUB_NAME || 'Клуб',
  timezone: process.env.TZ_NAME || 'Europe/Minsk',
  morningTime: process.env.MORNING_TIME || '09:00',
  eveningTime: process.env.EVENING_TIME || '21:00',
  ai: {
    apiKey: process.env.AI_API_KEY || '',
    baseUrl: process.env.AI_BASE_URL || 'https://api.openai.com/v1',
    model: process.env.AI_MODEL || 'gpt-4o-mini',
    visionModel: process.env.AI_VISION_MODEL || '',
    disableThinking: (process.env.AI_DISABLE_THINKING || '').toLowerCase() === 'true',
    proxy: process.env.AI_PROXY || '',
  },
};
