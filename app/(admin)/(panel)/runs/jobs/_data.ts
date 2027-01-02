import type { ScheduledJob } from "./_types";

export const OUTCOMES = [
  { key: "succeeded", label: "Succeeded", color: "good" },
  { key: "failed", label: "Failed", color: "rose" },
  { key: "interrupted", label: "Interrupted", color: "caution" },
  { key: "skipped", label: "Skipped", color: "series2" },
  { key: "running", label: "Running", color: "violet" },
] as const;

export function countCoverage(jobs: ScheduledJob[], checkedAt = new Date().toISOString()) {
  const reporting = jobs.filter((job) => job.counts_24h != null && job.history_available !== false);
  const windowStart = Date.parse(checkedAt) - 86400000;
  const starts = reporting.map((job) => Date.parse(job.history_started_at ?? ""));
  const since =
    starts.length > 0 && starts.every(Number.isFinite)
      ? new Date(Math.max(...starts)).toISOString()
      : null;
  return {
    reporting: reporting.length,
    total: jobs.length,
    failed: reporting.reduce((total, job) => total + (job.counts_24h?.failed ?? 0), 0),
    complete:
      reporting.length === jobs.length &&
      starts.every((start) => Number.isFinite(start) && start <= windowStart),
    since,
  };
}

export function selectedJobs(jobs: ScheduledJob[], service?: string, status?: string) {
  return jobs.filter(
    (job) => (!service || job.service === service) && (!status || job.status === status),
  );
}

/** Background failure groups come from the API's job_runs table. */
export function scheduledFailureJob(jobs: ScheduledJob[], functionName: string) {
  return jobs.find(
    (job) =>
      job.service === "inroad-api" &&
      (job.key === functionName || job.function === functionName.replace(/^cron:/, "")),
  );
}

export function countText(value: number, complete: boolean): string {
  if (!complete && value === 0) return "Unknown";
  return `${complete ? "" : "≥ "}${value.toLocaleString("en-US")}`;
}

export function outcomeItems(jobs: ScheduledJob[]) {
  return OUTCOMES.map((outcome) => ({
    ...outcome,
    value: jobs.reduce(
      (total, job) =>
        total + (job.history_available === false ? 0 : (job.counts_24h?.[outcome.key] ?? 0)),
      0,
    ),
  }));
}

export function serviceOutcomes(jobs: ScheduledJob[], checkedAt?: string) {
  return [...new Set(jobs.map((job) => job.service))]
    .sort()
    .map((service) => {
      const rows = jobs.filter((job) => job.service === service);
      return { service, coverage: countCoverage(rows, checkedAt), parts: outcomeItems(rows) };
    })
    .filter(
      (item) =>
        item.coverage.reporting > 0 &&
        (item.coverage.complete || item.parts.some((part) => part.value > 0)),
    );
}

/** Only observed buckets are combined; missing history is never filled with zero. */
export function dailyPoints(jobs: ScheduledJob[], since: string) {
  const points = new Map<
    string,
    { bucket: string; label: string } & Record<string, string | number>
  >();
  for (const job of jobs) {
    if (job.history_available === false) continue;
    for (const day of job.daily_outcomes ?? []) {
      if (day.day < since) continue;
      const point = points.get(day.day) ?? {
        bucket: day.day,
        label: new Date(`${day.day}T00:00:00Z`).toLocaleDateString("en-US", {
          timeZone: "UTC",
          month: "short",
          day: "numeric",
        }),
      };
      for (const { key } of OUTCOMES) point[key] = Number(point[key] ?? 0) + (day[key] ?? 0);
      points.set(day.day, point);
    }
  }
  return [...points.values()].sort((a, b) => a.bucket.localeCompare(b.bucket));
}
