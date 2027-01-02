import { When } from "@/app/(admin)/(panel)/_components/Values";
import { words } from "@/app/(admin)/(panel)/_lib/format";
import { CellStack, RowLink, Table, Td, Th, Tr } from "@/components/ui/Table";
import { hrefWith } from "@/lib/hrefs";

import { JobStatus } from "./_JobStatus";
import { jobKey } from "./_schedule";
import { ScheduleText } from "./_ScheduleText";
import type { JobsSearch, ScheduledJob } from "./_types";

export function ScheduledTable({ jobs, search }: { jobs: ScheduledJob[]; search: JobsSearch }) {
  return (
    <Table
      caption="Scheduled jobs"
      minWidth="min-w-[76rem]"
      head={
        <>
          <Th>Job</Th>
          <Th>Service</Th>
          <Th>Schedule</Th>
          <Th>Last run</Th>
          <Th>Last success</Th>
          <Th>Next run</Th>
          <Th>Status</Th>
        </>
      }
    >
      {jobs.map((job) => (
        <Tr key={jobKey(job)} interactive>
          <Td>
            <CellStack
              title={
                <RowLink href={hrefWith("/runs/jobs", search, { job: jobKey(job) })}>
                  {job.label}
                </RowLink>
              }
              detail={job.description}
            />
          </Td>
          <Td muted>{words(job.service.replace("inroad-", ""))}</Td>
          <Td className="max-w-64">
            <ScheduleText schedule={job.schedule} nextRunAt={job.next_run_at} />
          </Td>
          <Td>
            <When at={job.last_run?.started_at} />
          </Td>
          <Td>
            <When at={job.last_success_at} />
          </Td>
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
