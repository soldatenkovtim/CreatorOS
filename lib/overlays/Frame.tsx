"use client";
import { useEffect, useState, type CSSProperties } from "react";
import { Roulette } from "@/components/live/Roulette";
import type { Language } from "../i18n/locale";
import type { Config, Shot } from "./types";
import { words } from "./copy";
import "./frame.css";

export default function Frame({
  shot,
  config,
  language,
  offset = 0,
  placeholder = false,
}: {
  shot: Shot | null;
  config: Config;
  language: Language;
  offset?: number;
  placeholder?: boolean;
}) {
  const t = words(language),
    [now, tick] = useState(0);
  useEffect(() => {
    tick(Date.now() + offset);
    if (!shot?.ends && !shot?.results.length) return;
    const until = Math.max(
      shot.ends ? Date.parse(shot.ends) : 0,
      ...shot.results.map((r) => Date.parse(r.revealAt)),
    );
    if (until <= Date.now() + offset) return;
    const clock = setInterval(() => {
      const n = Date.now() + offset;
      tick(n);
      if (n >= until) clearInterval(clock);
    }, 250);
    return () => clearInterval(clock);
  }, [shot, offset]);
  const vars = {
    "--os-accent": config.accent,
    "--os-size": config.scale / 100,
    "--os-opacity": config.opacity + "%",
    "--os-pad": config.padding / 19.2 + "cqw",
    "--os-motion": config.motion + "ms",
  } as CSSProperties;
  if (!shot && !placeholder) return null;
  const latest = shot?.results.at(-1),
    revealed =
      shot?.results.filter((r) => now && Date.parse(r.revealAt) <= now) || [],
    remaining = Math.max(
      0,
      Math.ceil(((shot?.ends ? Date.parse(shot.ends) : 0) - now) / 1000),
    );
  const voteTotal = Math.max(
    1,
    shot?.options.reduce((total, row) => total + (row.votes ?? 0), 0) ?? 0,
  );
  const number = new Intl.NumberFormat(language);
  const percent = new Intl.NumberFormat(language, {
    style: "percent",
    maximumFractionDigits: 0,
  });
  const phase =
    shot &&
    (
      {
        open: "active",
        completed: "result",
        paused: "paused",
        scheduled: "scheduled",
        closed: "closed",
        resolving: "resolving",
      } as const
    )[
      shot.status as
        "open" | "completed" | "paused" | "scheduled" | "closed" | "resolving"
    ];
  return (
    <div className="os-scene" data-position={config.position} style={vars}>
      {shot ? (
        <article
          className="os-graphic"
          data-theme={config.theme}
          data-font={config.font}
        >
          <header>
            {config.brand && shot.avatar && <img src={shot.avatar} alt="" />}
            <span>{shot.community}</span>
            <b>{t(shot.kind)}</b>
          </header>
          <h2>{shot.title}</h2>
          {shot.options.length > 0 && (
            <div className="os-bars">
              {shot.options.map((o, i) => (
                <div key={i}>
                  <span>{o.label}</span>
                  {o.votes !== null && (
                    <>
                      <strong>
                        {number.format(o.votes)} ·{" "}
                        {percent.format(o.votes / voteTotal)}
                      </strong>
                      <i style={{ width: (100 * o.votes) / voteTotal + "%" }} />
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
          {shot.kind === "roulette" &&
            (config.wheel === "wheel" ? (
              <Roulette
                entries={shot.wheel}
                result={latest}
                offset={offset}
                compact
              />
            ) : (
              <div
                className="os-strip"
                data-running={Boolean(
                  latest && now < Date.parse(latest.revealAt),
                )}
              >
                {shot.wheel.map((e) => (
                  <span
                    key={e.id}
                    data-winner={revealed.some((r) => r.entryId === e.id)}
                  >
                    {e.name}
                  </span>
                ))}
              </div>
            ))}
          {shot.names.length > 0 && (
            <ul className="os-names">
              {shot.names.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}
          {revealed.length > 0 && (
            <div className="os-winners">
              <small>{t("winner")}</small>
              {revealed.map((r) => (
                <strong key={r.id}>{r.name}</strong>
              ))}
            </div>
          )}
          <footer>
            <span>
              {phase && t(phase) + " · "}
              {t("people")} · {number.format(shot.count)}
            </span>
            {config.timer && shot.status === "open" && shot.ends && now > 0 && (
              <time>
                {config.clock === "mmss"
                  ? Math.floor(remaining / 60) +
                    ":" +
                    String(remaining % 60).padStart(2, "0")
                  : remaining + " s"}
              </time>
            )}
          </footer>
        </article>
      ) : (
        <span className="os-idle">{t("empty")}</span>
      )}
    </div>
  );
}
