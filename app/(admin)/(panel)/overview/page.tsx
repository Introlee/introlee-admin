import Link from "next/link";

import { DaysTabs } from "@/app/(admin)/(panel)/_components/DaysTabs";
import { panelError } from "@/app/(admin)/(panel)/_components/read";
import { When } from "@/app/(admin)/(panel)/_components/Values";
import { currentAdmin, panelGet, requireToken } from "@/app/(admin)/(panel)/_lib/api";
import { count, usd, words } from "@/app/(admin)/(panel)/_lib/format";
import { days } from "@/app/(admin)/(panel)/_lib/reasons";
import type { Sourcing } from "@/app/(admin)/(panel)/sources/_types";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatTiles } from "@/components/ui/Stat";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CellLink, Table, Td, Th, Tr } from "@/components/ui/Table";
import { TimeChart } from "@/components/ui/charts/TimeChart";
import { can } from "@/lib/permissions";

const PATH = "/overview";

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const search = await searchParams;
  const token = await requireToken();
  const range = days(search.days);
  try {
    const admin = await currentAdmin(token);
    const [data, health, sources, usage, failures] = await Promise.all([
      panelGet(token, "/admin/panel/overview", { query: { days: range } }),
      can(admin.permissions, "health.read")
        ? panelGet(token, "/admin/panel/health").catch(() => null)
        : null,
      can(admin.permissions, "sourcing.read")
        ? panelGet(token, "/admin/panel/sources").catch(() => null)
        : null,
      can(admin.permissions, "ai_usage.read")
        ? panelGet(token, "/admin/panel/ai-usage", { query: { days: range } }).catch(() => null)
        : null,
      can(admin.permissions, "runs.read")
        ? panelGet(token, "/admin/panel/failures", { query: { days: range } }).catch(() => null)
        : null,
    ]);
    const value = (key: string) => data.totals.find((item) => item.key === key)?.value;
    const completed = value("runs_completed") ?? 0;
    const failed = value("runs_failed") ?? 0;
    const completion = data.metrics.find((item) => item.key === "run_completion");
    const sourcing = sources?.sourcing as Sourcing | null | undefined;
    const credits = new Map<string, number>();
    for (const row of sourcing?.quotas ?? []) {
      if (
        row.source.startsWith("olostep") &&
        row.period === "day" &&
        row.period_start &&
        row.period_start >= data.window.start.slice(0, 10) &&
        row.period_start <= data.window.end.slice(0, 10)
      ) {
        credits.set(row.period_start, (credits.get(row.period_start) ?? 0) + row.used);
      }
    }
    const creditPoints = [...credits]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, used]) => ({ bucket: day, label: day.slice(5), used }));
    const modelPoints = (usage?.agent_usage ?? []).map((row) => ({
      bucket: `${row.provider}:${row.model}`,
      label: row.model,
      input: row.input_tokens,
      output: row.output_tokens,
    }));
    const tokens = (usage?.agent_usage ?? []).reduce(
      (total, row) => total + row.input_tokens + row.output_tokens,
      0,
    );
    const allUp = health?.services.every((service) => service.state === "ok");
    return (
      <>
        <PageHeader
          title="Overview"
          description="Is Introlee healthy right now, and what needs a person?"
          actions={<DaysTabs pathname={PATH} search={search} value={range} />}
        />
        <div className="space-y-5">
          <section
            aria-label="Right now"
            className="grid overflow-hidden rounded-card bg-surface shadow-card sm:grid-cols-2 xl:grid-cols-5"
          >
            <div className="border-b border-line px-4 py-3 xl:border-b-0">
              <p className="text-xs text-ink-faint">Right now</p>
              <p className="mt-1 text-sm font-sans-medium">
                {health
                  ? allUp
                    ? "All 4 services up"
                    : "Services need attention"
                  : "Health unavailable"}
              </p>
              {health ? (
                <p className="mt-1 text-xs text-ink-faint">
                  Checked <When at={health.checked_at} />
                </p>
              ) : null}
            </div>
            {(health?.services ?? []).map((service) => (
              <Link
                key={service.service}
                href="/health"
                className="border-b border-line px-4 py-3 hover:bg-surface-raised xl:border-b-0 xl:border-l"
              >
                <p className="text-xs text-ink-faint">
                  {words(service.service.replace("inroad-", ""))}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <StatusBadge
                    status={service.state}
                    label={service.state === "ok" ? "Up" : undefined}
                  />
                  {service.latency_ms !== null ? (
                    <span className="font-mono text-xs text-ink-faint">
                      {service.latency_ms} ms
                    </span>
                  ) : null}
                </div>
              </Link>
            ))}
          </section>
          <StatTiles
            label={`Last ${range} days`}
            items={[
              {
                label: "New people",
                value: count(value("signups")),
                href: "/users",
                hint: `${count(value("active_goals"))} active goals now`,
                trend: data.timeseries.map((day) => day.signups),
              },
              {
                label: "Runs",
                value: count(completed + failed),
                href: `/runs?days=${range}`,
                trend: data.timeseries.map((day) => day.runs_completed + day.runs_failed),
                hint: `${completion?.value == null ? "—" : `${completion.value.toFixed(1)}%`} finished · ${count(failed)} failed`,
              },
              {
                label: "Messages sent",
                value: count(data.timeseries.reduce((total, day) => total + day.sent, 0)),
                href: "/outreach",
                trend: data.timeseries.map((day) => day.sent),
                hint: `In the last ${range} days`,
              },
              {
                label: "AI spend",
                value: usage?.peer.state === "ok" ? usd(usage.total_cost_usd) : "Unavailable",
                href: "/ai-usage",
                hint:
                  usage?.peer.state === "ok"
                    ? `${count(usage.unpriced_calls)} calls without a recorded price`
                    : "Usage could not be loaded",
              },
            ]}
          />
          <div className="grid gap-5 xl:grid-cols-2">
            <Panel
              title="Olostep quota usage"
              description="Daily Olostep quota units recorded in this range."
              meta={
                <Link href="/live-search" className="text-sm text-accent hover:underline">
                  Live search
                </Link>
              }
            >
              <TimeChart
                compact
                kind="paired"
                points={creditPoints}
                series={[{ key: "used", label: "Recorded quota units", color: "blue" }]}
                emptyMessage={
                  sourcing
                    ? "No daily Olostep quota usage recorded in this range."
                    : "Quota usage is unavailable."
                }
              />
              <p className="mt-3 text-xs text-ink-faint">
                The current feed does not separate people from Introlee jobs or report the remaining
                balance.
              </p>
            </Panel>
            <Panel
              title="Model tokens"
              description={`${usage?.peer.state === "ok" ? count(tokens) : "Unavailable"} tokens · recorded agent calls by model`}
              meta={
                <Link href="/ai-usage" className="text-sm text-accent hover:underline">
                  AI usage
                </Link>
              }
            >
              <TimeChart
                compact
                kind="paired"
                points={modelPoints}
                categoryLabel="Model"
                series={[
                  { key: "input", label: "Input", color: "blueSoft" },
                  { key: "output", label: "Output", color: "blue" },
                ]}
                emptyMessage={
                  usage?.peer.state === "ok"
                    ? "No recorded model tokens in this range."
                    : "Model usage is unavailable."
                }
              />
              <p className="mt-3 text-xs text-ink-faint">
                Resume parsing and Career Arc document usage are not included in the agent feed.
              </p>
            </Panel>
          </div>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Panel
              flush
              title="Needs attention"
              meta={
                <Link
                  href={`/runs/failures?days=${range}`}
                  className="text-sm text-accent hover:underline"
                >
                  See all
                </Link>
              }
            >
              {!failures ? (
                <EmptyState className="px-5 pb-5">Failures could not be loaded.</EmptyState>
              ) : failures.groups.length === 0 ? (
                <EmptyState className="px-5 pb-5">No failed runs in this range.</EmptyState>
              ) : (
                <Table
                  caption="Needs attention"
                  minWidth="min-w-[36rem]"
                  head={
                    <>
                      <Th>What happened</Th>
                      <Th align="right">Runs</Th>
                      <Th align="right">People</Th>
                      <Th>Last seen</Th>
                      <Th>Open</Th>
                    </>
                  }
                >
                  {failures.groups.slice(0, 5).map((group) => (
                    <Tr key={`${group.kind}:${group.error_code}`}>
                      <Td>
                        <p className="font-sans-medium">{words(group.kind)}</p>
                        <p className="mt-1 text-xs text-ink-muted">
                          {group.error_code ?? "No error code recorded"}
                        </p>
                      </Td>
                      <Td numeric>{count(group.count)}</Td>
                      <Td numeric>{count(group.users)}</Td>
                      <Td>
                        <When at={group.last_seen} />
                      </Td>
                      <Td>
                        <CellLink
                          href={`/runs?status=failed&days=${range}&kind=${encodeURIComponent(group.kind)}`}
                        >
                          View runs
                        </CellLink>
                      </Td>
                    </Tr>
                  ))}
                </Table>
              )}
            </Panel>
            <Panel
              title="Data freshness"
              description="Newest recorded data, checked when this page opens."
              meta={
                <Link href="/sources" className="text-sm text-accent hover:underline">
                  Sources
                </Link>
              }
            >
              {sourcing?.intakes?.length ? (
                <dl className="divide-y divide-line">
                  {sourcing.intakes
                    .filter((item) => !item.table.startsWith("web_"))
                    .slice(0, 5)
                    .map((item) => (
                      <div
                        key={item.table}
                        className="flex items-start justify-between gap-4 py-3 text-sm first:pt-0"
                      >
                        <dt>{item.label}</dt>
                        <dd className="shrink-0 text-xs text-ink-muted">
                          <When at={item.last_at} />
                        </dd>
                      </div>
                    ))}
                </dl>
              ) : (
                <EmptyState>
                  {sourcing
                    ? "No freshness readings available."
                    : "Freshness readings could not be loaded."}
                </EmptyState>
              )}
            </Panel>
          </div>
          <p className="text-xs text-ink-faint">
            Ranges use UTC. Times are local, with UTC in the tooltip.{" "}
            <Link href={`/journeys?days=${range}`} className="text-accent hover:underline">
              View journey funnels and health metrics
            </Link>
          </p>
        </div>
      </>
    );
  } catch (error) {
    return panelError(error, PATH);
  }
}
