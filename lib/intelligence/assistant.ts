import type { audienceOverview } from "./audience";

type AudienceReport = Awaited<ReturnType<typeof audienceOverview>>;

export function formatExperiment(report: AudienceReport) {
  const formats = Object.keys(report.formats);
  if (report.activities < 3 || report.participants < 10 || formats.length !== 1)
    return null;
  return {
    version: "format-experiment/v1",
    source: report.source,
    generated: report.updated,
    window: report.window,
    participants: report.participants,
    activities: report.activities,
    observations: report.observations,
    observedFormat: formats[0],
    action: "/creator/live",
  };
}
