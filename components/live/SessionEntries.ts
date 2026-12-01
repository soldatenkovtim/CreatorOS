"use client";
import { useEffect, useMemo, useState } from "react";
import type { LiveEntry, LiveState } from "@/lib/live/types";

type Page = { entries: LiveEntry[]; total: number };
const size = 30;
/** Small sessions already include all entries. Large lists are filtered and paged on the server. */
export function useSessionEntries(
  s: LiveState,
  query: string,
  status: string,
  page: number,
) {
  const remote = s.counts.total > s.entries.length,
    offset = (page - 1) * size;
  const url =
    "/api/live/" +
    encodeURIComponent(s.id) +
    "?" +
    new URLSearchParams({
      view: "entries",
      q: query.trim(),
      status,
      offset: String(offset),
    }).toString();
  const [loaded, setLoaded] = useState<{ url: string; data: Page } | null>(
      null,
    ),
    [error, setError] = useState("");
  const local = useMemo(() => {
    if (remote) return { entries: [], total: 0 };
    const matches = s.entries
      .filter(
        (e) =>
          (status === "all" || e.status === status) &&
          e.name.toLowerCase().includes(query.trim().toLowerCase()),
      )
      .sort(
        (a, b) =>
          b.created.localeCompare(a.created) || a.id.localeCompare(b.id),
      );
    return {
      entries: matches.slice(offset, offset + size),
      total: matches.length,
    };
  }, [remote, s.entries, status, query, offset]);
  useEffect(() => {
    setError("");
    if (!remote) return;
    const ctrl = new AbortController();
    async function fetchPage() {
      try {
        const response = await fetch(url, {
          cache: "no-store",
          signal: ctrl.signal,
        });
        const body = await response.json();
        if (!response.ok)
          throw Error(body.error || "Не удалось загрузить список");
        if (!ctrl.signal.aborted) setLoaded({ url, data: body.data });
      } catch (e) {
        if (!ctrl.signal.aborted)
          setError(
            e instanceof Error ? e.message : "Не удалось загрузить список",
          );
      }
    }
    const timeout = setTimeout(fetchPage, 120);
    return () => {
      clearTimeout(timeout);
      ctrl.abort();
    };
  }, [remote, url, s.counts.total, s.counts.admitted, s.counts.review]);
  const pending = remote && loaded?.url !== url,
    data = remote
      ? loaded?.url === url
        ? loaded.data
        : { entries: [], total: 0 }
      : local;
  return {
    ...data,
    error: remote ? error : "",
    pending: pending && !error,
    more: offset + size < data.total,
  };
}
