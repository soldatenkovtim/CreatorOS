import { systemLabel } from "@/components/system-copy";
import { Select } from "@/components/Select";
import { HubNav } from "../live/Hub";
import Link from "next/link";
import {
  ArrowUpRight,
  ArrowLeft,
  ChevronRight,
  Plus,
  Search,
} from "lucide-react";
import { RewardArt } from "@/components/RewardArt";
import type { AppState, Reward } from "@/lib/contract";
import { ActionForm } from "./forms";
import { ButtonLink, date, status, type Props } from "./shared";
import "./rewards.css";

type ListProps = Pick<Props, "data" | "query" | "demo"> & {
  mine: Reward[];
  manage: boolean;
};
const index = "/creator/rewards";
const detail = (id: string) => index + "/" + encodeURIComponent(id);
const shortDate = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "short",
  timeZone: "Europe/Moscow",
});
const clock = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Moscow",
});
const filters = [
  ["", "Все"],
  ["published", "Опубликованные"],
  ["draft", "Черновики"],
  ["ended", "Завершённые"],
  ["archived", "Архив"],
] as const;
const order: Record<string, (a: Reward, b: Reward) => number> = {
  deadline: (a, b) => a.ends.localeCompare(b.ends),
  audience: (a, b) => b.participants - a.participants,
  name: (a, b) => a.title.localeCompare(b.title, "ru"),
};
function State({ reward }: { reward: Reward }) {
  const text = status(reward);
  const tone =
    reward.status === "published"
      ? text === "Идёт приём"
        ? "live"
        : "scheduled"
      : reward.status;
  return (
    <span className={"rw-state rw-" + tone}>
      <i />
      {text}
    </span>
  );
}
function CampaignAction({ reward, demo }: { reward: Reward; demo?: boolean }) {
  const values = { id: reward.id };
  if (reward.status === "draft")
    return (
      <ActionForm
        demo={demo}
        action="publish"
        values={values}
        label="Опубликовать"
      />
    );
  if (reward.status === "published" && Date.parse(reward.starts) <= Date.now())
    return (
      <ActionForm
        demo={demo}
        action="end"
        values={values}
        label="Завершить и выдать награды"
        secondary
        confirmText="Завершить приём заявок и выдать награды победителям? Отменить выдачу невозможно."
      />
    );
  if (reward.status === "ended")
    return (
      <ActionForm
        demo={demo}
        action="archive"
        values={values}
        label="В архив"
        secondary
      />
    );
  return null;
}
function Detail({
  reward: r,
  data,
  demo,
  manage,
}: {
  reward: Reward;
  data: AppState;
  demo?: boolean;
  manage: boolean;
}) {
  const entrants = data.entrants.filter((e) => e.rewardId === r.id);
  return (
    <article className="rw-detail rw-surface">
      <Link className="rw-back" href={index}>
        <ArrowLeft size={15} />
        Все розыгрыши
      </Link>
      <header className="rw-detail-title">
        <h1>{r.title}</h1>
        <State reward={r} />
      </header>
      <div className="rw-manifest">
        <div className="rw-full-art">
          <RewardArt reward={r} variant="wide" />
        </div>
        <dl className="rw-print">
          <div>
            <dt>Тип награды</dt>
            <dd>{systemLabel(r.kind)}</dd>
          </div>
          <div>
            <dt>Коды в пуле</dt>
            <dd>{r.stock}</dd>
          </div>
          <div>
            <dt>Победителей по условиям</dt>
            <dd>{r.winners}</dd>
          </div>
          <div>
            <dt>Выдано / открыто</dt>
            <dd>
              {r.awarded} / {r.claimed}
            </dd>
          </div>
        </dl>
      </div>
      <div className="rw-detail-grid">
        <section>
          <h2>Параметры кампании</h2>
          {r.description && <p className="rw-description">{r.description}</p>}
          <dl className="rw-parameters">
            <div>
              <dt>Начало</dt>
              <dd>{date(r.starts)} МСК</dd>
            </div>
            <div>
              <dt>Завершение</dt>
              <dd>{date(r.ends)} МСК</dd>
            </div>
            <div>
              <dt>Допуск</dt>
              <dd>
                {r.followRequired ? "Подписчики в Backstage" : "Все зрители"}
                {r.minAge > 0 && " · возраст аккаунта от " + r.minAge + " дн."}
              </dd>
            </div>
          </dl>
          <div className="rw-actions">
            {manage && <CampaignAction reward={r} demo={demo} />}
            {r.status === "published" && (
              <Link
                className="rw-external"
                href={"/c/" + r.slug + "#reward-" + r.id}
              >
                Публичная страница
                <ArrowUpRight size={15} />
              </Link>
            )}
          </div>
        </section>
        <section>
          <div className="rw-section-title">
            <h2>Участники</h2>
            <span>{r.participants}</span>
          </div>
          {entrants.length ? (
            <ul className="rw-entrants">
              {entrants.map((e) => (
                <li key={e.userId}>
                  <strong>{e.name}</strong>
                  <span>{e.won ? "Победитель" : "Заявка принята"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rw-description">
              {demo && r.participants > 0
                ? "Список зрителей скрыт в демо-пространстве."
                : "Заявок пока нет."}
            </p>
          )}
        </section>
      </div>
    </article>
  );
}
function Stock({ mine }: { mine: Reward[] }) {
  const total = mine.reduce((sum, r) => sum + r.stock, 0);
  if (!total) return null;
  const issued = mine.reduce((sum, r) => sum + r.awarded, 0);
  const opened = mine.reduce((sum, r) => sum + r.claimed, 0);
  const quantities = [
    { label: "В резерве", value: total - issued, kind: "stock" },
    { label: "Ожидают открытия", value: issued - opened, kind: "held" },
    { label: "Открыты зрителями", value: opened, kind: "claimed" },
  ];
  return (
    <section className="rw-stock">
      <div className="rw-stock-title">
        <h2>Пул наград</h2>
        <p>Во всех кампаниях</p>
      </div>
      <div className="rw-stock-summary">
        <div className="rw-stock-strip" aria-hidden="true">
          {quantities.map((q) => (
            <i
              key={q.kind}
              className={q.kind}
              style={{ width: (100 * q.value) / total + "%" }}
            />
          ))}
        </div>
        <dl>
          {quantities.map((q) => (
            <div key={q.kind}>
              <dt>
                <i className={q.kind} />
                {q.label}
              </dt>
              <dd>{q.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
function filterHref(query: NonNullable<Props["query"]>, status: string) {
  const params = new URLSearchParams({ tab: "campaigns" });
  if (status) params.set("status", status);
  if (query.q) params.set("q", query.q);
  if (query.sort) params.set("sort", query.sort);
  return params.size ? index + "?" + params.toString() : index;
}
export function Rewards({ data, query = {}, demo, mine, manage }: ListProps) {
  if (query.id) {
    const reward = mine.find((r) => r.id === query.id);
    return reward ? (
      <Detail reward={reward} data={data} demo={demo} manage={manage} />
    ) : (
      <div className="rw-empty">
        <h1>Розыгрыш не найден</h1>
        <ButtonLink secondary href={index}>
          Все розыгрыши
        </ButtonLink>
      </div>
    );
  }
  const q = (query.q || "").trim().toLocaleLowerCase("ru");
  const sort = Object.hasOwn(order, query.sort || "")
    ? query.sort!
    : "deadline";
  const filtered = mine
    .filter(
      (r) =>
        (!query.status || r.status === query.status) &&
        (!q || (r.title + " " + r.kind).toLocaleLowerCase("ru").includes(q)),
    )
    .sort(order[sort]);
  return (
    <article className="rw-index rw-surface">
      <header className="rw-heading">
        <div>
          <p>{data.workspace?.name}</p>
          <h1>Кампании</h1>
        </div>
        {manage && (
          <ButtonLink href={index + "?new=1"}>
            <Plus size={16} />
            Запланировать кампанию
          </ButtonLink>
        )}
      </header>
      <HubNav tab="campaigns" />
      <nav className="rw-tabs" aria-label="Статус розыгрыша">
        {filters.map(([key, title]) => (
          <Link
            aria-current={(query.status || "") === key ? "page" : undefined}
            key={key}
            href={filterHref(query, key)}
          >
            {title}
            <span>
              {key ? mine.filter((r) => r.status === key).length : mine.length}
            </span>
          </Link>
        ))}
      </nav>
      <form
        key={[query.q, query.sort, query.status].join("|")}
        className="rw-tools"
        action={index}
      >
        {!!query.status && (
          <input type="hidden" name="status" value={query.status} />
        )}
        <label className="rw-search">
          <Search size={16} />
          <input
            name="q"
            aria-label="Поиск по названию или типу награды"
            placeholder="Название или тип награды"
            defaultValue={query.q}
          />
        </label>
        <input type="hidden" name="tab" value="campaigns" />
        <label className="rw-sort">
          <span>Сортировка</span>
          <Select
            name="sort"
            aria-label="Сортировка кампаний"
            defaultValue={sort}
          >
            <option value="deadline">По завершению</option>
            <option value="audience">По участникам</option>
            <option value="name">По названию</option>
          </Select>
        </label>
        <button className="rw-apply" type="submit">
          Применить
        </button>
      </form>
      {filtered.length > 0 ? (
        <div
          className="rw-ledger"
          role="table"
          aria-label="Розыгрыши рабочего пространства"
        >
          <div className="rw-ledger-head rw-ledger-grid" role="row">
            {[
              "Кампания",
              "Статус",
              "Участники",
              "Награды",
              "Завершение, МСК",
            ].map((t) => (
              <span key={t} role="columnheader">
                {t}
              </span>
            ))}
            <span aria-label="Действия" role="columnheader" />
          </div>
          {filtered.map((r) => (
            <div className="rw-ledger-row rw-ledger-grid" role="row" key={r.id}>
              <div className="rw-campaign" role="cell">
                <Link href={detail(r.id)} className="rw-campaign-link">
                  <span className="rw-thumb">
                    <RewardArt reward={r} />
                  </span>
                  <span className="rw-campaign-title">
                    <strong>{r.title}</strong>
                    <small>{systemLabel(r.kind)}</small>
                  </span>
                </Link>
              </div>
              <div className="rw-status-cell" role="cell">
                <State reward={r} />
              </div>
              <div className="rw-data" role="cell">
                <span className="rw-mobile-label">Участники</span>
                <strong>{r.participants}</strong>
              </div>
              <div className="rw-data" role="cell">
                <span className="rw-mobile-label">Награды</span>
                <strong>{r.winners}</strong>
                <small>Выдано {r.awarded}</small>
              </div>
              <div className="rw-data" role="cell">
                <span className="rw-mobile-label">До · МСК</span>
                <time dateTime={r.ends}>
                  {shortDate.format(new Date(r.ends))}
                </time>
                <small>{clock.format(new Date(r.ends))}</small>
              </div>
              <div className="rw-row-action" role="cell">
                <Link href={detail(r.id)} aria-label={"Управление: " + r.title}>
                  <ChevronRight size={18} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <section className="rw-empty">
          <h2>{mine.length ? "Ничего не найдено" : "Первый розыгрыш"}</h2>
          <p>
            {mine.length
              ? "Измените запрос или выберите другой статус."
              : "Создайте кампанию и добавьте награды для зрителей."}
          </p>
          {mine.length > 0 && <Link href={index}>Сбросить фильтры</Link>}
        </section>
      )}
      <Stock mine={mine} />
    </article>
  );
}
