"use client";
import { useEffect, useState } from "react";
import type { PublicFrame } from "@/lib/overlays/types";
import Frame from "@/lib/overlays/Frame";
import type { Language } from "@/lib/i18n/locale";
export default function Player({
  initial,
  language,
}: {
  initial: PublicFrame;
  language: Language;
}) {
  const [frame, setFrame] = useState<PublicFrame | null>(initial),
    [offset, setOffset] = useState(0);
  useEffect(() => {
    let stopped = false,
      timer: ReturnType<typeof setTimeout>,
      failures = 0;
    const controller = new AbortController();
    const update = async () => {
      try {
        const response = await fetch(
          location.pathname.replace(/\/$/, "") + "/snapshot",
          {
            cache: "no-store",
            credentials: "omit",
            referrerPolicy: "no-referrer",
            signal: controller.signal,
          },
        );
        if (response.status === 404) {
          if (!stopped) setFrame(null);
          return;
        }
        if (!response.ok) throw Error();
        const data: PublicFrame = await response.json();
        if (stopped) return;
        setFrame(data);
        setOffset(data.now - Date.now());
        failures = 0;
      } catch {
        if (stopped) return;
        failures++;
        if (failures >= 3) setFrame(null);
      }
      if (!stopped)
        timer = setTimeout(update, Math.min(15000, 3000 * (1 + failures)));
    };
    void update();
    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, []);
  return (
    <main className="os-live">
      <div className="os-viewport">
        {frame && (
          <Frame
            config={frame.config}
            shot={frame.shot}
            language={language}
            offset={offset}
          />
        )}
      </div>
    </main>
  );
}
