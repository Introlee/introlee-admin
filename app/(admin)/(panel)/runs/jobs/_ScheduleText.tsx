"use client";

import { useSyncExternalStore } from "react";

import { localOccurrence, scheduleWords } from "./_schedule";
import type { ScheduledJob } from "./_types";

const subscribe = () => () => {};

export function ScheduleText({
  schedule,
  nextRunAt,
}: {
  schedule: ScheduledJob["schedule"];
  nextRunAt?: string | null;
}) {
  const zone = useSyncExternalStore(
    subscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "UTC",
  );
  return (
    <span className="block text-xs">
      {scheduleWords(schedule)}
      {nextRunAt && zone !== "UTC" ? (
        <span className="mt-1 block text-ink-faint" title={zone}>
          Next here: {localOccurrence(nextRunAt, zone)}
        </span>
      ) : null}
    </span>
  );
}
