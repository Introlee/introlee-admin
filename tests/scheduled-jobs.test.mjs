import assert from "node:assert/strict";
import { test } from "node:test";

import {
  jobKey,
  localOccurrence,
  nextJobs,
  scheduleWords,
} from "../app/(admin)/(panel)/runs/jobs/_schedule.ts";
import {
  countCoverage,
  countText,
  dailyPoints,
  outcomeItems,
  selectedJobs,
  scheduledFailureJob,
  serviceOutcomes,
} from "../app/(admin)/(panel)/runs/jobs/_data.ts";

const schedule = (overrides = {}) => ({
  month: null,
  day: null,
  weekday: null,
  hour: null,
  minute: null,
  second: 0,
  ...overrides,
});

test("schedules describe the actual UTC fields without using the viewer's timezone", () => {
  assert.equal(scheduleWords(schedule()), "Every minute UTC");
  assert.equal(scheduleWords(schedule({ minute: 5 })), "Every hour at minute 05 UTC");
  assert.equal(scheduleWords(schedule({ hour: 4, minute: 0 })), "Daily at 4:00 AM UTC");
  assert.equal(
    scheduleWords(schedule({ weekday: 0, hour: 4, minute: 0 })),
    "Every Monday at 4:00 AM UTC",
  );
  assert.equal(
    scheduleWords(schedule({ weekday: "mon", hour: 4, minute: 0 })),
    "Every Monday at 4:00 AM UTC",
  );
  assert.equal(
    scheduleWords(schedule({ day: 1, hour: 4, minute: 0 })),
    "Monthly on day 1 at 4:00 AM UTC",
  );
  assert.equal(
    scheduleWords(schedule({ month: 1, day: 1, hour: 4, minute: 0 })),
    "In January, on day 1 at 4:00 AM UTC",
  );
});

test("multiple days and times retain all schedule constraints", () => {
  assert.equal(
    scheduleWords(schedule({ weekday: [0, 4], hour: [4, 16], minute: 30 })),
    "Every Monday and Friday at 4:30 AM and 4:30 PM UTC",
  );
  assert.equal(scheduleWords(schedule({ minute: [0, 15, 30, 45] })), "Every 15 minutes UTC");
  assert.equal(
    scheduleWords(schedule({ minute: [15, 30, 45] })),
    "Every hour at minutes 15, 30 and 45 UTC",
  );
  assert.equal(scheduleWords(schedule({ second: 30 })), "Every minute at second 30 UTC");
  assert.equal(scheduleWords(schedule({ second: null })), "Every second UTC");
});

test("local next occurrences cross days and follow daylight saving without changing UTC rules", () => {
  assert.equal(
    localOccurrence("2027-01-04T23:00:00Z", "Asia/Karachi"),
    "Tue, Jan 5, 4:00 AM GMT+5",
  );
  assert.equal(
    localOccurrence("2027-01-04T04:00:00Z", "America/New_York"),
    "Sun, Jan 3, 11:00 PM EST",
  );
  assert.equal(
    localOccurrence("2027-07-05T04:00:00Z", "America/New_York"),
    "Mon, Jul 5, 12:00 AM EDT",
  );
  assert.equal(scheduleWords(schedule({ hour: 0, minute: 0 })), "Daily at 12:00 AM UTC");
  assert.equal(scheduleWords(schedule({ hour: 12, minute: 0 })), "Daily at 12:00 PM UTC");
});

test("the same function in different services opens a different job", () => {
  assert.notEqual(
    jobKey({ service: "inroad-api", function: "recover" }),
    jobKey({ service: "inroad-agents", function: "recover" }),
  );
});

test("coming up excludes disabled, missing and invalid schedules and returns the next ten", () => {
  const jobs = Array.from({ length: 12 }, (_, index) => ({
    enabled: true,
    status: "ok",
    next_run_at: `2027-01-02T${String(index + 1).padStart(2, "0")}:00:00Z`,
  })).reverse();
  const ignored = [
    { enabled: false, status: "off", next_run_at: "2027-01-02T00:01:00Z" },
    { enabled: true, status: "no_data", next_run_at: null },
    { enabled: true, status: "not_running_here", next_run_at: "2027-01-02T00:03:00Z" },
    { enabled: true, status: "ok", next_run_at: null },
    { enabled: true, status: "ok", next_run_at: "invalid" },
  ];
  const rows = nextJobs([...ignored, ...jobs]);
  assert.equal(rows.length, 10);
  assert.equal(rows[0].next_run_at, "2027-01-02T01:00:00Z");
  assert.equal(rows.at(-1).next_run_at, "2027-01-02T10:00:00Z");
  assert.equal(jobs[0].next_run_at, "2027-01-02T12:00:00Z");
});

test("a known next occurrence remains visible before history is available", () => {
  const job = { enabled: true, status: "no_data", next_run_at: "2027-01-02T00:02:00Z" };
  assert.deepEqual(nextJobs([job]), [job]);
});

test("missing histories remain incomplete instead of becoming successful zero counts", () => {
  const jobs = [{ counts_24h: { succeeded: 2, failed: 1 } }, { counts_24h: null }, {}];
  assert.deepEqual(countCoverage(jobs), {
    reporting: 1,
    total: 3,
    failed: 1,
    complete: false,
    since: null,
  });
  assert.equal(outcomeItems(jobs).find((item) => item.key === "succeeded").value, 2);
  assert.equal(outcomeItems(jobs).find((item) => item.key === "failed").value, 1);
});

test("daily charts combine only reported buckets within the selected range", () => {
  const jobs = [
    {
      daily_outcomes: [
        { day: "2026-12-20", succeeded: 5 },
        { day: "2027-01-02", failed: 2 },
      ],
    },
    { daily_outcomes: [{ day: "2027-01-02", succeeded: 3 }] },
    { daily_outcomes: [] },
    {},
  ];
  const points = dailyPoints(jobs, "2027-01-01");
  assert.equal(points.length, 1);
  assert.equal(points[0].bucket, "2027-01-02");
  assert.equal(points[0].succeeded, 3);
  assert.equal(points[0].failed, 2);
});

test("service and status filters combine and leave the inventory unchanged", () => {
  const jobs = [
    { service: "inroad-api", status: "late" },
    { service: "inroad-api", status: "ok" },
    { service: "inroad-agents", status: "late" },
  ];
  assert.equal(selectedJobs(jobs).length, 3);
  assert.equal(selectedJobs(jobs, "inroad-api").length, 2);
  assert.deepEqual(selectedJobs(jobs, "inroad-api", "late"), [jobs[0]]);
  assert.deepEqual(selectedJobs(jobs, "missing", "late"), []);
  assert.equal(jobs.length, 3);
});

test("partial coverage never displays a false zero", () => {
  assert.equal(countText(0, false), "Unknown");
  assert.equal(countText(3, false), "≥ 3");
  assert.equal(countText(0, true), "0");
  assert.equal(countText(3, true), "3");
  assert.equal(
    countCoverage([{ history_available: false, counts_24h: { failed: 0 } }]).complete,
    false,
  );
});

test("service bars omit unavailable histories and mark incomplete totals", () => {
  const jobs = [
    { service: "inroad-api", counts_24h: { succeeded: 0, failed: 2 } },
    { service: "inroad-api", history_available: false, counts_24h: { succeeded: 8 } },
    { service: "inroad-agents", counts_24h: null },
    {
      service: "inroad-sourcing",
      history_started_at: "2026-12-31T00:00:00Z",
      counts_24h: { succeeded: 0, failed: 0 },
    },
  ];
  const items = serviceOutcomes(jobs, "2027-01-02T00:00:00Z");
  assert.deepEqual(
    items.map((item) => item.service),
    ["inroad-api", "inroad-sourcing"],
  );
  assert.equal(items[0].coverage.complete, false);
  assert.equal(items[0].parts.find((item) => item.key === "succeeded").value, 0);
  assert.equal(items[0].parts.find((item) => item.key === "failed").value, 2);
  assert.equal(items[1].coverage.complete, true);
});

test("an unavailable daily history cannot contribute stale observations", () => {
  assert.deepEqual(
    dailyPoints(
      [{ history_available: false, daily_outcomes: [{ day: "2027-01-02", succeeded: 99 }] }],
      "2027-01-01",
    ),
    [],
  );
});

test("scheduled failure links open their cron details instead of empty on-demand history", () => {
  const jobs = [
    { service: "inroad-agents", key: "cron:recover", function: "recover" },
    { service: "inroad-api", key: "cron:recover", function: "recover" },
  ];
  assert.equal(scheduledFailureJob(jobs, "cron:recover"), jobs[1]);
  assert.equal(scheduledFailureJob(jobs, "recover"), jobs[1]);
  assert.equal(scheduledFailureJob(jobs, "send_user_due_job"), undefined);
});

test("fresh history provides lower bounds, not complete 24-hour zero counts", () => {
  const job = {
    history_available: true,
    history_started_at: "2027-01-02T11:00:00Z",
    counts_24h: { succeeded: 0, failed: 0 },
  };
  const coverage = countCoverage([job], "2027-01-02T12:00:00Z");
  assert.equal(coverage.reporting, 1);
  assert.equal(coverage.complete, false);
  assert.equal(coverage.since, "2027-01-02T11:00:00.000Z");
  assert.equal(countText(coverage.failed, coverage.complete), "Unknown");
  assert.equal(
    countText(
      countCoverage([{ ...job, counts_24h: { failed: 2 } }], "2027-01-02T12:00:00Z").failed,
      coverage.complete,
    ),
    "≥ 2",
  );
});

test("24-hour coverage includes its exact boundary and rejects a newer recording start", () => {
  const job = { history_available: true, counts_24h: { failed: 0 } };
  const checkedAt = "2027-01-02T12:00:00Z";
  for (const start of ["2027-01-01T11:59:59Z", "2027-01-01T12:00:00Z"]) {
    assert.equal(countCoverage([{ ...job, history_started_at: start }], checkedAt).complete, true);
  }
  assert.equal(
    countCoverage([{ ...job, history_started_at: "2027-01-01T12:00:00.001Z" }], checkedAt).complete,
    false,
  );
  assert.equal(countCoverage([job], checkedAt).complete, false);
  assert.equal(countCoverage([{ ...job, history_started_at: "invalid" }], checkedAt).since, null);
});

test("combined history coverage starts with the newest job's recording baseline", () => {
  const job = { history_available: true, counts_24h: { failed: 0 } };
  const coverage = countCoverage(
    [
      { ...job, history_started_at: "2026-12-31T12:00:00Z" },
      { ...job, history_started_at: "2027-01-02T11:00:00Z" },
    ],
    "2027-01-02T12:00:00Z",
  );
  assert.equal(coverage.reporting, 2);
  assert.equal(coverage.complete, false);
  assert.equal(coverage.since, "2027-01-02T11:00:00.000Z");
});

test("a fresh service with no observations cannot appear as a zero-attempt service bar", () => {
  assert.deepEqual(
    serviceOutcomes(
      [
        {
          service: "inroad-agents",
          history_available: true,
          history_started_at: "2027-01-02T11:00:00Z",
          counts_24h: { succeeded: 0, failed: 0 },
        },
      ],
      "2027-01-02T12:00:00Z",
    ),
    [],
  );
});
