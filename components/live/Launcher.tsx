"use client";
import { Select } from "@/components/Select";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { X, Plus, Radio } from "lucide-react";
import { Mark } from "@/components/Mark";
import type { LiveDashboard } from "@/lib/live/dashboard";
import {
  liveDefaults,
  type LiveSettings,
  type LiveSource,
} from "@/lib/live/types";
import { flashError, liveRequest } from "./client";
import "./quick.css";
type Intent = { source?: LiveSource; settings?: LiveSettings };
export function LaunchButton({
  children,
  className = "quick-trigger",
  source,
  settings,
}: {
  children: React.ReactNode;
  className?: string;
  source?: LiveSource;
  settings?: LiveSettings;
}) {
  return (
    <button
      className={className}
      type="button"
      onClick={() =>
        window.dispatchEvent(
          new CustomEvent<Intent>("backstage:launch", {
            detail: { source, settings },
          }),
        )
      }
    >
      {children}
    </button>
  );
}
export const sourceLabels = {
  public: "Рулетка по ссылке",
  chat: "Команда в чате",
  manual: "Ручной список",
};
const sources: LiveSource[] = ["public", "chat", "manual"];
function changeSource(s: LiveSettings, source: LiveSource) {
  return {
    ...s,
    source,
    method:
      source === "public"
        ? ("roulette" as const)
        : source === "chat"
          ? ("instant" as const)
          : s.method,
    poolId: source === "manual" ? "" : s.poolId,
    minAge: source === "manual" ? 0 : s.minAge,
  };
}
export function Launcher({ demo }: { demo: boolean }) {
  const ref = useRef<HTMLDialogElement>(null),
    router = useRouter(),
    sequence = useRef(0);
  const [s, set] = useState<LiveSettings>(liveDefaults),
    [ctx, context] = useState<LiveDashboard | null>(null),
    [busy, loading] = useState(false),
    [saving, saveBusy] = useState(false),
    [error, fail] = useState(""),
    [note, feedback] = useState(""),
    [name, setName] = useState(""),
    [title, setTitle] = useState("");
  const requestId = useRef("");
  useEffect(() => {
    async function open(ev: Event) {
      const intent = (ev as CustomEvent<Intent>).detail || {},
        generation = ++sequence.current;
      setTitle("");
      setName("");
      fail("");
      feedback("");
      context(null);
      requestId.current = crypto.randomUUID();
      const apply = (last: LiveSettings | null) => {
        const base = intent.settings || last || liveDefaults;
        set(intent.source ? changeSource(base, intent.source) : { ...base });
      };
      apply(null);
      if (!ref.current?.open) ref.current?.showModal();
      if (demo) return;
      loading(true);
      try {
        const r = await fetch("/api/live/workspace", { cache: "no-store" }),
          v = await r.json();
        if (!r.ok) throw Error(v.error);
        if (generation === sequence.current) {
          context(v.data);
          apply(v.data.last);
        }
      } catch (e) {
        if (generation === sequence.current) fail(flashError(e));
      } finally {
        if (generation === sequence.current) loading(false);
      }
    }
    window.addEventListener("backstage:launch", open);
    return () => window.removeEventListener("backstage:launch", open);
  }, [demo]);
  function field<K extends keyof LiveSettings>(key: K, value: LiveSettings[K]) {
    set((old) => ({ ...old, [key]: value }));
    requestId.current = crypto.randomUUID();
  }
  async function submit(preset: boolean) {
    if (busy || saving) return;
    fail("");
    feedback("");
    saveBusy(true);
    try {
      const out = await liveRequest(preset ? "preset" : "create", {
        settings: s,
        ...(preset ? { name } : { title }),
        requestId: requestId.current,
      });
      if (preset) {
        feedback("Пресет сохранён");
        requestId.current = crypto.randomUUID();
        router.refresh();
        return;
      }
      ref.current?.close();
      router.push("/creator/live/" + out.id);
      router.refresh();
    } catch (e) {
      fail(flashError(e));
    } finally {
      saveBusy(false);
    }
  }
  return (
    <>
      <LaunchButton>
        <Plus size={16} />
        <span>Быстрый запуск</span>
      </LaunchButton>
      <dialog
        ref={ref}
        className="quick-dialog"
        aria-labelledby="quick-title"
        onClick={(e) => {
          if (e.target === ref.current) {
            const rect = ref.current.getBoundingClientRect();
            if (
              e.clientX < rect.left ||
              e.clientX > rect.right ||
              e.clientY < rect.top ||
              e.clientY > rect.bottom
            )
              ref.current.close();
          }
        }}
      >
        <header>
          <span className="quick-caption">
            <Radio size={13} /> Эфирная студия
          </span>
          <button aria-label="Закрыть" onClick={() => ref.current?.close()}>
            <X size={18} />
          </button>
        </header>
        <h2 id="quick-title">Быстрый розыгрыш</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(false);
          }}
        >
          <fieldset disabled={busy || saving}>
            <legend>Набор участников</legend>
            <div className="quick-modes">
              {sources.map((source) => (
                <button
                  type="button"
                  aria-pressed={s.source === source}
                  key={source}
                  onClick={() => set(changeSource(s, source))}
                >
                  <Mark
                    name={
                      source === "public"
                        ? "discover"
                        : source === "chat"
                          ? "community"
                          : "audience"
                    }
                  />
                  {sourceLabels[source]}
                </button>
              ))}
            </div>
            {s.source === "chat" && (
              <label>
                Кодовое слово
                <input
                  required
                  maxLength={64}
                  value={s.keyword}
                  onChange={(e) => field("keyword", e.target.value)}
                />
              </label>
            )}
            {s.source === "chat" && !ctx?.chat.connected && (
              <p className="quick-warning">
                Для приёма сообщений подключите чат в разделе «Интеграции».
              </p>
            )}
            <div className="quick-pair">
              <label>
                Победители
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={s.winners || ""}
                  required
                  onChange={(e) => field("winners", Number(e.target.value))}
                />
              </label>
              <label>
                Приём заявок
                <Select
                  value={s.duration}
                  onChange={(e) => field("duration", Number(e.target.value))}
                >
                  {[
                    [30, "30 секунд"],
                    [60, "1 минута"],
                    [180, "3 минуты"],
                    [300, "5 минут"],
                    [0, "До остановки"],
                  ].map(([n, t]) => (
                    <option key={n} value={n}>
                      {t}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
            <label>
              Backstage Protect
              <Select
                value={s.protect}
                onChange={(e) =>
                  field("protect", e.target.value as LiveSettings["protect"])
                }
              >
                <option value="standard">Стандартная проверка</option>
                <option value="strict">Строгая проверка</option>
                <option value="off">Выключен</option>
              </Select>
            </label>
            <details>
              <summary>
                Дополнительные настройки
              </summary>
              <label>
                Название <small>необязательно</small>
                <input
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <label>
                Способ выбора
                <Select
                  value={s.method}
                  onChange={(e) =>
                    set({
                      ...s,
                      method: e.target.value as LiveSettings["method"],
                      autoReroll:
                        e.target.value === "manual" ? false : s.autoReroll,
                    })
                  }
                >
                  <option value="roulette">Визуальная рулетка</option>
                  <option value="instant">Мгновенный случайный выбор</option>
                  <option value="manual">Выбор стримером</option>
                </Select>
              </label>
              {s.method === "roulette" && (
                <label>
                  Вращение, секунд
                  <input
                    type="number"
                    min={2}
                    max={30}
                    value={s.spinSeconds}
                    onChange={(e) =>
                      field("spinSeconds", Number(e.target.value))
                    }
                  />
                </label>
              )}
              {s.source !== "manual" && (
                <label>
                  Награда
                  <Select
                    value={s.poolId}
                    onChange={(e) => {
                      const pool = ctx?.pools.find(
                        (p) => p.id === e.target.value,
                      );
                      set({
                        ...s,
                        poolId: e.target.value,
                        rewardLabel: pool?.name || "",
                      });
                    }}
                  >
                    <option value="">Назначить после розыгрыша</option>
                    {ctx?.pools
                      .filter((p) => p.available > 0 || p.id === s.poolId)
                      .map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.name} · {p.available} шт.
                        </option>
                      ))}
                  </Select>
                </label>
              )}
              <label>
                Что разыгрываем
                <input
                  value={s.rewardLabel}
                  maxLength={120}
                  onChange={(e) => field("rewardLabel", e.target.value)}
                  placeholder="Необязательно"
                />
              </label>
              {s.source !== "manual" && (
                <label>
                  Возраст аккаунта Twitch, дней
                  <input
                    type="number"
                    min={0}
                    max={3650}
                    value={s.minAge}
                    onChange={(e) => field("minAge", Number(e.target.value))}
                  />
                </label>
              )}
              <label className="quick-check">
                <input
                  type="checkbox"
                  checked={s.excludePrevious}
                  onChange={(e) => field("excludePrevious", e.target.checked)}
                />
                Исключить предыдущих победителей студии
              </label>
              <p className="quick-hint">
                Одна заявка на участника. Условия по фолловерам, сроку и уровню
                подписки требуют дополнительных разрешений Twitch.
              </p>
              <label>
                Подтверждение победителем
                <Select
                  value={s.confirmSeconds}
                  onChange={(e) =>
                    set({
                      ...s,
                      confirmSeconds: Number(e.target.value),
                      autoReroll: !!Number(e.target.value) && s.autoReroll,
                    })
                  }
                >
                  <option value="0">Без таймера</option>
                  <option value="30">30 секунд</option>
                  <option value="60">1 минута</option>
                  <option value="180">3 минуты</option>
                </Select>
              </label>
              {!!s.confirmSeconds && s.method !== "manual" && (
                <label className="quick-check">
                  <input
                    type="checkbox"
                    checked={s.autoReroll}
                    onChange={(e) => field("autoReroll", e.target.checked)}
                  />
                  Автоматически перевыбрать по таймеру
                </label>
              )}
              {!demo && (
                <div className="quick-preset">
                  <label>
                    Название пресета
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={80}
                    />
                  </label>
                  <button
                    type="button"
                    className="quick-secondary"
                    disabled={!name.trim() || saving}
                    onClick={() => submit(true)}
                  >
                    Сохранить пресет
                  </button>
                </div>
              )}
            </details>
          </fieldset>
          <footer>
            {error && <p role="alert">{error}</p>}
            {note && <p role="status">{note}</p>}
            {demo ? (
              <Link
                className="quick-primary"
                href="/auth/register?next=/creator/overview"
              >
                Создать аккаунт для запуска
              </Link>
            ) : (
              <button
                className="quick-primary"
                disabled={
                  busy ||
                  saving ||
                  !ctx ||
                  (s.source === "chat" && !ctx.chat.connected)
                }
              >
                {busy
                  ? "Загружаем настройки…"
                  : saving
                    ? "Сохраняем…"
                    : s.source === "public" && s.method === "roulette"
                      ? "Открыть рулетку"
                      : "Запустить розыгрыш"}
              </button>
            )}
          </footer>
        </form>
      </dialog>
    </>
  );
}
