import { Channel } from "../studio/Channel";
import { defaultLayout } from "@/lib/studio/types";
import { systemLabel } from "@/components/system-copy";
import { Feed } from "@/components/activities/Catalog";
import { Select } from "@/components/Select";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, Search } from "lucide-react";
import type { ReactNode } from "react";
import { Mark } from "@/components/Mark";
import { RewardArt } from "@/components/RewardArt";
import type { Award, Reward, Workspace } from "@/lib/contract";
import { ActionForm } from "./forms";
import { ButtonLink, date, Field, safeUrl, status, type Props } from "./shared";
import "./viewer.css";

const shortDate = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Moscow",
});
const short = (s: string) => shortDate.format(new Date(s));
const drawPath = (r: Reward) => "/c/" + r.slug + "#reward-" + r.id;
function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.slice(0, 1))
    .join("")
    .toUpperCase();
}
function imageStyle(src: string) {
  const safe = safeUrl(src);
  return safe
    ? { backgroundImage: "url(" + JSON.stringify(safe) + ")" }
    : undefined;
}
function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="vh-heading">
      <h1>{title}</h1>
      {children}
    </header>
  );
}
function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="vh-section">
      <header>
        <h2>{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}
function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link className="vh-textlink" href={href}>
      {children}
      <ChevronRight size={15} />
    </Link>
  );
}
function EmptyState({
  title,
  desc,
  children,
}: {
  title: string;
  desc?: string;
  children?: ReactNode;
}) {
  return (
    <div className="vh-empty">
      <h3>{title}</h3>
      {desc && <p>{desc}</p>}
      {children}
    </div>
  );
}
function Avatar({ name, src }: { name: string; src: string }) {
  const img = imageStyle(src);
  return (
    <span aria-hidden="true" className="vh-avatar" style={img}>
      {!img && initials(name)}
    </span>
  );
}
function CommunityList({ items }: { items: Workspace[] }) {
  return (
    <div className="vh-communities">
      {items.map((w) => (
        <Link
          href={"/c/" + w.slug}
          key={w.id}
          className={"vh-community" + (w.cover ? "" : " no-cover")}
        >
          {w.cover && (
            <div className="vh-community-back" style={imageStyle(w.cover)} />
          )}
          <div className="vh-community-id">
            <Avatar name={w.name} src={w.avatar} />
            <span>@{w.slug}</span>
          </div>
          <h3>{w.name}</h3>
          {w.description && <p>{w.description}</p>}
          <ArrowUpRight aria-hidden="true" size={18} />
        </Link>
      ))}
    </div>
  );
}
function DrawRow({ r }: { r: Reward }) {
  const future = status(r) === "Предстоит";
  return (
    <Link className="vh-draw-row" href={drawPath(r)}>
      <div className="vh-draw-thumb">
        <RewardArt reward={r} />
      </div>
      <div className="vh-draw-desc">
        <span>
          {r.community} / {systemLabel(r.kind)}
        </span>
        <h3>{r.title}</h3>
      </div>
      <div className="vh-draw-time">
        <span>{status(r)}</span>
        <time dateTime={future ? r.starts : r.ends}>
          {future ? "с" : "до"} {short(future ? r.starts : r.ends)}
        </time>
      </div>
      <ChevronRight size={17} aria-hidden="true" />
    </Link>
  );
}
function PersonalShelf({
  items,
  recentEntry,
}: {
  items: Award[];
  recentEntry?: string;
}) {
  return (
    <aside className="vh-shelf">
      <header>
        <Mark name="inventory" size={24} />
        <h2>Инвентарь</h2>
      </header>
      {items.length > 0 ? (
        <div className="vh-latest-award">
          <span>Последняя награда</span>
          <strong>{items[0].title}</strong>
          <p>{items[0].community}</p>
        </div>
      ) : (
        <p>Здесь появятся выигранные награды и ваши коды.</p>
      )}
      <TextLink href="/viewer/inventory">Открыть инвентарь</TextLink>
      <div className="vh-shelf-lower">
        <span>Последняя заявка</span>
        <strong>{recentEntry || "Заявок пока нет"}</strong>
        <TextLink href="/viewer/activity">История участия</TextLink>
      </div>
    </aside>
  );
}
export function PublicDraw({
  r,
  signed,
  login,
}: {
  r: Reward;
  signed: boolean;
  login: string;
}) {
  const live = status(r) === "Идёт приём";
  return (
    <article id={"reward-" + r.id} className="vh-public-draw">
      <div className="vh-public-art">
        <RewardArt reward={r} />
      </div>
      <div className="vh-public-info">
        <span className="vh-kicker">
          {systemLabel(r.kind)} / {status(r)}
        </span>
        <h3>{r.title}</h3>
        {r.description && <p>{r.description}</p>}
        <dl className="vh-draw-facts">
          <div>
            <dt>Приём заявок, МСК</dt>
            <dd>
              {date(r.starts)} — {date(r.ends)}
            </dd>
          </div>
          <div>
            <dt>Победителей</dt>
            <dd>{r.winners}</dd>
          </div>
          <div>
            <dt>Условия участия</dt>
            <dd>
              {r.followRequired
                ? "Подписка на сообщество в Backstage"
                : "Для всех зрителей"}
              {r.minAge > 0 && " · аккаунт от " + r.minAge + " дн."}
            </dd>
          </div>
        </dl>
        {r.joined ? (
          r.status === "published" ? (
            <span className="bs-success">Ваша заявка принята</span>
          ) : (
            <ButtonLink secondary href="/viewer/inventory">
              Открыть инвентарь
            </ButtonLink>
          )
        ) : (
          live &&
          (signed ? (
            <ActionForm
              action="join"
              label="Принять участие"
              values={{ id: r.id }}
            />
          ) : (
            <ButtonLink href={login}>Войти и участвовать</ButtonLink>
          ))
        )}
      </div>
    </article>
  );
}
export function Public({ data, demo }: Props) {
  const w = data.publicSpace;
  if (!w)
    return (
      <EmptyState title="Сообщество не найдено">
        <TextLink href="/viewer/discover">Открыть каталог</TextLink>
      </EmptyState>
    );
  const login =
    "/auth/login?next=" +
    encodeURIComponent(demo ? "/viewer/discover" : "/c/" + w.slug);
  const items = data.rewards.filter(
    (r) => r.workspaceId === w.id && (r.status === "published" || r.joined),
  );
  const signed = Boolean(data.user && !demo);
  return (
    <div className="vh-public">
      <Channel
        page={{
          ...w,
          ...(w.layout ?? defaultLayout),
          url: safeUrl(w.url) || "",
          avatar: safeUrl(w.avatar) || "",
          cover: safeUrl(w.cover) || "",
        }}
        slug={w.slug}
        actions={
          <>
            {signed ? (
              <ActionForm
                action="follow"
                values={{ id: w.id, following: !w.following }}
                secondary={w.following}
                label={w.following ? "Отписаться" : "Подписаться"}
              />
            ) : (
              <ButtonLink href={login}>Войти и подписаться</ButtonLink>
            )}
          </>
        }
        activities={
          <>
            {items.length ? (
              items.map((r) => (
                <PublicDraw key={r.id} r={r} login={login} signed={signed} />
              ))
            ) : (
              <EmptyState
                title="Пока нет опубликованных розыгрышей"
                desc="Здесь появятся новые активности сообщества."
              />
            )}
          </>
        }
      />
    </div>
  );
}
export function Viewer({
  data,
  section,
  query = {},
  demo,
  twitch,
  activityFeed = [],
}: Props) {
  const { user, communities, inventory } = data;
  const following = communities.filter((w) => w.following),
    feed = data.rewards.filter((r) => r.status === "published"),
    joined = data.rewards.filter((r) => r.joined),
    history = (data.viewerEvents || []).filter((e) =>
      ["join", "award", "follow", "unfollow"].includes(e.action),
    );
  const readable: Record<string, string> = {
    join: "Заявка на участие",
    award: "Присуждена награда",
    follow: "Подписка на сообщество",
    unfollow: "Отписка от сообщества",
  };
  if (section === "discover") {
    const match = (s: string) =>
      s.toLowerCase().includes((query.q || "").trim().toLowerCase());
    const groups = communities.filter(
      (w) =>
        match(w.name + " " + w.slug + " " + w.description) &&
        (!query.creator || w.slug === query.creator),
    );
    const interactiveKinds: Record<string, string> = {
      poll: "Голосования",
      queue: "Очереди зрителей",
      roulette: "Рулетки",
      giveaway: "Розыгрыши в эфире",
    };
    const activeKind = query.kind?.startsWith("live:")
      ? query.kind.slice(5)
      : null;
    const interactive = activityFeed.filter(
      (i) =>
        i.kind !== "campaign" &&
        (!query.creator || i.slug === query.creator) &&
        (!query.kind || activeKind === i.kind) &&
        match(
          [i.title, i.community, i.slug, interactiveKinds[i.kind]].join(" "),
        ),
    );
    const activities = feed.filter(
      (r) =>
        match(r.community + " " + r.title + " " + r.description) &&
        (!query.creator || r.slug === query.creator) &&
        (!query.kind || r.kind === query.kind),
    );
    return (
      <div className="vh">
        <Heading title="Каталог" />
        <form className="bs-filter vh-search">
          <label>
            <Search size={17} />
            <input
              aria-label="Поиск"
              name="q"
              defaultValue={query.q}
              placeholder="Автор, сообщество или активность"
            />
          </label>
          <Select
            aria-label="Автор"
            name="creator"
            defaultValue={query.creator}
          >
            <option value="">Все авторы</option>
            {communities.map((w) => (
              <option key={w.id} value={w.slug}>
                {w.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Тип активности или награды"
            name="kind"
            defaultValue={query.kind}
          >
            <option value="">Все активности</option>
            {Object.entries(interactiveKinds).map(([k, label]) => (
              <option key={k} value={"live:" + k}>
                {label}
              </option>
            ))}
            {[...new Set(feed.map((r) => r.kind))].map((k) => (
              <option key={k} value={k}>
                {systemLabel(k)}
              </option>
            ))}
          </Select>
          <button className="bs-btn bs-btn-alt">Найти</button>
        </form>
        {!query.kind && (
          <Section title="Сообщества">
            {groups.length ? (
              <CommunityList items={groups} />
            ) : (
              <EmptyState title="Сообщества не найдены" />
            )}
          </Section>
        )}
        <Feed items={interactive} section="discover" />
        {activeKind && !interactive.length && (
          <EmptyState title="Активности не найдены" />
        )}
        {!activeKind && (
          <Section title="Розыгрыши">
            {activities.length ? (
              <div className="vh-browse">
                {activities.map((r) => (
                  <Link
                    className="vh-browse-item"
                    key={r.id}
                    href={drawPath(r)}
                  >
                    <div className="vh-browse-art">
                      <RewardArt reward={r} variant="wide" />
                      <span>{status(r)}</span>
                    </div>
                    <small>
                      {r.community} / {systemLabel(r.kind)}
                    </small>
                    <h3>{r.title}</h3>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState title="Розыгрыши не найдены" />
            )}
          </Section>
        )}
      </div>
    );
  }
  if (!user && !demo && section !== "home")
    return (
      <div className="vh">
        <Heading title="Кабинет зрителя" />
        <EmptyState
          title="Войдите в свой аккаунт"
          desc="После входа здесь появятся ваши подписки, заявки и награды."
        >
          <ButtonLink
            href={
              "/auth/login?next=" + encodeURIComponent("/viewer/" + section)
            }
          >
            Войти
          </ButtonLink>
        </EmptyState>
      </div>
    );
  if (section === "following")
    return (
      <div className="vh">
        <Heading title="Мои сообщества">
          <TextLink href="/viewer/discover">Найти авторов</TextLink>
        </Heading>
        <Section title="Подписки в Backstage">
          {following.length ? (
            <CommunityList items={following} />
          ) : (
            <EmptyState
              title="Вы ещё ни на кого не подписаны"
              desc="Откройте страницу автора в каталоге и нажмите «Подписаться»."
            />
          )}
        </Section>
      </div>
    );
  if (section === "inventory")
    return (
      <div className="vh">
        <Heading title="Мой инвентарь">
          <span className="vh-heading-meta">Наград · {inventory.length}</span>
        </Heading>
        {inventory.length ? (
          <div className="vh-wallet">
            {inventory.map((a) => (
              <article
                className="vh-collectible"
                key={a.id}
                data-award-id={a.id}
              >
                <div className="vh-collectible-art">
                  <RewardArt reward={a} variant="wide" />
                </div>
                <div className="vh-collectible-meta">
                  <span className="vh-kicker">{systemLabel(a.kind)}</span>
                  <h2>{a.title}</h2>
                  <p>{a.community}</p>
                </div>
                <div className="vh-collectible-code">
                  <small>
                    {date(a.created)} МСК ·{" "}
                    {a.manual
                      ? "Выдано вручную"
                      : a.claimed
                        ? "Код открыт"
                        : "Ожидает получения"}
                  </small>
                  {!a.manual && (
                    <ActionForm
                      reveal
                      demo={demo}
                      action="reveal"
                      values={{ id: a.id }}
                      label="Показать код"
                      secondary
                    />
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="vh-wallet-empty">
            <EmptyState
              title="Пока нет наград"
              desc="Когда вы выиграете в розыгрыше, награда появится здесь."
            >
              <ButtonLink href="/viewer/discover">
                Посмотреть розыгрыши
              </ButtonLink>
            </EmptyState>
          </div>
        )}
      </div>
    );
  if (section === "activity")
    return (
      <div className="vh">
        <Heading title="Моя активность" />
        <Feed
          items={activityFeed.filter(
            (i) => i.kind === "poll" || i.kind === "queue",
          )}
          section="activity"
        />
        {!!data.liveHistory?.length && (
          <Section title="Розыгрыши в эфире">
            {data.liveHistory.map((item) => (
              <Link
                className="live-row"
                href={(item.winner ? "/claim/" : "/r/") + item.id}
                key={item.id}
              >
                <div>
                  <strong>{item.title}</strong>
                  <small>
                    {item.community} · {date(item.entered)} МСК
                  </small>
                </div>
                <span>
                  {item.winner
                    ? "Вы выиграли"
                    : item.status === "ended"
                      ? "Завершён"
                      : item.status === "cancelled"
                        ? "Отменён"
                        : "Заявка сохранена"}
                </span>
              </Link>
            ))}
          </Section>
        )}
        <Section title="Мои заявки">
          {joined.length ? (
            joined.map((r) => <DrawRow key={r.id} r={r} />)
          ) : (
            <EmptyState title="Вы ещё не участвовали в розыгрышах">
              <TextLink href="/viewer/discover">Открыть каталог</TextLink>
            </EmptyState>
          )}
        </Section>
        {history.length > 0 && (
          <Section title="История действий">
            <ol className="vh-history">
              {history.map((e) => (
                <li key={e.id}>
                  <time dateTime={e.created}>{date(e.created)} МСК</time>
                  <h3>{readable[e.action]}</h3>
                  <span>{e.detail}</span>
                </li>
              ))}
            </ol>
          </Section>
        )}
      </div>
    );
  if (section === "profile")
    return (
      <div className="vh">
        <Heading title="Мой профиль" />
        <div className="vh-profile">
          <aside className="vh-profile-id">
            <Avatar
              name={user?.name || "Демо-профиль"}
              src={user?.avatar || ""}
            />
            <h2>{user?.name || "Демо-профиль"}</h2>
            {user?.email && <p>{user.email}</p>}
            <Link href="/viewer/following">
              <span>Подписки</span>
              <strong>{following.length}</strong>
            </Link>
            <Link href="/viewer/inventory">
              <span>Получено наград</span>
              <strong>{inventory.length}</strong>
            </Link>
          </aside>
          <div>
            <Section title="Личные данные">
              <ActionForm
                action="profile"
                demo={demo}
                label="Сохранить профиль"
              >
                <Field
                  label="Никнейм"
                  name="name"
                  required
                  max={60}
                  value={user?.name}
                />
                <Field
                  label="Ссылка на аватар"
                  type="url"
                  name="avatar"
                  value={user?.avatar}
                />
                <label className="bs-check">
                  <input
                    name="privateProfile"
                    type="checkbox"
                    defaultChecked={user?.privateProfile}
                  />
                  Скрыть имя в списках участников
                </label>
              </ActionForm>
            </Section>
            <Section title="Аккаунт">
              {data.workspace && (
                <p>
                  Twitch пространства {data.workspace.name} ·{" "}
                  {twitch?.connected ? "подключён" : "не подключён"}.{" "}
                  <TextLink href="/creator/integrations">
                    Управлять подключениями
                  </TextLink>
                </p>
              )}
              <ActionForm
                action="logout"
                label="Выйти"
                secondary
                demo={demo}
                to="/auth/login"
              />
              <details className="vh-delete">
                <summary>Удалить аккаунт</summary>
                <p>
                  {user?.email === null
                    ? "Подтвердите удаление повторным входом через Twitch."
                    : "Для удаления персональных данных подтвердите пароль."}{" "}
                  При удалении аккаунта владельца его публичная страница и
                  розыгрыши закрываются. Выданные награды остаются у
                  получателей.
                </p>
                {user?.email === null ? (
                  <form method="post" action="/api/twitch/delete-start">
                    <label className="bs-check">
                      <input type="checkbox" required />
                      Удалить аккаунт и связанные данные без возможности
                      восстановления
                    </label>
                    <button className="bs-btn bs-btn-alt">
                      Подтвердить через Twitch
                    </button>
                  </form>
                ) : (
                  <ActionForm
                    demo={demo}
                    action="deleteAccount"
                    label="Удалить аккаунт"
                    secondary
                    to="/auth/register"
                    confirmText="Удалить аккаунт и связанные с ним данные? Это действие необратимо."
                  >
                    <Field
                      label="Текущий пароль"
                      type="password"
                      autoComplete="current-password"
                      name="password"
                      required
                    />
                  </ActionForm>
                )}
              </details>
            </Section>
          </div>
        </div>
      </div>
    );
  const available = activityFeed.filter((i) => i.status === "open" && !i.mine);
  const feature = available.find((i) => i.followed) ?? available[0];
  const host = feature && communities.find((w) => w.slug === feature.slug);
  const featureReward = feature && feed.find((r) => r.id === feature.id);
  const upcoming = activityFeed.filter(
    (i) => i.status === "scheduled" && !i.followed && !i.mine,
  );
  const people = following.length ? following : communities;
  const href =
    feature &&
    (feature.kind === "campaign"
      ? "/c/" + feature.slug + "#reward-" + feature.id
      : ["poll", "queue"].includes(feature.kind)
        ? "/a/" + feature.id
        : "/r/" + feature.id);
  return (
    <div className="vh viewer-program">
      <Heading title="Афиша">
        <TextLink href="/viewer/discover">Открыть каталог</TextLink>
      </Heading>
      {feature && href && (
        <article className="vp-feature">
          <div className="vp-art">
            {host?.cover ? (
              <img src={safeUrl(host.cover)} alt="" />
            ) : (
              <RewardArt reward={feature} variant="wide" />
            )}
          </div>
          <div className="vp-feature-copy">
            <Link className="vp-byline" href={"/c/" + feature.slug}>
              {feature.community} ↗
            </Link>
            <h2>{feature.title}</h2>
            {featureReward && (
              <p className="vp-deadline">
                <span>Приём заявок, МСК</span> · {date(featureReward.ends)}
              </p>
            )}
            <Link className="bs-btn" href={href}>
              {feature.kind === "poll"
                ? "Голосовать"
                : feature.kind === "queue"
                  ? "Открыть очередь"
                  : "Открыть розыгрыш"}{" "}
              <ArrowUpRight size={17} />
            </Link>
          </div>
        </article>
      )}
      {people.length > 0 && (
        <nav className="vp-people" aria-label="Сообщества">
          {people.slice(0, 10).map((w) => (
            <Link key={w.id} href={"/c/" + w.slug}>
              <Avatar name={w.name} src={w.avatar} />
              <span>{w.name}</span>
            </Link>
          ))}
        </nav>
      )}
      {!feature && !activityFeed.length && (
        <EmptyState
          title="Сейчас нет открытых активностей"
          desc="Здесь появятся голосования, очереди и розыгрыши сообществ."
        >
          {!user && (
            <TextLink href="/auth/login?next=/viewer/home">
              Войти в аккаунт
            </TextLink>
          )}
        </EmptyState>
      )}
      <Feed
        items={activityFeed.filter((i) => i.id !== feature?.id)}
        section="home"
      />
      {upcoming.length > 0 && (
        <Section title="Скоро начнутся">
          {upcoming.map((i) => (
            <Link
              className="vp-coming"
              key={i.id}
              href={
                i.kind === "campaign"
                  ? "/c/" + i.slug + "#reward-" + i.id
                  : ["poll", "queue"].includes(i.kind)
                    ? "/a/" + i.id
                    : "/r/" + i.id
              }
            >
              <strong>{i.title}</strong>
              <span>{i.community}</span>
              {i.starts && (
                <time dateTime={i.starts}>{date(i.starts)} МСК</time>
              )}
            </Link>
          ))}
        </Section>
      )}
      {inventory.length > 0 && (
        <PersonalShelf
          items={inventory}
          recentEntry={history.find((e) => e.action === "join")?.detail}
        />
      )}
    </div>
  );
}
