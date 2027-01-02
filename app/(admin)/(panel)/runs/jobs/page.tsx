import { PeerNotice } from "@/app/(admin)/(panel)/_components/Peer";
import { panelError } from "@/app/(admin)/(panel)/_components/read";
import { panelGet, requireToken } from "@/app/(admin)/(panel)/_lib/api";
import { AutoRefresh } from "@/app/(admin)/agent-observability/_components/AutoRefresh";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";

import { JobDetail } from "./_JobDetail";
import { JobHistory } from "./_JobHistory";
import { jobKey } from "./_schedule";
import { ScheduledJobs } from "./_ScheduledJobs";
import type { JobsSearch } from "./_types";

const PATH = "/runs/jobs";

export default async function JobsPage({ searchParams }: { searchParams: Promise<JobsSearch> }) {
  const search = await searchParams;
  if (search.view === "history" || search.function) {
    return <JobHistory searchParams={Promise.resolve(search)} />;
  }
  const token = await requireToken();
  try {
    const data = await panelGet(token, "/admin/panel/scheduled-jobs");
    if (search.job) {
      const job = data.jobs.find((row) => jobKey(row) === search.job);
      return job ? (
        <>
          <AutoRefresh seconds={30} />
          <PeerNotice peers={data.peers} />
          <JobDetail job={job} search={search} checkedAt={data.checked_at} />
        </>
      ) : (
        <>
          <PageHeader title="Job unavailable" back={{ href: PATH, label: "Scheduled jobs" }} />
          <PeerNotice peers={data.peers} />
          <EmptyState>This job is not in the available worker inventories.</EmptyState>
        </>
      );
    }
    return (
      <>
        <AutoRefresh seconds={30} />
        <ScheduledJobs data={data} search={search} />
      </>
    );
  } catch (error) {
    return panelError(error, PATH);
  }
}
