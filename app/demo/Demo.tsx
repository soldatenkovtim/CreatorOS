"use client";
import { useState } from "react";
import { expText } from "@/lib/experience/copy";
import type { Language } from "@/lib/i18n/locale";
import { message } from "@/lib/i18n/messages";
import "./demo.css";
type Phase = "draft" | "open" | "ended";
type Mode = "poll" | "queue" | "raffle";
export default function Demo({ lang }: { lang: Language }) {
  const t = expText(lang),
    m = (s: string) => message(lang, s);
  const [viewer, view] = useState(false),
    [mode, modeSet] = useState<Mode>("poll"),
    [phase, setPhase] = useState<Phase>("draft"),
    [ballot, select] = useState(0),
    [joined, join] = useState(false),
    [title, titleSet] = useState(""),
    [winner, draw] = useState("");
  const names = ["Mika", "Nova", "Yuki"],
    options = [t("a"), t("b")],
    heading =
      mode === "poll"
        ? t("poll")
        : mode === "queue"
          ? t("queue")
          : m("Рулетка"),
    activity = title.trim() || (mode === "poll" ? t("question") : heading);
  function reset(next = mode) {
    modeSet(next);
    setPhase("draft");
    select(0);
    join(false);
    draw("");
    titleSet("");
  }
  function finish() {
    if (mode === "raffle") {
      const group = joined ? [...names, t("you")] : names;
      draw(group[crypto.getRandomValues(new Uint32Array(1))[0] % group.length]);
    }
    setPhase("ended");
  }
  return (
    <main className="demo-stage">
      <header>
        <a href="/">
          <img src="/brand.svg" alt="" width="32" /> Backstage
        </a>
        <a href="/auth/register">{t("join")} ↗</a>
      </header>
      <div className="demo-intro">
        <div>
          <p>Backstage / {t("demo")}</p>
          <h1>{viewer ? "Viewer Hub" : "Live Console"}</h1>
        </div>
        <div>
          <p>{t("sandbox")}</p>
          <div className="demo-switch">
            {[false, true].map((v) => (
              <button
                key={String(v)}
                aria-pressed={v === viewer}
                onClick={() => view(v)}
              >
                {t(v ? "viewer" : "creator")}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="demo-desk">
        <div className="demo-instrument">
          <div className="demo-track">
            {(["poll", "raffle", "queue"] as const).map((s) => (
              <button
                key={s}
                onClick={() => reset(s)}
                aria-pressed={mode === s}
              >
                {s === "raffle" ? m("Рулетка") : t(s)}
              </button>
            ))}
          </div>
          <p className="demo-state">{t(phase)}</p>
          <h2>{activity}</h2>
          {mode === "poll" ? (
            <div className="demo-ballot">
              {options.map((o, i) => {
                const count =
                  (phase === "draft" ? 0 : [3, 2][i]) +
                  (joined && ballot === i ? 1 : 0);
                return (
                  <button
                    key={o}
                    disabled={!viewer || phase !== "open" || joined}
                    aria-pressed={viewer && ballot === i}
                    onClick={() => select(i)}
                  >
                    <span>{o}</span>
                    <b>{count}</b>
                    <i style={{ width: count * 16 + "%" }} />
                  </button>
                );
              })}
            </div>
          ) : (
            <ol>
              {phase !== "draft" &&
                [...names, ...(joined ? [t("you")] : [])].map((name) => (
                  <li key={name}>{name}</li>
                ))}
            </ol>
          )}
          {winner && (
            <output>
              {m("Победитель")} · {winner}
            </output>
          )}
        </div>
        <aside>
          <h3>{viewer ? "Viewer Hub" : t("actions")}</h3>
          {!viewer && phase === "draft" && (
            <label>
              {m("Название")}
              <input
                maxLength={100}
                value={title}
                onChange={(e) => titleSet(e.target.value)}
                placeholder={activity}
              />
            </label>
          )}
          {viewer ? (
            <button
              disabled={phase !== "open" || joined}
              onClick={() => join(true)}
            >
              {joined
                ? mode === "poll"
                  ? t("voted")
                  : m("Вы участвуете")
                : mode === "poll"
                  ? t("vote")
                  : m("Принять участие")}
            </button>
          ) : phase === "draft" ? (
            <button onClick={() => setPhase("open")}>
              {mode === "poll" ? t("launch") : m("Открыть приём")}
            </button>
          ) : phase === "open" ? (
            <button onClick={finish}>
              {mode === "poll" ? t("end") : m("Завершить")}
            </button>
          ) : (
            <button onClick={() => reset()}>{t("reset")}</button>
          )}
        </aside>
      </div>
    </main>
  );
}
