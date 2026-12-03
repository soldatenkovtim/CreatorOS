"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Select } from "@/components/Select";
import { Copy, ExternalLink, Play } from "lucide-react";
import type { Language } from "@/lib/i18n/locale";
import { words, type Word } from "@/lib/overlays/copy";
import {
  defaults,
  kinds,
  themes,
  type Source,
  type Config,
  type Binding,
  type Shot,
} from "@/lib/overlays/types";
import Frame from "@/lib/overlays/Frame";
import { saveSource, removeSource } from "./actions";
type Props = {
  language: Language;
  limits: { source_limit: number; themes: Config["theme"][] };
  activities: Binding[];
  sources: Source[];
};
type Option = { value: string; label: string; disabled?: boolean };
const formats = ["1920x1080", "1280x720", "1080x1920", "800x600"];
function sample(
  kind: Binding["kind"],
  stage: string,
  stamp: number,
  language: Language,
): Shot | null {
  if (stage === "waiting") return null;
  const t = words(language),
    names = ["nova.wav", "Arcadia FM", "midnight_radio_listener_2049"];
  const ended = stage === "result";
  return {
    kind,
    title: kind === "poll" ? t("voteTitle") : t(kind),
    community: "Backstage FM",
    status: ended ? "completed" : "open",
    ends: ended ? null : new Date(stamp + 90000).toISOString(),
    count: 24,
    options:
      kind === "poll"
        ? ["Garage", "Jazz", "Ambient"].map((label, i) => ({
            label,
            votes: [12, 8, 4][i],
          }))
        : [],
    names: kind === "queue" ? names : [],
    wheel: names.map((name, i) => ({
      id: String(i),
      name,
      status: "admitted",
      reason: "",
      created: "",
    })),
    avatar: null,
    results:
      ended && ["roulette", "giveaway"].includes(kind)
        ? [
            {
              id: "test",
              entryId: "1",
              name: names[1],
              slot: 1,
              created: new Date(stamp).toISOString(),
              revealAt: new Date(stamp + 1800).toISOString(),
              expires: null,
              status: "confirmed",
            },
          ]
        : [],
  };
}
export default function Editor({
  sources: initial,
  activities,
  limits,
  language,
}: Props) {
  const t = words(language),
    [sources, setSources] = useState(initial),
    [selected, select] = useState<Source | undefined>(initial[0]),
    [title, name] = useState(initial[0]?.title || "OBS"),
    [config, set] = useState<Config>(initial[0]?.config || defaults);
  const [stage, setStage] = useState("active"),
    [stamp, time] = useState(0),
    [dark, background] = useState(false),
    [zoom, setZoom] = useState(1),
    [busy, working] = useState(false),
    [note, feedback] = useState<Word | null>(null);
  const [origin, host] = useState(""),
    clipboard = useRef<HTMLInputElement>(null);
  useEffect(() => {
    host(location.origin);
    time(Date.now());
  }, []);
  const dirty =
    title !== (selected?.title || "OBS") ||
    JSON.stringify(config) !== JSON.stringify(selected?.config || defaults);
  const kind = config.activity
    ? activities.find((a) => a.id === config.activity)?.kind
    : config.kind === "auto"
      ? "poll"
      : config.kind;
  const shot = useMemo(
    () => sample(kind || "poll", stage, stamp, language),
    [kind, stage, stamp, language],
  );
  const url = selected && origin ? origin + "/source/" + selected.token : "";
  const themeNames = {
    signature: "Backstage Signature",
    broadcast: "Broadcast",
    arcade: "Arcade",
    editorial: "Editorial",
    minimal: "Minimal",
  };
  function load(s: Source | undefined) {
    select(s);
    set(s?.config || defaults);
    name(s?.title || "OBS");
    feedback(null);
  }
  function switchSource(id: string) {
    if (dirty && !window.confirm(t("choose"))) return;
    load(sources.find((s) => s.id === id));
  }
  function write<K extends keyof Config>(key: K, value: Config[K]) {
    set((old) => ({ ...old, [key]: value }));
    feedback(null);
  }
  async function update() {
    working(true);
    feedback(null);
    try {
      const result = await saveSource({
        id: selected?.id,
        revision: selected?.revision ?? 0,
        title,
        config,
      });
      if (!result.ok) {
        feedback(result.error);
        return;
      }
      const source = result.source!;
      setSources((old) => [source, ...old.filter((s) => s.id !== source.id)]);
      load(source);
      feedback("live");
    } catch {
      feedback("unavailable");
    } finally {
      working(false);
    }
  }
  async function remove() {
    if (!selected || !window.confirm(t("confirm"))) return;
    working(true);
    try {
      const result = await removeSource(selected.id, selected.revision);
      if (!result.ok) {
        feedback(result.error);
        return;
      }
      const rest = sources.filter((s) => s.id !== selected.id);
      setSources(rest);
      load(rest[0]);
    } catch {
      feedback("unavailable");
    } finally {
      working(false);
    }
  }
  function field(
    label: Word,
    value: string,
    opts: Option[],
    onChange: (v: string) => void,
  ) {
    return (
      <label className="os-field">
        {t(label)}
        <Select
          aria-label={t(label)}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {opts.map((o) => (
            <option disabled={o.disabled} key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </label>
    );
  }
  function options(keys: readonly Word[]) {
    return keys.map((k) => ({ value: k, label: t(k) }));
  }
  function range(
    key: "scale" | "padding" | "opacity",
    min: number,
    max: number,
    suffix: string,
  ) {
    return (
      <label className="os-range">
        <span>
          {t(key)}{" "}
          <output>
            {config[key]}
            {suffix}
          </output>
        </span>
        <input
          type="range"
          min={min}
          max={max}
          value={config[key]}
          onChange={(e) => write(key, e.target.valueAsNumber)}
        />
      </label>
    );
  }
  function test(next: string) {
    setStage(next);
    time(Date.now());
  }
  return (
    <main className="os-editor">
      <header className="os-mast">
        <div>
          <a href="/creator/live">← Live Console</a>
          <h1>Overlay Studio</h1>
        </div>
        <button
          className="os-publish"
          disabled={
            busy ||
            !title.trim() ||
            (!selected && sources.length >= limits.source_limit) ||
            (!dirty && Boolean(selected))
          }
          onClick={update}
        >
          {t("publish")}
        </button>
      </header>
      <div className="os-workbench">
        <fieldset disabled={busy} className="os-inspector">
          <legend>{t("sources")}</legend>
          {sources.length > 0 &&
            field(
              "sources",
              selected?.id || "",
              [
                ...sources.map((s) => ({ value: s.id, label: s.title })),
                ...(sources.length < limits.source_limit
                  ? [{ value: "", label: t("add") }]
                  : []),
              ],
              switchSource,
            )}
          <p className="os-quota">
            {t("usage")} · {sources.length}/{limits.source_limit}
          </p>
          <label className="os-field">
            {t("title")}
            <input
              maxLength={100}
              value={title}
              onChange={(e) => name(e.target.value)}
            />
          </label>
          <h2>{t("bind")}</h2>
          {field("kind", config.kind, options(kinds), (v) => {
            set((old) => ({ ...old, kind: v as Config["kind"], activity: "" }));
            feedback(null);
          })}
          {field(
            "activity",
            config.activity,
            [
              { value: "", label: t("auto") },
              ...activities
                .filter((a) => config.kind === "auto" || a.kind === config.kind)
                .map((a) => ({ value: a.id, label: a.title })),
            ],
            (v) => write("activity", v),
          )}
          <h2>{t("style")}</h2>
          {field(
            "theme",
            config.theme,
            themes.map((k) => ({
              value: k,
              label: themeNames[k],
              disabled: !limits.themes.includes(k),
            })),
            (v) => write("theme", v as Config["theme"]),
          )}
          {field(
            "format",
            config.format,
            formats.map((f) => ({ value: f, label: f.replace("x", " × ") })),
            (v) => write("format", v as Config["format"]),
          )}
          <details>
            <summary>{t("advanced")}</summary>
            {field(
              "position",
              config.position,
              options(["top", "center", "bottom"]),
              (v) => write("position", v as Config["position"]),
            )}
            <label className="os-color">
              {t("accent")}
              <input
                type="color"
                value={config.accent}
                onChange={(e) => write("accent", e.target.value)}
              />
            </label>
            {field(
              "font",
              config.font,
              ["sans", "serif", "mono"].map((f) => ({
                value: f,
                label: { sans: "Sans Serif", serif: "Serif", mono: "Mono" }[f]!,
              })),
              (v) => write("font", v as Config["font"]),
            )}
            {range("scale", 65, 130, "%")}
            {range("opacity", 0, 100, "%")}
            {range("padding", 0, 64, " px")}
            {field(
              "motion",
              config.motion,
              ["0", "200", "500"].map((n) => ({ value: n, label: n + " ms" })),
              (v) => write("motion", v as Config["motion"]),
            )}
            {kind === "roulette" &&
              field(
                "roulette",
                config.wheel,
                options(["wheel", "strip"]),
                (v) => write("wheel", v as Config["wheel"]),
              )}
            <label>
              <input
                type="checkbox"
                checked={config.timer}
                onChange={(e) => write("timer", e.target.checked)}
              />{" "}
              {t("timer")}
            </label>
            {config.timer &&
              field(
                "clock",
                config.clock,
                [
                  { value: "mmss", label: "mm:ss" },
                  { value: "seconds", label: "s" },
                ],
                (v) => write("clock", v as Config["clock"]),
              )}
            <label>
              <input
                type="checkbox"
                checked={config.brand}
                onChange={(e) => write("brand", e.target.checked)}
              />{" "}
              {t("brand")}
            </label>
          </details>
        </fieldset>
        <section className="os-monitor">
          <header>
            <h2>{t("preview")}</h2>
            <span>{t("sample")}</span>
          </header>
          <div className="os-canvas-wrap" data-dark={dark}>
            <div
              className="os-canvas"
              style={{
                aspectRatio: config.format.replace("x", "/"),
                width: zoom * (config.format === "1080x1920" ? 39 : 100) + "%",
              }}
            >
              <div className="os-viewport">
                <Frame
                  key={stamp}
                  config={config}
                  shot={shot}
                  language={language}
                  placeholder
                />
              </div>
            </div>
          </div>
          <div className="os-transport">
            <div>
              {(["waiting", "active", "result"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => test(s)}
                  aria-pressed={s === stage}
                >
                  {t(s)}
                </button>
              ))}
            </div>
            <button
              title={t("play")}
              aria-label={t("play")}
              onClick={() => test("result")}
            >
              <Play size={16} />
            </button>
          </div>
          <div className="os-display">
            <label>
              <input
                type="checkbox"
                checked={dark}
                onChange={(e) => background(e.target.checked)}
              />{" "}
              {t("background")}
            </label>
            <label>
              {t("zoom")}{" "}
              <input
                type="range"
                min=".5"
                max="1"
                step=".1"
                value={zoom}
                onChange={(e) => setZoom(e.target.valueAsNumber)}
              />
            </label>
          </div>
          {selected && (
            <section className="os-address">
              <h2>OBS Browser Source</h2>
              <p>
                {t("instructions")}{" "}
                <b>{selected.config.format.replace("x", " × ")} px</b>
              </p>
              <div>
                <input
                  aria-label="Browser Source URL"
                  readOnly
                  ref={clipboard}
                  value={url}
                  onFocus={(e) => e.target.select()}
                />
                <button
                  aria-label={t("copy")}
                  title={t("copy")}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(url);
                      feedback("copied");
                    } catch {
                      clipboard.current?.focus();
                      clipboard.current?.select();
                    }
                  }}
                >
                  <Copy size={17} />
                </button>
                <a
                  aria-label={t("preview")}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={17} />
                </a>
              </div>
              <button className="os-revoke" disabled={busy} onClick={remove}>
                {t("revoke")}
              </button>
            </section>
          )}
          <p role="status">{note && t(note)}</p>
        </section>
      </div>
    </main>
  );
}
