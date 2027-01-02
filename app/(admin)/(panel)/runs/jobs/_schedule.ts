/** ARQ evaluates these fields in UTC; omitted fields match every value. */
type SchedulePattern = {
  month?: number | number[] | null;
  day?: number | number[] | null;
  weekday?: number | number[] | string | null;
  hour?: number | number[] | null;
  minute?: number | number[] | null;
  second?: number | number[] | null;
};

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function values(value: number | number[] | null | undefined, low: number, high: number): number[] {
  if (value === null || value === undefined) return [];
  const list = [...new Set(Array.isArray(value) ? value : [value])].sort((a, b) => a - b);
  return list.length === high - low + 1 && list.every((item, index) => item === low + index)
    ? []
    : list;
}

/** Only complete cyclic progressions are intervals: [5, 10, ..., 55] omits
 * midnight and must not be called every five minutes. */
function interval(list: number[], unit: "minute" | "second"): string | null {
  if (list.length < 2) return null;
  const step = list[1] - list[0];
  if (
    step <= 0 ||
    60 % step !== 0 ||
    list.length !== 60 / step ||
    list[0] >= step ||
    !list.every((value, index) => value === list[0] + index * step)
  ) {
    return null;
  }
  return `every ${step} ${unit}s${list[0] ? `, starting at ${unit} ${pad(list[0])}` : ""}`;
}

function join(items: string[]): string {
  if (items.length < 3) return items.join(" and ");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

const pad = (value: number) => String(value).padStart(2, "0");
const clock = (hour: number, minute: number) =>
  `${hour % 12 || 12}:${pad(minute)} ${hour < 12 ? "AM" : "PM"}`;

export function scheduleWords(schedule: SchedulePattern): string {
  const months = values(schedule.month, 1, 12);
  const dates = values(schedule.day, 1, 31);
  const hours = values(schedule.hour, 0, 23);
  const minutes = values(schedule.minute, 0, 59);
  const seconds = values(schedule.second === undefined ? 0 : schedule.second, 0, 59);
  const weekdayName = typeof schedule.weekday === "string" ? schedule.weekday.toLowerCase() : null;
  const weekdays =
    weekdayName !== null
      ? [WEEKDAYS.find((day) => day.slice(0, 3).toLowerCase() === weekdayName) ?? weekdayName]
      : values(typeof schedule.weekday === "string" ? null : schedule.weekday, 0, 6).map(
          (value) => WEEKDAYS[value] ?? String(value),
        );
  let cadence: string;
  const minuteInterval = interval(minutes, "minute");
  const secondInterval = !minutes.length ? interval(seconds, "second") : null;
  if (minuteInterval) {
    cadence = minuteInterval;
    if (hours.length)
      cadence += ` during the ${join(hours.map((hour) => clock(hour, 0)))} hour${hours.length === 1 ? "" : "s"}`;
  } else if (hours.length && minutes.length) {
    cadence = `at ${join(hours.flatMap((hour) => minutes.map((minute) => clock(hour, minute))))}`;
  } else if (minutes.length) {
    cadence = `every hour at minute${minutes.length === 1 ? "" : "s"} ${join(minutes.map(pad))}`;
  } else if (hours.length) {
    cadence = `${secondInterval ?? `every ${seconds.length ? "minute" : "second"}`} during the ${join(hours.map((hour) => clock(hour, 0)))} hour${hours.length === 1 ? "" : "s"}`;
  } else {
    cadence = secondInterval ?? (seconds.length ? "every minute" : "every second");
  }
  if (!seconds.length && minutes.length) cadence += " (every second in that minute)";
  if (!secondInterval && seconds.length && !(seconds.length === 1 && seconds[0] === 0)) {
    cadence += ` at second${seconds.length === 1 ? "" : "s"} ${join(seconds.map(pad))}`;
  }
  let prefix = "";
  if (months.length)
    prefix = `In ${join(months.map((month) => MONTHS[month - 1] ?? String(month)))}`;
  if (dates.length) {
    prefix += `${prefix ? ", on" : "Monthly on"} day${dates.length === 1 ? "" : "s"} ${join(dates.map(String))}`;
  }
  if (weekdays.length) prefix += `${prefix ? ", on" : "Every"} ${join(weekdays)}`;
  if (!prefix && hours.length && minutes.length) prefix = "Daily";
  const text = `${prefix ? `${prefix} ` : ""}${cadence}`;
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} UTC`;
}

/** A UTC recurrence can move across local days and daylight-saving boundaries.
 * Describe its next occurrence locally rather than invent a fixed local rule. */
export function localOccurrence(at: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(at));
}

export function jobKey(job: { service: string; function: string }): string {
  return `${job.service}:${job.function}`;
}

export function nextJobs<
  T extends { enabled: boolean; next_run_at?: string | null; status: string },
>(jobs: T[]): T[] {
  return jobs
    .filter(
      (job) =>
        job.enabled &&
        job.next_run_at &&
        !["off", "not_running_here"].includes(job.status) &&
        Number.isFinite(Date.parse(job.next_run_at)),
    )
    .sort((a, b) => Date.parse(a.next_run_at!) - Date.parse(b.next_run_at!))
    .slice(0, 10);
}
