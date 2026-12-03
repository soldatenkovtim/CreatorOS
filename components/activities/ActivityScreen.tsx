"use client";
import { ShareActivity } from "@/components/ShareActivity";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
} from "lucide-react";
import { Mark } from "@/components/Mark";
import { Select } from "@/components/Select";
import type {
  Entry,
  EntryStatus,
  Phase,
  Snapshot,
} from "@/lib/activities/types";
import "./activity-screen.css";

type View = "public" | "control" | "overlay";
type Run = (
  action: string,
  extra?: Record<string, unknown>,
) => Promise<boolean>;
type Props = { initial: Snapshot; view: View; oauthAvailable?: boolean };
const phaseNames: Record<Phase, string> = {
  draft: "Черновик",
  scheduled: "По расписанию",
  open: "Приём открыт",
  paused: "Приём приостановлен",
  closed: "Приём закрыт",
  completed: "Завершено",
  cancelled: "Отменено",
};
const entryNames: Record<EntryStatus, string> = {
  waiting: "В очереди",
  called: "Вызван",
  confirmed: "Готов",
  in_progress: "Участвует",
  completed: "Завершил участие",
  skipped: "Пропущен",
  withdrawn: "Вышел",
  removed: "Снят с участия",
  voted: "Голос принят",
  review: "На проверке",
};
const kindText = { queue: "Очередь зрителей", poll: "Голосование" };
const formatDate = (value: string) =>
  new Date(value).toLocaleString("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Moscow",
  }) + " МСК";
function duration(date: string, now: number) {
  const seconds = Math.max(0, Math.ceil((Date.parse(date) - now) / 1000));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
function useActivity(initial: Snapshot, view: View) {
  const [s, set] = useState(initial),
    [error, fail] = useState(""),
    [statusError, connection] = useState(""),
    [busy, loading] = useState(false);
  const [now, tick] = useState(Date.parse(initial.now));
  const offset = useRef(0),
    serial = useRef(0),
    locked = useRef(false),
    retry = useRef<{ key: string; id: string } | null>(null);
  const router = useRouter();
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      const seq = ++serial.current;
      const r = await fetch("/api/activities/" + initial.id + "?view=" + view, {
          cache: "no-store",
          signal,
        }),
        data = await r.json();
      if (!r.ok || !data.data)
        throw Error(data.error || "Не удалось обновить состояние.");
      if (signal?.aborted || seq !== serial.current) return;
      const snapshot: Snapshot = data.data;
      const server = Date.parse(snapshot.now);
      offset.current = server - Date.now();
      tick(server);
      set(snapshot);
      connection("");
    },
    [initial.id, view],
  );
  useEffect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    offset.current = Date.parse(initial.now) - Date.now();
    async function poll() {
      try {
        await refresh(abort.signal);
      } catch {
        if (!abort.signal.aborted)
          connection("Связь с сервером прервалась. Обновляем состояние…");
      } finally {
        if (!abort.signal.aborted)
          timer = setTimeout(poll, document.hidden ? 5000 : 1500);
      }
    }
    void poll();
    const clock = setInterval(() => tick(Date.now() + offset.current), 500);
    return () => {
      ++serial.current;
      abort.abort();
      clearTimeout(timer);
      clearInterval(clock);
    };
  }, [initial.now, refresh]);
  const run: Run = async (action, extra = {}) => {
    if (locked.current) return false;
    locked.current = true;
    loading(true);
    fail("");
    const key = JSON.stringify([action, initial.id, extra]);
    if (retry.current?.key !== key)
      retry.current = { key, id: crypto.randomUUID() };
    try {
      const response = await fetch("/api/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          payload: { id: initial.id, requestId: retry.current.id, ...extra },
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        if (response.status < 500) retry.current = null;
        throw Error(body.error || "Не удалось выполнить действие.");
      }
      if (action === "repeat" && body.id) {
        retry.current = null;
        router.push("/creator/activities/" + body.id);
        return true;
      }
      await refresh();
      retry.current = null;
      return true;
    } catch (e) {
      fail(e instanceof Error ? e.message : "Не удалось выполнить действие.");
      return false;
    } finally {
      locked.current = false;
      loading(false);
    }
  };
  return { s, now, busy, run, error: error || statusError };
}
function StateLine({
  s,
  now,
  timer = true,
}: {
  s: Snapshot;
  now: number;
  timer?: boolean;
}) {
  return (
    <div className="act-heading-meta">
      <span className="act-stateline" data-state={s.status}>
        <i className="act-dot" />
        {phaseNames[s.status]}
      </span>
      {timer && s.status === "open" && s.ends && (
        <time className="act-clock" dateTime={s.ends}>
          Осталось {duration(s.ends, now)}
        </time>
      )}
      {s.status === "scheduled" && s.starts && (
        <time className="act-clock" dateTime={s.starts}>
          {formatDate(s.starts)}
        </time>
      )}
    </div>
  );
}
function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="act-help">
      {children}
    </p>
  );
}
function CopyUrl({ path, label }: { path: string; label: string }) {
  const [fallback, setFallback] = useState(""),
    [copied, setCopied] = useState(false);
  useEffect(() => {
    setCopied(false);
    setFallback("");
  }, [path]);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <>
      <button
        type="button"
        className="act-btn"
        onClick={async () => {
          const url = new URL(path, location.origin).href;
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
          } catch {
            setFallback(url);
          }
        }}
      >
        {copied ? <Check size={15} /> : <Copy size={15} />}{" "}
        {copied ? "Скопировано" : label}
      </button>
      {fallback && (
        <input
          className="act-input"
          aria-label={label}
          readOnly
          value={fallback}
          onFocus={(e) => e.target.select()}
        />
      )}
    </>
  );
}
function Results({
  s,
  showHiddenOptions = false,
}: {
  s: Snapshot;
  showHiddenOptions?: boolean;
}) {
  if (!s.totals)
    return (
      <div className="act-result">
        {showHiddenOptions && (
          <ul className="act-list">
            {s.config.options.map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ul>
        )}
        <p className="act-hint">
          Распределение голосов появится после завершения.
        </p>
      </div>
    );
  const sum = s.totals.reduce((a, b) => a + b, 0),
    max = Math.max(0, ...s.totals);
  const leaders = s.config.options.filter((_, i) => s.totals?.[i] === max);
  return (
    <div className="act-result">
      {s.status === "completed" && (
        <p>
          {sum === 0
            ? "Голосов не поступило."
            : (leaders.length > 1 ? "Ничья · " : "Выбор зрителей · ") +
              leaders.join(", ")}
        </p>
      )}
      <ul className="act-bars">
        {s.config.options.map((o, i) => {
          const votes = s.totals?.[i] || 0,
            pct = sum ? Math.round((votes / sum) * 100) : 0;
          return (
            <li
              key={i}
              className="act-bar"
              data-leading={votes > 0 && votes === max}
            >
              {pct > 0 && (
                <i
                  aria-hidden
                  className="act-bar-fill"
                  style={{ width: pct + "%" }}
                />
              )}
              <span>{o}</span>
              <span>
                {votes} · {pct}%
              </span>
            </li>
          );
        })}
      </ul>
      {s.config.maxChoices > 1 && sum > 0 && (
        <small className="act-hint">Доли от всех выбранных вариантов.</small>
      )}
    </div>
  );
}
function PollForm({ s, run, busy }: { s: Snapshot; run: Run; busy: boolean }) {
  const saved = (s.me?.choices || [])
    .slice()
    .sort((a, b) => a - b)
    .join(",");
  const [draft, setDraft] = useState<number[] | null>(null);
  useEffect(() => {
    setDraft(null);
  }, [saved, s.id]);
  const choice = draft ?? (s.me?.choices || []),
    multi = s.config.maxChoices > 1;
  const submitted = s.me?.status === "voted";
  const changed =
    choice
      .slice()
      .sort((a, b) => a - b)
      .join(",") !== saved;
  if (s.me?.status === "review")
    return <Notice>Ваш голос на проверке у модератора.</Notice>;
  if (s.me?.status === "removed")
    return <Notice>Модератор отклонил заявку.</Notice>;
  if (submitted && !s.config.changeVote)
    return (
      <Notice>
        Голос учтён. Ваш выбор —{" "}
        {choice.map((i) => s.config.options[i]).join(", ")}.
      </Notice>
    );
  return (
    <form
      className="act-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run("vote", { choices: choice })) setDraft(null);
      }}
    >
      <fieldset disabled={busy}>
        <legend>
          {submitted
            ? "Изменить выбор"
            : multi
              ? "Выберите варианты"
              : "Выберите ответ"}
        </legend>
        {multi && (
          <p className="act-hint" style={{ marginBottom: 8 }}>
            Можно выбрать до {s.config.maxChoices}.
          </p>
        )}
        <div className="act-options">
          {s.config.options.map((o, i) => {
            const selected = choice.includes(i);
            return (
              <label className="act-option" key={i}>
                <input
                  name="vote"
                  type={multi ? "checkbox" : "radio"}
                  checked={selected}
                  disabled={
                    multi && !selected && choice.length >= s.config.maxChoices
                  }
                  onChange={() =>
                    setDraft(
                      multi
                        ? selected
                          ? choice.filter((v) => v !== i)
                          : [...choice, i]
                        : [i],
                    )
                  }
                />
                <span>{o}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="act-actions">
        <button
          className="act-btn act-primary"
          disabled={busy || !choice.length || !changed}
        >
          {submitted ? "Сохранить голос" : "Проголосовать"}
        </button>
        {submitted && (
          <span className="act-hint" role="status">
            Голос учтён
          </span>
        )}
      </div>
    </form>
  );
}
function QueueForm({
  s,
  run,
  busy,
  now,
}: {
  s: Snapshot;
  run: Run;
  busy: boolean;
  now: number;
}) {
  const [fields, setFields] = useState<Record<string, string>>({});
  const me = s.me;
  if (me && me.status !== "withdrawn")
    return (
      <div className="act-components" role="status">
        {me.status === "waiting" ? (
          <div className="act-position">
            <strong>№ {me.position}</strong>
            <span>
              Ваше место в очереди
              <br />
              <small>Перед вами · {Math.max(0, me.position - 1)}</small>
            </span>
          </div>
        ) : me.status === "called" ? (
          <div className="act-call">
            <h2>Вас вызывают</h2>
            {me.deadline && (
              <p>
                На подтверждение · <b>{duration(me.deadline, now)}</b>
              </p>
            )}
            <div>
              <button
                className="act-btn act-primary"
                disabled={
                  busy || (!!me.deadline && now >= Date.parse(me.deadline))
                }
                onClick={() => run("ready")}
              >
                Я готов
              </button>
            </div>
          </div>
        ) : (
          <Notice>
            {(
              {
                confirmed:
                  "Вы подтвердили готовность. Стример видит ваш ответ.",
                in_progress: "Сейчас ваша очередь.",
                completed: "Ваше участие завершено.",
                skipped: "Стример пропустил вашу заявку.",
                removed: "Модератор снял вашу заявку.",
                review: "Заявку проверяет модератор.",
                voted: "Заявка учтена.",
              } as Partial<Record<EntryStatus, string>>
            )[me.status] || entryNames[me.status]}
          </Notice>
        )}
        {["waiting", "called", "confirmed", "review"].includes(me.status) && (
          <div>
            <button
              className="act-btn"
              disabled={busy}
              onClick={() => run("leave")}
            >
              Покинуть очередь
            </button>
          </div>
        )}
      </div>
    );
  if (s.status !== "open")
    return (
      <Notice>
        {me?.status === "withdrawn"
          ? "Вы вышли из очереди."
          : phaseNames[s.status]}
      </Notice>
    );
  return (
    <form
      className="act-form"
      onSubmit={(e) => {
        e.preventDefault();
        void run("join", { fields });
      }}
    >
      {s.config.fields.map((f) => (
        <label key={f} className="act-field">
          {f}
          <input
            className="act-input"
            required
            maxLength={120}
            value={fields[f] || ""}
            onChange={(e) => setFields({ ...fields, [f]: e.target.value })}
          />
        </label>
      ))}
      <div>
        <button className="act-btn act-primary" disabled={busy}>
          Встать в очередь
        </button>
      </div>
    </form>
  );
}
function ViewerPage({
  s,
  run,
  now,
  busy,
  oauthAvailable,
  error,
}: {
  s: Snapshot;
  run: Run;
  now: number;
  busy: boolean;
  oauthAvailable: boolean;
  error: string;
}) {
  const search = useSearchParams(),
    outcome = search.get("twitch");
  const conditions: string[] = [];
  if (s.config.minAge)
    conditions.push("Возраст Twitch-аккаунта от " + s.config.minAge + " дн.");
  if (s.config.protect) conditions.push("Заявки проверяет Backstage Protect.");
  const end = ["cancelled", "completed"].includes(s.status);
  const channel = s;
  const brand = (
    <>
      {channel.avatar?.startsWith("https://") ? (
        <img src={channel.avatar} width={34} height={34} alt="" />
      ) : (
        <span className="act-avatar">
          {s.community.slice(0, 2).toLocaleUpperCase()}
        </span>
      )}
      <span>{s.community}</span>
    </>
  );
  return (
    <main className="act-screen act-public">
      <header className="act-public-bar">
        <Link href="/viewer/home" className="act-brand">
          <img src="/brand.svg" alt="" width={24} height={25} />
          Backstage
        </Link>
        {channel.slug ? (
          <Link className="act-channel" href={"/c/" + channel.slug}>
            {brand}
          </Link>
        ) : (
          <span className="act-channel">{brand}</span>
        )}
      </header>
      <div className="act-public-intro">
        <p className="act-eyebrow">
          <Mark name={s.kind === "poll" ? "activity" : "audience"} size={16} />
          {kindText[s.kind]}
        </p>
        <h1>{s.title}</h1>
        {s.config.purpose && s.kind === "queue" && <p>{s.config.purpose}</p>}
        <StateLine s={s} now={now} />
        <ShareActivity path={"/a/" + s.id} title={s.title} className="act-btn" />
      </div>
      <section className="act-public-body">
        {outcome && (
          <Notice>
            {outcome === "cancelled"
              ? "Вход через Twitch отменён."
              : "Не удалось завершить вход через Twitch. Повторите попытку."}
          </Notice>
        )}
        {error && (
          <p className="act-alert" role="alert">
            {error}
          </p>
        )}
        {s.status === "cancelled" ? (
          <Notice>Стример отменил активность.</Notice>
        ) : !end && ((s.kind === "queue" && !!s.me) || s.status === "open") ? (
          !s.verified ? (
            <div className="act-form">
              <p>
                {s.kind === "poll"
                  ? "Для голосования подтвердите Twitch-аккаунт."
                  : "Для участия подтвердите Twitch-аккаунт."}
              </p>
              {oauthAvailable ? (
                <div>
                  <a
                    className="act-btn act-primary"
                    href={
                      "/api/twitch/viewer?next=" +
                      encodeURIComponent("/a/" + s.id)
                    }
                  >
                    Войти через Twitch <ArrowUpRight size={16} />
                  </a>
                </div>
              ) : (
                <p className="act-hint">Вход через Twitch пока не настроен.</p>
              )}
            </div>
          ) : s.kind === "poll" ? (
            <PollForm s={s} busy={busy} run={run} />
          ) : (
            <QueueForm s={s} busy={busy} run={run} now={now} />
          )
        ) : s.me && s.kind === "queue" ? (
          <Notice>Ваша заявка · {entryNames[s.me.status]}</Notice>
        ) : s.me && s.kind === "poll" ? (
          <Notice>Ваш голос · {entryNames[s.me.status]}</Notice>
        ) : null}
        {s.kind === "poll" && s.status !== "cancelled" && (
          <section className="act-result">
            <div className="act-heading-row">
              <h2>{end ? "Итог голосования" : "Результаты"}</h2>
              <span className="act-hint">Участников · {s.count}</span>
            </div>
            <Results
              s={s}
              showHiddenOptions={!s.verified || s.status !== "open"}
            />
          </section>
        )}
        {s.kind === "queue" && (
          <p className="act-hint">Участников · {s.count}</p>
        )}
        {conditions.length > 0 && (
          <details className="act-details">
            <summary>Условия участия</summary>
            <p className="act-hint">{conditions.join(" ")}</p>
          </details>
        )}
      </section>
      <footer className="act-public-footer">
        <Link href="/viewer/activity">Мои участия</Link>
        <Link href="/viewer/home">Viewer Hub ↗</Link>
      </footer>
    </main>
  );
}
function EntryList({ s, run, busy }: { s: Snapshot; run: Run; busy: boolean }) {
  const [filter, setFilter] = useState(""),
    [all, setAll] = useState(false);
  const terminal = s.status === "completed" || s.status === "cancelled";
  const controls = (e: Entry) => {
    const ops: { action: string; label: string }[] = [];
    const add = (action: string, label: string) => ops.push({ action, label });
    if (terminal || !["open", "paused", "closed"].includes(s.status))
      return ops;
    if (e.status === "review") {
      add("approve", "Допустить");
      add("reject", "Отклонить");
      return ops;
    }
    if (e.status === "removed") {
      add("approve", "Восстановить допуск");
      return ops;
    }
    if (s.kind === "poll") {
      if (e.status === "voted") add("reject", "Отклонить заявку");
      return ops;
    }
    if (e.status === "waiting") {
      add("reject", "Отклонить заявку");
      add("up", "Выше");
      add("down", "Ниже");
    }
    if (e.status === "confirmed") add("start", "Начать");
    if (e.status === "in_progress" || e.status === "confirmed")
      add("finish", "Завершить участие");
    if (["waiting", "called", "confirmed"].includes(e.status))
      add("skip", "Пропустить");
    if (e.status === "skipped") add("restore", "Вернуть в очередь");
    if (["called", "confirmed", "in_progress"].includes(e.status))
      add("remove", "Снять");
    return ops;
  };
  const filterable =
    s.kind === "queue" || all
      ? s.entries
      : s.entries.filter(
          (e) => e.status === "review" || e.status === "removed",
        );
  const entries = filterable.filter((e) =>
    e.name.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()),
  );
  const waiting = s.entries.filter((e) => e.status === "waiting"),
    slots = s.entries.filter((e) =>
      ["called", "confirmed", "in_progress"].includes(e.status),
    ).length;
  return (
    <section className="act-section">
      <div className="act-heading-row">
        <h2>
          {s.kind === "queue" || all ? "Заявки зрителей" : "Модерация заявок"}
        </h2>
        {s.kind === "poll" && (
          <button
            className="act-btn act-mini"
            aria-pressed={all}
            onClick={() => setAll(!all)}
          >
            {all ? "Только на проверке и отклонённые" : "Все участники"}
          </button>
        )}
        {s.kind === "queue" &&
          ["open", "paused", "closed"].includes(s.status) && (
            <button
              className="act-btn act-primary"
              disabled={busy || !waiting.length || slots >= s.config.batch}
              onClick={() => run("call")}
            >
              {s.config.batch > 1 ? "Вызвать участников" : "Вызвать следующего"}
            </button>
          )}
      </div>
      {filterable.length > 5 && (
        <label className="act-field">
          Поиск по никнейму
          <input
            className="act-input"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
      )}
      {entries.length ? (
        <ul className="act-list">
          {entries.map((e) => (
            <li key={e.id}>
              <header>
                <strong>
                  {e.status === "waiting" ? "№ " + e.position + " · " : ""}
                  {e.name}
                </strong>
                <span className="act-hint">{entryNames[e.status]}</span>
              </header>
              {e.deadline && e.status === "called" && (
                <span className="act-hint">
                  Подтвердить до {formatDate(e.deadline)}
                </span>
              )}
              {Object.keys(e.fields).length > 0 && (
                <p className="act-hint">
                  {Object.entries(e.fields)
                    .map(([field, value]) => field + " — " + value)
                    .join(" · ")}
                </p>
              )}
              {controls(e).length > 0 && (
                <div className="act-actions">
                  {controls(e).map((op) => (
                    <button
                      key={op.action}
                      className="act-btn act-mini"
                      disabled={
                        busy ||
                        (op.action === "up" && e.id === waiting[0]?.id) ||
                        (op.action === "down" && e.id === waiting.at(-1)?.id)
                      }
                      onClick={() => {
                        if (
                          (op.action === "remove" || op.action === "reject") &&
                          !window.confirm(
                            "Снять заявку участника " + e.name + "?",
                          )
                        )
                          return;
                        void run(op.action, { entryId: e.id });
                      }}
                    >
                      {op.action === "up" && <ArrowUp size={13} />}{" "}
                      {op.action === "down" && <ArrowDown size={13} />}{" "}
                      {op.label}
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="act-hint">
          {filter
            ? "Совпадений нет."
            : s.kind === "queue"
              ? "Заявок пока нет."
              : "Сейчас нет заявок на проверке."}
        </p>
      )}
    </section>
  );
}
type OverlaySettings = {
  width: string;
  theme: string;
  font: string;
  timer: boolean;
  status: boolean;
  clear: boolean;
  motion: string;
};
const defaultOverlay: OverlaySettings = {
  width: "640",
  theme: "night",
  font: "brand",
  timer: true,
  status: true,
  clear: false,
  motion: "220",
};
function parseOverlay(p: {
  get: (k: string) => string | null;
}): OverlaySettings {
  return {
    width: ["320", "480", "640", "960"].includes(p.get("width") || "")
      ? p.get("width")!
      : "640",
    theme: p.get("theme") === "paper" ? "paper" : "night",
    font: p.get("font") === "mono" ? "mono" : "brand",
    timer: p.get("timer") !== "0",
    status: p.get("status") !== "0",
    clear: p.get("clear") === "1",
    motion: ["0", "220", "500"].includes(p.get("motion") || "")
      ? p.get("motion")!
      : "220",
  };
}
function OverlaySettingsForm({ id }: { id: string }) {
  const [settings, set] = useState(defaultOverlay);
  const params = new URLSearchParams({
    width: settings.width,
    theme: settings.theme,
    font: settings.font,
    timer: settings.timer ? "1" : "0",
    status: settings.status ? "1" : "0",
    clear: settings.clear ? "1" : "0",
    motion: settings.motion,
  });
  const path = "/overlay/activity/" + id + "?" + params;
  function select(
    key: "width" | "theme" | "font" | "motion",
    label: string,
    options: Record<string, string>,
  ) {
    return (
      <label className="act-field">
        {label}
        <Select
          value={settings[key]}
          onChange={(e) => set({ ...settings, [key]: e.target.value })}
        >
          {Object.entries(options).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </Select>
      </label>
    );
  }
  return (
    <details className="act-details">
      <summary>Оверлей для OBS</summary>
      <div className="act-form">
        {select("width", "Ширина", {
          "320": "320 px",
          "480": "480 px",
          "640": "640 px",
          "960": "960 px",
        })}
        {select("theme", "Оформление", { night: "Тёмное", paper: "Бумага" })}
        {select("font", "Шрифт", { brand: "Rubik", mono: "Моноширинный" })}
        {select("motion", "Анимация", {
          "0": "Выключена",
          "220": "Быстрая",
          "500": "Плавная",
        })}
        {(
          [
            ["clear", "Прозрачная панель"],
            ["timer", "Таймер"],
            ["status", "Статус"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="act-switches">
            <input
              type="checkbox"
              checked={settings[k]}
              onChange={(e) => set({ ...settings, [k]: e.target.checked })}
            />
            {label}
          </label>
        ))}
        <CopyUrl path={path} label="Скопировать ссылку OBS" />
        <a
          className="act-soft-link"
          href={path}
          target="_blank"
          rel="noreferrer"
        >
          Предпросмотр{" "}
          <ExternalLink size={14} style={{ display: "inline-block" }} />
        </a>
      </div>
    </details>
  );
}
function ObsPage({ s, now }: { s: Snapshot; now: number }) {
  const q = useSearchParams(),
    o = parseOverlay(q);
  const visible = s.entries.filter((e) =>
    ["called", "confirmed", "in_progress"].includes(e.status),
  );
  return (
    <main
      className="act-screen act-overlay"
      data-theme={o.theme}
      data-clear={o.clear}
      data-font={o.font}
      style={
        {
          "--act-width": o.width + "px",
          "--act-motion": o.motion + "ms",
        } as CSSProperties
      }
    >
      <div className="act-overlay-frame">
        <p className="act-eyebrow">
          {s.community} · {kindText[s.kind]}
        </p>
        <h1>{s.title}</h1>
        {o.status ? (
          <StateLine s={s} now={now} timer={o.timer} />
        ) : o.timer && s.status === "open" && s.ends ? (
          <span className="act-clock">{duration(s.ends, now)}</span>
        ) : null}
        {s.kind === "poll" && s.status !== "cancelled" ? (
          <>
            <Results s={s} showHiddenOptions />
            <p className="act-hint">Участников · {s.count}</p>
          </>
        ) : s.kind === "queue" ? (
          <>
            <p>Участников · {s.count}</p>
            {visible.length > 0 && (
              <ul className="act-list">
                {visible.map((e, i) => (
                  <li key={e.id || i}>
                    <header>
                      <strong>{e.name}</strong>
                      <span>{entryNames[e.status]}</span>
                    </header>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : null}
      </div>
    </main>
  );
}
const eventNames: Record<string, string> = {
  "activity.created": "Активность создана",
  "activity.open": "Приём открыт",
  "activity.started": "Открыт приём",
  "activity.opened": "Открыт приём",
  "activity.paused": "Приём приостановлен",
  "activity.closed": "Приём закрыт",
  "activity.completed": "Активность завершена",
  "activity.cancelled": "Активность отменена",
  "activity.repeated": "Создан повтор",
  "activity.scheduled": "Запуск запланирован",
  "poll.vote_submitted": "Голос зарегистрирован",
  "poll.vote_changed": "Голос изменён",
  "queue.participant_joined": "Зритель встал в очередь",
  "queue.participant_called": "Участник вызван",
  "queue.participant_confirmed": "Зритель подтвердил готовность",
  "queue.participant_started": "Участие началось",
  "queue.participant_completed": "Участие завершено",
  "queue.participant_skipped": "Участник пропущен",
  "queue.participant_removed": "Заявка снята",
  "queue.participant_restored": "Заявка возвращена",
  "queue.participant_withdrawn": "Зритель вышел из очереди",
  "queue.reordered": "Порядок очереди изменён",
  "queue.skip": "Участник пропущен",
  "queue.restore": "Заявка возвращена в очередь",
  "queue.remove": "Участник снят",
  "queue.start": "Участие началось",
  "queue.finish": "Участие завершено",
  "queue.up": "Заявку переместили выше",
  "queue.down": "Заявку переместили ниже",
  "queue.ready_expired": "Истёк срок подтверждения готовности",
  "queue.leave": "Зритель вышел из очереди",
  "risk.approve": "Модератор допустил заявку",
  "risk.reject": "Модератор отклонил заявку",
  "risk.assessment_created": "Заявка отправлена на проверку",
  "moderation.approved": "Заявка допущена",
  "moderation.rejected": "Заявка отклонена",
};
function Operator({
  s,
  run,
  now,
  busy,
  error,
}: {
  s: Snapshot;
  run: Run;
  now: number;
  busy: boolean;
  error: string;
}) {
  const [name, setName] = useState(""),
    [note, tell] = useState("");
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => tell(""), 3000);
    return () => clearTimeout(t);
  }, [note]);
  function action(
    key: string,
    label: string,
    primary = false,
    confirmation = "",
  ) {
    return (
      <button
        className={
          "act-btn" +
          (primary ? " act-primary" : "") +
          (key === "cancel" ? " act-danger" : "")
        }
        type="button"
        disabled={busy}
        onClick={() => {
          if (!confirmation || window.confirm(confirmation)) void run(key);
        }}
      >
        {label}
      </button>
    );
  }
  const done = ["completed", "cancelled"].includes(s.status),
    active = ["open", "paused"].includes(s.status);
  const review = s.entries.filter((e) => e.status === "review").length;
  return (
    <div className="act-screen act-console">
      <header className="act-console-header">
        <div className="act-heading-row">
          <Link className="act-soft-link" href="/creator/live">
            ← Live Console
          </Link>
          <StateLine s={s} now={now} />
        </div>
        <p className="act-eyebrow">
          <Mark name={s.kind === "poll" ? "activity" : "audience"} size={16} />
          {kindText[s.kind]}
        </p>
        <h1>{s.title}</h1>
        <div className="act-heading-meta">
          <span>{s.community}</span>
          <span className="act-hint">Участников · {s.count}</span>
          {review > 0 && (
            <span className="act-hint">На проверке · {review}</span>
          )}
        </div>
        {s.canManage && (
          <div className="act-actions">
            {["draft", "scheduled", "paused"].includes(s.status) &&
              action(
                "open",
                s.status === "paused" ? "Возобновить приём" : "Открыть приём",
                true,
              )}
            {s.status === "open" && action("pause", "Пауза")}
            {active &&
              action(
                "close",
                "Закрыть приём",
                false,
                "Закрыть приём новых заявок?",
              )}
            {s.status === "closed" &&
              action(
                "complete",
                s.kind === "poll" ? "Подвести итоги" : "Завершить очередь",
                true,
                "Завершить активность?",
              )}
            {done && action("repeat", "Запустить снова", true)}
          </div>
        )}
        {error && (
          <p role="alert" className="act-alert">
            {error}
          </p>
        )}
        {note && (
          <p role="status" className="act-hint">
            {note}
          </p>
        )}
      </header>
      <div className="act-console-grid">
        <div>
          {s.kind === "poll" && (
            <section className="act-section">
              <h2>
                {s.status === "completed"
                  ? "Итог голосования"
                  : "Распределение голосов"}
              </h2>
              <Results s={s} />
            </section>
          )}
          <EntryList s={s} run={run} busy={busy} />
          {s.events.length > 0 && (
            <details className="act-details">
              <summary>История действий</summary>
              <ol className="act-list">
                {s.events.map((ev, i) => (
                  <li key={ev.created + ev.type + i}>
                    <header>
                      <span>{eventNames[ev.type] || ev.type}</span>
                      <time className="act-hint" dateTime={ev.created}>
                        {formatDate(ev.created)}
                      </time>
                    </header>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
        <aside className="act-console-side">
          <section className="act-section">
            <h2>Публичная страница</h2>
            <div className="act-form">
              <CopyUrl path={"/a/" + s.id} label="Скопировать ссылку" />
              <Link className="act-soft-link" href={"/a/" + s.id}>
                Открыть страницу зрителя ↗
              </Link>
              {s.canManage && s.chat && s.status === "open" && (
                <button
                  className="act-btn"
                  disabled={busy}
                  onClick={async () => {
                    if (await run("share")) tell("Ссылка отправлена в чат");
                  }}
                >
                  Отправить в Twitch-чат
                </button>
              )}
            </div>
          </section>
          <OverlaySettingsForm id={s.id} />
          {s.canManage && (
            <>
              <details className="act-details">
                <summary>Сохранить пресет</summary>
                <form
                  className="act-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await run("preset", { name: name.trim() })) {
                      tell("Пресет сохранён");
                      setName("");
                    }
                  }}
                >
                  <label className="act-field">
                    Название пресета
                    <input
                      required
                      maxLength={70}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="act-input"
                    />
                  </label>
                  <button className="act-btn" disabled={busy || !name.trim()}>
                    Сохранить
                  </button>
                </form>
              </details>
              {!done && (
                <details className="act-details">
                  <summary>Отмена активности</summary>
                  {action(
                    "cancel",
                    "Отменить активность",
                    false,
                    "Отменить активность для всех участников?",
                  )}
                </details>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
function ActivityView({ initial, view, oauthAvailable = false }: Props) {
  const state = useActivity(initial, view);
  if (view === "overlay") return <ObsPage s={state.s} now={state.now} />;
  if (view === "control") return <Operator {...state} />;
  return <ViewerPage {...state} oauthAvailable={oauthAvailable} />;
}

export default function ActivityScreen(props: Props) {
  return <ActivityView key={props.view + props.initial.id} {...props} />;
}
