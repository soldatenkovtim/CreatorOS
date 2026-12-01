import { Select } from "@/components/Select";
import { LiveHub } from "../live/Hub";
import { previewDashboard } from "@/lib/live/dashboard";
import { Mark } from "@/components/Mark";
import { Rewards } from "./rewards";
import { assessRecentEntries } from "@/lib/server/trust";
import Link from "next/link";
import { Search, ExternalLink } from "lucide-react";
import { ActionForm, CodesInput, DateFields } from "./forms";
import {
  ButtonLink,
  Empty,
  Field,
  Title,
  safeUrl,
  date,
  roleNames,
  type Props,
} from "./shared";

const entryPlural = new Intl.PluralRules("ru");
function entryCount(count: number) {
  const form = entryPlural.select(count);
  return count + " " + (form === "one" ? "заявка" : form === "few" ? "заявки" : "заявок");
}

export function WorkspaceSetup({ data, demo }: Pick<Props, "data" | "demo">) {
  return (
    <>
      <Title
        title="Создать пространство"
        desc="Здесь вы сможете оформить страницу сообщества и запустить первый розыгрыш."
      />
      {!data.user && !demo ? (
        <ButtonLink href="/auth/register">Создать аккаунт</ButtonLink>
      ) : (
        <ActionForm
          demo={demo}
          action="createWorkspace"
          label="Создать пространство"
          to="/creator/overview"
          className="bs-panel bs-narrow"
        >
          <Field label="Название сообщества" name="name" required max={80} />
          <Field
            label="Адрес страницы"
            name="slug"
            required
            min={3}
            max={40}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            placeholder="my-channel"
          />
          <small>Публичная ссылка будет иметь вид /c/my-channel.</small>
        </ActionForm>
      )}
    </>
  );
}
function CreateReward({ demo }: { demo?: boolean }) {
  return (
    <>
      <Title
        title="Новый розыгрыш"
        desc="Сначала сохраните черновик. Участники увидят розыгрыш после публикации."
      />
      <ActionForm
        action="createReward"
        demo={demo}
        label="Сохранить черновик"
        to="/creator/rewards"
        className="bs-panel bs-narrow"
      >
        <h2>О розыгрыше</h2>
        <Field label="Название" name="title" required min={2} max={80} />
        <label className="bs-field">
          <span>Описание</span>
          <textarea name="description" rows={3} maxLength={1000} />
        </label>
        <div className="bs-fields">
          <label className="bs-field">
            <span>Тип награды</span>
            <Select name="kind">
              <option value="Промокод">Промокод</option>
              <option value="Игровой ключ">Игровой ключ</option>
              <option value="Цифровая награда">Цифровая награда</option>
            </Select>
          </label>
          <Field
            label="Количество победителей"
            name="winners"
            type="number"
            value={1}
            required
            min={1}
            max={500}
          />
        </div>
        <CodesInput />
        <h2>Условия участия</h2>
        <DateFields />
        <Field
          label="Минимальный возраст аккаунта Backstage, дней"
          name="minAge"
          type="number"
          required
          min={0}
          max={3650}
          value={0}
        />
        <label className="bs-check">
          <input type="checkbox" name="followRequired" />
          Только для подписчиков сообщества в Backstage
        </label>
      </ActionForm>
    </>
  );
}
export function Creator({
  data,
  section,
  query = {},
  demo,
  twitch,
  liveDashboard,
}: Props) {
  const w = data.workspace;
  if (!w) return <WorkspaceSetup data={data} demo={demo} />;
  const manage = demo || ["creator", "manager"].includes(data.user?.role || "");
  const owner = demo || ["creator"].includes(data.user?.role || "");
  const mine = data.rewards.filter((r) => r.workspaceId === w.id);
  if (section === "rewards") {
    if (query.new === "1" && manage) return <CreateReward demo={demo} />;
    const tab =
      query.tab ||
      (query.status || query.q || query.sort ? "campaigns" : "live");
    if (!query.id && tab !== "campaigns")
      return (
        <LiveHub
          data={liveDashboard || previewDashboard}
          manage={manage}
          demo={!!demo}
          tab={
            ["live", "presets", "history", "pool"].includes(tab) ? tab : "live"
          }
        />
      );
    return (
      <Rewards
        data={data}
        query={query}
        demo={demo}
        manage={manage}
        mine={mine}
      />
    );
  }
  if (section === "audience" || section === "protect") {
    const protect = section === "protect";
    const members = data.audience
      .map((m) => ({ ...m, risk: assessRecentEntries(m.recentEntries) }))
      .filter(
        (m) =>
          m.name.toLowerCase().includes((query.q || "").toLowerCase()) &&
          (!query.status ||
            (query.status === "signal"
              ? m.risk.status === "review"
              : query.status === "blocked"
                ? m.blocked
                : query.status === "following"
                  ? m.following
                  : !m.blocked)),
      );
    return (
      <>
        <Title
          title={protect ? "Защита сообщества" : "Аудитория"}
          desc={
            protect
              ? "Проверяйте заявки и управляйте допуском зрителей."
              : "Участники, подписчики и история взаимодействия с вашим сообществом."
          }
        />
        {protect && (
          <section className="bs-note">
            <Mark name="protect" size={24} />
            <div>
              <h3>Правила допуска · версия 1</h3>
              <p>
                При подаче заявки проверяются возраст аккаунта Backstage,
                требование подписки и решение модератора. Условия задаются для
                каждого розыгрыша.
              </p>
            </div>
          </section>
        )}
        <form className="bs-filter">
          <label>
            <Search size={16} />
            <input
              aria-label="Поиск по имени"
              name="q"
              defaultValue={query.q}
              placeholder="Поиск по имени"
            />
          </label>
          <Select
            aria-label="Фильтр участников"
            name="status"
            defaultValue={query.status || ""}
          >
            <option value="">Все участники</option>
            <option value="following">Подписчики</option>
            {protect && <option value="signal">Быстрые заявки</option>}
            <option value="blocked">Ограниченные</option>
            <option value="allowed">Без ограничений</option>
          </Select>
          <button className="bs-btn bs-btn-alt">Найти</button>
        </form>
        {members.length ? (
          <div className="bs-list">
            {members.map((m) => (
              <details className="bs-details" key={m.id}>
                <summary>
                  <span className="bs-glyph">{m.name.slice(0, 1)}</span>
                  <span className="bs-grow">
                    <strong>{m.name}</strong>
                    <small>
                      {m.following ? "Подписчик Backstage" : "Участник"}
                    </small>
                  </span>
                  <span>
                    {m.blocked
                      ? "Доступ ограничен"
                      : m.risk.status === "review"
                        ? "Быстрые заявки"
                        : entryCount(m.entries)}
                  </span>
                </summary>
                <div className="bs-expanded">
                  <dl className="bs-dl">
                    <dt>Аккаунт создан</dt>
                    <dd>{date(m.joined)} МСК</dd>
                    <dt>Заявки / награды</dt>
                    <dd>
                      {m.entries} / {m.awards}
                    </dd>
                    <dt>Оценка автоматизации</dt>
                    <dd>
                      {m.risk.status === "review"
                        ? m.risk.factors[0].fact +
                          " " +
                          m.risk.factors[0].hypothesis
                        : "Недостаточно данных"}
                    </dd>
                    <dt>Подтверждение личности</dt>
                    <dd>Внешняя проверка не проводилась</dd>
                    <dt>Решение о допуске</dt>
                    <dd>
                      {m.blocked
                        ? "Ограничен вручную"
                        : "Ручных ограничений нет"}
                    </dd>
                  </dl>
                  {data.entrants
                    .filter((e) => e.userId === m.id)
                    .map((e) => (
                      <p key={e.rewardId}>
                        {mine.find((r) => r.id === e.rewardId)?.title ||
                          "Розыгрыш"}{" "}
                        · {e.won ? "Получил награду" : "Подал заявку"}
                      </p>
                    ))}
                  {protect && (
                    <ActionForm
                      action="review"
                      demo={demo}
                      label={
                        m.blocked ? "Восстановить допуск" : "Ограничить участие"
                      }
                      secondary
                      values={{ id: m.id, blocked: !m.blocked }}
                      confirmText={
                        m.blocked
                          ? undefined
                          : "Ограничить участие этого зрителя в розыгрышах сообщества?"
                      }
                    />
                  )}
                </div>
              </details>
            ))}
          </div>
        ) : (
          <Empty
            title={
              query.q || query.status
                ? "Никого не найдено"
                : "Пока нет участников"
            }
            desc="Здесь появятся зрители, которые взаимодействуют с сообществом."
          />
        )}
      </>
    );
  }
  if (section === "community")
    return (
      <>
        <Title
          title="Сообщество"
          desc="Оформление и содержание вашей публичной страницы."
        >
          <ButtonLink secondary href={"/c/" + w.slug}>
            <ExternalLink size={16} />
            Открыть страницу
          </ButtonLink>
        </Title>
        <div className="rw-community-layout">
          <section>
            {manage ? (
              <ActionForm
                action="community"
                demo={demo}
                label="Сохранить изменения"
                className="bs-panel bs-narrow"
              >
                <Field
                  label="Название"
                  name="name"
                  value={w.name}
                  required
                  max={80}
                />
                <label className="bs-field">
                  <span>Описание сообщества</span>
                  <textarea
                    name="description"
                    defaultValue={w.description}
                    rows={4}
                    maxLength={1000}
                  />
                </label>
                <Field
                  label="Ссылка на платформу"
                  name="url"
                  type="url"
                  value={w.url}
                  placeholder="https://twitch.tv/…"
                />
                <Field
                  label="Ссылка на аватар"
                  name="avatar"
                  type="url"
                  value={w.avatar}
                  placeholder="https://…"
                />
                <Field
                  label="Ссылка на обложку"
                  name="cover"
                  type="url"
                  value={w.cover}
                  placeholder="https://…"
                />
              </ActionForm>
            ) : (
              <p>Оформление редактирует владелец или менеджер.</p>
            )}
          </section>
          <aside className="rw-community-preview">
            {safeUrl(w.cover) && (
              <img
                alt=""
                src={safeUrl(w.cover)}
                className="rw-community-cover"
              />
            )}
            <div className="rw-community-profile">
              <p>/c/{w.slug}</p>
              <h2>{w.name}</h2>
              {w.description && <p>{w.description}</p>}
            </div>
            <div className="rw-community-events">
              <h3>Опубликованные активности</h3>
              {mine.some((r) => r.status === "published") ? (
                <ul>
                  {mine
                    .filter((r) => r.status === "published")
                    .map((r) => (
                      <li key={r.id}>
                        <Link
                          href={"/creator/rewards/" + encodeURIComponent(r.id)}
                        >
                          {r.title}
                        </Link>
                      </li>
                    ))}
                </ul>
              ) : (
                <p>Ещё нет опубликованных розыгрышей.</p>
              )}
            </div>
          </aside>
        </div>
      </>
    );
  if (section === "settings")
    return (
      <>
        <Title
          title="Настройки"
          desc="Команда, права доступа и профиль аккаунта."
        />
        <section className="bs-panel">
          <h2>Команда</h2>
          {data.team.map((p, i) => (
            <div className="bs-line" key={i}>
              <strong>{p.name}</strong>
              <span>{roleNames[p.role]}</span>
            </div>
          ))}
          {owner && (
            <ActionForm
              demo={demo}
              action="team"
              label="Обновить доступ"
              className="bs-narrow"
            >
              <Field
                label="Email зарегистрированного пользователя"
                name="email"
                type="email"
                required
              />
              <label className="bs-field">
                <span>Права доступа</span>
                <Select name="role">
                  <option value="manager">Менеджер</option>
                  <option value="moderator">Модератор</option>
                  <option value="viewer">Удалить из команды</option>
                </Select>
              </label>
            </ActionForm>
          )}
        </section>
        <div className="bs-panel">
          <Mark name="profile" size={22} />
          <h2>Единый аккаунт</h2>
          <p>
            Никнейм, приватность и управление данными находятся в профиле
            зрителя.
          </p>
          <ButtonLink secondary href="/viewer/profile">
            Настроить профиль
          </ButtonLink>
        </div>
      </>
    );
  const twitchFeedback: Record<string, string> = {
    "chat-connected":
      "Доступ к чату предоставлен. Статус приёма зависит от подтверждения подписки Twitch.",
    connected: "Канал Twitch подключён.",
    disconnected: "Канал Twitch отключён.",
    cancelled: "Подключение отменено.",
    failed: "Не удалось подключить Twitch. Попробуйте ещё раз.",
    unavailable: "Подключение Twitch пока не настроено.",
    forbidden: "Для подключения необходимы права владельца или менеджера.",
    expired: "Запрос устарел. Начните подключение ещё раз.",
    busy: "Подключение выполняется. Попробуйте позже.",
  };
  return (
    <>
      <Title
        title="Интеграции"
        desc="Подключения к внешним платформам и доступ к данным."
      />
      {query.twitch && twitchFeedback[query.twitch] && (
        <p role="status">{twitchFeedback[query.twitch]}</p>
      )}
      <section className="bs-panel">
        <h2>Розыгрыши в Twitch-чате</h2>
        <p>
          {twitch?.chatConnected
            ? "Чат подключён. Команды зрителей принимаются через EventSub."
            : twitch?.chatAvailable
              ? "Подключите чтение чата и отправку объявлений от имени канала."
              : "Для чата нужны настройки Twitch и публичный HTTPS-адрес вебхука."}
        </p>
        {manage && !demo && twitch?.chatAvailable && !twitch.chatConnected && (
          <form method="post" action="/api/twitch/chat-connect">
            <button className="bs-btn">Подключить чат</button>
          </form>
        )}
      </section>
      <div className="bs-list">
        {["Twitch", "Discord", "Kick", "YouTube", "Steam", "OBS"].map(
          (item, i) => (
            <div className="bs-item" key={item}>
              {i === 0 && <Mark name="integrations" size={24} />}
              <div className="bs-grow">
                <h3>{item}</h3>
                {i === 0 && (
                  <p>
                    При подключении вы разрешаете получить публичный
                    идентификатор и имя канала.
                  </p>
                )}
              </div>
              {i === 0 &&
              manage &&
              !demo &&
              (twitch?.connected || twitch?.available) ? (
                <form
                  method="post"
                  action={
                    twitch.connected
                      ? "/api/twitch/disconnect"
                      : "/api/twitch/connect"
                  }
                >
                  <button className="bs-btn bs-btn-alt">
                    {twitch.connected
                      ? "Отключить Twitch"
                      : "Подключить Twitch"}
                  </button>
                </form>
              ) : (
                <small>
                  {i === 0
                    ? twitch?.connected
                      ? "Подключено"
                      : "Не подключено"
                    : item === "OBS"
                      ? "Browser Source в пульте розыгрыша"
                      : "В планах"}
                </small>
              )}
            </div>
          ),
        )}
      </div>
    </>
  );
}
