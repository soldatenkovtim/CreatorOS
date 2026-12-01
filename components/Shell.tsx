"use client";
import { Launcher } from "./live/Launcher";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  ChevronDown,
  ChevronRight,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import { creatorNav, viewerNav } from "@/lib/navigation";
import { Mark, type MarkName } from "./Mark";
import type { AppState } from "@/lib/contract";

type Props = {
  data: Pick<AppState, "user" | "workspace"> & { hasNewAwards: boolean };
  viewer: boolean;
  section: string;
  demo: boolean;
  children: React.ReactNode;
};

export default function Shell({
  data,
  viewer,
  section,
  demo,
  children,
}: Props) {
  const [compact, setCompact] = useState(false),
    [drawer, setDrawer] = useState(false),
    [panel, setPanel] = useState("");
  const menuButton = useRef<HTMLButtonElement>(null),
    closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    try {
      setCompact(localStorage.getItem("backstage:compact") === "yes");
    } catch {}
    function dismiss(e: PointerEvent) {
      if (!(e.target as HTMLElement).closest("[data-pop]")) setPanel("");
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);
  useEffect(() => {
    if (drawer) closeButton.current?.focus();
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPanel("");
        if (drawer) {
          setDrawer(false);
          menuButton.current?.focus();
        }
      }
      if (drawer && e.key === "Tab") {
        const controls = Array.from(
          document.querySelectorAll<HTMLElement>(".rail a,.rail button"),
        ).filter((el) => el.offsetParent !== null);
        const first = controls[0],
          last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        }
        if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [drawer]);
  function changeCompact() {
    setCompact(!compact);
    try {
      localStorage.setItem("backstage:compact", compact ? "no" : "yes");
    } catch {}
  }
  const map: Record<string, string> = viewer ? viewerNav : creatorNav;
  const name = data.user?.name || (demo ? "Демо-профиль" : "Гость"),
    space = data.workspace;
  const profile = data.user ? "/viewer/profile" : "/auth/login";
  function group(keys: MarkName[]) {
    return keys.map((key) => (
      <Link
        className={"rail-link " + (key === section ? "current" : "")}
        key={key}
        href={"/" + (viewer ? "viewer" : "creator") + "/" + key}
        aria-current={key === section ? "page" : undefined}
        aria-label={map[key]}
        title={map[key]}
      >
        <Mark name={key} size={19} />
        <span>{map[key]}</span>
      </Link>
    ));
  }
  return (
    <div
      className={
        "shell " +
        (compact ? "compact " : "") +
        (viewer ? "viewer-shell" : "creator-shell")
      }
    >
      {drawer && (
        <button
          className="scrim"
          onClick={() => {
            setDrawer(false);
            menuButton.current?.focus();
          }}
          aria-label="Закрыть навигацию"
        />
      )}
      <aside
        className={"rail " + (drawer ? "open" : "")}
        aria-label="Навигация пространства"
      >
        <div className="rail-brand">
          <Link href="/" className="brand" aria-label="Backstage">
            <img src="/brand.svg" alt="" width="34" height="32" />
            <b>Backstage</b>
          </Link>
          <button
            ref={closeButton}
            className="iconbtn mobile-only"
            aria-label="Закрыть"
            onClick={() => {
              setDrawer(false);
              menuButton.current?.focus();
            }}
          >
            <X size={17} />
          </button>
        </div>
        <div className="studio">
          <span className="studio-monogram">
            {(space?.name || "Backstage")
              .split(/\s+/)
              .slice(0, 2)
              .map((n) => n[0])
              .join("")
              .toUpperCase()}
          </span>
          <div>
            <strong>{space?.name || "Backstage"}</strong>
            <small>
              {demo
                ? "Демо-пространство"
                : viewer
                  ? "Пространство зрителя"
                  : "Студия автора"}
            </small>
          </div>
        </div>
        <nav aria-label="Разделы">
          <div className="rail-group">
            {group(
              viewer
                ? ["home", "discover", "following", "inventory", "activity"]
                : ["overview", "live", "activities", "rewards", "audience", "protect"],
            )}
          </div>
          <div className="rail-group">
            {group(
              viewer ? ["profile"] : ["community", "integrations", "settings"],
            )}
          </div>
        </nav>
        <div className="rail-bottom">
          {space && (
            <Link
              className="rail-external"
              title="Публичная страница"
              href={"/c/" + space.slug}
            >
              <ArrowUpRight size={17} />
              <span>Публичная страница</span>
            </Link>
          )}
          <button
            className="rail-fold"
            aria-label={compact ? "Развернуть меню" : "Свернуть меню"}
            aria-pressed={compact}
            title={compact ? "Развернуть меню" : "Свернуть меню"}
            onClick={changeCompact}
          >
            {compact ? (
              <PanelLeftOpen size={16} />
            ) : (
              <PanelLeftClose size={16} />
            )}
            <span>Свернуть меню</span>
          </button>
          <Link className="rail-account" title={name} href={profile}>
            <span className="avatar">
              {(data.user?.name || "OS").slice(0, 2).toUpperCase()}
            </span>
            <div>
              <strong>{name}</strong>
              <small>{data.user ? "Мой профиль" : "Войти в аккаунт"}</small>
            </div>
            <ChevronRight size={14} />
          </Link>
        </div>
      </aside>
      <div className="main-col">
        <header className="top">
          <button
            ref={menuButton}
            className="mobile-only iconbtn"
            aria-label="Открыть навигацию"
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
          >
            <Menu size={19} />
          </button>
          <div className="breadcrumb">
            <span>{viewer ? "Viewer Hub" : "Creator Workspace"}</span>
            <b>/</b>
            {map[section]}
          </div>
          <div className="tools">
            {!viewer &&
              space &&
              (demo ||
                data.user?.role === "creator" ||
                data.user?.role === "manager") && <Launcher demo={demo} />}
            <nav className="mode-tabs" aria-label="Режим пространства">
              <Link
                href="/creator/overview"
                aria-current={!viewer ? "page" : undefined}
              >
                <Mark size={14} name="overview" />
                Автор
              </Link>
              <Link
                href="/viewer/home"
                aria-current={viewer ? "page" : undefined}
              >
                <Mark size={14} name="discover" />
                Зритель
              </Link>
            </nav>
            <div className="tool-wrap" data-pop>
              <button
                className="iconbtn"
                aria-expanded={panel === "bell"}
                aria-label="Уведомления"
                onClick={() => setPanel(panel === "bell" ? "" : "bell")}
              >
                <Bell size={17} />
                {data.hasNewAwards && <i />}
              </button>
              {panel === "bell" && (
                <div className="popup">
                  <strong>Уведомления</strong>
                  {data.hasNewAwards ? (
                    <Link href="/viewer/inventory">Открыть новые награды</Link>
                  ) : (
                    <p>Новых уведомлений нет.</p>
                  )}
                </div>
              )}
            </div>
            <div className="tool-wrap" data-pop>
              <button
                className="profilebtn"
                aria-expanded={panel === "account"}
                aria-label="Меню профиля"
                onClick={() => setPanel(panel === "account" ? "" : "account")}
              >
                <span className="avatar mini">
                  {(data.user?.name || "OS").slice(0, 2).toUpperCase()}
                </span>
                <ChevronDown className="bs-chevron" aria-hidden="true" />
              </button>
              {panel === "account" && (
                <div className="popup">
                  <Link href={profile}>{data.user ? "Профиль" : "Войти"}</Link>
                  {data.user && <Link href="/account/center">Центр аккаунта</Link>}
                  {!data.user && (
                    <Link href="/auth/register">Создать аккаунт</Link>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="content" id="main">
          {children}
        </main>
      </div>
    </div>
  );
}
