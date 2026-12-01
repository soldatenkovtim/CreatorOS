"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import type { Announcement } from "@/lib/activities/announcements";
import { Mark } from "@/components/Mark";
import "./announcement.css";
export function PublicAnnouncement({
  slug,
  initial,
}: {
  slug: string;
  initial: Announcement | null;
}) {
  const [item, setItem] = useState(initial);
  useEffect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const r = await fetch(
          "/api/community/" + encodeURIComponent(slug) + "/announcement",
          { cache: "no-store", signal: abort.signal },
        );
        if (r.ok) setItem((await r.json()).data);
      } catch {
      } finally {
        if (!abort.signal.aborted) timer = setTimeout(refresh, 5000);
      }
    }
    void refresh();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [slug]);
  return item ? (
    <aside id="on-air" className="activity-bulletin" aria-live="polite">
      <strong>Объявление автора</strong>
      <p>{item.text}</p>
    </aside>
  ) : null;
}
export function Announce({
  current,
  demo,
  refresh,
}: {
  current?: Announcement | null;
  demo: boolean;
  refresh: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    attempt = useRef({ key: "", body: "" });
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [error, fail] = useState("");
  async function commit(remove: boolean) {
    if (busy) return;
    setBusy(true);
    fail("");
    try {
      const body = remove ? { id: current?.id } : { text: message.trim() };
      const serial = JSON.stringify(body);
      if (attempt.current.body !== serial)
        attempt.current = { key: crypto.randomUUID(), body: serial };
      const r = await fetch("/api/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: remove ? "unannounce" : "announce",
          payload: { ...body, requestId: attempt.current.key },
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      refresh();
      dialog.current?.close();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Не удалось сохранить");
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    void commit(false);
  }
  return (
    <>
      <button
        type="button"
        className="lc-card-action"
        onClick={() => {
          setMessage(current?.text || "");
          fail("");
          attempt.current = { key: "", body: "" };
          dialog.current?.showModal();
        }}
      >
        <Mark name="activity" />
        <span>Объявление</span>
      </button>
      <dialog
        ref={dialog}
        className="announcement-dialog"
        aria-label="Объявление сообщества"
      >
        <form onSubmit={submit}>
          <header>
            <h2>Объявление сообщества</h2>
            <button
              type="button"
              aria-label="Закрыть"
              onClick={() => dialog.current?.close()}
            >
              ×
            </button>
          </header>
          <label>
            Сообщение
            <textarea
              required
              maxLength={280}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <p>
            Появится на публичной странице сообщества и останется там до снятия
            или замены.
          </p>
          {current && (
            <Link href={"/c/" + current.slug + "#on-air"}>
              Посмотреть в сообществе
            </Link>
          )}
          {error && <p role="alert">{error}</p>}
          <footer>
            {demo ? (
              <Link href="/auth/register?next=/creator/live">
                Создать аккаунт автора
              </Link>
            ) : (
              <>
                <button disabled={busy || !message.trim()}>Опубликовать</button>
                {current && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void commit(true)}
                  >
                    Снять
                  </button>
                )}
              </>
            )}
          </footer>
        </form>
      </dialog>
    </>
  );
}
