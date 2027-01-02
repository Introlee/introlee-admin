# Admin panel UI guide

The panel has one white theme, one blue accent, Inter for text, and IBM Plex
Mono for ids, times and counts. `styles/tokens.css` is an exact copy of the
file in `introlee-web`. The admin API is the source of all data and permissions.

## Navigation

| Group  | Destination                                           | Route                                                |
| ------ | ----------------------------------------------------- | ---------------------------------------------------- |
| Home   | Overview; Needs attention                             | `/overview`; `/runs/failures`                        |
| People | People; Journeys; Messages and sending; Opportunities | `/users`; `/journeys`; `/outreach`; `/opportunities` |
| Work   | Runs and jobs; Agent observability                    | `/runs`; `/agent-observability`                      |
| Data   | Data sources; Live search; Companies; Explore         | `/sources`; `/live-search`; `/companies`; `/explore` |
| Spend  | AI usage                                              | `/ai-usage`                                          |
| System | System health; Configuration; Team and audit          | `/health`; `/configuration`; `/audit`                |

Owners also see Manage team (`/staff`). The menu shows only what a role can
read; the API checks again on every request. Ctrl K opens the command palette.
On a narrow screen the side menu becomes a drawer.

## Reads and writes

Server Components read. Server Actions and route handlers write. Client
Components never import the API client or read the session token.

- A panel form posts to `sendPanelAction`. It accepts only the API paths listed
  in `lib/panel-actions.ts`, each with the permission it needs. Add a new write
  there and in the API.
- A sensitive form asks for a reason and a case reference. The API records both.
- A page that reads a person's data is never cached, and the API records the read.
- Full emails show only to staff with `users.reveal_pii`. Names need the separate
  reveal form, which shows them once.
- There is no shared `loading.tsx`. It made finished responses hang on range
  changes and action redirects
  ([Next.js issue 86151](https://github.com/vercel/next.js/issues/86151)).

## Evaluations

An admin with `evals.run` can start an evaluation from
`/agent-observability/evals`: one to four judge models, how many recent Ask
Introlee turns, and from how far back. Reading the turns, scoring and the PDF are
done by the services behind the admin API.

- **API keys.** A key stays in its own input, which has no `name`, and goes to
  the admin API through a Server Action when it is checked or the run starts. It
  is used for that run only. Never put it in a URL, browser storage, a log,
  component state or an action's return value. An empty key means the saved one.
- **Models.** "Check key and load models" lists what the key can use. A name can
  always be typed instead.
- **Progress.** `/agent-observability/evals/judge/<id>` reads itself again every
  few seconds while the evaluation runs and the tab is visible.
- **PDF.** `/agent-observability/evals/report` downloads the report of the runs
  named in `run`, or of every judge model's newest run. Link to it with
  `prefetch={false}`. A failure goes back to the Evals page with a message.

## Page parts

- `PageHeader`: a title, one question as description, actions on the right.
- `StatStrip`: related figures.
- `Panel`: a white surface. Do not nest panels.
- `FilterBar`: GET filters and removable chips. Filters and cursors use the URL.
- `Table`: scrolls inside its panel and links to record details.
- `StatusBadge`: a status dot and a word. Status never uses the action blue.
- `Badge`: category tags.
- `TimeChart`: shared axes, tooltip, legend and data table. `paired` is for
  bars side by side, `stacked` for parts of a whole, `area` for a trend.
- `ShareChart`: a ring with each part's name, figure and share. Parts with no
  value are left out.
- `BarList`: named rows with a bar each, either compared with the largest row or
  split into the parts of the row's own total.

## What the data does not cover

Say that data is missing. Never fill a gap with made-up values.

- AI usage does not cover resume parsing or Career Arc documents, and has no
  daily split by feature. A missing cost stays unknown.
- Olostep quota rows are not the remaining credit, and do not tell people's
  searches from system jobs.
- Explore shows published copies and total requests. It has no review or approval.
- Configuration shows a safe list of source switches, not environment values.

## Agent observability verification — 1 January 2027

This follow-up includes observability. It preserves the existing LangSmith
projects, instrumentation and configured agent and judge models.

- 150 observability and evaluation tests passed in the agents service, plus
  445 runtime tests. The final focused suite includes the new regression cases.
- All 48 admin observability API tests passed. Observability type checking
  passed across 34 Python files; the changed Python files passed Ruff and its
  formatting check. Admin TypeScript, changed-page ESLint and formatting passed.
  A broader Python lint scan still reports nine existing style findings in
  other observability files; it is not a clean repository-wide lint result.
- A synthetic job, tool step and model callback were written to LangSmith and
  read back with their hierarchy, input/output and token counts intact. A test
  secret was redacted. Its disposable project was removed. No paid model was
  invoked by this check.
- Live checks reached people, goals, threads, turns, complete trace trees and
  model calls, evaluation cases, comparisons and a valid PDF report. Missing
  records, invalid cursors, anonymous access and mobile overflow were checked.
  The resumed browser/API walkthrough passed 24 of 25 checks; its initial
  People request failed before the summary fallback fix below. An earlier
  walkthrough passed only 7 of 21 checks because external reads timed out.
  After the fix and final API restart, targeted People, Evals and judge-setup
  rechecks passed 3 of 3 checks.

The judge now isolates model construction failures, renews/releases only its
own Redis lease, cancels and awaits work after a lost lease, and finalizes even
when shutdown immediately follows startup. An unreadable saved result cannot
appear complete or be reported as unsaved: its run link is retained with a read
failure. Redis lease ownership was also checked against the local Redis server.

The People page now retains a successfully loaded list when its separate usage
summary returns 502, 503 or 504. That panel shows an unavailable state. Eight
isolated page checks reproduce the old failure and verify this fallback without
suppressing authentication, permission, filter or primary-list errors.

Live reliability is not fully verified: LangSmith reads intermittently return
504, and the configured judge provider's model-list request returned 502. A
separate full evaluation read took 40 seconds with a longer diagnostic timeout.
No application timeouts, TLS checks, provider keys or model selections were
changed to mask these failures. New paid judge execution remains unverified.

No environment variables, dependencies or migrations were added. The agents API
was restarted gracefully to load the fixes. The temporary audited owner session
was revoked and its private credential file and browser profile removed. All
five local service health endpoints returned 200 after cleanup.

### Parallel reliability follow-up

Three sub-agents investigated reads, judge connectivity and lifecycle handling.
Concurrent cold reads now share one LangSmith project lookup and SDK initialization;
the regression reproduced six duplicate lookups before this change. A progress-store
outage now cancels and awaits sibling judge and turn tasks before releasing the batch
lease. CLI evaluation progress no longer prints provider exception text.

The combined observability/evaluation suite passed 158 tests. The changed reader and
judge files passed Ruff, formatting and type checks; the full observability type check
passed across 36 files. Provider settings and existing timeout limits were preserved.

The configured Anthropic model was listed successfully in three free provider checks;
Gemini also passed three free listing checks. The configured structured-output judge
builds successfully. Four browser checks verified the evaluation form, loading 16 models
through the server action and both APIs, an empty browser key input when using the saved
key, and adding/removing a judge without starting an evaluation. No paid inference was
started. These results supersede the earlier failed provider-list request above; they
do not establish that external connectivity can never time out.
After the final agents API restart, People, Evals and judge setup passed three live
rechecks (6.39 s, 1.75 s and 0.09 s respectively). The temporary audited session and
browser profile were removed after verification.

## Scheduled jobs

`/runs/jobs` reads the worker-published schedule inventory through
`GET /admin/panel/scheduled-jobs`. It uses the same server-only session and
`runs.read` API permission as run history. The API combines the four services;
the browser never contacts a worker or Redis.

- Service and status filters, the selected job and the 7/30-day chart range stay
  in the URL. Off jobs are folded until opened or selected with the status filter.
- Schedules describe UTC recurrence. Last, next and attempt timestamps use the
  viewer's timezone, with the exact UTC instant in the existing timestamp tooltip.
  The schedule also shows its next local occurrence, including local date and
  timezone. This avoids promising a fixed local hour across daylight saving changes.
  The overview and details refresh every 30 seconds while the tab is visible.
  Coming up retains known schedules when run history is missing and shows their
  status alongside the predicted time. An unavailable service has no next time.
- The seven states are OK, Failed, Late, Running, Off, Not running here and No data.
  Late/failed jobs appear first in Needs attention; late jobs also appear on
  `/runs/failures`. A missing optional schedule read does not hide run failures.
- Counters and charts cover reporting jobs. Missing history remains unknown;
  partial totals are marked as lower bounds. Daily charts combine reported UTC
  buckets without filling unobserved days with successful zeroes.
  Service bars omit services with no reporting history and mark partial totals.
  A complete 24-hour total also needs a known recording start at least 24 hours
  before the response. New history stays a lower bound; an unobserved zero is
  shown as unknown. The page and job details show when recording began.
- Open a job for its schedule, queue, last success, recent attempts, durations,
  numeric result counts and error codes. The average duration is explicitly over
  recent finished attempts, rather than an invented whole-history average.
- The Job history link (`?view=history`) retains on-demand jobs. It requests
  `is_cron=false` before pagination and filters defensively again in the UI.
  Existing `?function=...` links continue to open that history.

The frontend adds no dependencies, environment variables, session changes, write
controls or direct service connections. Its pure-helper tests cover UTC schedule
wording, local occurrence dates and daylight saving, next-ten ordering, combined
filters, partial totals and daily coverage.
Regenerate the API client from the isolated API's OpenAPI output using
`INROAD_ADMIN_API_URL=http://127.0.0.1:8103 pnpm generate-api-client`.
The checked-in generator output also uses `--alphabetize` to preserve its
existing stable ordering. The generated file is never edited by hand.
