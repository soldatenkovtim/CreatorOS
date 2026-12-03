"use client";
import { useState, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Workspace } from "@/lib/contract";
import {
  defaultLayout,
  sections,
  type PageContent,
  type Section,
  type StudioState,
} from "@/lib/studio/types";
import { Channel, sectionNames } from "./Channel";
import { Photo } from "./Photo";
import { Monitor, Smartphone, ArrowUp, ArrowDown } from "lucide-react";

type Panel = "layout" | "profile" | Section;
export default function Studio({
  workspace: w,
  state,
  activities,
}: {
  workspace: Workspace;
  state: StudioState;
  activities: ReactNode[];
}) {
  const inspector = useRef<HTMLFieldSetElement>(null);
  const router = useRouter();
  const [page, setPage] = useState<PageContent>(
    state.draft ?? {
      ...w,
      ...(w.layout ?? defaultLayout),
      name: w.name,
      url:
        w.url ||
        (state.twitchLogin ? "https://www.twitch.tv/" + state.twitchLogin : ""),
      avatar: w.avatar,
      cover: w.cover,
    },
  );
  const [revision, setRevision] = useState(state.revision),
    [panel, setPanel] = useState<Panel>("layout"),
    [mobile, setMobile] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [failed, setFailed] = useState(false),
    [dirty, setDirty] = useState(
      !!(!state.draft && !w.url && state.twitchLogin),
    ),
    [hasDraft, setHasDraft] = useState(!!state.draft);
  function change(patch: Partial<PageContent>) {
    setPage((current) => ({ ...current, ...patch }));
    setDirty(true);
    setNotice("");
  }
  function move(key: Section, offset: number) {
    const list = [...page.sections],
      i = list.indexOf(key);
    list.splice(i, 1);
    list.splice(i + offset, 0, key);
    change({ sections: list });
  }
  async function save(publish: boolean) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    setNotice("");
    try {
      const response = await fetch("/api/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: publish ? "studioPublish" : "studioDraft",
          payload: { revision, page },
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok)
        throw Error(result.error || "Не удалось сохранить страницу");
      setRevision(Number(result.id));
      setDirty(false);
      setHasDraft(!publish);
      setNotice(publish ? "Страница опубликована" : "Черновик сохранён");
      router.refresh();
    } catch (e) {
      setFailed(true);
      setNotice(
        e instanceof Error ? e.message : "Не удалось сохранить страницу",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="cs">
      <header className="cs-mast">
        <div>
          <a href={"/c/" + w.slug} target="_blank" rel="noopener noreferrer">
            /c/{w.slug} ↗
          </a>
          <h1>Creator Studio</h1>
        </div>
        <div className="cs-commands">
          <button
            type="button"
            disabled={busy || !dirty}
            onClick={() => save(false)}
          >
            Сохранить черновик
          </button>
          <button
            type="button"
            className="cs-primary"
            disabled={busy || (!dirty && !hasDraft)}
            onClick={() => save(true)}
          >
            Опубликовать
          </button>
        </div>
      </header>
      <p className="cs-status" role={failed ? "alert" : "status"}>
        {notice ||
          (dirty
            ? "Есть несохранённые изменения"
            : hasDraft
              ? "Черновик сохранён"
              : "Опубликованная версия")}
      </p>
      <div className="cs-grid">
        <fieldset
          ref={inspector}
          tabIndex={-1}
          disabled={busy}
          className="cs-inspector"
        >
          {panel === "layout" ? (
            <>
              <h2>Оформление</h2>
              <fieldset className="theme-picker">
                <legend>Тема</legend>
                {(
                  [
                    ["backstage", "Backstage"],
                    ["paper", "Бумага"],
                    ["night", "Полночь"],
                  ] as const
                ).map(([theme, label]) => (
                  <label key={theme}>
                    <input
                      type="radio"
                      name="theme"
                      checked={page.theme === theme}
                      onChange={() => change({ theme })}
                    />
                    <span className={"swatch swatch-" + theme} />
                    {label}
                  </label>
                ))}
              </fieldset>
              <label className="cs-indexing">
                <input
                  type="checkbox"
                  checked={page.indexable === true}
                  onChange={(event) =>
                    change({ indexable: event.target.checked })
                  }
                />{" "}
                Разрешить поисковикам индексировать опубликованную страницу
              </label>
              <h2>Секции страницы</h2>
              <button className="cs-item" onClick={() => setPanel("profile")}>
                Профиль автора <span>↗</span>
              </button>
              {page.sections.map((key, i) => (
                <div className="cs-row" key={key}>
                  <button onClick={() => setPanel(key)}>
                    {sectionNames[key]}
                  </button>
                  <button
                    disabled={i === 0}
                    aria-label={"Выше" + " · " + sectionNames[key]}
                    onClick={() => move(key, -1)}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    disabled={i === page.sections.length - 1}
                    aria-label={"Ниже" + " · " + sectionNames[key]}
                    onClick={() => move(key, 1)}
                  >
                    <ArrowDown size={15} />
                  </button>
                </div>
              ))}
              {sections
                .filter((key) => !page.sections.includes(key))
                .map((key) => (
                  <button
                    key={key}
                    onClick={() => {
                      change({ sections: [...page.sections, key] });
                      setPanel(key);
                    }}
                  >
                    ＋ {sectionNames[key]}
                  </button>
                ))}
            </>
          ) : (
            <>
              <button className="cs-back" onClick={() => setPanel("layout")}>
                ← Оформление
              </button>
              <h2>
                {panel === "profile" ? "Профиль автора" : sectionNames[panel]}
              </h2>
              {panel === "profile" ? (
                <>
                  <label>
                    Название
                    <input
                      value={page.name}
                      maxLength={80}
                      onChange={(e) => change({ name: e.target.value })}
                    />
                  </label>
                  {state.twitchName && (
                    <button onClick={() => change({ name: state.twitchName })}>
                      Использовать имя Twitch
                    </button>
                  )}
                  <Photo kind="cover" onApply={(cover) => change({ cover })} />
                  <Photo
                    kind="avatar"
                    onApply={(avatar) => change({ avatar })}
                  />
                </>
              ) : panel === "about" ? (
                <label>
                  Описание
                  <textarea
                    rows={5}
                    maxLength={2000}
                    value={page.description}
                    onChange={(e) => change({ description: e.target.value })}
                  />
                </label>
              ) : panel === "channel" ? (
                <label>
                  Ссылка на платформу
                  <input
                    type="url"
                    value={page.url}
                    onChange={(e) => change({ url: e.target.value })}
                  />
                </label>
              ) : (
                <a href="/creator/rewards">Управлять розыгрышами ↗</a>
              )}
              {panel !== "profile" && panel !== "activities" && (
                <button
                  onClick={() => {
                    change({
                      sections: page.sections.filter((k) => k !== panel),
                    });
                    setPanel("layout");
                  }}
                >
                  Убрать секцию
                </button>
              )}
            </>
          )}
        </fieldset>
        <div className="cs-stage">
          <div className="cs-previewbar">
            <strong>Предпросмотр</strong>
            <div>
              <button
                aria-pressed={!mobile}
                aria-label="Desktop"
                onClick={() => setMobile(false)}
              >
                <Monitor size={18} />
              </button>
              <button
                aria-pressed={mobile}
                aria-label="Mobile"
                onClick={() => setMobile(true)}
              >
                <Smartphone size={17} />
              </button>
            </div>
          </div>
          <div className={"cs-canvas" + (mobile ? " is-mobile" : "")}>
            <Channel
              page={page}
              slug={w.slug}
              edit={(key) => {
                setPanel(key);
                inspector.current?.focus();
                inspector.current?.scrollIntoView({ block: "nearest" });
              }}
              actions={<span className="bs-btn bs-btn-alt">Подписаться</span>}
              activities={
                activities.length ? (
                  <div className="vh-public cs-sample" inert>
                    {activities}
                  </div>
                ) : (
                  <p>Пока нет опубликованных розыгрышей</p>
                )
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}
