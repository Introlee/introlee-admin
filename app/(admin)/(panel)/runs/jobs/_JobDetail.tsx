import { Facts, When } from "@/app/(admin)/(panel)/_components/Values";
import { count, millis, words } from "@/app/(admin)/(panel)/_lib/format";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatStrip } from "@/components/ui/Stat";
import { hrefWith } from "@/lib/hrefs";

import { countCoverage, countText } from "./_data";
import { JobRuns } from "./_JobRuns";
import { JobStatus } from "./_JobStatus";
import { ScheduleText } from "./_ScheduleText";
import type { JobsSearch, ScheduledJob } from "./_types";

export function JobDetail({
  job,
  search,
  checkedAt,
}: {
  job: ScheduledJob;
  search: JobsSearch;
  checkedAt?: string;
}) {
  const counts = job.history_available === false ? null : (job.counts_24h ?? null);
  const coverage = countCoverage([job], checkedAt);
  const recent = job.recent_runs ?? [];
  const finished = recent.filter((run) => run.duration_ms != null);
  const average = finished.length
    ? finished.reduce((total, run) => total + (run.duration_ms ?? 0), 0) / finished.length
    : null;
  return (
    <>
      <PageHeader
        title={job.label}
        description={job.description}
        back={{ href: hrefWith("/runs/jobs", search, { job: undefined }), label: "Scheduled jobs" }}
        actions={<JobStatus status={job.status} />}
      />
      <div className="space-y-6">
        <StatStrip
          label="Job at a glance"
          items={[
            {
              label: "Attempts in 24 hours",
              value: counts
                ? countText(
                    Object.values(counts).reduce((sum, value) => sum + (value ?? 0), 0),
                    coverage.complete,
                  )
                : "Unknown",
              hint: coverage.since ? (
                <>
                  Recorded since <When at={coverage.since} />
                </>
              ) : (
                "Recording start is unknown"
              ),
            },
            {
              label: "Failed in 24 hours",
              value: counts ? countText(counts.failed, coverage.complete) : "Unknown",
              hint: coverage.complete
                ? "The full 24-hour window is covered"
                : "Earlier failures may be missing",
            },
            {
              label: "Average duration",
              value: millis(average),
              hint: finished.length
                ? `${finished.length} recent finished attempts`
                : "No finished attempts recorded",
            },
            {
              label: "Next run",
              value: <When at={job.next_run_at} />,
              hint: "Shown in your timezone",
            },
          ]}
        />
        <Panel title="Schedule and state" description={job.reason}>
          <Facts
            rows={[
              ["Service", words(job.service.replace("inroad-", ""))],
              ["Queue", job.queue],
              [
                "Schedule",
                <ScheduleText key="schedule" schedule={job.schedule} nextRunAt={job.next_run_at} />,
              ],
              [
                "Function",
                <code key="function" className="break-all font-mono text-xs">
                  {job.function}
                </code>,
              ],
              ["Last run", <When key="last" at={job.last_run?.started_at} />],
              ["Last success", <When key="success" at={job.last_success_at} />],
              ["Runs at worker startup", job.run_at_startup ? "Yes" : "No"],
              ["Timeout", `${count(job.timeout_seconds)} seconds`],
            ]}
          />
        </Panel>
        <Panel
          flush
          title="Recent attempts"
          description="Times are shown in your timezone. Counts contain numeric job results only."
        >
          {recent.length ? (
            <JobRuns
              rows={recent.map((run) => ({
                id: run.id,
                service: job.service,
                function: job.function,
                status: run.status,
                job_try: run.job_try ?? 1,
                started_at: run.started_at,
                duration_ms: run.duration_ms ?? null,
                summary: run.counts ?? {},
                error: run.error_code ?? null,
              }))}
            />
          ) : (
            <EmptyState className="px-5 pb-5">
              {counts === null
                ? "Job history is unavailable."
                : "No attempts have been recorded yet."}
            </EmptyState>
          )}
        </Panel>
      </div>
    </>
  );
}
