# Supabase Setup

## 1. Create the project

Create a Supabase project in the **REIGI** organization, named **LenaMiu Partylist**, in **Southeast Asia (Singapore)**. Set the database password directly in Supabase; do not put it in chat, source files, or any `VITE_*` variable.

## 2. Apply the schema and voter-registration migrations

After the project is ready, open **SQL Editor** and run these files in order:

1. [`supabase/migrations/202606120001_initial_schema.sql`](../supabase/migrations/202606120001_initial_schema.sql)
2. [`supabase/migrations/202612230001_member_self_registration.sql`](../supabase/migrations/202612230001_member_self_registration.sql)
3. [`supabase/migrations/202612230002_voter_registration_requests.sql`](../supabase/migrations/202612230002_voter_registration_requests.sql)
4. [`supabase/migrations/202612240001_voting_accounts_realtime.sql`](../supabase/migrations/202612240001_voting_accounts_realtime.sql)
5. [`supabase/migrations/202612250001_vote_lifecycle_and_totals.sql`](../supabase/migrations/202612250001_vote_lifecycle_and_totals.sql)
6. [`supabase/migrations/202612250002_vote_history.sql`](../supabase/migrations/202612250002_vote_history.sql)
7. [`supabase/migrations/202612250003_line_votes_reset_at_1am.sql`](../supabase/migrations/202612250003_line_votes_reset_at_1am.sql)
8. [`supabase/migrations/202612250004_account_submission_leaderboard.sql`](../supabase/migrations/202612250004_account_submission_leaderboard.sql)
9. [`supabase/migrations/202612250005_persistent_activity_counts.sql`](../supabase/migrations/202612250005_persistent_activity_counts.sql)
10. [`supabase/migrations/202612250006_realtime_application_data.sql`](../supabase/migrations/202612250006_realtime_application_data.sql)
11. [`supabase/migrations/202612250007_leaderboard_vote_baselines.sql`](../supabase/migrations/202612250007_leaderboard_vote_baselines.sql)
12. [`supabase/migrations/202612250008_leaderboard_submission_baselines.sql`](../supabase/migrations/202612250008_leaderboard_submission_baselines.sql)
13. [`supabase/migrations/202612250009_member_presence.sql`](../supabase/migrations/202612250009_member_presence.sql)
14. [`supabase/migrations/202612250010_admin_vote_history_emails.sql`](../supabase/migrations/202612250010_admin_vote_history_emails.sql)
15. [`supabase/migrations/202612250011_member_account_submissions.sql`](../supabase/migrations/202612250011_member_account_submissions.sql)
16. [`supabase/migrations/202612250012_shared_account_submission_history.sql`](../supabase/migrations/202612250012_shared_account_submission_history.sql)
17. [`supabase/migrations/202612250013_unlimited_member_account_submissions.sql`](../supabase/migrations/202612250013_unlimited_member_account_submissions.sql)
18. [`supabase/migrations/202612250014_review_account_submission_batches.sql`](../supabase/migrations/202612250014_review_account_submission_batches.sql)
19. [`supabase/migrations/202612250015_admin_account_submissions_auto_approve.sql`](../supabase/migrations/202612250015_admin_account_submissions_auto_approve.sql)
20. [`supabase/migrations/202612250016_remove_pending_voter_registration.sql`](../supabase/migrations/202612250016_remove_pending_voter_registration.sql)
21. [`supabase/migrations/202612260001_submission_batch_reviewer_usernames.sql`](../supabase/migrations/202612260001_submission_batch_reviewer_usernames.sql)
22. [`supabase/migrations/202612260002_voting_account_removal_history.sql`](../supabase/migrations/202612260002_voting_account_removal_history.sql)
23. [`supabase/migrations/202612260003_personal_vote_history.sql`](../supabase/migrations/202612260003_personal_vote_history.sql)
24. [`supabase/migrations/202612260004_personal_voting_history_details.sql`](../supabase/migrations/202612260004_personal_voting_history_details.sql)
25. [`supabase/migrations/202612260005_shared_daily_voting_activity.sql`](../supabase/migrations/202612260005_shared_daily_voting_activity.sql)
26. [`supabase/migrations/202612260006_dashboard_used_today_reset_at_1am.sql`](../supabase/migrations/202612260006_dashboard_used_today_reset_at_1am.sql)
27. [`supabase/migrations/202612280001_realtime_and_dashboard_usage.sql`](../supabase/migrations/202612280001_realtime_and_dashboard_usage.sql)
28. [`supabase/migrations/202612280002_reduce_database_io.sql`](../supabase/migrations/202612280002_reduce_database_io.sql)
29. [`supabase/migrations/202612300001_account_availability_delay.sql`](../supabase/migrations/202612300001_account_availability_delay.sql)
30. [`supabase/migrations/202612300002_submission_history_availability_status.sql`](../supabase/migrations/202612300002_submission_history_availability_status.sql)
31. [`supabase/migrations/202612300003_restore_sixty_minute_account_delay.sql`](../supabase/migrations/202612300003_restore_sixty_minute_account_delay.sql)
32. [`supabase/migrations/202701010001_remove_voting_account_availability_delay.sql`](../supabase/migrations/202701010001_remove_voting_account_availability_delay.sql)

The second migration adds member approval and prevents unapproved members from viewing voting accounts or completing votes. The third creates the public registration-request table and the service-role-only function that finalizes administrator approvals. The fourth enables Realtime change events for voting accounts. The fifth keeps lifetime account and TBO completion totals and permanently removes a TBO account after voting. The sixth preserves leaderboard vote history without retaining deleted Gmail addresses. The seventh resets completed LINE votes at 1:00 a.m. Asia/Manila time without deleting the account rows.

The eighth keeps email-free submission events and adds an **Accounts Submitted** leaderboard metric. It backfills currently retained account rows and records future submissions, including TBO accounts after their active rows are deleted. Since account creation is currently admin-only, the metric ranks the account submitter (an admin), not the member who later votes. Historical TBO rows deleted before this migration cannot be attributed to a submitter because their submission records were not retained.

The ninth adds persistent TBO and LINE account-submission totals and exposes each submission's platform in its history view. Lifetime TBO totals include accounts that were deleted after voting; the event history keeps the voter, platform, and time without retaining Gmail addresses. The admin panel shows vote and removed-account history with weekday, date, and time in Asia/Manila. Older TBO accounts deleted before submission tracking are included in lifetime aggregate counts, but their submitter identity cannot be reconstructed.

The tenth adds profiles, voter registration requests, account totals, and vote/submission history to the Realtime publication. RLS policies still control which authenticated users can receive each table's events.

The eleventh adds read-only, email-free historical vote totals to the leaderboard. These undated totals appear in every leaderboard period and are combined with new dated votes for the same X username. The voter dashboard's TBO and LINE summaries show daily account submissions and votes; the current migration set keeps submission counts on the Asia/Manila calendar day and resets **Used Today** vote counts at 1:00 a.m. Manila time. The TBO total combines the live completed-vote aggregate with imported leaderboard baselines; the LINE total combines live vote-history aggregates with imported leaderboard baselines.

The twelfth adds persistent submitted-account baselines, and the thirteenth adds profile presence timestamps. The fourteenth stores voted Gmail addresses separately from vote events, with admin-only row-level access. Addresses remain available after TBO account deletion and LINE resets. Existing deleted TBO account emails cannot be backfilled because they were not previously retained; addresses can be backfilled only when the account row still exists.

The fifteenth lets approved team members submit individual or bulk account requests. Email addresses are visible only to the submitting member and admins. Admin approval inserts the account as active and preserves the member as its submitter; rejection records the decision without adding the account to voting lists.

The sixteenth groups requests into submission batches and exposes a shared, email-free history to approved team members and admins. It shows each submitter, date/time, platform, account count, and pending/accepted/rejected counts. Admin review still exposes individual pending email addresses only to admins.

The seventeenth removes the per-submission email-count cap for member account submissions while preserving email validation, duplicate checks, and approval requirements.

The eighteenth adds atomic accept/reject actions for account-submission batches. The nineteenth automatically approves admin-submitted account batches. The twentieth adds an admin-only function to remove a still-pending voter registration request.

The twenty-first stores the admin usernames who reviewed each account-submission batch. The twenty-second lets approved members remove an available TBO or LINE account with a platform-specific reason. It permanently removes the active account row and records its Gmail address, remover, reason, and timestamp in an admin audit history. A later migration also lets each remover read their own email-free event in personal history. The history timestamp is shown in Asia/Manila time.

The twenty-third restricts vote-history rows to the authenticated member who cast them, including admins, and lets each member read only account removals they performed. It retains a daily, email-free leaderboard summary for member rankings and a separate admin-only event view for the existing audit panel.

The twenty-fourth adds a personal history view scoped in the database to `auth.uid()`. It returns only that user's voting and removal events with the associated account email. Previously deleted TBO addresses that were never retained are unavailable; the UI labels those entries accordingly.

The twenty-fifth exposes only aggregate daily account submissions and completed votes to approved members and admins. The database never returns individual account or voter records. The twenty-sixth keeps account-submission counts on the Asia/Manila calendar day and resets dashboard **Used Today** vote counts at 1:00 a.m. Asia/Manila time.

The twenty-seventh narrows voter-dashboard Realtime subscriptions to voting-account changes, removes periodic profile heartbeat writes in favor of Supabase Presence for online status, and provides all-time vote totals through a small authenticated database aggregate instead of transferring vote-activity rows to each dashboard.

After all migrations succeed, run [`supabase/scripts/reset_practice_data_and_import_legacy_leaderboard.sql`](../supabase/scripts/reset_practice_data_and_import_legacy_leaderboard.sql) **once** in SQL Editor to clear practice voting accounts, activity history, and pending registration requests; reset dashboard counters; and import the legacy leaderboard totals. It preserves `profiles` and Supabase Auth users. Rerunning it deletes any account/activity data added since the prior run.

The schema deliberately does not store TBO/LINE passwords or voter security codes.

The latest database-I/O migration removes the profile heartbeat write policy, adds indexes for dashboard date-range counts and LINE vote resets, and combines daily activity counts into two indexed scans.

The twenty-ninth migration initially sets an immutable database creation time for every voting-account row and adds a release delay. Admin submissions start the delay at submission; voter submissions start it when an admin accepts them. The thirty-first migration restores a 60-minute delay across dashboard access, counts, voting/removal actions, and submission history. The thirty-second removes that delay: admin-submitted accounts are active immediately, while voter-submitted accounts become active and visible as soon as an admin accepts them. Voting-account visibility, voting/removal actions, and submission history no longer use an availability timer.

The thirtieth migration adds an email-free aggregate of accepted accounts waiting for dashboard release to submission-history batches. The thirty-second migration removes that availability status from the submission-history function.

## 3. Configure the frontend

In the Supabase project dashboard, copy the project URL and the **publishable** API key (`sb_publishable_…`) from **Project Settings → API Keys**. Create `.env.local` at the project root:

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

These are public client settings. Never use a secret API key (or legacy `service_role` key) in the frontend. Restart the Vite server after changing `.env.local`.

## 4. Deploy voter verification

The function is deployed in this Supabase project. For later updates, you can deploy it in the dashboard under **Edge Functions → Open Editor**, or use the CLI from the repository root:

```sh
supabase login
supabase link --project-ref <project-ref>
supabase functions deploy verify-voter-registration
```

The project config keeps gateway JWT verification disabled for this function because the handler validates the user's JWT with Supabase Auth and checks the administrator role itself. The function uses Supabase's runtime-provided `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Keep the service-role key out of the frontend and source control.

Once the migration and function are deployed and verified, disable public signups in **Authentication → Settings**. Voter registration is submitted to the database; it does not call public Auth signup or send an email.

At the regular user login, a voter selects **Create an account**, enters their X username, and answers **“How long have you been a Gumberbear?”**. They select **Verify Account** to submit the request and are asked to wait. An administrator reviews the answer in the admin panel’s **Voter Registrations** section, enters a new security code, and selects **Verify & create account**. The function creates and approves the Auth account; the administrator must send the code privately. The code is never shown again or stored in the app.

Approved voters appear in the admin panel’s **Approved Voter Accounts** table. It shows only that a login code is set; passwords cannot be viewed or recovered. An administrator can set a replacement code from this table and must send it to the voter privately. The replacement is applied directly to Supabase Auth and is not stored by the app.

Supabase's built-in Auth email sender is limited to 2 emails per hour. This registration flow does not send Auth emails, so that limit does not affect voter registration. If the project needs to send more Auth emails for other features, configure custom SMTP in Supabase.

To provision an administrator, create the Auth user manually in **Authentication → Users**:

- Email: `x-<lowercase-x-username>@login.lenamiu.invalid`
- Password: a unique security code (Supabase Auth stores a password hash)

Then run this owner-only SQL for each new user, replacing `membername`:

```sql
insert into public.profiles (id, x_username, display_name, role)
select id, 'membername', '@membername', 'member'
from auth.users
where lower(email) = 'x-membername@login.lenamiu.invalid'
on conflict (id) do update
set x_username = excluded.x_username,
    display_name = excluded.display_name;
```

For an administrator, use `'admin'` instead of `'member'` in the `role` value. Only the project owner should run that statement. Admin status cannot be requested or self-assigned in the app. Existing manually provisioned profiles remain approved by default.

To reset an account’s code, change that user's password in Supabase Auth and communicate the new code privately. No codes are recoverable from the app.

## 5. Configure the OpenInbox test-inbox integration (optional)

The admin sidebar's **Bulk Inbox Generator** uses the `openinbox-admin` Supabase Edge Function. It creates and manages OpenInbox test inboxes separately from voter accounts and voting features.

1. Create an OpenInbox API key on a plan with API access. The provider documents 3,000 requests/day for the 7-Day Pass and Pro, and 10,000/day for Business and Premium.
2. Set `OPENINBOX_API_KEY` as a Supabase Edge Function secret in **Project Settings → Edge Functions → Secrets**. Do not put it in `.env.local`, a `VITE_*` variable, source control, or browser storage. `.env.example` contains only a placeholder.
3. Deploy the function:

   ```sh
   supabase functions deploy openinbox-admin
   ```

4. Sign in as an administrator and use **Bulk Inbox Generator** in the sidebar. For API behavior, cancellation, rate limits, domains, and tests, see [the OpenInbox integration guide](openinbox-integration.md).

The function validates each request and checks the administrator role itself; the React route guard is not treated as an authorization boundary. OpenInbox errors are mapped to safe messages, and the API key is never included in responses or logs.

## 6. Use the app

Approved voters sign in with their X username and the security code privately provided by an administrator. Clicking **Admin** in the sidebar always opens a separate admin sign-in, including for administrators who are already signed in. After an administrator enters their X username and issued code, only a profile with the `admin` role can open the admin panel. The **Logout** control in the admin header returns to admin sign-in without signing out of the app; the sidebar **Logout** button signs out completely. The admin page submits email/platform/notes only; passwords are never stored. New account records are saved as **Active** and appear to approved voters immediately. Admin and voter dashboards, leaderboard rankings, vote/submission histories, and voter-registration lists subscribe to Realtime changes, so updates from other sessions appear without reloading. Marking a TBO account voted deletes its account row while preserving lifetime account and TBO-vote totals; marking a LINE account voted leaves its row in the database but hides it until the next 1:00 a.m. Asia/Manila reset. TBO and LINE records are separate, so the same email may be submitted once for each platform.

`profiles` and `voting_accounts` are protected by row-level security. Admin-only writes are checked in PostgreSQL, not just by the React route guard.
