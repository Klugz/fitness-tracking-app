# Crux · Training journal

A mobile-first training log built with Next.js, React, TypeScript and Dexie. The starter block has 36 indoor bouldering visits over 12 weeks, two strength sessions per week, optional conditioning, deloads and a taper. The journal works on a single device without an account. Private sync is optional.

## Start a local copy

Use Node.js 24 and pnpm 11.25.0. Run these commands in the repository root.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm start --hostname 127.0.0.1 --port 3400
```

Open [Crux locally](http://127.0.0.1:3400). For development, use `pnpm dev` on a separate port. Generate the production build with `pnpm build` so the offline worker includes that build's assets. The worker is disabled in development.

**Your log belongs to the browser profile at the exact origin you used.** Changing the hostname, port, browser or device opens different storage. Download a full backup in Settings before moving and restore it in the new location. The source repository contains no athlete records.

## Create a plan

Open **Plan → New plan**. Use **Custom week** to pick training days, name each session, and add guided steps, rest timers or strength exercises. Choose **General** for workouts without climbing metrics or **Climbing** for attempt logging. **Use current plan** copies the existing progression without copying any results.

| Duration | How it works |
|---|---|
| Fixed length | Choose 1–520 weeks. The selected pattern repeats to fill that many weeks, then the schedule ends. |
| Open-ended | The pattern repeats while the plan is active. Each occurrence gets a new week number and its own results. Today shows completion for the current week. |

Choose **Duplicate week** to vary days, steps or lifts in the next week. Clear the training days from a copied week to schedule a full rest week. At least one session is required across the pattern. A week can contain one session per weekday. To combine activities on a day, add steps or lifts to that session.

Creating a plan keeps previous plans and visits in **Settings → Active training block**. Each new plan starts paused. Set the start date when ready. Week 1 covers seven days from the selected date. Training days keep their weekday names, so a Monday start leaves a Tuesday workout on Tuesday.

## Training workflow

1. **Today** shows only the workout for the device’s local date, including each step, coaching cues, rest times, sets and reps. Choose **Hide cues** for a shorter checklist. Rest days stay free of workout suggestions. Before activation the app uses the corresponding weekday in week 1.
2. **Guided** and **Recap** edit the same visit. Follow the steps and timers live or record the results afterward. Record duration, effort and discomfort for every workout. Climbing sessions also require a hard-attempt total, including a deliberate zero when appropriate.
3. **History** opens drafts, completed sessions and next-morning check-ins. Search by exercise, movement, problem name or notes. Use a unique problem name after a wall reset.
4. **Progress** summarizes completed visits. General plans track time, workload, effort and strength volume. Climbing plans also track V6 consistency, technique and attempts.
5. **Plan** shows the full schedule. Select a workout to expand its details and controls inline. Select it again to collapse it, or choose another workout to switch. You can start, log, reschedule or skip a session from its row. For fixed plans, repeating a week adds visits and shifts later unstarted dates by seven days. Open plans create future cycles automatically. Pausing stops new cycles from being generated until you resume. Calendar dates continue to pass.

## Templates and compatibility

Use **Settings → Plan template** to download the active plan as JSON. An import creates a new block after confirmation. See the [validated format](lib/model.ts) and [example two-week cycle](examples/strength-cycle.json).

- `duration` is `fixed` or `open`. For fixed plans, `weeks` contains the full schedule. For open plans, it holds one repeating cycle. Number weeks consecutively from 1.
- `sport` is `general` or `climbing`. Older files without these fields retain the original fixed climbing behavior.
- Use full English weekday names and an empty `sessions` list for rest weeks. Rest timers are in seconds.
- The original scheduler could move a session to the wrong weekday. On first opening a legacy plan the app realigns unlogged sessions that still match those generated dates. Saved visits, cleared dates and other manual changes stay in place.
- Cloud sync has a 3.5 MB notebook limit. For long repeated programs, a short open cycle uses less space than duplicating every week in a large fixed template.

## Review and backup

- In **Settings**, select the block, write a reflection and choose which notes and symptoms to include. Download **Coaching JSON** for analysis, a Markdown overview or individual CSVs. The coaching JSON contains dates, the program and performance data. Review it before sharing. No chat service receives data automatically.
- **Download backup** saves the full private journal including symptoms and all blocks. Keep a regular backup separately from the browser. **Restore backup** replaces the active notebook after preview and confirmation. A coaching export cannot restore the notebook. Never commit backup files, credentials or athlete exports.

## Deployment and privacy

For use on a phone, deploy the production app to an HTTPS origin and follow the [installation and offline guide](docs/pwa.md). A localhost address on a computer is only available on that computer. The app shell is public. The service worker excludes authenticated requests and API data from its static cache.

For multi-device use, configure [Supabase Auth and Prisma](docs/cloud.md) before the production build. Verified users have separate notebooks. A device-only notebook is distinct from a signed-in one. Use a private backup to move between them. Conflicts prompt you to review both copies. Sign in on trusted devices only, since the notebook remains cached for offline use.

## Development and verification

```sh
pnpm typecheck
pnpm test
pnpm exec playwright install chromium
# With the production server running on 127.0.0.1:3400 in another terminal
pnpm test:e2e
```

Browser tests use isolated profiles. To target another origin set `PLAYWRIGHT_BASE_URL`. Authentication tests use fixtures. Real email delivery and hosted database access need a configured Supabase test project.

| Location | Responsibility |
|---|---|
| `lib/model.ts`, `lib/program.ts`, `lib/schedule.ts` | Validated records, starter plan and scheduling |
| `lib/journal.ts`, `lib/cloud*.ts`, `app/api/sync/` | IndexedDB, identity, optimistic concurrency and retries |
| `app/page.tsx`, `components/` | Screens, workout controls and reporting |
| `lib/metrics.ts`, `lib/transfer.ts` | Shared calculations, exports, redaction and imports |
| `scripts/`, `app/manifest.ts` | Installable shell and offline asset caching |
| `tests/`, `e2e/` | Node tests and production browser scenarios |
