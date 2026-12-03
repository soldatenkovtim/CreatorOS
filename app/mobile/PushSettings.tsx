"use client";
import { useEffect, useState } from "react";
import { expText } from "@/lib/experience/copy";
import { useBrowserLanguage } from "@/components/BrowserLanguage";
async function api(data: object) {
  const r = await fetch("/api/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!r.ok) throw Error();
  return r.json();
}
export function PushSettings({ publicKey }: { publicKey: string | null }) {
  const t = expText(useBrowserLanguage()),
    [ready, setReady] = useState(false),
    [active, setActive] = useState(false),
    [reward, setReward] = useState(true),
    [queue, setQueue] = useState(true),
    [busy, setBusy] = useState(false),
    [failed, fail] = useState(false);
  useEffect(() => {
    if (
      !publicKey ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    )
      return;
    let live = true;
    navigator.serviceWorker.ready
      .then(async (r) => {
        const s = await r.pushManager.getSubscription();
        const data = s && (await api({ action: "read", endpoint: s.endpoint }));
        if (live) {
          setActive(!!data);
          if (data) {
            setReward(data.reward);
            setQueue(data.queue);
          }
          setReady(true);
        }
      })
      .catch(() => fail(true));
    return () => {
      live = false;
    };
  }, [publicKey]);
  async function save(remove = false) {
    setBusy(true);
    fail(false);
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (remove && sub) {
        await api({ action: "remove", endpoint: sub.endpoint });
        await sub.unsubscribe();
        setActive(false);
      } else {
        if (!sub) {
          if ((await Notification.requestPermission()) !== "granted")
            throw Error();
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: publicKey!,
          });
        }
        await api({
          action: "save",
          subscription: sub.toJSON(),
          reward,
          queue,
        });
        setActive(true);
      }
    } catch {
      fail(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h2>{t("device")}</h2>
      <p>{t("pushBody")}</p>
      {ready ? (
        <>
          <label>
            <input
              type="checkbox"
              checked={reward}
              onChange={(e) => setReward(e.target.checked)}
            />{" "}
            {t("reward")}
          </label>
          <label>
            <input
              type="checkbox"
              checked={queue}
              onChange={(e) => setQueue(e.target.checked)}
            />{" "}
            {t("queue")}
          </label>
          <button
            className="id-submit"
            disabled={busy || (!reward && !queue)}
            onClick={() => save()}
          >
            {t(active ? "retry" : "enable")}
          </button>
          {active && (
            <button disabled={busy} onClick={() => save(true)}>
              {t("disable")}
            </button>
          )}
        </>
      ) : (
        <p>{t("off")}</p>
      )}
      {failed && <p role="alert">{t("fail")}</p>}
    </section>
  );
}
