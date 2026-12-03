"use client";
import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useBrowserLanguage } from "./BrowserLanguage";
import { expText } from "@/lib/experience/copy";
import { navigationCommands, type Command } from "@/lib/experience/commands";
export function CommandMenu({
  viewer,
  manager,
  account,
}: {
  viewer: boolean;
  manager: boolean;
  account: string;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null),
    router = useRouter(),
    lang = useBrowserLanguage(),
    t = expText(lang);
  const [q, setQ] = useState(""),
    [remote, results] = useState<Command[]>([]),
    [index, select] = useState(0),
    [recent, remember] = useState<string[]>([]),
    [opened, open] = useState(false);
  const key = "bs.commands:" + account + ":" + viewer;
  function show() {
    if (ref.current?.open) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || "[]");
      remember(Array.isArray(saved) ? saved : []);
    } catch {
      remember([]);
    }
    setQ("");
    select(0);
    ref.current?.showModal();
    open(true);
    input.current?.focus();
  }
  useEffect(() => {
    const listen = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !e.altKey &&
        !document.querySelector("dialog[open]") &&
        !(e.target as HTMLElement).closest(
          "input,textarea,[contenteditable=true]",
        )
      ) {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [key]);
  useEffect(() => {
    results([]);
    if (!opened || viewer || q.trim().length < 2) return;
    const ac = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch("/api/commands?q=" + encodeURIComponent(q), {
          signal: ac.signal,
        });
        if (r.ok && !ac.signal.aborted) results(await r.json());
      } catch {}
    }, 160);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [q, viewer, opened]);
  const needle = q.trim().toLocaleLowerCase(),
    items = [
      ...navigationCommands(viewer, manager, lang)
        .filter((c) =>
          (c.label + " " + c.href + " " + c.group)
            .toLocaleLowerCase()
            .includes(needle),
        )
        .sort(
          (a, b) =>
            (recent.includes(b.href) ? 1 : 0) -
            (recent.includes(a.href) ? 1 : 0),
        ),
      ...remote,
    ].slice(0, 14);
  function go(c: Command) {
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify(
          [c.href, ...recent.filter((v) => v !== c.href)].slice(0, 6),
        ),
      );
    } catch {}
    ref.current?.close();
    router.push(c.href);
  }
  return (
    <>
      <button
        className="iconbtn"
        aria-label={t("search")}
        title={t("search") + " · Ctrl / ⌘ K"}
        onClick={show}
      >
        <Search size={17} />
      </button>
      <dialog
        className="command-box"
        ref={ref}
        aria-label={t("search")}
        onClose={() => open(false)}
      >
        <div className="command-head">
          <Search size={19} />
          <input
            autoComplete="off"
            ref={input}
            role="combobox"
            aria-expanded={opened}
            aria-controls="command-results"
            aria-activedescendant={items[index] ? "cmd-" + index : undefined}
            aria-label={t("search")}
            placeholder={t("search")}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              select(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const n = Math.max(
                  0,
                  Math.min(
                    items.length - 1,
                    index + (e.key === "ArrowDown" ? 1 : -1),
                  ),
                );
                select(n);
                document
                  .getElementById("cmd-" + n)
                  ?.scrollIntoView({ block: "nearest" });
              }
              if (e.key === "Enter" && items[index]) {
                e.preventDefault();
                go(items[index]);
              }
            }}
          />
          <button aria-label={t("close")} onClick={() => ref.current?.close()}>
            <X size={18} />
          </button>
        </div>
        <div role="listbox" id="command-results" aria-label={t("search")}>
          {items.map((c, i) => (
            <button
              tabIndex={-1}
              role="option"
              aria-selected={i === index}
              key={c.href}
              id={"cmd-" + i}
              onMouseMove={() => select(i)}
              onClick={() => go(c)}
            >
              {c.label}
              <small>{c.group}</small>
            </button>
          ))}
        </div>
        {!items.length && <p role="status">{t("empty")}</p>}
      </dialog>
    </>
  );
}
