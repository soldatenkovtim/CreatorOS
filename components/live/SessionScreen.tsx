"use client";
import { ShareActivity } from "@/components/ShareActivity";
import { systemLabel } from "@/components/system-copy";
import { Select } from "@/components/Select";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, Copy, ExternalLink, Plus } from "lucide-react";
import { Mark } from "@/components/Mark";
import type { LiveResult, LiveState } from "@/lib/live/types";
import { Roulette } from "./Roulette";
import { useSessionEntries } from "./SessionEntries";
import { AwardTools } from "./AwardTools";
import "./session.css";

type View = "manage" | "public" | "overlay" | "claim";
type Props = {
  id: string;
  view: View;
  initial?: LiveState;
  children?: ReactNode;
  oauthAvailable?: boolean;
  chatAvailable?: boolean;
  chatConnected?: boolean;
};
type Run = (
  action: string,
  payload?: Record<string, unknown>,
) => Promise<boolean>;
const statuses: Record<LiveState["status"], string> = {
  open: "Приём открыт",
  closed: "Приём закрыт",
  drawing: "Идёт выбор",
  ended: "Завершён",
  cancelled: "Отменён",
};
const protects = {
  off: "Выключена",
  standard: "Стандартная",
  strict: "Строгая",
};
const sourceLabel = {
  public: "Публичная ссылка",
  manual: "Ручной список",
  chat: "Twitch-чат",
};
const methodLabel = {
  instant: "Случайный выбор",
  manual: "Ручной выбор",
  roulette: "Рулетка",
};
function timer(ends: string | null, now: number) {
  if (!ends) return "Без таймера";
  const seconds = Math.max(0, Math.ceil((Date.parse(ends) - now) / 1000));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
function readableError(error: unknown) {
  return error instanceof Error ? error.message : "Не удалось обновить сессию.";
}
function latest(results: LiveResult[]) {
  return results.reduce<LiveResult | undefined>(
    (last, result) =>
      !last || Date.parse(result.created) >= Date.parse(last.created)
        ? result
        : last,
    undefined,
  );
}
function remaining(s: LiveState) {
  return Math.max(
    0,
    s.settings.winners -
      s.results.filter((r) => r.status !== "replaced").length,
  );
}
function Status({ state }: { state: LiveState }) {
  return (
    <span className={"ls-status st-" + state.status}>
      <i />
      {statuses[state.status]}
    </span>
  );
}

function CopyLink({ url, label }: { url: string; label: string }) {
  const [copied, setCopied] = useState(false),
    [fallback, setFallback] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(id);
  }, [copied]);
  return (
    <span className="ls-copy">
      <button
        type="button"
        className="ls-btn ls-secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(
              new URL(url, window.location.origin).href,
            );
            setCopied(true);
          } catch {
            setFallback(true);
          }
        }}
      >
        {copied ? <Check size={15} /> : <Copy size={15} />}{" "}
        {copied ? "Скопировано" : label}
      </button>
      {fallback && (
        <input
          aria-label={label}
          readOnly
          value={new URL(url, window.location.origin).href}
          onFocus={(e) => e.target.select()}
        />
      )}
    </span>
  );
}
function PublicIdentity({ s }: { s: LiveState }) {
  const avatar = s.workspace.avatar;
  return (
    <Link className="ls-channel" href={"/c/" + s.workspace.slug}>
      {avatar && /^https:\/\//.test(avatar) ? (
        <img src={avatar} alt="" width={36} height={36} />
      ) : (
        <span className="ls-avatar">
          {s.workspace.name.slice(0, 2).toUpperCase()}
        </span>
      )}
      <b>{s.workspace.name}</b>
    </Link>
  );
}
function Stage({
  s,
  now,
  offset,
  compact = false,
}: {
  s: LiveState;
  now: number;
  offset: number;
  compact?: boolean;
}) {
  const result = latest(s.results.filter((r) => r.status !== "replaced"));
  const spinning = !!result && now < Date.parse(result.revealAt),
    roulette = s.settings.method === "roulette";
  return (
    <section
      className={"ls-stage " + (compact ? " ls-stage-mini" : "")}
      aria-label="Состояние выбора"
    >
      {roulette && (
        <Roulette
          entries={s.wheelEntries}
          result={result}
          offset={offset}
          compact={compact}
        />
      )}
      <div className="ls-stage-caption">
        <span>
          {s.status === "cancelled"
            ? "Сессия отменена"
            : spinning
              ? "Вращение"
              : result
                ? "Победитель " + result.slot
                : "Участники"}
        </span>
        <strong aria-live="polite">
          {s.status === "cancelled"
            ? "Отменено"
            : spinning
              ? "Выбор…"
              : result
                ? result.name
                : s.counts.total.toLocaleString("ru-RU")}
        </strong>
        {!result && (
          <small>
            {s.status === "open"
              ? s.ends
                ? "До закрытия · " + timer(s.ends, now)
                : "До ручной остановки"
              : statuses[s.status]}
          </small>
        )}
      </div>
    </section>
  );
}
function PublicView({
  s,
  view,
  now,
  offset,
  run,
  busy,
  oauthAvailable,
  children,
}: {
  s: LiveState;
  view: "public" | "claim";
  now: number;
  offset: number;
  run: Run;
  busy: boolean;
  oauthAvailable: boolean;
  children?: ReactNode;
}) {
  const mine = s.results.filter(
    (r) =>
      r.entryId === s.me.entryId &&
      r.status !== "replaced" &&
      Date.parse(r.revealAt) <= now,
  );
  const prize = mine.find((r) => r.status === "pending") || mine[0];
  const open = s.status === "open" && (!s.ends || Date.parse(s.ends) > now);
  const login = (
    <a
      className="ls-btn ls-auth"
      href={
        "/api/twitch/viewer?next=" +
        encodeURIComponent(
          "/" + (view === "claim" ? "claim" : "r") + "/" + s.id,
        )
      }
    >
      Войти через Twitch <ArrowUpRight size={17} />
    </a>
  );
  const auth = oauthAvailable ? (
    login
  ) : (
    <p className="ls-soft">Вход через Twitch пока не настроен.</p>
  );
  let action: ReactNode;
  if (s.status === "cancelled") action = <strong>Розыгрыш отменён</strong>;
  else if (prize) {
    const expired = !!prize.expires && Date.parse(prize.expires) <= now;
    action = (
      <>
        <strong>Вы выиграли!</strong>
        {prize.status === "confirmed" ? (
          <Link className="ls-btn" href="/viewer/inventory">
            Открыть инвентарь <ArrowUpRight size={15} />
          </Link>
        ) : expired ? (
          <span>Время подтверждения истекло</span>
        ) : (
          <>
            <button
              className="ls-btn"
              disabled={busy}
              onClick={() => run("confirm", { resultId: prize.id })}
            >
              Подтвердить выигрыш
            </button>
            {prize.expires && (
              <small>Осталось {timer(prize.expires, now)}</small>
            )}
          </>
        )}
      </>
    );
  } else if (view === "claim") {
    action = s.me.twitch ? (
      <>
        <strong>Выигрыша для этого аккаунта пока нет</strong>
        <Link href={"/r/" + s.id}>К розыгрышу</Link>
      </>
    ) : (
      auth
    );
  } else if (s.status === "drawing")
    action = <strong>Определяем победителя</strong>;
  else if (s.status === "ended")
    action = (
      <>
        <strong>
          {s.me.entryId
            ? "Вы не выиграли в этом розыгрыше"
            : "Розыгрыш завершён"}
        </strong>
        {s.me.authenticated ? (
          <Link href="/viewer/activity">Моя активность</Link>
        ) : s.settings.source === "chat" ? (
          <Link href={"/claim/" + s.id}>Проверить выигрыш</Link>
        ) : null}
      </>
    );
  else if (s.me.status === "review")
    action = <strong>Заявка на дополнительной проверке</strong>;
  else if (s.me.status === "rejected")
    action = <strong>Заявка отклонена модератором</strong>;
  else if (s.me.status === "admitted")
    action = (
      <strong className="ls-positive">
        <Check size={18} /> Участие подтверждено
      </strong>
    );
  else if (!open) action = <strong>Приём участников завершён</strong>;
  else if (s.settings.source === "chat")
    action = (
      <strong>
        Напишите <code>{s.settings.keyword}</code> в чате Twitch
      </strong>
    );
  else if (s.settings.source === "manual")
    action = <strong>Автор добавляет участников вручную</strong>;
  else
    action = s.me.twitch ? (
      <button className="ls-btn" disabled={busy} onClick={() => run("join")}>
        Участвовать
      </button>
    ) : (
      auth
    );
  return (
    <div className="ls-public">
      <header className="ls-public-head">
        <Link className="brand" href="/">
          <img src="/brand.svg" alt="" width="31" />
          Backstage
        </Link>
        {s.me.authenticated && (
          <Link href="/viewer/home">
            Viewer Hub <ArrowUpRight size={14} />
          </Link>
        )}
      </header>
      <article className="ls-pass">
        <div className="ls-pass-info">
          <PublicIdentity s={s} />
          <div>
            <Status state={s} />
            <h1>{s.title}</h1>
            {s.settings.rewardLabel && (
              <p className="ls-reward">
                <Mark name="rewards" size={16} /> {s.settings.rewardLabel}
              </p>
            )}
          </div>
          <div className="ls-public-action" aria-live="polite">
            {action}
          </div>
        </div>
        <Stage s={s} now={now} offset={offset} />
      </article>
      <div className="ls-public-foot">
        <span>Победителей · {s.settings.winners}</span>
        <span>Защита · {protects[s.settings.protect]}</span>
        <ShareActivity path={"/r/" + s.id} title={s.title} className="ls-btn ls-secondary" />
      </div>
      {s.results.some(
        (r) => Date.parse(r.revealAt) <= now && r.status !== "replaced",
      ) && (
        <section className="ls-winner-list">
          <h2>Победители</h2>
          {s.results
            .filter(
              (r) => r.status !== "replaced" && Date.parse(r.revealAt) <= now,
            )
            .map((r) => (
              <p key={r.id}>
                <span>{String(r.slot).padStart(2, "0")}</span>
                {r.name}
              </p>
            ))}
        </section>
      )}
      {children}
    </div>
  );
}

function People({ s, run, busy }: { s: LiveState; run: Run; busy: boolean }) {
  const [tab, setTab] = useState("all"),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(1),
    [name, setName] = useState("");
  const { entries, more, error, pending } = useSessionEntries(
    s,
    query,
    tab,
    page,
  );
  return (
    <section className="ls-people">
      <header>
        <h2>Участники</h2>
        <b>{s.counts.total}</b>
      </header>
      {s.canManage && s.settings.source === "manual" && s.status === "open" && (
        <form
          className="ls-inlineform"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run("manual", { name: name.trim() })) setName("");
          }}
        >
          <label>
            Никнейм
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={70}
              required
            />
          </label>
          <button
            className="ls-btn ls-secondary"
            disabled={busy || !name.trim()}
          >
            <Plus size={15} /> Добавить
          </button>
        </form>
      )}
      <div className="ls-filters">
        {[
          ["all", "Последние"],
          ["admitted", "Допущены"],
          ["review", "На проверке"],
          ["rejected", "Отклонены"],
        ].map(([value, label]) => (
          <button
            type="button"
            key={value}
            aria-pressed={tab === value}
            onClick={() => {
              setTab(value);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {s.counts.total > 0 && (
        <input
          aria-label="Поиск участника"
          placeholder="Поиск по никнейму"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
      )}
      {error ? (
        <p role="alert">{error}</p>
      ) : pending ? (
        <p role="status">Загружаем список…</p>
      ) : entries.length === 0 ? (
        <p className="ls-soft">Заявок в этом списке пока нет.</p>
      ) : (
        <ul>
          {entries.map((entry) => (
            <li key={entry.id}>
              <div>
                <strong>{entry.name}</strong>
                <small>
                  {entry.status === "admitted"
                    ? "Допущен"
                    : entry.status === "review"
                      ? "На проверке"
                      : "Отклонён"}
                  {entry.reason ? " · " + systemLabel(entry.reason) : ""}
                </small>
              </div>
              {s.canReview &&
                !s.results.some((r) => r.entryId === entry.id) &&
                ["open", "closed"].includes(s.status) && (
                  <div className="ls-review-actions">
                    {entry.status !== "admitted" && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          run("review", {
                            entryId: entry.id,
                            status: "admitted",
                          })
                        }
                      >
                        Допустить
                      </button>
                    )}
                    {entry.status !== "rejected" && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          run("review", {
                            entryId: entry.id,
                            status: "rejected",
                          })
                        }
                      >
                        Отклонить
                      </button>
                    )}
                  </div>
                )}
            </li>
          ))}
        </ul>
      )}
      {(page > 1 || more) && (
        <div className="ls-tools">
          <button
            className="ls-btn ls-secondary"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Назад
          </button>
          <span>Страница {page}</span>
          <button
            className="ls-btn ls-secondary"
            disabled={!more}
            onClick={() => setPage(page + 1)}
          >
            Дальше
          </button>
        </div>
      )}
    </section>
  );
}

function ManualPick({
  s,
  id,
  onChange,
}: {
  s: LiveState;
  id: string;
  onChange: (id: string) => void;
}) {
  const [query, setQuery] = useState(""),
    [page, setPage] = useState(1);
  const { entries, more, error, pending } = useSessionEntries(
    s,
    query,
    "admitted",
    page,
  );
  const options = entries.filter(
    (entry) => !s.results.some((r) => r.entryId === entry.id),
  );
  return (
    <div className="ls-picker">
      <label>
        Ручной выбор
        <input
          aria-label="Поиск кандидата"
          placeholder="Найти участника"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
            onChange("");
          }}
        />
      </label>
      <Select
        aria-label="Выбрать участника"
        value={id}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{pending ? "Загрузка…" : "Выберите никнейм"}</option>
        {options.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </Select>
      {(more || page > 1) && (
        <div className="ls-tools">
          <button
            className="ls-link"
            disabled={page === 1}
            onClick={() => {
              setPage(page - 1);
              onChange("");
            }}
          >
            Назад
          </button>
          <button
            className="ls-link"
            disabled={!more}
            onClick={() => {
              setPage(page + 1);
              onChange("");
            }}
          >
            Дальше
          </button>
        </div>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
function Control({
  s,
  now,
  offset,
  run,
  busy,
  chatAvailable,
  chatConnected,
  children,
}: {
  s: LiveState;
  now: number;
  offset: number;
  run: Run;
  busy: boolean;
  chatAvailable: boolean;
  chatConnected: boolean;
  children?: ReactNode;
}) {
  const [manual, setManual] = useState(""),
    [width, setWidth] = useState("640"),
    [appearance, setAppearance] = useState("night");
  const publicURL = "/r/" + s.id,
    overlayURL =
      "/overlay/" + s.id + "?width=" + width + "&appearance=" + appearance;
  const source = s.settings.source,
    method = s.settings.method;
  const isOpen = s.status === "open",
    isClosed = s.status === "closed",
    terminal = s.status === "cancelled" || s.status === "ended";
  const recorded = new Set(s.results.map((result) => result.entryId));
  const availableCount = s.counts.admitted - recorded.size;
  const validManual =
    Boolean(manual) &&
    !recorded.has(manual) &&
    !s.entries.some((e) => e.id === manual && e.status !== "admitted");
  return (
    <div className="ls-control">
      <header className="ls-mast">
        <div>
          <Link href="/creator/rewards">Розыгрыши</Link>
          <h1>{s.title}</h1>
        </div>
        <Status state={s} />
      </header>
      <div className="ls-command">
        <div className="ls-clock">
          <small>{isOpen ? "Приём участников" : "Состояние"}</small>
          <strong>{isOpen ? timer(s.ends, now) : statuses[s.status]}</strong>
        </div>
        <div>
          <small>Уникальные</small>
          <b>{s.counts.total}</b>
        </div>
        <div>
          <small>Допущены</small>
          <b>{s.counts.admitted}</b>
        </div>
        <div>
          <small>На проверке</small>
          <b>{s.counts.review}</b>
        </div>
      </div>
      <div className="ls-main-actions">
        {s.canManage && (
          <>
            {isOpen && (
              <button
                className="ls-btn"
                disabled={busy}
                onClick={() => run("close")}
              >
                Закрыть приём
              </button>
            )}
            {(isOpen || isClosed) && !s.results.length && (
              <button
                className="ls-btn ls-secondary"
                disabled={busy}
                onClick={() => run("extend", { seconds: 60 })}
              >
                Продлить на минуту
              </button>
            )}
            {method === "manual" &&
              (isOpen || isClosed || s.status === "ended") && (
                <ManualPick s={s} id={manual} onChange={setManual} />
              )}
            {(isOpen || isClosed) && remaining(s) > 0 && (
              <button
                disabled={
                  busy ||
                  availableCount <= 0 ||
                  (method === "manual" && !validManual)
                }
                className="ls-btn"
                onClick={() =>
                  run("draw", method === "manual" ? { entryId: manual } : {})
                }
              >
                {s.results.length
                  ? "Следующий победитель"
                  : method === "roulette"
                    ? "Запустить рулетку"
                    : "Выбрать победителя"}
              </button>
            )}
            {terminal && (
              <button
                className="ls-btn"
                disabled={busy}
                onClick={() => run("repeat")}
              >
                Повторить розыгрыш
              </button>
            )}
            {!terminal && !s.results.length && s.status !== "drawing" && (
              <button
                className="ls-link"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Отменить текущий розыгрыш?"))
                    void run("cancel");
                }}
              >
                Отменить
              </button>
            )}
          </>
        )}
      </div>
      <div className="ls-control-grid">
        <div>
          <Stage s={s} now={now} offset={offset} compact />
          <People s={s} run={run} busy={busy} />
        </div>
        <aside className="ls-sider">
          <details>
            <summary>Условия сессии</summary>
            <dl>
              <dt>Источник</dt>
              <dd>{sourceLabel[source]}</dd>
              {source === "chat" && (
                <>
                  <dt>Команда</dt>
                  <dd>{s.settings.keyword}</dd>
                </>
              )}
              <dt>Выбор</dt>
              <dd>{methodLabel[method]}</dd>
              <dt>Победителей</dt>
              <dd>{s.settings.winners}</dd>
              <dt>Backstage Protect</dt>
              <dd>{protects[s.settings.protect]}</dd>
              <dt>Чат Twitch</dt>
              <dd>{chatConnected ? "Подключён" : "Не подключён"}</dd>
            </dl>
          </details>
          <section>
            <h2>Публичная ссылка</h2>
            <a href={publicURL} target="_blank" rel="noreferrer">
              {publicURL} <ExternalLink size={14} />
            </a>
            <div className="ls-tools">
              <CopyLink label="Копировать ссылку" url={publicURL} />
              {s.canManage && chatAvailable && (
                <button
                  className="ls-btn ls-secondary"
                  disabled={busy}
                  onClick={() => run("share")}
                >
                  Отправить в чат
                </button>
              )}
            </div>
          </section>
          <details>
            <summary>Оверлей для OBS</summary>
            <div className="ls-overlay-tools">
              <label>
                Ширина
                <Select
                  value={width}
                  onChange={(e) => setWidth(e.target.value)}
                >
                  {[320, 480, 640, 960].map((x) => (
                    <option value={x} key={x}>
                      {x} px
                    </option>
                  ))}
                </Select>
              </label>
              <label>
                Оформление
                <Select
                  value={appearance}
                  onChange={(e) => setAppearance(e.target.value)}
                >
                  <option value="night">Тёмное</option>
                  <option value="paper">Бумага</option>
                </Select>
              </label>
              <CopyLink label="Ссылка для OBS" url={overlayURL} />
              <a href={overlayURL} target="_blank" rel="noreferrer">
                Предпросмотр <ExternalLink size={14} />
              </a>
            </div>
          </details>
        </aside>
      </div>
      {s.results.length > 0 && (
        <section className="ls-results">
          <h2>История результатов</h2>
          {[...s.results]
            .sort((a, b) => b.created.localeCompare(a.created))
            .map((r) => {
              const shown = Date.parse(r.revealAt) <= now;
              return (
                <article key={r.id}>
                  <header>
                    <span>Место {r.slot}</span>
                    <strong>{shown ? r.name : "Идёт выбор…"}</strong>
                    <small>
                      {r.status === "replaced"
                        ? "Перевыбор"
                        : r.status === "confirmed"
                          ? "Подтверждён"
                          : shown
                            ? "Ожидает подтверждения"
                            : "Вращение"}
                    </small>
                  </header>
                  {shown &&
                    r.status !== "replaced" &&
                    s.canManage &&
                    s.status !== "cancelled" && (
                      <>
                        <AwardTools
                          sessionId={s.id}
                          resultId={r.id}
                          status={r.status}
                          manual={source === "manual"}
                        />
                        {r.status === "pending" && s.status !== "drawing" && (
                          <button
                            className="ls-link"
                            disabled={
                              busy ||
                              availableCount <= 0 ||
                              (method === "manual" && !validManual)
                            }
                            onClick={() => {
                              if (
                                window.confirm(
                                  "Заменить победителя этого места?",
                                )
                              )
                                void run("reroll", {
                                  resultId: r.id,
                                  ...(method === "manual"
                                    ? { entryId: manual }
                                    : {}),
                                });
                            }}
                          >
                            Перевыбрать
                          </button>
                        )}
                      </>
                    )}
                </article>
              );
            })}
        </section>
      )}
      {children}
    </div>
  );
}

function Overlay({
  s,
  now,
  offset,
}: {
  s: LiveState;
  now: number;
  offset: number;
}) {
  const [options, setOptions] = useState({ width: 640, paper: false });
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const n = Number(q.get("width"));
    setOptions({
      width: n >= 260 && n <= 1920 ? n : 640,
      paper: q.get("appearance") === "paper",
    });
  }, []);
  return (
    <div
      className={"ls-overlay" + (options.paper ? " ls-paper" : "")}
      style={{ width: options.width }}
    >
      <header>
        <span>{s.workspace.name}</span>
        <Status state={s} />
      </header>
      <h1>{s.title}</h1>
      <Stage s={s} now={now} offset={offset} compact />
      <footer>
        {s.counts.total} участников{" "}
        <span>
          {s.status === "open" ? timer(s.ends, now) : statuses[s.status]}
        </span>
      </footer>
    </div>
  );
}

export function SessionScreen({
  id,
  view,
  initial,
  children,
  oauthAvailable = false,
  chatAvailable = false,
  chatConnected = false,
}: Props) {
  const [state, setState] = useState<LiveState | undefined>(initial),
    [error, setError] = useState(""),
    [actionError, setActionError] = useState(""),
    [note, setNote] = useState("");
  const [busy, setBusy] = useState(false),
    [offset, setOffset] = useState(0),
    [now, setNow] = useState(() =>
      initial ? Date.parse(initial.serverNow) : Date.now(),
    );
  const [chatStatus, setChatStatus] = useState({
    connected: chatConnected,
    canSend: chatAvailable,
  });
  const router = useRouter(),
    sequence = useRef(0),
    locked = useRef(false),
    retry = useRef<{ key: string; requestId: string } | null>(null);
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      const seq = ++sequence.current;
      try {
        const begin = Date.now();
        const res = await fetch(
          "/api/live/" +
            encodeURIComponent(id) +
            "?view=" +
            (view === "claim" ? "public" : view),
          { cache: "no-store", signal },
        );
        const result = await res.json();
        if (!res.ok || !result.data) {
          if (
            [401, 403, 404].includes(res.status) &&
            seq === sequence.current &&
            !signal?.aborted
          )
            setState(undefined);
          throw Error(result.error || "Сессия недоступна.");
        }
        if (seq !== sequence.current || signal?.aborted) return;
        const data = result.data as LiveState;
        const clock = Date.parse(data.serverNow);
        if (Number.isFinite(clock)) {
          const drift = clock - (begin + Date.now()) / 2;
          setOffset((prev) => (Math.abs(prev - drift) > 100 ? drift : prev));
          setNow(Date.now() + drift);
        }
        if (result.chat)
          setChatStatus({
            connected: result.chat.connected === true,
            canSend: result.chat.canSend === true,
          });
        setState(data);
        setError("");
      } catch (e) {
        if (!signal?.aborted && seq === sequence.current)
          setError(readableError(e));
      }
    },
    [id, view],
  );
  useEffect(() => {
    let stopped = false;
    let timerId: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    async function poll() {
      await refresh(controller.signal);
      if (!stopped) timerId = setTimeout(poll, 1300);
    }
    void poll();
    const onRefresh = () => {
      void refresh(controller.signal);
    };
    window.addEventListener("backstage:live-refresh", onRefresh);
    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(timerId);
      window.removeEventListener("backstage:live-refresh", onRefresh);
    };
  }, [refresh]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset), 500);
    return () => clearInterval(id);
  }, [offset]);
  const run: Run = async (action, extras = {}) => {
    if (locked.current) return false;
    locked.current = true;
    setBusy(true);
    setActionError("");
    setNote("");
    const key = JSON.stringify([action, id, extras]);
    if (retry.current?.key !== key)
      retry.current = { key, requestId: crypto.randomUUID() };
    try {
      const res = await fetch("/api/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          payload: { id, ...extras, requestId: retry.current.requestId },
        }),
      });
      const result = await res.json();
      if (!res.ok || result.ok === false) {
        if (res.status < 500) retry.current = null;
        throw Error(result.error || "Действие не выполнено.");
      }
      retry.current = null;
      if (action === "repeat" && result.id) {
        router.push("/creator/live/" + result.id);
        return true;
      }
      if (action === "share") setNote("Ссылка отправлена в чат.");
      await refresh();
      return true;
    } catch (e) {
      setActionError(readableError(e));
      return false;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  if (!state)
    return (
      <main
        className={view === "overlay" ? "ls-overlay" : "ls-loading"}
        role="status"
      >
        {error || "Загружаем сессию…"}
      </main>
    );
  return (
    <div className={"ls-root ls-view-" + view} aria-busy={busy}>
      <div className="ls-feedback" aria-live="polite">
        {(error || actionError || note) && (
          <p role={error || actionError ? "alert" : "status"}>
            {actionError || error || note}
          </p>
        )}
      </div>
      {view === "overlay" ? (
        <Overlay s={state} now={now} offset={offset} />
      ) : view === "manage" ? (
        <Control
          s={state}
          now={now}
          offset={offset}
          run={run}
          busy={busy}
          chatAvailable={chatStatus.canSend}
          chatConnected={chatStatus.connected}
        >
          {children}
        </Control>
      ) : (
        <PublicView
          s={state}
          view={view}
          now={now}
          offset={offset}
          run={run}
          busy={busy}
          oauthAvailable={oauthAvailable}
        >
          {children}
        </PublicView>
      )}
    </div>
  );
}
export default SessionScreen;
