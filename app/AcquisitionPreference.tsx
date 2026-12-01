"use client";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  publicTouch,
  readTouches,
  type Touch,
} from "@/lib/business/attribution";
function cookie(name: string) {
  const value = document.cookie
    .split("; ")
    .find((s) => s.startsWith(name + "="))
    ?.slice(name.length + 1);
  try {
    return value ? decodeURIComponent(value) : undefined;
  } catch {
    return undefined;
  }
}
export function AcquisitionPreference({
  title,
  yes,
  no,
  days,
}: {
  title: string;
  yes: string;
  no: string;
  days: number;
}) {
  const path = usePathname(),
    query = useSearchParams();
  const [pending, setPending] = useState<Touch | null>(null);
  function store(next: Touch) {
    const first = readTouches(cookie("bs_acq"), days)?.first ?? next;
    document.cookie =
      "bs_acq=" +
      encodeURIComponent(JSON.stringify({ first, last: next })) +
      "; Path=/; SameSite=Lax; Max-Age=" +
      days * 86400 +
      (location.protocol === "https:" ? "; Secure" : "");
  }
  useEffect(() => {
    const next = publicTouch(new URL(location.href));
    if (!next) {
      setPending(null);
      return;
    }
    const preference = cookie("bs_acq_choice");
    if (preference === "yes") store(next);
    setPending(preference ? null : next);
    // The capture is keyed by navigation and the configured attribution window.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, query, days]);
  if (!pending) return null;
  function choose(allow: boolean) {
    document.cookie =
      "bs_acq_choice=" +
      (allow ? "yes" : "no") +
      "; Path=/; SameSite=Lax; Max-Age=" +
      days * 86400 +
      (location.protocol === "https:" ? "; Secure" : "");
    if (allow && pending) store(pending);
    setPending(null);
  }
  return (
    <aside className="business-choice">
      <span>{title}</span>
      <button onClick={() => choose(true)}>{yes}</button>
      <button onClick={() => choose(false)}>{no}</button>
    </aside>
  );
}
