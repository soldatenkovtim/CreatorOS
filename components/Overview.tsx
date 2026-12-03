import { assessRecentEntries } from "@/lib/server/trust";
import { attentionLabel, systemLabel } from "@/components/system-copy";
import { LaunchButton } from "./live/Launcher";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, Plus } from "lucide-react";

import type { AppState, EventItem, Reward } from "@/lib/contract";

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
function TimeLabel({ at }: { at: string }) {
  const d = new Date(at);
  return (
    <time dateTime={at}>
      {calendarDate.format(d)} <span>·</span> {clock.format(d)}
    </time>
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
  operations,
}: {
  data: AppState;
  demo: boolean;
  operations: import("@/lib/activities/types").ConsoleData | null;
}) {
  const now = Date.now(),
    w = data.workspace!;
  const rewards = data.rewards.filter((r) => r.workspaceId === w.id);
  const scheduled = rewards.filter((r) => phase(r, now) === "scheduled");
  const active = rewards.filter((r) => phase(r, now) === "active");
  const drafts = rewards.filter((r) => r.status === "draft");
  const pending = rewards.reduce((n, r) => n + r.awarded - r.claimed, 0);
  const manage = demo || ["creator", "manager"].includes(data.user?.role || "");
  const flagged = data.audience.filter(
    (m) =>
      !m.blocked && assessRecentEntries(m.recentEntries).status === "review",
  ).length;
  const tasks = [
    ...(flagged
      ? [
          {
            href: "/creator/protect?status=signal",
            label: "Проверка заявок",
            note: String(flagged),
          },
        ]
      : []),
    ...(operations?.attention ?? []).map((t) => ({
      ...t,
      label: attentionLabel(t.label),
      note: "Live Console",
    })),
    ...drafts.map((r) => ({
      href: detail(r.id),
      label: r.title,
      note: "Ожидает публикации",
    })),
    ...(pending
      ? [
          {
            href: "/creator/rewards?status=ended",
            label: "Выдача наград",
            note: String(pending),
          },
        ]
      : []),
  ];
  const onAir = [
    ...(operations?.items ?? [])
      .filter((i) => ["open", "paused", "closed"].includes(i.status))
      .map((i) => ({
        href: "/creator/activities/" + i.id,
        title: i.title,
        kind: i.kind === "poll" ? "Голосование" : "Очередь",
        count: i.count,
        ends: i.ends,
      })),
    ...(operations?.legacy ?? []).map((i) => ({
      href: "/creator/live/" + i.id,
      title: i.title,
      kind: "Розыгрыш",
      count: i.count,
      ends: i.ends,
    })),
    ...active.map((r) => ({
      href: detail(r.id),
      title: r.title,
      kind: systemLabel(r.kind),
      count: r.participants,
      ends: r.ends,
    })),
  ];
  return (
    <div className="op-desk op-shift">
      <header className="op-mast">
        <div>
          <p className="op-dateline">{fullDate.format(now)}</p>
          <h1>{w.name}</h1>
        </div>
        <Link className="op-manage" href="/creator/live">
          Live Console <ArrowUpRight size={16} />
        </Link>
      </header>
      <div className="op-body">
        <div className="op-main">
          <section className="shift-live">
            <div className="op-heading">
              <h2>Текущие активности</h2>
              <span>{onAir.length}</span>
            </div>
            {onAir.map((i) => (
              <Link className="shift-run" href={i.href} key={i.href}>
                <span>{i.kind}</span>
                <div>
                  <strong>{i.title}</strong>
                  {i.ends && (
                    <small className="shift-end">
                      Финиш · МСК <TimeLabel at={i.ends} />
                    </small>
                  )}
                </div>
                <small>Участники · {i.count}</small>
                <ChevronRight size={16} />
              </Link>
            ))}
            {!onAir.length && (
              <p className="op-empty">
                Активности появятся здесь после запуска.
              </p>
            )}
            {manage && (
              <LaunchButton className="shift-launch">
                <Plus size={16} />
                Запустить розыгрыш
              </LaunchButton>
            )}
          </section>
          {scheduled.length > 0 && (
            <section>
              <div className="op-heading">
                <h2>Расписание</h2>
                <span>МСК</span>
              </div>
              {scheduled.map((r) => (
                <Link className="op-agenda-row" href={detail(r.id)} key={r.id}>
                  <TimeLabel at={r.starts} />
                  <span>Старт</span>
                  <strong>{r.title}</strong>
                </Link>
              ))}
            </section>
          )}
        </div>
        <aside className="op-side">
          <section className="shift-tasks">
            <div className="op-heading">
              <h2>Требуют внимания</h2>
            </div>
            {tasks.length ? (
              tasks.map((t, i) => (
                <Link className="shift-task" key={t.href + i} href={t.href}>
                  <div>
                    <small>{t.note}</small>
                    <strong>{t.label}</strong>
                  </div>
                  <ChevronRight size={16} />
                </Link>
              ))
            ) : (
              <p className="op-empty">Действий пока не требуется.</p>
            )}
          </section>
          {data.events.length > 0 && (
            <details className="shift-history">
              <summary>Журнал событий</summary>
              <Journal events={data.events.slice(0, 5)} now={now} />
            </details>
          )}
        </aside>
      </div>
    </div>
  );
}
