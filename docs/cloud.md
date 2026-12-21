# Optional private cloud sync

Leave the environment variables unset to keep training data in this browser. A device-only notebook has no server copy. Make a full backup before clearing site data, switching origins or changing devices.

The hosted option stores a complete notebook per verified Supabase account. That includes notes and symptom fields. The coaching export’s privacy filters apply only to the exported report. Cloud sync uses the latest snapshot, so it cannot replace an independent backup.

## Configure email codes

1. Use a dedicated Supabase project. In Authentication, enable email sign-in, disable public signups and anonymous sign-ins, and create a confirmed user for each invited athlete. The app requests codes with account creation disabled.
2. In the **Magic link or OTP** email template, include `{{ .Token }}` in the message. The athlete pastes the resulting code into Crux. Configure email delivery for your recipients and test it before relying on it. See [Supabase email OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless).
3. Copy `.env.example` to a private `.env` for local development. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Both are public build inputs. Never use a secret key or service role key here.

## Prepare Postgres

Use the project’s connection panel. Keep the migration and runtime credentials separate. Percent-encode special characters in connection strings and use TLS. See [Supabase’s Prisma guide](https://supabase.com/docs/guides/database/prisma).

1. Set `DIRECT_URL` in your migration environment to a direct or session pooler connection for a role allowed to create the schema and tables. From the project root, run `pnpm db:deploy`. The migration creates the private `crux.athlete_state` table. Leave `crux` out of the schemas exposed through the [Data API](https://supabase.com/docs/guides/api/securing-your-api).
2. Have the database administrator create a dedicated login for the server and grant it only the required access. Run the following once in a privileged database session.

   ```sql
   CREATE ROLE crux_app LOGIN NOINHERIT NOCREATEDB NOCREATEROLE NOBYPASSRLS;
   GRANT USAGE ON SCHEMA crux TO crux_app;
   GRANT SELECT, INSERT, UPDATE ON TABLE crux.athlete_state TO crux_app;
   ```

3. Set a strong password for that login through a secure channel such as the interactive psql command `\password crux_app`. Use the resulting login for the server-only `DATABASE_URL`. For serverless deployments, choose the transaction pooler and the username format shown by Supabase for a custom role, typically `crux_app.<project-ref>`. Keep migration credentials off the web server.
4. Build and deploy the full Next.js app with the two public variables and the server-only runtime URL. Changing public configuration requires a rebuild. Use HTTPS. Static-only hosting cannot serve the sync route.

## Data and authorization

The browser sends its bearer token to the same-origin sync route. Each request [verifies the user with Supabase](https://supabase.com/docs/reference/javascript/auth-getuser) and compares the verified ID with the account the device expects. The route scopes database operations to that verified ID. Database access is restricted to the server, which enforces per-user authorization. The database role can access all notebook rows, so protect its credentials accordingly. Never include API responses, session tokens or training records in shared caches or logs.

Writes carry a base revision and a new UUID. Repeating the same write after a lost response is safe. If another device already changed the notebook, the server returns HTTP 409 with the current copy. Review both versions before selecting one. A full notebook upload has a 3.5 MB limit. If it is too large, make a full local backup and keep the original browser data intact.

Deleting a Supabase Auth account does not automatically delete its snapshot. For permanent removal, a database administrator must also delete the matching row from `crux.athlete_state` after verifying the account ID and obtaining authorization. Clear local copies on each device separately.

## Before logging real sessions

- Sign in from two browsers using the same test account. Save a sample session in one and verify it appears in the other after syncing.
- Make separate edits while offline. Reconnect and confirm that you can review the conflict before either version is overwritten.
- Sign in as a second invited account in a clean browser profile. Verify its notebook starts empty.
- Export and restore a backup in a disposable browser profile. Check the sessions, attempt count and notes.

Run `pnpm test` for automated request checks. Those tests use an in-memory backend. They do not send email or contact your project.
