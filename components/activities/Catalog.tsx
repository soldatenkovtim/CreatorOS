"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, ChevronRight, Search } from "lucide-react";
import { Select } from "@/components/Select";
import { Mark, type MarkName } from "@/components/Mark";
import type { ConsoleData, FeedItem, Item } from "@/lib/activities/types";
import "./Catalog.css";

const formatDate = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Moscow",
});
const typeNames: Record<string, string> = {
  poll: "Голосование",
  queue: "Очередь зрителей",
  roulette: "Рулетка",
  giveaway: "Розыгрыш",
  campaign: "Кампания",
};
const stateNames: Record<string, string> = {
  draft: "Черновик",
  scheduled: "По расписанию",
  open: "Приём открыт",
  paused: "На паузе",
  closed: "Приём закрыт",
  completed: "Завершено",
  cancelled: "Отменено",
  drawing: "Идёт выбор",
  resolving: "Идёт выбор",
  ended: "Завершено",
  published: "Опубликовано",
  active: "Приём открыт",
};
const entryNames: Record<string, string> = {
  waiting: "В очереди",
  called: "Вас вызывают · Подтвердить готовность",
  confirmed: "Готовность подтверждена",
  in_progress: "Вы участвуете",
  completed: "Участие завершено",
  skipped: "Вызов пропущен",
  withdrawn: "Вы вышли из очереди",
  removed: "Заявка снята",
  voted: "Голос учтён",
  review: "Заявка на проверке",
  admitted: "Вы участвуете",
  rejected: "В участии отказано",
  joined: "Вы участвуете",
  winner: "Вы выиграли",
};
const symbols: Record<string, MarkName> = {
  poll: "activity",
  queue: "audience",
  roulette: "discover",
  giveaway: "rewards",
  campaign: "rewards",
};
function feedHref(item: FeedItem) {
  if (item.kind === "poll" || item.kind === "queue") return "/a/" + item.id;
  if (item.kind === "campaign")
    return "/c/" + encodeURIComponent(item.slug) + "#reward-" + item.id;
  return "/r/" + item.id;
}
const groups: Record<string, (item: Item) => boolean> = {
  all: () => true,
  live: (item) => ["open", "paused", "closed"].includes(item.status),
  scheduled: (item) => item.status === "scheduled",
  drafts: (item) => item.status === "draft",
  history: (item) => ["completed", "cancelled"].includes(item.status),
};
export function Catalog({
  items,
  demo,
}: {
  items: ConsoleData["items"];
  demo: boolean;
}) {
  const [query, search] = useState(""),
    [kind, setKind] = useState("all"),
    [group, setGroup] = useState("all");
  const needle = query.trim().toLocaleLowerCase();
  const result = items.filter(
    (i) =>
      groups[group](i) &&
      (kind === "all" || i.kind === kind) &&
      [i.title, i.community, typeNames[i.kind]]
        .join(" ")
        .toLocaleLowerCase()
        .includes(needle),
  );
  return (
    <article className="act-catalog">
      <header className="act-cat-head">
        <div>
          <p>{demo ? "Демо-пространство" : "Студия автора"}</p>
          <h1>Активности</h1>
        </div>
        <Link className="act-cat-cta" href="/creator/live">
          Live Console <ArrowUpRight size={15} />
        </Link>
      </header>
      <div className="act-cat-tools">
        <label className="act-search">
          <Search size={16} />
          <input
            aria-label="Поиск активностей"
            type="search"
            placeholder="Поиск по названию"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <Select
          aria-label="Тип активности"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="all">Все типы</option>
          <option value="poll">Голосования</option>
          <option value="queue">Очереди</option>
        </Select>
        <Select
          aria-label="Состояние активности"
          value={group}
          onChange={(e) => setGroup(e.target.value)}
        >
          <option value="all">Все состояния</option>
          <option value="live">Текущие</option>
          <option value="scheduled">В расписании</option>
          <option value="drafts">Черновики</option>
          <option value="history">История</option>
        </Select>
      </div>
      <div className="act-cat-list">
        {result.length ? (
          result.map((i) => (
            <Link
              className="act-cat-row"
              key={i.id}
              href={"/creator/activities/" + i.id}
            >
              <Mark name={symbols[i.kind]} size={23} />
              <div className="act-cat-info">
                <small>{typeNames[i.kind]}</small>
                <strong>{i.title}</strong>
              </div>
              <span className="act-cat-stat">
                {stateNames[i.status]}
                <small>
                  {i.status === "scheduled" && i.starts
                    ? formatDate.format(Date.parse(i.starts)) + " МСК"
                    : "Участники · " + i.count}
                </small>
              </span>
              <ChevronRight size={16} />
            </Link>
          ))
        ) : (
          <p className="act-cat-empty">
            {items.length
              ? "По этим фильтрам активностей нет."
              : "Голосования и очереди появятся здесь после создания в Live Console."}
          </p>
        )}
      </div>
      <Link href="/creator/rewards" className="act-legacy">
        <Mark name="rewards" size={24} />
        <div>
          <strong>Розыгрыши и рулетки</strong>
          <small>
            Кампании, сессии по кодовому слову, пресеты и пулы наград
          </small>
        </div>
        <ArrowUpRight size={18} />
      </Link>
    </article>
  );
}

function FeedList({ title, items }: { title: string; items: FeedItem[] }) {
  if (!items.length) return null;
  return (
    <section className="act-feed-block">
      <h2>{title}</h2>
      <div>
        {items.map((i) => (
          <Link
            className="act-feed-row"
            key={i.kind + "-" + i.id}
            href={feedHref(i)}
          >
            <Mark name={symbols[i.kind] || "activity"} size={21} />
            <div className="act-cat-info">
              <small>
                {i.community} · {typeNames[i.kind] || "Активность"}
              </small>
              <strong>{i.title}</strong>
              {i.starts && i.status === "scheduled" && (
                <small>
                  <time dateTime={i.starts}>
                    {formatDate.format(Date.parse(i.starts))} МСК
                  </time>
                </small>
              )}
              {i.mine && <small>{stateNames[i.status]}</small>}
            </div>
            <span
              className={
                "act-feed-state" + (i.mine === "called" ? " act-called" : "")
              }
            >
              {i.mine
                ? entryNames[i.mine] || stateNames[i.status]
                : stateNames[i.status]}
            </span>
            <ChevronRight size={15} />
          </Link>
        ))}
      </div>
    </section>
  );
}
export function Feed({
  items,
  section,
}: {
  items: FeedItem[];
  section: string;
}) {
  if (!items.length) return null;
  const ranked = [...items].sort(
    (a, b) => Number(b.followed) - Number(a.followed),
  );
  if (section === "activity")
    return (
      <FeedList title="Мои участия" items={ranked.filter((i) => i.mine)} />
    );
  if (section === "discover")
    return <FeedList title="Публичные активности" items={ranked} />;
  const now = ranked.filter(
    (i) =>
      !i.mine &&
      ["open", "active", "published", "drawing", "resolving"].includes(
        i.status,
      ),
  );
  const later = ranked
    .filter((i) => !i.mine && i.followed && i.status === "scheduled")
    .sort((a, b) => (a.starts || "").localeCompare(b.starts || ""));
  return (
    <div className="act-feed">
      <FeedList title="Сейчас" items={now} />
      <FeedList
        title="Мои участия"
        items={ranked.filter(
          (i) =>
            i.mine && !["completed", "ended", "cancelled"].includes(i.status),
        )}
      />
      <FeedList title="Расписание ваших сообществ" items={later} />
    </div>
  );
}
