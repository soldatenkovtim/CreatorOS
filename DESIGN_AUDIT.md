# Backstage · аудит интерфейса

2 декабря 2026 года. Проверка локальной production-сборки в Chrome. В выборку вошли 51 экран и состояние маршрута. Один и тот же аккаунт автора, зритель, новый пользователь, гость и сотрудник HQ использовались для сравнения. Все данные тестовые.

## Шесть основных экранов

| Экран | Что мешало | Что изменилось | 1440 × 900 | 390 × 844 |
|---|---|---|---|---|
| Creator Overview | Список задач и журнал конкурировали с текущим эфиром | Сначала текущие активности. Требующие внимания задачи вынесены рядом, журнал раскрывается по запросу | [До](screenshots/global-audit/before/creator-overview-1440.png) · [После](screenshots/global-audit/after/creator-overview-1440.png) | [После](screenshots/global-audit/after/creator-overview-390.png) |
| Live Console | Новый запуск вытеснял управление уже открытыми процессами | На широком экране статус и управление слева, запуск справа. В узком окне действия находятся над списком, в двух колонках | [До](screenshots/global-audit/before/creator-live-1440.png) · [После](screenshots/global-audit/after/creator-live-1440.png) | [390](screenshots/global-audit/after/creator-live-390.png) · [360](screenshots/global-audit/after/creator-live-360.png) |
| Viewer Hub | Рабочая навигация автора занимала место рядом с афишей. Подписки предшествовали основному материалу | Первый план занимает событие с ведущим и входом в активность. Следом идут сообщества и программа. У зрителя собственная навигация | [До](screenshots/global-audit/before/viewer-home-1440.png) · [После](screenshots/global-audit/after/viewer-home-1440.png) | [После](screenshots/global-audit/after/viewer-home-390.png) |
| Creator Studio | Название темы в списке мало говорило о внешнем виде. Обложка и искусственные иллюстрации боролись за внимание | Три образца темы переключают работающий предпросмотр. Реальная обложка автора определяет характер страницы. Розыгрыш без фотографии получает текстовую композицию | [До](screenshots/global-audit/before/creator-community-1440.png) · [После](screenshots/global-audit/after/creator-community-1440.png) | [После](screenshots/global-audit/after/creator-community-390.png) |
| Audience Intelligence | Два календаря постоянно занимали место над результатами | Предустановленные интервалы доступны сразу. Ввод дат открывается отдельно. Период в UTC и основание расчёта остаются у показателей | [До](screenshots/global-audit/before/intelligence-1440.png) · [После](screenshots/global-audit/after/intelligence-1440.png) | [После](screenshots/global-audit/after/intelligence-390.png) |
| Backstage HQ | Единый перечень метрик требовал искать связи между строками | На обзоре три группы для пользователей, частоты использования и участия. В остальных разделах таблицы сохраняют сравнимость строк и заголовки полей | [До](screenshots/global-audit/before/hq-overview-1440.png) · [После](screenshots/global-audit/after/hq-overview-1440.png) | [После](screenshots/global-audit/after/hq-overview-390.png) |

## Оболочка и панели

В рабочем пространстве основной визуальный элемент — строка текущей работы. В зрительском пространстве это событие или автор. Фон #0E0E0E и светлый текст #FCF4FF связывают эти пространства. Акцент #AB6BFF отмечает выбор и действия. Крупный кегль отведён названиям программы и событий. Параметры, время и числа используют более плотный набор. Изображения появляются там, где есть материал автора или награды.

| Область | Назначение, поверхность и решение |
|---|---|
| Боковая навигация автора | Текстовые маршруты сгруппированы по работе с эфиром и сообществом. Логотип в начале, переключение плотности внизу. Узкая колонка освобождает место для работы. В компактном режиме пиктограммы служат навигацией. |
| Верхняя строка, контекст, роль | Имя пространства и текущий раздел задают контекст. Ссылка ведёт в противоположный режим. Дублирующие блоки профиля и пространства убраны. Выбор другого tenant не предусмотрен текущей моделью приложения. |
| Зрительская навигация и drawer | На широком экране разделы расположены горизонтально, на телефоне основные переходы доступны снизу. Выдвижное меню открывает полный список. Escape закрывает его и возвращает фокус. |
| Аккаунт и уведомления | Обе панели временные, у соответствующих кнопок. Имя пользователя показывается в меню аккаунта. Уведомление о награде открывает инвентарь. |
| Быстрый запуск и контекстные действия | Запуск доступен из оболочки автора. Диалог позволяет настроить сессию. В консоли команды относятся к конкретному процессу. Отдельной командной палитры и универсального контекстного меню в продукте нет. |
| Настройки и Protect | Команда и текущее состояние видны сразу. Редкие операции доступа и подробности правил раскрываются на месте. |
| Формы, фильтры, выпадающие списки | Основные поля создания стоят перед дополнительными ограничениями. Поиск и фильтры остаются рядом с результатами. Выбор темы студии виден целиком, список типов в каталоге поддерживает клавиатуру. |
| Детали, таблицы и журнал | Детали кампании, заявки, награды и аудит остаются адресуемыми. Тонкие разделители и выравнивание чисел поддерживают сравнение. Для широких таблиц HQ предусмотрена собственная область прокрутки. |
| Пульт, публичное участие и OBS | У ведущего есть управление состоянием и ссылки. У зрителя на первом плане решение об участии. Для OBS сохранена отдельная компактная композиция. Параметры сессии открываются по запросу. |
| Пустые состояния, ошибки, ожидание | Пустая коллекция объясняется текстом и доступным действием. Универсальная иллюстрация купона удалена. Авторизация, 404, загрузка и повтор после ошибки используют компактную системную композицию. |

## Распространение изменений

- Каталог активностей и хаб розыгрышей используют текстовые действия и списки. Повторяющиеся эмблемы строк убраны. У кампаний без обложки удалена сгенерированная гильошная графика. Настоящие иллюстрации демо-наград сохранены.
- В интеграциях подключение Twitch открывает раздел. Управление чатом и OBS находится рядом. Строки недоступных провайдеров удалены.
- В каталоге зрителя сообщества с обложками получают изображение, остальные показывают автора и название. Инвентарь, профиль, подписки и история получили общую зрительскую навигацию.
- Регистрация и вход используют одно поле страницы без вложенной рамки. Публичная страница и редактор используют один компонент Channel, включая цвета темы для текста розыгрыша.
- Центр аккаунта сохраняет разделы настройки, оплаты, приглашений, приватности и поддержки. HQ сохраняет самостоятельную навигацию сотрудников. Служебная страница admin остаётся кратким подтверждением доступа.

## Состав реализации

Входы приложения — catch-all WorkspacePage, отдельные страницы Account Center, HQ и Intelligence, системные loading/error/not-found. Корень и сокращённые адреса Creator/Viewer ведут в существующие представления. Приглашение перенаправляет пользователя. Маршруты api/action, account/{export,report}, activities, activities/{id,console}, live, live/{id,workspace}, community/[slug]/announcement, billing/sandbox, hq, jobs/rewards, twitch/[operation] и media/studio/[slug]/[slot] обслуживают данные, команды и файлы.

| Группа компонентов | Состав |
|---|---|
| Каркас | WorkspacePage, Shell, Overview, Mark, Select, BrowserLanguage, RewardArt |
| Разделы и формы | screens/index (Auth, Screen), creator (WorkspaceSetup, Creator), viewer (Viewer, Public, PublicDraw), rewards, shared (заголовки, поля, списки, состояния), forms (ActionForm, CodesInput, DateFields) |
| Эфир | activities/Console, ActivityScreen, Catalog, Announcement. live/Hub, Launcher, SessionScreen, Roulette, AwardTools |
| Студия | Studio, Channel, Photo |
| Самостоятельные страницы | app/hq, app/account/center, app/creator/audience/insights |

## Снимки всех проверенных экранов

Каждая строка ниже соответствует отдельному посещению. Динамические идентификаторы заменены параметрами. Во всех строках доступны исходный и итоговый кадры при 1440 × 900.

| Экран | Адрес | Снимки |
|---|---|---|
| creator-overview | `/creator/overview` | [До](screenshots/global-audit/before/creator-overview-1440.png) · [После](screenshots/global-audit/after/creator-overview-1440.png) |
| creator-live | `/creator/live` | [До](screenshots/global-audit/before/creator-live-1440.png) · [После](screenshots/global-audit/after/creator-live-1440.png) |
| creator-activities | `/creator/activities` | [До](screenshots/global-audit/before/creator-activities-1440.png) · [После](screenshots/global-audit/after/creator-activities-1440.png) |
| creator-rewards | `/creator/rewards` | [До](screenshots/global-audit/before/creator-rewards-1440.png) · [После](screenshots/global-audit/after/creator-rewards-1440.png) |
| creator-audience | `/creator/audience` | [До](screenshots/global-audit/before/creator-audience-1440.png) · [После](screenshots/global-audit/after/creator-audience-1440.png) |
| creator-protect | `/creator/protect` | [До](screenshots/global-audit/before/creator-protect-1440.png) · [После](screenshots/global-audit/after/creator-protect-1440.png) |
| creator-community | `/creator/community` | [До](screenshots/global-audit/before/creator-community-1440.png) · [После](screenshots/global-audit/after/creator-community-1440.png) |
| creator-integrations | `/creator/integrations` | [До](screenshots/global-audit/before/creator-integrations-1440.png) · [После](screenshots/global-audit/after/creator-integrations-1440.png) |
| creator-settings | `/creator/settings` | [До](screenshots/global-audit/before/creator-settings-1440.png) · [После](screenshots/global-audit/after/creator-settings-1440.png) |
| viewer-home | `/viewer/home` | [До](screenshots/global-audit/before/viewer-home-1440.png) · [После](screenshots/global-audit/after/viewer-home-1440.png) |
| viewer-discover | `/viewer/discover` | [До](screenshots/global-audit/before/viewer-discover-1440.png) · [После](screenshots/global-audit/after/viewer-discover-1440.png) |
| viewer-following | `/viewer/following` | [До](screenshots/global-audit/before/viewer-following-1440.png) · [После](screenshots/global-audit/after/viewer-following-1440.png) |
| viewer-inventory | `/viewer/inventory` | [До](screenshots/global-audit/before/viewer-inventory-1440.png) · [После](screenshots/global-audit/after/viewer-inventory-1440.png) |
| viewer-activity | `/viewer/activity` | [До](screenshots/global-audit/before/viewer-activity-1440.png) · [После](screenshots/global-audit/after/viewer-activity-1440.png) |
| viewer-profile | `/viewer/profile` | [До](screenshots/global-audit/before/viewer-profile-1440.png) · [После](screenshots/global-audit/after/viewer-profile-1440.png) |
| rewards-campaigns | `/creator/rewards?tab=campaigns` | [До](screenshots/global-audit/before/rewards-campaigns-1440.png) · [После](screenshots/global-audit/after/rewards-campaigns-1440.png) |
| rewards-pool | `/creator/rewards?tab=pool` | [До](screenshots/global-audit/before/rewards-pool-1440.png) · [После](screenshots/global-audit/after/rewards-pool-1440.png) |
| rewards-presets | `/creator/rewards?tab=presets` | [До](screenshots/global-audit/before/rewards-presets-1440.png) · [После](screenshots/global-audit/after/rewards-presets-1440.png) |
| rewards-history | `/creator/rewards?tab=history` | [До](screenshots/global-audit/before/rewards-history-1440.png) · [После](screenshots/global-audit/after/rewards-history-1440.png) |
| reward-new | `/creator/rewards?new=1` | [До](screenshots/global-audit/before/reward-new-1440.png) · [После](screenshots/global-audit/after/reward-new-1440.png) |
| reward-detail | `/creator/rewards/[id]` | [До](screenshots/global-audit/before/reward-detail-1440.png) · [После](screenshots/global-audit/after/reward-detail-1440.png) |
| intelligence | `/creator/audience/insights` | [До](screenshots/global-audit/before/intelligence-1440.png) · [После](screenshots/global-audit/after/intelligence-1440.png) |
| hq-overview | `/hq?section=overview` | [До](screenshots/global-audit/before/hq-overview-1440.png) · [После](screenshots/global-audit/after/hq-overview-1440.png) |
| hq-users | `/hq?section=users` | [До](screenshots/global-audit/before/hq-users-1440.png) · [После](screenshots/global-audit/after/hq-users-1440.png) |
| hq-workspaces | `/hq?section=workspaces` | [До](screenshots/global-audit/before/hq-workspaces-1440.png) · [После](screenshots/global-audit/after/hq-workspaces-1440.png) |
| hq-analytics | `/hq?section=analytics` | [До](screenshots/global-audit/before/hq-analytics-1440.png) · [После](screenshots/global-audit/after/hq-analytics-1440.png) |
| hq-growth | `/hq?section=growth` | [До](screenshots/global-audit/before/hq-growth-1440.png) · [После](screenshots/global-audit/after/hq-growth-1440.png) |
| hq-finance | `/hq?section=finance` | [До](screenshots/global-audit/before/hq-finance-1440.png) · [После](screenshots/global-audit/after/hq-finance-1440.png) |
| hq-support | `/hq?section=support` | [До](screenshots/global-audit/before/hq-support-1440.png) · [После](screenshots/global-audit/after/hq-support-1440.png) |
| hq-trust | `/hq?section=trust` | [До](screenshots/global-audit/before/hq-trust-1440.png) · [После](screenshots/global-audit/after/hq-trust-1440.png) |
| hq-audit | `/hq?section=audit` | [До](screenshots/global-audit/before/hq-audit-1440.png) · [После](screenshots/global-audit/after/hq-audit-1440.png) |
| hq-flags | `/hq?section=flags` | [До](screenshots/global-audit/before/hq-flags-1440.png) · [После](screenshots/global-audit/after/hq-flags-1440.png) |
| hq-health | `/hq?section=health` | [До](screenshots/global-audit/before/hq-health-1440.png) · [После](screenshots/global-audit/after/hq-health-1440.png) |
| hq-staff | `/hq?section=staff` | [До](screenshots/global-audit/before/hq-staff-1440.png) · [После](screenshots/global-audit/after/hq-staff-1440.png) |
| admin | `/admin` | [До](screenshots/global-audit/before/admin-1440.png) · [После](screenshots/global-audit/after/admin-1440.png) |
| center | `/account/center` | [До](screenshots/global-audit/before/center-1440.png) · [После](screenshots/global-audit/after/center-1440.png) |
| onboarding | `/creator/overview (первый вход)` | [До](screenshots/global-audit/before/onboarding-1440.png) · [После](screenshots/global-audit/after/onboarding-1440.png) |
| public | `/c/[slug]` | [До](screenshots/global-audit/before/public-1440.png) · [После](screenshots/global-audit/after/public-1440.png) |
| poll-control | `/creator/activities/[id]` | [До](screenshots/global-audit/before/poll-control-1440.png) · [После](screenshots/global-audit/after/poll-control-1440.png) |
| poll-public | `/a/[id]` | [До](screenshots/global-audit/before/poll-public-1440.png) · [После](screenshots/global-audit/after/poll-public-1440.png) |
| poll-obs | `/overlay/activity/[id]` | [До](screenshots/global-audit/before/poll-obs-1440.png) · [После](screenshots/global-audit/after/poll-obs-1440.png) |
| queue-control | `/creator/activities/[id]` | [До](screenshots/global-audit/before/queue-control-1440.png) · [После](screenshots/global-audit/after/queue-control-1440.png) |
| queue-public | `/a/[id]` | [До](screenshots/global-audit/before/queue-public-1440.png) · [После](screenshots/global-audit/after/queue-public-1440.png) |
| queue-obs | `/overlay/activity/[id]` | [До](screenshots/global-audit/before/queue-obs-1440.png) · [После](screenshots/global-audit/after/queue-obs-1440.png) |
| roulette-control | `/creator/live/[id]` | [До](screenshots/global-audit/before/roulette-control-1440.png) · [После](screenshots/global-audit/after/roulette-control-1440.png) |
| roulette-public | `/r/[id]` | [До](screenshots/global-audit/before/roulette-public-1440.png) · [После](screenshots/global-audit/after/roulette-public-1440.png) |
| roulette-claim | `/claim/[id]` | [До](screenshots/global-audit/before/roulette-claim-1440.png) · [После](screenshots/global-audit/after/roulette-claim-1440.png) |
| roulette-obs | `/overlay/[id]` | [До](screenshots/global-audit/before/roulette-obs-1440.png) · [После](screenshots/global-audit/after/roulette-obs-1440.png) |
| auth-login | `/auth/login` | [До](screenshots/global-audit/before/auth-login-1440.png) · [После](screenshots/global-audit/after/auth-login-1440.png) |
| auth-register | `/auth/register` | [До](screenshots/global-audit/before/auth-register-1440.png) · [После](screenshots/global-audit/after/auth-register-1440.png) |
| not-found | `404` | [До](screenshots/global-audit/before/not-found-1440.png) · [После](screenshots/global-audit/after/not-found-1440.png) |

## Визуальная проверка

Первичный обход дал 102 наблюдения — все 51 представление на 1440 и 390 px. В первом проходе после перестройки шесть ключевых экранов просмотрены на двух размерах. При этом обнаружились три проблемы: в узкой консоли запуск был слишком низко, орнамент награды конкурировал с оформлением страницы автора, а повтор заголовка группы в HQ затруднял чтение. В итоговом проходе проверены 121 сочетание экрана и размера. Дополнительно исправлены контраст текста розыгрыша в теме «Бумага» и высота навигации HQ на телефоне. Мобильное меню HQ открывается нажатием на текущий раздел.

| Размер | Проверка |
|---|---|
| 1920 × 1080 | Шесть основных экранов. Ограничение ширины текста, расположение рабочей колонки и управления |
| 1440 × 900 | Все 51 представление, снимки до и после |
| 1280 × 800 | Шесть основных экранов с немецким языком браузера |
| 768 × 1024 | Шесть основных экранов. Переход на мобильную навигацию и расположение предпросмотра студии |
| 390 × 844 | Все 51 представление. Для шести основных сохранены отдельные кадры; дополнительно проверены формы и меню |
| 360 × 640 | Live Console, доступность быстрого запуска и управления действующими активностями |

На этих размерах горизонтального переполнения документа и необработанных ошибок JavaScript при обходе не выявлено. В таблицах с большим числом полей локальная прокрутка предусмотрена. На 375 px дополнительно открыты обзор, студия и зрительская главная на русском, английском, немецком, испанском, французском и португальском. Это 18 языковых проверок. Тексты участников и названия каналов сохраняют исходный язык.

Оценки ниже — рабочее суждение после сравнения кадров. Первый столбец относится к исходному интерфейсу, второй — к результату. Баллы не являются результатами исследования пользователей.

| Критерий | До → после | Наблюдение |
|---|---|---|
| Визуальная идентичность | 5 → 8 | Обложка сообщества задаёт характер афиши; рабочие экраны держатся на типографике. |
| Иерархия информации | 5 → 8 | Действующие процессы и требующие внимания задачи можно найти отдельно. |
| Композиция | 5 → 8 | Пульт, афиша и редактор используют три разные структуры. |
| Типографика | 6 → 7 | Масштаб событий и операционных заголовков различается; подписи в плотных таблицах всё ещё компактны. |
| Плотность | 5 → 8 | Мобильное меню HQ и сворачиваемые параметры освобождают место для содержания. |
| Компоненты | 6 → 7 | Выбор темы показывает результат, состояния без обложки корректно используют текст. |
| Понятность взаимодействий | 6 → 8 | Уведомления, раскрытие настроек, каталог, тема и возврат из меню проверены действием. |
| Согласованность | 6 → 8 | Публичная страница и предпросмотр используют одну модель и одинаковый вывод секций. |
| Доступность | 6 → 7 | Проверены клавиатура в списках, Escape, фокус drawer и системное ограничение анимации в браузерном прогоне. Аудит со скринридером не проводился. |
| Продуктовая зрелость | 6 → 7 | Основные сценарии выполняются на тестовой базе с реальными правами и обработкой ошибок. Оценка с пользователями ещё предстоит. |
| Оригинальность | 5 → 7 | Зрительский вход организован вокруг программы эфира. Служебные таблицы намеренно сдержанны. |

## Функциональная проверка

| Проверка | Результат |
|---|---|
| TypeScript, ESLint, production build | npm run typecheck, npm run lint и npm run build прошли. |
| Автоматические тесты | npm test — 19 пройдено. Среди сценариев изоляция workspace, доступ к наградам, идемпотентность, сегменты, тарифы, приватность, переводы, ревизии студии и восстановление состояния рулетки. |
| HTTP E2E | Прошли http-e2e, live-http-e2e и experience-e2e. Проверены регистрация, сообщество, публичное участие, очередь, голосование, повтор запросов, выдача выигрыша, OBS, объявления, разграничение ролей и возврат из Twitch OAuth на исходную активность. |
| Интерактивные состояния | Сворачивание навигации; открытие и закрытие профиля и уведомлений; клавиатурный выбор в каталоге; [быстрый запуск](screenshots/global-audit/states/quick-launch.png); [расширенные параметры голосования](screenshots/global-audit/states/poll-settings.png); три радиокнопки темы; раскрытие календаря; [мобильное меню](screenshots/global-audit/states/mobile-menu.png) и возврат фокуса. |
| Формы | Вход проверен с пустыми полями и с неверными учётными данными. Для наблюдения [состояния ожидания](screenshots/global-audit/states/login-pending.png) локальный запрос задержан на 800 мс. [Сообщение об ошибке](screenshots/global-audit/states/login-error.png) вернул работающий сервер. |
| Крайние объёмы | Первый вход без workspace, пустые инвентарь, пресеты и обращения. Отдельный тестовый workspace с 80 активностями и длинными заголовками проверен на 390 px, в том числе переход к последней строке и фильтрация до одной записи. [Длинный список](screenshots/global-audit/states/catalog-long-list.png) |
| HQ на телефоне | [Меню разделов](screenshots/global-audit/states/hq-mobile-menu.png) проверено у сотрудника с полным набором из 12 ссылок. Состав меню определяется правами. |

## Границы проверки

- В этой версии отсутствуют самостоятельные страницы Automations, авторского Growth Dashboard, Stream Reports, Content Planner и Media Kit. Проверены существующие Audience Intelligence, раздел привлечения в HQ и опубликованные Creator Pages. Billing находится в центре аккаунта. Onboarding доступен через первый вход в Creator Workspace.
- Все 51 перечисленное представление открыты. Для admin, прозрачных OBS-источников и отдельных таблиц сохранена их существующая специализированная композиция. 404 и ошибка входа воспроизведены. Аварийный React error boundary не вызывался искусственным повреждением системы.
- Twitch проверялся с локальным OAuth/HTTP-стендом, OBS — по реальным web-маршрутам оверлеев, оплата — в sandbox. Проверка не включала вещание из настольного OBS, банковский платёж, пользовательские аккаунты в production, Safari или физические мобильные устройства.
- Отдельного файла с исходным визуальным референсом в материалах этой итерации не было. Ориентирами служили палитра брифа, предыдущая реализация и её снимки. Лингвистическая редактура носителями шести языков и проверка соответствия WCAG во всём продукте не проводились.

## Повторная проверка выпадающих списков и страниц 0.4.2

Общий Select подключён к выбору языка на авторизации и публичном сайте, формам, фильтрам и инспектору Overlay Studio. Внутреннее кольцо фокуса и зарезервированное место под стрелку устранили выступающий контур и смещение текста, заметные на присланном скриншоте. Меню у правого края смещается внутрь окна. Сохранение формы использует прежнее поле и обработчик изменения.

| Ширина | До | После |
|---|---|---|
| 390 px | [Вход, фокус](screenshots/0.4.2/before-auth-login-390.png) | [Вход, раскрытый список](screenshots/0.4.2/after-auth-login-390.png) |
| 1440 px | [Вход, фокус](screenshots/0.4.2/before-auth-login-1440.png) | [Вход, раскрытый список](screenshots/0.4.2/after-auth-login-1440.png) |

В Chrome проверены вход, главная, возможности, тарифы, демо, статус и каталог зрителя на 360, 390, 768, 1280, 1440 и 1920 px. Все 42 перехода открыли страницу без горизонтального переполнения документа. Для входа дополнительно измерены границы раскрытого списка. Проверены открытие с клавиатуры, выбор English по первой букве, сохранение языка после обновления и закрытие по Escape. В Overlay Studio проверен выбор темы мышью и применение её к опубликованному источнику.

[Публичные экраны и демо](screenshots/0.4.2) · [Инспектор на десктопе и телефоне, захват OBS](screenshots/product-0.4.2) · [Состояния, размеры и поведение Select](DESIGN_SYSTEM.md).
