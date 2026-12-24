import { InlineKeyboard } from 'grammy';

export function mainMenuKb() {
  return new InlineKeyboard()
    .text('🎯 Привычки', 'menu:habits').row()
    .text('⏰ Напоминания', 'menu:reminders').row()
    .text('🔥 Челленджи', 'menu:challenges').row()
    .text('📸 Мой прогресс', 'menu:progress').row()
    .text('🤖 Ассистент', 'menu:ai').row()
    .text('🆘 Помощь', 'menu:sos').row()
    .text('📜 Правила клуба', 'menu:rules');
}

export function backToMenuKb() {
  return new InlineKeyboard().text('⬅️ В меню', 'menu:main');
}
