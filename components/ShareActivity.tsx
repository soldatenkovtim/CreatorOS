"use client";
import { useState } from "react";
import { Share2 } from "lucide-react";
import { expText } from "@/lib/experience/copy";
import { useBrowserLanguage } from "./BrowserLanguage";

export function ShareActivity({ path, title, className }: {
  path: string;
  title: string;
  className: string;
}) {
  const t = expText(useBrowserLanguage());
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState("");
  async function share() {
    const url = new URL(path, location.origin).href;
    setCopied(false);
    setManual("");
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setManual(url);
    }
  }
  return <div>
    <button className={className} type="button" onClick={share}>
      <Share2 size={15} aria-hidden="true" /> {t("share")}
    </button>
    <span role="status">{copied && t("copied")}</span>
    {manual && <input aria-label={t("share")} readOnly value={manual} onFocus={e => e.currentTarget.select()} />}
  </div>;
}
