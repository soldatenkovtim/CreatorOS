function median(sorted: number[]) {
  const middle = Math.floor(sorted.length / 2);
  return (sorted[middle] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2;
}

// Compare completed UTC days with participation. Quiet days have unknown
// stream coverage and cannot establish the expected size of an active day.
export function dailyInflux(observed: number, previousActiveDays: number[]) {
  const sample = previousActiveDays.length;
  if (!observed || sample < 7)
    return {
      status: "insufficient_data" as const,
      observed,
      sample,
      baseline: null,
    };
  const baseline = median([...previousActiveDays].sort((a, b) => a - b));
  const mad = median(
    previousActiveDays.map((n) => Math.abs(n - baseline)).sort((a, b) => a - b),
  );
  const threshold = baseline + Math.max(baseline, 3 * 1.4826 * mad);
  return {
    status: observed > threshold ? ("elevated" as const) : ("typical" as const),
    observed,
    sample,
    baseline,
  };
}
