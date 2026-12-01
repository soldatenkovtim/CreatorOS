"use client";
import { systemLabel } from "@/components/system-copy";
import { Select } from "@/components/Select";
import { useEffect, useState } from "react";
import { liveRequest, flashError } from "./client";
import type { PoolSummary } from "@/lib/live/stock";
type Stock = {
  pools: PoolSummary[];
  awards: {
    resultId: string;
    manual: boolean;
    delivered: boolean;
    opened: boolean;
    label: string;
  }[];
};
export function AwardTools({
  sessionId,
  resultId,
  status,
  manual,
}: {
  sessionId: string;
  resultId: string;
  manual: boolean;
  status: string;
}) {
  const [state, set] = useState<Stock | null>(null),
    [pool, select] = useState(""),
    [error, fail] = useState(""),
    [busy, loading] = useState(false),
    [revision, refresh] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/live/" + sessionId + "?view=stock", {
      signal: abort.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        const b = await r.json();
        if (!r.ok) throw Error(b.error);
        set(b.data);
      })
      .catch((e) => {
        if (!abort.signal.aborted) fail(flashError(e));
      });
    return () => abort.abort();
  }, [sessionId, revision, status]);
  async function assign(hand: boolean) {
    if (
      hand &&
      !window.confirm(
        "Подтвердить, что вы передали награду этому победителю вручную?",
      )
    )
      return;
    loading(true);
    fail("");
    try {
      await liveRequest("assign", {
        id: sessionId,
        resultId,
        poolId: pool,
        manual: hand,
      });
      refresh((v) => v + 1);
      window.dispatchEvent(new Event("backstage:live-refresh"));
    } catch (e) {
      fail(flashError(e));
    } finally {
      loading(false);
    }
  }
  const award = state?.awards.find((a) => a.resultId === resultId);
  return (
    <div className="live-award-tools">
      {award ? (
        <span>
          {award.manual ? systemLabel(award.label) : award.label} ·{" "}
          {award.manual
            ? "выдано вручную"
            : award.opened
              ? "код открыт"
              : award.delivered
                ? "в инвентаре зрителя"
                : "ожидает подтверждения победителя"}
        </span>
      ) : (
        <>
          {!manual && (
            <>
              <Select
                aria-label="Пул наград"
                value={pool}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">Выберите пул</option>
                {state?.pools
                  .filter((p) => p.available > 0)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.available}
                    </option>
                  ))}
              </Select>
              <button disabled={busy || !pool} onClick={() => assign(false)}>
                Назначить код
              </button>
            </>
          )}
          <button disabled={busy} onClick={() => assign(true)}>
            Отметить ручную выдачу
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
