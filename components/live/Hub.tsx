"use client";
import { systemLabel } from "@/components/system-copy";
import { Select } from "@/components/Select";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowUpRight, RotateCcw } from "lucide-react";
import { Mark } from "@/components/Mark";
import type { LiveDashboard } from "@/lib/live/dashboard";
import type { LiveSummary } from "@/lib/live/types";
import { LaunchButton, sourceLabels } from "./Launcher";
import { liveRequest, flashError } from "./client";
const phases = {
  open: "Приём открыт",
  closed: "Приём закрыт",
  drawing: "Идёт выбор",
  ended: "Завершён",
  cancelled: "Отменён",
};
export function HubNav({ tab }: { tab: string }) {
  return (
    <nav className="live-hubnav" aria-label="Разделы розыгрышей">
      {[
        ["live", "Сейчас"],
        ["campaigns", "Кампании"],
        ["pool", "Инвентарь наград"],
        ["presets", "Пресеты"],
        ["history", "История"],
      ].map(([key, title]) => (
        <Link
          aria-current={tab === key ? "page" : undefined}
          href={"/creator/rewards?tab=" + key}
          key={key}
        >
          {title}
        </Link>
      ))}
    </nav>
  );
}
function Rows({ items }: { items: LiveSummary[] }) {
  return (
    <div>
      {items.map((s) => (
        <Link href={"/creator/live/" + s.id} className="live-row" key={s.id}>
          <Mark
            name={s.settings.method === "roulette" ? "discover" : "rewards"}
          />
          <div>
            <strong>{s.title}</strong>
            <small>
              {sourceLabels[s.settings.source]} ·{" "}
              {new Date(s.created).toLocaleString("ru-RU", {
                timeZone: "Europe/Moscow",
              })}{" "}
              МСК
            </small>
          </div>
          <span>{phases[s.status]}</span>
          <ArrowUpRight size={14} />
        </Link>
      ))}
    </div>
  );
}
export function LiveHub({
  data,
  manage,
  demo,
  tab,
}: {
  data: LiveDashboard;
  manage: boolean;
  demo: boolean;
  tab: string;
}) {
  const router = useRouter(),
    [busy, loading] = useState(false),
    [error, fail] = useState(""),
    [note, setNote] = useState(""),
    [codes, setCodes] = useState("");
  const repeatKey = useRef("");
  const active = data.sessions.filter(
    (s) => !["ended", "cancelled"].includes(s.status),
  );
  async function repeat() {
    const last = data.sessions[0];
    if (!last) return;
    loading(true);
    fail("");
    try {
      if (!repeatKey.current) repeatKey.current = crypto.randomUUID();
      const r = await liveRequest("repeat", {
        id: last.id,
        requestId: repeatKey.current,
      });
      router.push("/creator/live/" + r.id);
    } catch (e) {
      fail(flashError(e));
    } finally {
      loading(false);
    }
  }
  return (
    <article className="live-hub">
      <header className="rw-heading">
        <div>
          <p>Студия автора</p>
          <h1>Розыгрыши</h1>
        </div>
        {manage && <LaunchButton>Быстрый запуск</LaunchButton>}
      </header>
      <HubNav tab={tab} />
      {tab === "live" && (
        <>
          {manage && (
            <div className="live-starts">
              <LaunchButton source="public" className="live-launch">
                <Mark name="discover" size={27} />
                <strong>Открыть рулетку</strong>
                <small>Участие по ссылке через Twitch</small>
              </LaunchButton>
              <LaunchButton source="chat" className="live-launch">
                <Mark name="community" size={27} />
                <strong>Розыгрыш в чате</strong>
                <small>Набор по кодовому слову</small>
              </LaunchButton>
              <Link className="live-launch" href="/creator/rewards?new=1">
                <Mark name="rewards" size={27} />
                <strong>Запланировать</strong>
                <small>Кампания с датами и наградами</small>
              </Link>
            </div>
          )}
          <div className="live-subhead">
            <h2>Активные сессии</h2>
            {manage && data.sessions.length > 0 && (
              <button disabled={busy} onClick={repeat}>
                <RotateCcw size={14} />
                Повторить последний
              </button>
            )}
          </div>
          {active.length ? (
            <Rows items={active} />
          ) : (
            <p className="live-empty">Приём заявок пока не открыт.</p>
          )}
        </>
      )}
      {tab === "history" && (
        <>
          <h2>История сессий</h2>
          {data.sessions.length ? (
            <Rows items={data.sessions} />
          ) : (
            <p className="live-empty">
              Здесь сохраняются сессии и результаты каждого раунда.
            </p>
          )}
        </>
      )}
      {tab === "presets" && (
        <>
          <h2>Пресеты студии</h2>
          {data.presets.length ? (
            data.presets.map((p) => (
              <div className="live-row" key={p.id}>
                <Mark name="settings" />
                <div>
                  <strong>{p.name}</strong>
                  <small>
                    {sourceLabels[p.settings.source]} · победителей:{" "}
                    {p.settings.winners}
                  </small>
                </div>
                {manage && (
                  <LaunchButton
                    settings={p.settings}
                    className="quick-secondary"
                  >
                    Использовать
                  </LaunchButton>
                )}
              </div>
            ))
          ) : (
            <p className="live-empty">
              Сохраните первый набор параметров в дополнительных настройках
              быстрого запуска.
            </p>
          )}
        </>
      )}
      {tab === "pool" && (
        <>
          <h2>Инвентарь стримера</h2>
          {data.pools.length ? (
            data.pools.map((p) => (
              <div className="live-row" key={p.id}>
                <Mark name="inventory" />
                <div>
                  <strong>{p.name}</strong>
                  <small>{systemLabel(p.kind)}</small>
                </div>
                <span>
                  Свободно {p.available} из {p.total}
                </span>
              </div>
            ))
          ) : (
            <p className="live-empty">
              Создайте пул ключей или промокодов для нескольких розыгрышей.
            </p>
          )}
          {manage && !demo && (
            <details className="live-pool-form">
              <summary>Добавить пул наград</summary>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    d = new FormData(form);
                  loading(true);
                  fail("");
                  setNote("");
                  try {
                    await liveRequest("pool", {
                      name: d.get("name"),
                      kind: d.get("kind"),
                      codes,
                    });
                    setCodes("");
                    form.reset();
                    setNote("Пул сохранён");
                    router.refresh();
                  } catch (err) {
                    fail(flashError(err));
                  } finally {
                    loading(false);
                  }
                }}
              >
                <label>
                  Название пула
                  <input required name="name" maxLength={80} />
                </label>
                <label>
                  Тип
                  <Select name="kind">
                    <option value="Игровой ключ">Игровой ключ</option>
                    <option value="Промокод">Промокод</option>
                  </Select>
                </label>
                <label>
                  Коды, по одному на строку
                  <textarea
                    required
                    value={codes}
                    onChange={(e) => setCodes(e.target.value)}
                    maxLength={120000}
                    rows={4}
                  />
                </label>
                <label>
                  Загрузить TXT
                  <input
                    type="file"
                    accept=".txt,text/plain"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f && f.size <= 120000) setCodes(await f.text());
                      else fail("Максимальный размер файла — 120 КБ");
                    }}
                  />
                </label>
                <button className="quick-primary" disabled={busy}>
                  Сохранить пул
                </button>
              </form>
            </details>
          )}
          {demo && <Link href="/auth/register">Создать аккаунт автора</Link>}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {note && <p role="status">{note}</p>}
    </article>
  );
}
