import { DaysTabs } from "@/app/(admin)/(panel)/_components/DaysTabs";
import { PeerNotice } from "@/app/(admin)/(panel)/_components/Peer";
import { panelError } from "@/app/(admin)/(panel)/_components/read";
import { RunsNav } from "@/app/(admin)/(panel)/_components/RunsNav";
import { When } from "@/app/(admin)/(panel)/_components/Values";
import { panelGet, requireToken } from "@/app/(admin)/(panel)/_lib/api";
import { count, short, words } from "@/app/(admin)/(panel)/_lib/format";
import { days } from "@/app/(admin)/(panel)/_lib/reasons";
import { EmptyReadState } from "@/components/composed/ReadState";
import { AdminApiError } from "@/lib/api/admin";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { CellLink, Table, Td, Th, Tr } from "@/components/ui/Table";
import { hrefWith } from "@/lib/hrefs";

import { scheduledFailureJob } from "../jobs/_data";
import { jobKey } from "../jobs/_schedule";
import { ScheduleText } from "../jobs/_ScheduleText";

const PATH = "/runs/failures";

export default async function FailuresPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const search = await searchParams;
  const token = await requireToken();
  const range = days(search.days);
  try {
    const [data, scheduled] = await Promise.all([
      panelGet(token, "/admin/panel/failures", { query: { days: range } }),
      panelGet(token, "/admin/panel/scheduled-jobs").catch((error: unknown) => {
        if (error instanceof AdminApiError && [401, 403].includes(error.status)) throw error;
        // A schedule-history outage must not hide successfully read run failures.
        return null;
      }),
    ]);
    const late = scheduled?.jobs.filter((job) => job.late) ?? [];
    return (
      <>
        <PageHeader
          title="Failures"
          description="Failed work grouped by kind and error."
          actions={<DaysTabs pathname={PATH} search={search} value={range} />}
        />
        <div className="space-y-6">
          <RunsNav active={PATH} />
          <Panel
            flush
            title="Late scheduled jobs"
            description="Jobs that missed their expected start and grace period."
          >
            {scheduled ? (
              <div className="px-5 pb-3">
                <PeerNotice peers={scheduled.peers} />
              </div>
            ) : null}
            {late.length ? (
              <Table
                caption="Late scheduled jobs"
                head={
                  <>
                    <Th>Job</Th>
                    <Th>Service</Th>
                    <Th>Schedule</Th>
                    <Th>Expected start</Th>
                    <Th>Reason</Th>
                  </>
                }
              >
                {late.map((job) => (
                  <Tr key={jobKey(job)}>
                    <Td>
                      <CellLink href={hrefWith("/runs/jobs", {}, { job: jobKey(job) })}>
                        {job.label}
                      </CellLink>
                    </Td>
                    <Td muted>{words(job.service.replace("inroad-", ""))}</Td>
                    <Td>
                      <ScheduleText schedule={job.schedule} nextRunAt={job.next_run_at} />
                    </Td>
                    <Td>
                      <When at={job.expected_run_at} />
                    </Td>
                    <Td muted>{job.reason}</Td>
                  </Tr>
                ))}
              </Table>
            ) : (
              <EmptyReadState
                resource="late scheduled jobs"
                title={
                  scheduled &&
                  !scheduled.jobs.some((job) => job.status === "no_data") &&
                  scheduled.peers.every((peer) => peer.state === "ok")
                    ? "No scheduled jobs are late"
                    : "Scheduled job status is incomplete"
                }
                description={
                  scheduled
                    ? scheduled.peers.some((peer) => peer.state !== "ok") ||
                      scheduled.jobs.some((job) => job.status === "no_data")
                      ? "No late jobs were reported by available services. Some job status is unavailable."
                      : "No scheduled job is currently late."
                    : "Scheduled job status is unavailable. Run failures below are still available."
                }
              />
            )}
          </Panel>
          <Panel flush title="Run failures">
            {data.groups.length === 0 ? (
              <EmptyReadState resource="failures" description="No run failed in this time range." />
            ) : (
              <Table
                caption="Run failures"
                minWidth="min-w-[60rem]"
                head={
                  <>
                    <Th>Kind</Th>
                    <Th>Error</Th>
                    <Th align="right">Runs</Th>
                    <Th align="right">Users</Th>
                    <Th>First seen</Th>
                    <Th>Last seen</Th>
                    <Th>Examples</Th>
                  </>
                }
              >
                {data.groups.map((group) => (
                  <Tr key={`${group.kind}-${group.error_code}`}>
                    <Td>
                      <CellLink
                        href={hrefWith(
                          "/runs",
                          {},
                          {
                            kind: group.kind,
                            status: "failed",
                            error_code: group.error_code ?? undefined,
                            days: range,
                          },
                        )}
                      >
                        {words(group.kind)}
                      </CellLink>
                    </Td>
                    <Td muted>{group.error_code ?? "No code"}</Td>
                    <Td numeric>{count(group.count)}</Td>
                    <Td numeric>{count(group.users)}</Td>
                    <Td>
                      <When at={group.first_seen} />
                    </Td>
                    <Td>
                      <When at={group.last_seen} />
                    </Td>
                    <Td>
                      <span className="flex flex-wrap gap-2">
                        {group.sample_run_ids.map((id) => (
                          <CellLink key={id} href={`/runs/${id}`}>
                            {short(id)}
                          </CellLink>
                        ))}
                      </span>
                    </Td>
                  </Tr>
                ))}
              </Table>
            )}
          </Panel>
          <Panel flush title="Background job failures">
            {data.job_failures.length === 0 ? (
              <EmptyReadState
                resource="job failures"
                description="No background job failed in this time range."
              />
            ) : (
              <Table
                caption="Job failures"
                head={
                  <>
                    <Th>Job</Th>
                    <Th align="right">Failures</Th>
                    <Th>Last seen</Th>
                    <Th>Last error</Th>
                  </>
                }
              >
                {data.job_failures.map((job) => {
                  const scheduledJob = scheduledFailureJob(scheduled?.jobs ?? [], job.function);
                  return (
                    <Tr key={job.function}>
                      <Td>
                        <CellLink
                          href={hrefWith(
                            "/runs/jobs",
                            {},
                            scheduledJob
                              ? { job: jobKey(scheduledJob) }
                              : { function: job.function, status: "failed", days: range },
                          )}
                        >
                          {words(job.function)}
                        </CellLink>
                      </Td>
                      <Td numeric>{count(job.count)}</Td>
                      <Td>
                        <When at={job.last_seen} />
                      </Td>
                      <Td muted>{job.last_error ?? "-"}</Td>
                    </Tr>
                  );
                })}
              </Table>
            )}
          </Panel>
        </div>
      </>
    );
  } catch (error) {
    return panelError(error, PATH);
  }
}
