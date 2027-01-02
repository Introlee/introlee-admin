import Link from "next/link";

import { PeerNotice } from "@/app/(admin)/(panel)/_components/Peer";
import { RunsNav } from "@/app/(admin)/(panel)/_components/RunsNav";
import { When } from "@/app/(admin)/(panel)/_components/Values";
import { count, words } from "@/app/(admin)/(panel)/_lib/format";
import { FilterBar } from "@/components/composed/FilterBar";
import { BarList } from "@/components/ui/charts/BarList";
import { ShareChart } from "@/components/ui/charts/ShareChart";
import { TimeChart } from "@/components/ui/charts/TimeChart";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { SegmentedLinks } from "@/components/ui/SegmentedLinks";
import { Select } from "@/components/ui/Select";
import { StatStrip } from "@/components/ui/Stat";
import { CellLink, Table, Td, Th, Tr } from "@/components/ui/Table";
import { hrefWith } from "@/lib/hrefs";

import {
  countCoverage,
  countText,
  dailyPoints,
  OUTCOMES,
  outcomeItems,
  selectedJobs,
  serviceOutcomes,
} from "./_data";
import { JobStatus } from "./_JobStatus";
import { jobKey, nextJobs } from "./_schedule";
import { ScheduledTable } from "./_ScheduledTable";
import type { JobsSearch, ScheduledJob, ScheduledJobs as Data } from "./_types";

const PATH = "/runs/jobs";
const STATES = [
  ["ok", "OK"],
  ["failed", "Failed"],
  ["late", "Late"],
  ["running", "Running"],
  ["off", "Off"],
  ["not_running_here", "Not running here"],
  ["no_data", "No data"],
];

export function ScheduledJobs({ data, search }: { data: Data; search: JobsSearch }) {
  const jobs = selectedJobs(data.jobs, search.service, search.status);
  const coverage = countCoverage(jobs, data.checked_at);
  const unavailable = data.peers.some(
    (peer) => (!search.service || peer.service === search.service) && peer.state !== "ok",
  );
  const unknownStatus = unavailable || jobs.some((job) => job.status === "no_data");
  const partial = !coverage.complete || unavailable;
  const active = jobs.filter((job) => job.status !== "off");
  const off = jobs.filter((job) => job.status === "off");
  const attention = jobs
    .filter((job) => job.status === "late" || job.status === "failed")
    .sort((a, b) => Number(b.late) - Number(a.late));
  const next = nextJobs(jobs);
  const period = search.days === "30" ? 30 : 7;
  const since = new Date(Date.parse(data.checked_at) - (period - 1) * 86400000)
    .toISOString()
    .slice(0, 10);
  const historyNote = partial ? (
    <>
      The full 24-hour history is not available for every job. Figures cover recorded attempts only;
      earlier attempts may be missing.
      {coverage.since ? (
        <>
          {" "}
          Available histories overlap from <When at={coverage.since} />.
        </>
      ) : null}
    </>
  ) : null;
  const outcomes = outcomeItems(jobs);
  const services = [...new Set(data.jobs.map((job) => job.service))].sort();
  return (
    <>
      <PageHeader
        title="Scheduled jobs"
        description="Is our scheduled work running when it should?"
        actions={
          <Link
            prefetch={false}
            className="text-sm font-sans-semibold text-accent hover:underline"
            href={`${PATH}?view=history`}
          >
            Job history
          </Link>
        }
      />
      <div className="space-y-6">
        <RunsNav active={PATH} />
        <PeerNotice peers={data.peers} />
        <Panel
          flush
          title="Find scheduled work"
          description="Run times are shown in your timezone. Schedules repeat in UTC."
        >
          <FilterBar
            pathname={PATH}
            search={search}
            keep={["days"]}
            labels={{ service: "Service", status: "Status" }}
          >
            <Field label="Service" className="min-w-48 flex-1">
              <Select dense name="service" defaultValue={search.service ?? ""}>
                <option value="">All services</option>
                {services.map((service) => (
                  <option key={service} value={service}>
                    {words(service.replace("inroad-", ""))}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status" className="min-w-48 flex-1">
              <Select dense name="status" defaultValue={search.status ?? ""}>
                <option value="">All statuses</option>
                {STATES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
          </FilterBar>
        </Panel>
        <StatStrip
          label="Scheduled work at a glance"
          items={[
            {
              label: "Jobs on",
              value: countText(
                jobs.filter((job) => job.registered && job.enabled).length,
                !unavailable,
              ),
              hint: unavailable
                ? "Available worker inventories; some services are missing"
                : "Enabled in the selected worker inventories",
            },
            {
              label: "Late now",
              value: countText(attention.filter((job) => job.late).length, !unknownStatus),
              hint: unknownStatus
                ? "Some scheduled job status is unavailable"
                : "Past their expected start and grace period",
            },
            {
              label: "Failed in 24 hours",
              value: countText(coverage.failed, coverage.complete && !unavailable),
              hint: partial
                ? "Partial 24-hour history; earlier failures may be missing"
                : "Failed attempts, rather than distinct jobs",
            },
            {
              label: "Next job",
              value: next[0]?.label ?? (partial ? "Unknown" : "None scheduled"),
              hint: next[0] ? <When at={next[0].next_run_at} /> : "No upcoming start reported",
            },
          ]}
        />
        {attention.length ? (
          <Panel flush title="Needs attention" description="Late and failed work comes first.">
            <ul className="divide-y divide-line border-t border-line">
              {attention.map((job) => (
                <li key={jobKey(job)} className="flex flex-wrap items-start gap-3 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <Link
                      prefetch={false}
                      href={hrefWith(PATH, search, { job: jobKey(job) })}
                      className="text-sm font-sans-semibold text-accent hover:underline"
                    >
                      {job.label}
                    </Link>
                    <p className="mt-1 text-sm text-ink-muted">{job.reason}</p>
                  </div>
                  <JobStatus status={job.status} />
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}
        {historyNote ? (
          <Notice tone="neutral" boxed>
            {historyNote}
          </Notice>
        ) : null}
        <div className="grid gap-6 xl:grid-cols-3">
          <Panel
            title="Outcomes in 24 hours"
            description="Recorded attempts for the selected jobs."
          >
            <ShareChart
              items={outcomes}
              unit="attempts"
              emptyMessage={
                partial
                  ? "No attempts recorded in the available history; the full 24 hours are not covered."
                  : "No attempts recorded in the last 24 hours."
              }
            />
          </Panel>
          <Panel
            className="xl:col-span-2"
            title="Runs by day"
            description="Recorded outcomes, grouped by UTC day."
            meta={
              <SegmentedLinks
                label="History range"
                items={[7, 30].map((days) => ({
                  href: hrefWith(PATH, search, { days: String(days) }),
                  label: `${days} days`,
                  active: period === days,
                }))}
              />
            }
          >
            <TimeChart
              kind="stacked"
              points={dailyPoints(jobs, since)}
              series={[...OUTCOMES]}
              emptyMessage={
                partial
                  ? "Daily history is unavailable for some or all jobs."
                  : "No recorded attempts in this range."
              }
            />
          </Panel>
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title="Work by service" description="Recorded attempts in the last 24 hours.">
            {outcomes.some((item) => item.value > 0) ? (
              <BarList
                label="Attempts by service"
                unit={["attempt", "attempts"]}
                items={serviceOutcomes(jobs, data.checked_at).map(
                  ({ service, coverage, parts }) => ({
                    key: service,
                    label: words(service.replace("inroad-", "")),
                    parts,
                    detail: coverage.complete
                      ? undefined
                      : `${coverage.reporting} of ${coverage.total} jobs have history; the full 24-hour total is unknown.`,
                  }),
                )}
              />
            ) : (
              <EmptyState>
                {partial
                  ? "No attempts recorded in the available history; the full 24 hours are not covered."
                  : "No attempts recorded in the last 24 hours."}
              </EmptyState>
            )}
          </Panel>
          <Panel
            flush
            title="Coming up"
            description="The next ten scheduled starts, earliest first. A reported schedule can be known before its run history."
          >
            {next.length ? (
              <ComingUp jobs={next} search={search} />
            ) : (
              <EmptyState className="px-5 pb-5">
                {partial
                  ? "Upcoming starts are unavailable."
                  : "No upcoming starts for these filters."}
              </EmptyState>
            )}
          </Panel>
        </div>
        <Panel
          flush
          title="All scheduled jobs"
          description={`${count(jobs.length)} jobs match. Open a job for recent attempts, counts and errors.`}
        >
          {active.length ? (
            <ScheduledTable jobs={active} search={search} />
          ) : (
            <EmptyState className="px-5 pb-5">No active jobs match these filters.</EmptyState>
          )}
          {off.length ? (
            <details open={search.status === "off"} className="border-t border-line">
              <summary className="cursor-pointer px-5 py-4 text-sm font-sans-semibold text-ink-muted">
                Off ({count(off.length)})
              </summary>
              <ScheduledTable jobs={off} search={search} />
            </details>
          ) : null}
        </Panel>
        <p className="text-xs text-ink-faint">
          Checked <When at={data.checked_at} />. This view shows up to 30 days of history; missing
          history is not a successful run. Existing service history keeps its own retention.
        </p>
      </div>
    </>
  );
}

function ComingUp({ jobs, search }: { jobs: ScheduledJob[]; search: JobsSearch }) {
  return (
    <Table
      caption="Coming up"
      minWidth="min-w-[32rem]"
      head={
        <>
          <Th>Job</Th>
          <Th>Service</Th>
          <Th>Next start</Th>
          <Th>Status</Th>
        </>
      }
    >
      {jobs.map((job) => (
        <Tr key={jobKey(job)}>
          <Td>
            <CellLink href={hrefWith(PATH, search, { job: jobKey(job) })}>{job.label}</CellLink>
          </Td>
          <Td muted>{words(job.service.replace("inroad-", ""))}</Td>
          <Td>
            <When at={job.next_run_at} />
          </Td>
          <Td>
            <JobStatus status={job.status} />
          </Td>
        </Tr>
      ))}
    </Table>
  );
}
