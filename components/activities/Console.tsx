"use client";
import { attentionLabel } from "@/components/system-copy";
import Link from "next/link";
import { Announce } from "./Announcement";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  CirclePause,
  Copy,
  Play,
  Plus,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Mark } from "@/components/Mark";
import { Select } from "@/components/Select";
import { LaunchButton } from "@/components/live/Launcher";
import {
  defaults,
  type Config,
  type ConsoleData,
  type Item,
  type Kind,
  type Phase,
} from "@/lib/activities/types";
import "./Console.css";

const kinds: Record<Kind, string> = {
  poll: "Голосование",
  queue: "Очередь зрителей",
};
const phases: Record<Phase, string> = {
  draft: "Черновик",
  scheduled: "В расписании",
  open: "Приём открыт",
  paused: "На паузе",
  closed: "Приём закрыт",
  completed: "Завершено",
  cancelled: "Отменено",
};
const legacyPhases: Record<string, string> = {
  open: "Приём открыт",
  drawing: "Идёт выбор",
  ended: "Завершено",
  closed: "Приём закрыт",
  cancelled: "Отменено",
};
const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Moscow",
});
const terminal = (status: Phase) =>
  status === "completed" || status === "cancelled";
function elapsed(start: string, now: number) {
  const seconds = Math.max(0, Math.floor((now - Date.parse(start)) / 1000));
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
function countdown(ends: string, now: number) {
  const seconds = Math.max(0, Math.ceil((Date.parse(ends) - now) / 1000));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
async function request(action: string, payload: Record<string, unknown>) {
  const response = await fetch("/api/activities", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, payload }),
  });
  const result = await response.json();
  if (!response.ok)
    throw Error(result.error || "Не удалось сохранить изменения");
  return result as { id: string };
}
function message(e: unknown) {
  return e instanceof Error ? e.message : "Не удалось связаться с сервером";
}
function NumberField({
  label,
  value,
  min = 0,
  max,
  onValue,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  onValue: (v: number) => void;
}) {
  return (
    <label className="lc-field">
      {label}
      <input
        required
        type="number"
        step={1}
        min={min}
        max={max}
        value={value || (min > 0 ? "" : 0)}
        onChange={(e) => onValue(Number(e.target.value))}
      />
    </label>
  );
}
type Template = ConsoleData["presets"][number];
function Maker({
  kind,
  preset,
  demo,
  close,
  created,
}: {
  kind: Kind;
  preset?: Template;
  demo: boolean;
  close: () => void;
  created: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    attempt = useRef({ key: "", body: "" }),
    pending = useRef(false);
  const [config, configure] = useState<Config>(() => ({
    ...defaults,
    ...preset?.config,
    options:
      kind === "poll"
        ? preset?.config.options.length
          ? preset.config.options
          : ["", ""]
        : [],
  }));
  const [title, setTitle] = useState(preset?.title || ""),
    [mode, startMode] = useState("now"),
    [starts, setStarts] = useState(""),
    [savePreset, setSavePreset] = useState(false),
    [name, setName] = useState(""),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false),
    [fieldText, setFieldText] = useState(
      (preset?.config.fields || []).join("\n"),
    );
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    return () => {
      el?.close();
    };
  }, []);
  const field = <K extends keyof Config>(key: K, value: Config[K]) =>
    configure((s) => ({ ...s, [key]: value }));
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending.current || demo) return;
    fail("");
    const options = config.options.map((s) => s.trim()),
      fields = fieldText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
    if (!title.trim()) {
      fail(kind === "poll" ? "Введите вопрос" : "Введите название очереди");
      return;
    }
    if (
      kind === "poll" &&
      (options.some((o) => !o) ||
        new Set(options.map((s) => s.toLocaleLowerCase())).size !==
          options.length)
    ) {
      fail("Укажите разные варианты ответа");
      return;
    }
    if (mode === "scheduled" && (!starts || Date.parse(starts) <= Date.now())) {
      fail("Выберите время в будущем");
      return;
    }
    if (savePreset && !name.trim()) {
      fail("Введите название пресета");
      return;
    }
    const payload = {
      kind,
      title: title.trim(),
      config: { ...config, options, fields },
      ...(mode === "scheduled"
        ? { starts: new Date(starts).toISOString() }
        : {}),
      ...(mode === "draft" ? { draft: true } : {}),
      ...(savePreset ? { presetName: name.trim() } : {}),
    };
    const body = JSON.stringify(payload);
    if (attempt.current.body !== body)
      attempt.current = { key: crypto.randomUUID(), body };
    pending.current = true;
    setBusy(true);
    try {
      const result = await request("create", {
        ...payload,
        requestId: attempt.current.key,
      });
      created(result.id);
    } catch (e) {
      fail(message(e));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="lc-dialog"
      aria-labelledby="lc-maker-name"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current && !busy) {
          const b = dialog.current.getBoundingClientRect();
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            close();
        }
      }}
    >
      <header className="lc-dialog-head">
        <h2 id="lc-maker-name">{kinds[kind]}</h2>
        <button
          className="lc-icon-button"
          type="button"
          aria-label="Закрыть"
          onClick={close}
          disabled={busy}
        >
          <X size={16} />
        </button>
      </header>
      <form className="lc-form" onSubmit={submit}>
        <label className="lc-field">
          {kind === "poll" ? "Вопрос" : "Название очереди"}
          <input
            autoFocus
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder={
              kind === "poll" ? "Во что играем дальше?" : "Совместная игра"
            }
          />
        </label>
        {kind === "poll" ? (
          <fieldset className="lc-choices">
            <legend>Варианты ответа</legend>
            {config.options.map((o, i) => (
              <div className="lc-choice-row" key={i}>
                <label className="lc-field">
                  <input
                    required
                    aria-label={"Вариант " + (i + 1)}
                    placeholder={"Вариант " + (i + 1)}
                    value={o}
                    maxLength={100}
                    onChange={(e) =>
                      field(
                        "options",
                        config.options.map((v, j) =>
                          j === i ? e.target.value : v,
                        ),
                      )
                    }
                  />
                </label>
                {config.options.length > 2 && (
                  <button
                    className="lc-icon-button"
                    type="button"
                    aria-label={"Удалить вариант " + (i + 1)}
                    onClick={() =>
                      configure((c) => ({
                        ...c,
                        options: c.options.filter((_, j) => j !== i),
                        maxChoices: Math.min(
                          c.maxChoices,
                          c.options.length - 1,
                        ),
                      }))
                    }
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}
            {config.options.length < 20 && (
              <button
                className="lc-control"
                type="button"
                onClick={() => field("options", [...config.options, ""])}
              >
                <Plus size={14} />
                Добавить вариант
              </button>
            )}
          </fieldset>
        ) : (
          <NumberField
            label="Сколько участников вызывать одновременно"
            min={1}
            max={50}
            value={config.batch}
            onValue={(v) => field("batch", v)}
          />
        )}
        {kind === "poll" && (
          <label className="lc-field">
            Приём голосов
            <Select
              value={config.duration}
              onChange={(e) => field("duration", Number(e.target.value))}
            >
              {[
                [0, "До ручного завершения"],
                [60, "1 минута"],
                [180, "3 минуты"],
                [300, "5 минут"],
                [600, "10 минут"],
                ...(config.duration &&
                ![60, 180, 300, 600].includes(config.duration)
                  ? [[config.duration, config.duration + " сек."]]
                  : []),
              ].map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </Select>
          </label>
        )}
        <details className="lc-more">
          <summary>Дополнительные настройки</summary>
          <div className="lc-more-body">
            {kind === "poll" ? (
              <>
                <NumberField
                  label="Максимум вариантов на зрителя"
                  min={1}
                  max={config.options.length}
                  value={config.maxChoices}
                  onValue={(v) => field("maxChoices", v)}
                />
                <label className="lc-choice-line">
                  <input
                    type="checkbox"
                    checked={config.changeVote}
                    onChange={(e) => field("changeVote", e.target.checked)}
                  />
                  Разрешить изменить голос
                </label>
                <label className="lc-choice-line">
                  <input
                    type="checkbox"
                    checked={config.showResults}
                    onChange={(e) => field("showResults", e.target.checked)}
                  />
                  Показывать результаты до завершения
                </label>
              </>
            ) : (
              <>
                <label className="lc-field">
                  Для чего очередь
                  <input
                    maxLength={120}
                    placeholder="Например, разбор клипов"
                    value={config.purpose}
                    onChange={(e) => field("purpose", e.target.value)}
                  />
                </label>
                <div className="lc-pair">
                  <NumberField
                    label="Мест в очереди"
                    min={1}
                    max={2000}
                    value={config.capacity}
                    onValue={(v) => field("capacity", v)}
                  />
                  <label className="lc-field">
                    На подтверждение
                    <Select
                      value={config.readySeconds}
                      onChange={(e) =>
                        field("readySeconds", Number(e.target.value))
                      }
                    >
                      {[
                        [0, "Без таймера"],
                        [30, "30 секунд"],
                        [60, "1 минута"],
                        [180, "3 минуты"],
                        ...(config.readySeconds &&
                        ![30, 60, 180].includes(config.readySeconds)
                          ? [
                              [
                                config.readySeconds,
                                config.readySeconds + " сек.",
                              ],
                            ]
                          : []),
                      ].map(([v, t]) => (
                        <option value={v} key={v}>
                          {t}
                        </option>
                      ))}
                    </Select>
                  </label>
                </div>
                <label className="lc-field">
                  Поля заявки, каждое с новой строки
                  <textarea
                    placeholder={"Игровой ник\nРегион"}
                    value={fieldText}
                    maxLength={400}
                    onChange={(e) => setFieldText(e.target.value)}
                  />
                </label>
              </>
            )}
            <NumberField
              label="Минимальный возраст Twitch-аккаунта, дней"
              max={3650}
              value={config.minAge}
              onValue={(v) => field("minAge", v)}
            />
            <label className="lc-choice-line">
              <input
                type="checkbox"
                checked={config.protect}
                onChange={(e) => field("protect", e.target.checked)}
              />
              Проверять заявки через Backstage Protect
            </label>
            <label className="lc-field">
              Старт
              <Select value={mode} onChange={(e) => startMode(e.target.value)}>
                <option value="now">Сейчас</option>
                <option value="scheduled">По расписанию</option>
                <option value="draft">Сохранить черновик</option>
              </Select>
            </label>
            {mode === "scheduled" && (
              <label className="lc-field">
                Начало по местному времени
                <input
                  type="datetime-local"
                  value={starts}
                  required
                  onChange={(e) => setStarts(e.target.value)}
                />
              </label>
            )}
            <label className="lc-choice-line">
              <input
                type="checkbox"
                checked={savePreset}
                onChange={(e) => setSavePreset(e.target.checked)}
              />
              Сохранить настройки в пресет
            </label>
            {savePreset && (
              <label className="lc-field">
                Название пресета
                <input
                  required
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
          </div>
        </details>
        {error && (
          <p className="lc-error" role="alert">
            {error}
          </p>
        )}
        <footer className="lc-form-foot">
          {demo ? (
            <Link
              className="lc-action"
              href="/auth/register?next=/creator/live"
            >
              Создать аккаунт для запуска
            </Link>
          ) : (
            <button className="lc-action" disabled={busy}>
              {busy
                ? "Сохранение…"
                : mode === "scheduled"
                  ? "Запланировать"
                  : mode === "draft"
                    ? "Сохранить черновик"
                    : "Запустить"}
            </button>
          )}
        </footer>
      </form>
    </dialog>
  );
}
function PublicLink({ id, title }: { id: string; title: string }) {
  const [copied, mark] = useState(false),
    [fallback, show] = useState("");
  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => mark(false), 1800);
    return () => clearTimeout(timeout);
  }, [copied]);
  async function copy() {
    const url = new URL("/a/" + id, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      mark(true);
      show("");
    } catch {
      show(url);
    }
  }
  return (
    <>
      <button
        type="button"
        className="lc-icon-button"
        aria-label={
          (copied ? "Ссылка скопирована" : "Скопировать публичную ссылку") +
          ": " +
          title
        }
        title={copied ? "Скопировано" : "Скопировать ссылку"}
        onClick={copy}
      >
        <Copy size={15} />
      </button>
      {copied && (
        <span className="lc-label" role="status">
          Скопировано
        </span>
      )}
      {fallback && (
        <label className="lc-field">
          Публичная ссылка
          <input readOnly value={fallback} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  );
}
function SessionRow({
  item,
  now,
  canManage,
  busy,
  action,
}: {
  item: Item;
  now: number;
  canManage: boolean;
  busy: boolean;
  action: (action: string, id: string) => void;
}) {
  const href = "/creator/activities/" + item.id;
  return (
    <div className="lc-line">
      <div className="lc-line-body">
        <Link className="lc-title" href={href}>
          {item.title}
        </Link>
        <div className="lc-meta">
          <span>{kinds[item.kind]}</span>
          <span>{phases[item.status]}</span>
          <span>Участники · {item.count}</span>
          {item.status === "scheduled" && item.starts && (
            <time dateTime={item.starts}>
              {dateFormat.format(Date.parse(item.starts))} МСК
            </time>
          )}
          {item.status === "open" && item.ends && (
            <time suppressHydrationWarning dateTime={item.ends}>
              Осталось {countdown(item.ends, now)}
            </time>
          )}
        </div>
      </div>
      <div className="lc-controls">
        {item.status === "open" && (
          <PublicLink id={item.id} title={item.title} />
        )}
        {canManage &&
          item.status === "open" &&
          (item.kind === "queue" ? (
            <button
              className="lc-control"
              disabled={busy || !item.count}
              onClick={() => action("call", item.id)}
            >
              Вызвать следующих
            </button>
          ) : (
            <button
              className="lc-control"
              disabled={busy}
              onClick={() => action("pause", item.id)}
            >
              <CirclePause size={14} />
              Пауза
            </button>
          ))}
        {canManage &&
          ["paused", "draft", "scheduled"].includes(item.status) && (
            <button
              className="lc-control"
              disabled={busy}
              onClick={() => action("open", item.id)}
            >
              <Play size={14} />
              {item.status === "paused" ? "Продолжить" : "Открыть"}
            </button>
          )}
        {canManage && item.status === "completed" && (
          <button
            className="lc-control"
            disabled={busy}
            onClick={() => action("repeat", item.id)}
          >
            Повторить
          </button>
        )}
        <Link
          className="lc-icon-button"
          href={href}
          aria-label={"Управление: " + item.title}
        >
          <ArrowUpRight size={16} />
        </Link>
      </div>
    </div>
  );
}
export function LiveConsole({ initial,launch }: { initial: ConsoleData;launch?:string }) {
  const [data, setData] = useState(initial),
    [maker, start] = useState<{ kind: Kind; preset?: Template } | null>(null),
    [busy, working] = useState(""),
    [error, fail] = useState(""),
    [now, clock] = useState(() => Date.now()),
    [notice, note] = useState<{ id: string; text: string } | null>(null),
    [syncError, stale] = useState(false);
  useEffect(()=>{
    if(!initial.canManage || !launch)return;
    if(launch==="poll"||launch==="queue")start({kind:launch});
    else if(launch==="roulette")window.dispatchEvent(new CustomEvent("backstage:launch",{detail:{source:"public"}}));
    else return;
    window.history.replaceState(window.history.state,"","/creator/live");
  },[launch,initial.canManage]);
  const generation = useRef(0),
    mutation = useRef(false),
    retry = useRef({ operation: "", requestId: "" });
  useEffect(() => {
    setData(initial);
  }, [initial]);
  async function refresh(signal?: AbortSignal) {
    const seq = ++generation.current;
    try {
      const r = await fetch("/api/activities/console", {
        cache: "no-store",
        signal,
      });
      if (!r.ok) throw Error();
      const v = await r.json();
      if (seq === generation.current && !signal?.aborted) {
        setData(v.data);
        stale(false);
      }
    } catch {
      if (seq === generation.current && !signal?.aborted) stale(true);
    }
  }
  useEffect(() => {
    const tick = setInterval(() => clock(Date.now()), 1000);
    if (initial.demo) return () => clearInterval(tick);
    const ctrl = new AbortController();
    let pending = false;
    const update = async () => {
      if (document.visibilityState === "visible" && !pending) {
        pending = true;
        await refresh(ctrl.signal);
        pending = false;
      }
    };
    const timer = setInterval(update, 3500);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(tick);
      clearInterval(timer);
      ctrl.abort();
      document.removeEventListener("visibilitychange", update);
    };
  }, [initial.demo]);
  async function command(action: string, id: string) {
    if (mutation.current) return;
    mutation.current = true;
    working(id);
    fail("");
    note(null);
    const op = action + "-" + id;
    if (retry.current.operation !== op)
      retry.current = { operation: op, requestId: crypto.randomUUID() };
    try {
      const result = await request(action, {
        id,
        requestId: retry.current.requestId,
      });
      retry.current = { operation: "", requestId: "" };
      if (action === "repeat")
        note({ id: result.id, text: "Создан новый запуск" });
      await refresh();
    } catch (e) {
      fail(message(e));
    } finally {
      mutation.current = false;
      working("");
    }
  }
  const active = data.items.filter((s) => !terminal(s.status)),
    past = data.items.filter((s) => terminal(s.status));
  const legacy = data.legacy.filter(
    (s) => !["ended", "completed", "cancelled"].includes(s.status),
  );
  const renderRow = (s: Item) => (
    <SessionRow
      key={s.id}
      item={s}
      now={now}
      canManage={data.canManage}
      busy={!!busy}
      action={command}
    />
  );
  return (
    <article className="live-console">
      <header className="lc-heading">
        <div>
          {data.demo && <span className="lc-eyebrow">Демо-пространство</span>}
          <h1>Live Console</h1>
        </div>
        <Link href="/creator/integrations" className="lc-signal">
          <i className={"lc-dot" + (data.connected ? " is-live" : "")} />
          {data.connected ? "Twitch подключён" : "Twitch не подключён"}
          <ChevronRight size={14} />
        </Link>
      </header>
      {data.stream && (
        <div className="lc-broadcast">
          <strong>В эфире · {data.stream.title}</strong>
          <span>{data.stream.category}</span>
          <span>Зрители · {data.stream.viewers}</span>
          <time suppressHydrationWarning dateTime={data.stream.started}>
            Длительность · {elapsed(data.stream.started, now)}
          </time>
        </div>
      )}
      {error && (
        <p className="lc-error lc-feedback" role="alert">
          {error}
        </p>
      )}
      {syncError && (
        <p className="lc-error lc-feedback" role="status">
          Связь с пультом прервана. Восстанавливаем соединение…
        </p>
      )}
      {notice && (
        <p className="lc-feedback" role="status">
          <Link className="lc-link" href={"/creator/activities/" + notice.id}>
            {notice.text} · Открыть управление <ArrowUpRight size={14} />
          </Link>
        </p>
      )}
      <div className="lc-grid">
        <div>
          <section className="lc-lane">
            <div className="lc-section-head">
              <h2>Активности</h2>
              <Link className="lc-link" href="/creator/activities">
                Все активности <ArrowUpRight size={14} />
              </Link>
            </div>
            {active.map(renderRow)}
            {legacy.map((s) => (
              <div className="lc-line" key={s.id}>
                <div className="lc-line-body">
                  <Link className="lc-title" href={"/creator/live/" + s.id}>
                    {s.title}
                  </Link>
                  <div className="lc-meta">
                    <span>Розыгрыш</span>
                    <span>{legacyPhases[s.status] || s.status}</span>
                    <span>Участники · {s.count}</span>
                    {s.ends && s.status === "open" && (
                      <time suppressHydrationWarning dateTime={s.ends}>
                        Осталось {countdown(s.ends, now)}
                      </time>
                    )}
                  </div>
                </div>
                <Link
                  className="lc-icon-button"
                  href={"/creator/live/" + s.id}
                  aria-label={"Управление: " + s.title}
                >
                  <ArrowUpRight size={16} />
                </Link>
              </div>
            ))}
            {!active.length && !legacy.length && (
              <p className="lc-empty">
                Сейчас нет открытых или запланированных активностей.
              </p>
            )}
          </section>
          {!!past.length && (
            <details className="lc-history">
              <summary>Завершённые активности · {past.length}</summary>
              {past.map(renderRow)}
            </details>
          )}
        </div>
        <aside className="lc-side">
          {" "}
          {(data.canManage || data.demo) && (
            <section className="lc-launch">
              <div className="lc-section-head">
                <h2>Быстрый запуск</h2>
              </div>
              <div className="lc-launchers">
                <button
                  className="lc-card-action"
                  onClick={() => start({ kind: "poll" })}
                >
                  <span>Голосование</span>
                  <Plus size={14} />
                </button>
                <button
                  className="lc-card-action"
                  onClick={() => start({ kind: "queue" })}
                >
                  <span>Очередь зрителей</span>
                  <Plus size={14} />
                </button>
                <LaunchButton source="public" className="lc-card-action">
                  <span>Рулетка</span>
                  <Plus size={14} />
                </LaunchButton>
                <LaunchButton source="chat" className="lc-card-action">
                  <span>Розыгрыш в чате</span>
                  <Plus size={14} />
                </LaunchButton>
                <Announce
                  current={data.announcement}
                  demo={data.demo}
                  refresh={() => void refresh()}
                />
              </div>
            </section>
          )}
          <section className="lc-lane">
            <div className="lc-section-head">
              <h2>Требуют внимания</h2>
            </div>
            {data.attention.map((a, i) => (
              <Link className="lc-notice" key={a.href + "-" + i} href={a.href}>
                {attentionLabel(a.label)}
              </Link>
            ))}
            {!data.attention.length && (
              <p className="lc-empty">Действий пока не требуется.</p>
            )}
          </section>
          {!!data.presets.length && data.canManage && (
            <section className="lc-lane">
              <div className="lc-section-head">
                <h2>Пресеты</h2>
              </div>
              {data.presets.map((p) => (
                <div className="lc-line" key={p.id}>
                  <div className="lc-line-body">
                    <strong className="lc-title">{p.name}</strong>
                    <span className="lc-label">{kinds[p.kind]}</span>
                  </div>
                  <button
                    className="lc-icon-button"
                    aria-label={"Использовать пресет " + p.name}
                    onClick={() => start({ kind: p.kind, preset: p })}
                  >
                    <SlidersHorizontal size={15} />
                  </button>
                </div>
              ))}
            </section>
          )}
        </aside>
      </div>
      {maker && (
        <Maker
          kind={maker.kind}
          preset={maker.preset}
          demo={data.demo}
          close={() => start(null)}
          created={(id) => {
            start(null);
            note({ id, text: "Активность создана" });
            void refresh();
          }}
        />
      )}
    </article>
  );
}
export default LiveConsole;
