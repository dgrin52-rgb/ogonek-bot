# Бесплатный хостинг: Bot-Hosting.net (если BotHost Starter недоступен)

На 24.12.2026 на bothost.ru бесплатный тариф отключён («нет свободных мощностей»).
Запасной бесплатный вариант — **bot-hosting.net** (Free):
- Node.js **24**, 256 МБ RAM, 25% CPU, 512 МБ диска, 1 развёртывание;
- не засыпает, long polling работает;
- вход по email или GitHub (GitHub-аккаунт `dgrin52-rgb` уже есть);
- импорт из GitHub (публичный репо `dgrin52-rgb/ogonek-bot`), импорт `.env`;
- файлы сохраняются, резервные копии каждый час (история 24 ч), есть просмотр SQLite;
- карта не нужна.
Подвох: бесплатный тариф нужно **продлевать вручную раз в 4 дня** (кнопка «Продлить» на странице Billing, перед сроком приходит письмо).
Если забыть: бот встанет на паузу на 3 дня (файлы сохранятся), продление снова его запустит; после 3 дней развёртывание удаляется, бэкапы хранятся ещё 30 дней.

## 1. Регистрация
1. Открой https://bot-hosting.net/ru/login
2. Нажми «Продолжить через GitHub» (или войди по email).

## 2. Создать развёртывание
1. В панели: создать деплой → тип **Application** → Runtime **Node.js**, версия **24**.
2. Источник — **GitHub**: выбери репозиторий `dgrin52-rgb/ogonek-bot` (ветка `main`). Если панель попросит доступ к GitHub — разреши.
3. Если спросит точку входа: `src/index.js`.

## 3. Startup (вкладка Startup)
- Entry file: `src/index.js`
- Start command: оставь Default (`npm run start` → `node src/index.js`). Если Default не сработает — Override: `npm start`.
- Зависимости из `package.json` панель ставит сама при старте.

## 4. Environment (вкладка Environment)
1. Нажми «Импорт .env» и вставь содержимое файла `deploy-out/bot.env` (он на ПК, в git не попадает). Там уже `ADMIN_ID`, `CHAT_ID`, `CLUB_NAME`, `TZ_NAME`, `AI_*` и др.
2. Добавь переменные:
   - `BOT_TOKEN` — токен бота от @BotFather, отметь как **Secret** (в `bot.env` его нет);
   - `DATA_DIR` = `/home/container/data` — папка для базы, чтобы она не мешалась с кодом из Git.

## 5. Загрузить базу (чтобы не потерять участниц и напоминания)
1. Вкладка Files → папка `data` (создай, если нет) → загрузи файл `deploy-out/club.db` с ПК.
   (На ПК свежую копию можно сделать командой `node deploy/backup-db.mjs`.)
2. Если деплой уже запущен — перезапусти.

## 6. Переезд без конфликта
Перед запуском на хостинге **останови бота на ПК** (иначе `409 Conflict: terminated by other getUpdates request`):
- на ПК (PowerShell): `Get-CimInstance Win32_Process -Filter "name='node.exe'" | Where-Object { $_.CommandLine -match 'src[\\/]index\.js' } | Stop-Process -Force` (или диспетчер задач → завершить `node.exe`);
- затем на хостинге: Start / Restart.

## 7. Проверка
- В логах (вкладка Console): `Бот «Огонёк» запущен`.
- Напиши боту в Telegram — ответит меню.
- Проверь, что в `/home/container/data` появились `club.db`, `club.db-wal`, `club.db-shm`.

## 8. Продление бесплатного тарифа
Раз в 4 дня: Billing → «Продлить». Поставь напоминание (например, в календарь) — иначе бот остановится.
Либо платный тариф без продления (от $2.29–3.39/мес) или BotHost Basic 99 ₽/мес.

## 9. Обновление кода
После `git push` в `dgrin52-rgb/ogonek-bot`: в панели кнопка Pull/Update → Restart.
Папка `data` (база) при этом не трогается.

## 10. Бэкап
- Скачать `/home/container/data/club.db` через Files (предварительно остановив бота) — или взять автоматический бэкап (каждый час, хранение 24 ч).
- На ПК: `node deploy/backup-db.mjs`.

## Если что-то не так
- `Conflict … getUpdates` — где-то работает вторая копия (обычно на ПК или старый хостинг): останови её.
- `Cannot find module` — неверный Entry file: должен быть `src/index.js`.
- «Invalid token» — проверь `BOT_TOKEN` в Environment (секрет).
- `Бот не отвечает, но процесс жив` — смотри Console, ищи ошибку; проверь `DATA_DIR` и наличие `club.db`.
