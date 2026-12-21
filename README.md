# Crux · Climbing journal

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

## Training workflow

1. **Plan** opens the week selector and the prescriptions for each day. Preview drills before choosing a start date. The program begins paused. Start only when ready and cleared for the activities involved. The app does not assess injuries or clear anyone for training.
2. **Today** offers a guided session and a quick recap. Both modes edit the same visit. Guided steps include timers and workout-specific controls. Save and close to return later. A draft takes priority over future visits.
3. **Recap** needs the actual duration, effort, hard-attempt total and discomfort check. Record a deliberate zero for a visit with no hard efforts. If you enter the total first, assigning already counted attempts to problems in recap keeps the total unchanged. Planned limits are ceilings.
4. **History** opens saved sessions for correction and next-morning check-ins. Search by movement, grade, problem name or notes. Use a unique problem name after a wall reset.
5. **Progress** shows completed visits only. Review training load, V6 consistency, footwork, lifts and recovery. Give each new benchmark sequence a different label. A fall records the move reached and leaves cuts blank.
6. **Plan** also handles pause, resume, scheduling, skipped visits, repeated weeks and optional conditioning. Repeating a week adds visits and shifts later unstarted dates. Conditioning stays outside the climbing totals.

## End of a block

- In **Settings**, select the block, write a reflection and choose which notes and symptoms to include. Download **Coaching JSON** for analysis, a Markdown overview or individual CSVs. The coaching JSON contains dates, the program and performance data. Review it before sharing. No chat service receives data automatically.
- Use **Plan template** for the format of the next block. Ask the coach to return a matching plan JSON, then choose **Import plan**, review it and create the block. Historical results remain available from the block selector. The current plan schema supports Tuesday, Thursday and Saturday training templates with adjustable dates.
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
