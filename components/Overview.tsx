import { systemLabel } from "@/components/system-copy";
import { LaunchButton } from "./live/Launcher";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, Plus } from "lucide-react";
import { RewardArt } from "@/components/RewardArt";
import { Mark } from "./Mark";
import type { AppState, EventItem, Reward } from "@/lib/contract";
import { assessRecentEntries } from "@/lib/server/trust";
import "./overview.css";

const moscow = "Europe/Moscow";
const calendarDate = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: moscow,
});
const clock = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: moscow,
});
const fullDate = new Intl.DateTimeFormat("ru-RU", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: moscow,
});
const labels: Record<string, string> = {
  "live.create": "Новый розыгрыш",
  "live.join": "Заявка на розыгрыш",
  "live.assign": "Назначение награды",
  "live.pool": "Добавлен пул наград",
  "live.review": "Решение модератора",
  "live.draw": "Победитель выбран",
  "live.reroll": "Перевыбор",
  "live.repeat": "Розыгрыш повторён",
  "live.cancel": "Розыгрыш отменён",
  "live.close": "Приём заявок завершён",
  "live.preset": "Пресет сохранён",
  "live.manual": "Участник добавлен",
  "live.extend": "Приём продлён",
  join: "Заявка на розыгрыш",
  follow: "Подписка на сообщество",
  unfollow: "Отписка от сообщества",
  award: "Получение награды",
  createWorkspace: "Создание пространства",
  createReward: "Новый розыгрыш",
  publish: "Публикация розыгрыша",
  end: "Подведение итогов",
  archive: "Архивация",
  review: "Решение модератора",
  team: "Настройки команды",
  community: "Обновление страницы",
  "twitch.connect": "Подключение Twitch",
  "twitch.disconnect": "Отключение Twitch",
};
const detail = (id: string) => "/creator/rewards/" + encodeURIComponent(id);

function phase(r: Reward, now: number) {
  if (r.status === "draft") return "draft";
  if (r.status !== "published" || Date.parse(r.ends) <= now) return "closed";
  return Date.parse(r.starts) > now ? "scheduled" : "active";
}
const phaseNames = {
  draft: "Черновик",
  closed: "Завершён",
  active: "Идёт приём",
  scheduled: "По плану",
};
function TimeLabel({ at }: { at: string }) {
  const d = new Date(at);
  return (
    <time dateTime={at}>
      {calendarDate.format(d)} <span>·</span> {clock.format(d)}
    </time>
  );
}
function Focus({
  reward,
  now,
  manage,
}: {
  reward?: Reward;
  now: number;
  manage: boolean;
}) {
  if (!reward) {
    return (
      <section className="op-empty-focus">
        <Mark name="rewards" />
        <div>
          <h2>Очередь свободна</h2>
          <p>
            {manage
              ? "Новый розыгрыш появится здесь после создания."
              : "Активных и запланированных кампаний пока нет."}
          </p>
        </div>
      </section>
    );
  }
  const state = phase(reward, now),
    upcoming = state === "scheduled",
    draft = state === "draft";
  return (
    <article className="op-pass">
      <div className="op-pass-face">
        <div className="op-pass-copy">
          <div className="op-pass-label">
            <span className={"op-beacon " + state} />
            {draft
              ? "Ожидает публикации"
              : upcoming
                ? "Ближайший старт"
                : "Ближайшее завершение"}
          </div>
          <h2>{reward.title}</h2>
          <p>{systemLabel(reward.kind)}</p>
          <Link href={detail(reward.id)} className="op-manage">
            {manage ? "Управлять" : "Открыть"} <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="op-pass-image">
          <RewardArt reward={reward} variant="wide" />
        </div>
      </div>
      <dl className="op-pass-foot">
        <div>
          <dt>{upcoming ? "Старт · МСК" : "Финиш · МСК"}</dt>
          <dd>
            <TimeLabel at={upcoming ? reward.starts : reward.ends} />
          </dd>
        </div>
        <div>
          <dt>Заявки</dt>
          <dd>{reward.participants}</dd>
        </div>
        <div>
          <dt>Награды</dt>
          <dd>{reward.winners}</dd>
        </div>
      </dl>
    </article>
  );
}
function Journal({ events, now }: { events: EventItem[]; now: number }) {
  return (
    <section className="op-journal">
      <div className="op-heading">
        <h2>Журнал событий</h2>
        <span className="op-timezone">МСК</span>
      </div>
      {events.length ? (
        <ol>
          {events.map((e) => {
            const action = labels[e.action] || e.action;
            const elapsed = now - Date.parse(e.created);
            return (
              <li key={e.id}>
                <time
                  dateTime={e.created}
                  title={new Date(e.created).toLocaleString("ru-RU", {
                    timeZone: moscow,
                  })}
                >
                  {elapsed < 86400000
                    ? clock.format(new Date(e.created))
                    : calendarDate.format(new Date(e.created))}
                </time>
                <i
                  className={
                    "op-point " +
                    (/наград/i.test(action)
                      ? "awarded"
                      : /подпис/i.test(action)
                        ? "followed"
                        : "")
                  }
                />
                <div>
                  <strong>{e.user}</strong>
                  <p>{action}</p>
                  <small>
                    {[
                      "review",
                      "live.pool",
                      "live.assign",
                      "twitch.connect",
                      "twitch.disconnect",
                    ].includes(e.action)
                      ? systemLabel(e.detail)
                      : e.detail}
                  </small>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="op-empty">Здесь появятся первые действия сообщества.</p>
      )}
    </section>
  );
}
export default function Overview({
  data,
  demo,
  connected,
  activeLive,
}: {
  data: AppState;
  demo: boolean;
  connected: boolean;
  activeLive?: import("@/lib/live/types").LiveSummary;
}) {
  const now = Date.now(),
    manage =
      demo || data.user?.role === "creator" || data.user?.role === "manager";
  const rewards = data.rewards.filter(
    (r) => r.workspaceId === data.workspace?.id,
  );
  const schedule = rewards
    .filter((r) => ["active", "scheduled"].includes(phase(r, now)))
    .map((r) => ({
      reward: r,
      start: phase(r, now) === "scheduled",
      at: phase(r, now) === "scheduled" ? r.starts : r.ends,
    }))
    .sort((a, b) => a.at.localeCompare(b.at));
  const drafts = rewards.filter((r) => r.status === "draft");
  const featured = schedule[0]?.reward ?? drafts[0];
  const pending = rewards.reduce(
    (total, r) => total + r.awarded - r.claimed,
    0,
  );
  const issued = rewards.reduce((total, r) => total + r.awarded, 0);
  const flagged = data.audience.filter(
    (m) =>
      !m.blocked && assessRecentEntries(m.recentEntries).status === "review",
  ).length;
  const queue = [
    ...schedule.map((row) => row.reward),
    ...drafts,
    ...rewards.filter((r) => phase(r, now) === "closed"),
  ].slice(0, 4);
  return (
    <div className="op-desk">
      <header className="op-mast">
        <div>
          <p className="op-dateline">
            <span>{data.workspace?.name}</span>
            <b>/</b>
            <time dateTime={new Date(now).toISOString()}>
              {fullDate.format(now)}
            </time>
          </p>
          <h1>Пульт автора</h1>
        </div>
        {manage && (
          <LaunchButton className="op-new">
            <Plus size={16} />
            Запустить розыгрыш
          </LaunchButton>
        )}
      </header>
      <div className="op-body">
        <div className="op-main">
          {activeLive && (
            <div className="op-heading">
              <h2>{activeLive.title}</h2>
              <Link href={"/creator/live/" + activeLive.id}>
                К текущему розыгрышу <ChevronRight size={14} />
              </Link>
            </div>
          )}
          <Focus reward={featured} now={now} manage={manage} />
          <section className="op-queue">
            <div className="op-heading">
              <h2>
                Розыгрыши <sup>{rewards.length}</sup>
              </h2>
              <Link href="/creator/rewards">
                Все розыгрыши <ChevronRight size={14} />
              </Link>
            </div>
            {queue.length ? (
              <div className="op-queue-table">
                <div className="op-columns" aria-hidden="true">
                  <span>Кампания</span>
                  <span>Заявки</span>
                  <span>Статус</span>
                </div>
                {queue.map((r) => (
                  <Link className="op-draw" key={r.id} href={detail(r.id)}>
                    <div className="op-draw-name">
                      <span className="op-thumb">
                        <RewardArt reward={r} />
                      </span>
                      <div>
                        <strong>{r.title}</strong>
                        <small>{systemLabel(r.kind)}</small>
                      </div>
                    </div>
                    <span
                      className="op-draw-count"
                      aria-label={"Заявок: " + r.participants}
                    >
                      {r.participants}
                    </span>
                    <span className={"op-state " + phase(r, now)}>
                      <i />
                      {phaseNames[phase(r, now)]}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="op-empty">Пока нет созданных розыгрышей.</p>
            )}
          </section>
          <section className="op-agenda">
            <div className="op-heading">
              <h2>Расписание</h2>
              <span className="op-timezone">МСК</span>
            </div>
            {schedule.length ? (
              schedule.slice(0, 3).map(({ reward, start, at }) => (
                <Link
                  className="op-agenda-row"
                  key={reward.id}
                  href={detail(reward.id)}
                >
                  <TimeLabel at={at} />
                  <span>{start ? "Старт" : "Финиш"}</span>
                  <strong>{reward.title}</strong>
                </Link>
              ))
            ) : (
              <p className="op-empty">Предстоящих стартов и завершений нет.</p>
            )}
          </section>
        </div>
        <aside className="op-side">
          <section className="op-watch">
            <div className="op-heading">
              <h2>На контроле</h2>
            </div>
            {flagged > 0 && (
              <Link className="op-check" href="/creator/protect?status=signal">
                <Mark name="protect" />
                <span>
                  <strong>Проверка заявок</strong>
                  <small>Требуют проверки: {flagged}</small>
                </span>
                <ChevronRight size={14} />
              </Link>
            )}
            {drafts.length > 0 && manage && (
              <Link className="op-check" href="/creator/rewards?status=draft">
                <Mark name="rewards" />
                <span>
                  <strong>Черновики</strong>
                  <small>Ожидают публикации: {drafts.length}</small>
                </span>
                <ChevronRight size={14} />
              </Link>
            )}
            <Link className="op-check" href="/creator/rewards?status=ended">
              <Mark name="inventory" />
              <span>
                <strong>Выдача наград</strong>
                <small>
                  {pending
                    ? `Ожидают получения: ${pending}`
                    : issued
                      ? "Все выданные награды открыты"
                      : "Выданных наград пока нет"}
                </small>
              </span>
              <ChevronRight size={14} />
            </Link>
            <Link className="op-check" href="/creator/integrations">
              <Mark name="integrations" />
              <span>
                <strong>Канал Twitch</strong>
                <small>
                  <i className={connected ? "ok" : "off"} />
                  {connected ? "Подключён" : "Не подключён"}
                </small>
              </span>
              <ChevronRight size={14} />
            </Link>
          </section>
          <Journal events={data.events.slice(0, 5)} now={now} />
        </aside>
      </div>
    </div>
  );
}
