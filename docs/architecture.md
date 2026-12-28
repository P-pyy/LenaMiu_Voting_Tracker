# Frontend Architecture

## Scope

The application is a React and TypeScript SPA built with Vite and React Router. Supabase provides authentication and PostgreSQL persistence for team profiles and voting-account metadata.

## Component Organization

- `src/components/layout/`: application-level structural components.
- `src/components/ui/`: reusable, accessible visual primitives.
- `src/components/shared/`: cross-feature components that are not generic UI primitives.
- `src/components/dashboard/`: dashboard navigation and account presentation.
- `src/pages/`: route-level screens composed from smaller components.
- `src/contexts/`: shared authenticated session and profile state.
- `src/types/`: shared domain and transport types.
- `src/lib/`: Supabase client and generated database types.
- `src/services/`: domain-specific database access and username mapping.

Keep components presentation-focused. Put business rules and persistence in domain services, not in visual primitives.

## Routing and Authorization

React Router owns browser navigation. Authenticated routes require a Supabase session and a linked profile; the admin route additionally requires the `admin` profile role. These client checks improve navigation UX but are not an authorization boundary. PostgreSQL row-level security (RLS) enforces database access.

Admin roles are invite-only and are never accepted from public form input or Auth user metadata. The project owner assigns the initial admin directly in the Supabase SQL editor.

## Authentication

The login page accepts an X username and a unique owner-issued security code. `src/services/auth.ts` normalizes the username and maps it to a synthetic Supabase Auth email. Supabase Auth treats the security code as a password and stores its password hash; the application does not store codes or answers in public tables.

Public signups should remain disabled. Synthetic emails cannot receive password reset or confirmation messages, so user creation, confirmation, and code resets are handled by the project owner in Supabase Auth.

## Database and Services

`supabase/migrations/202606120001_initial_schema.sql` creates:

- `profiles`: authenticated user ID, X username, display name, and member/admin role.
- `voting_accounts`: email, platform, review status, vote completion, notes, and audit metadata. Platform passwords are intentionally excluded.
- `voting_account_totals`: lifetime overall and per-platform submission counts plus completed TBO votes; deleting a voted TBO row does not decrement these totals.
- `voting_account_submission_requests`: member-submitted voting accounts; email addresses are visible only to the submitter and admins, while approved team members can read email-free batch summaries.
- `voting_account_vote_history` and `voting_account_submission_history`: email-free vote and account-submission events retained separately from deletable TBO rows. Voted Gmail addresses are retained in a separate admin-only history table.
- `voting_account_removal_history`: account email, platform-specific removal reason, remover username, and timestamp retained when an approved member removes an available account; admins can read the audit history, and each remover can read only their own event.
- `leaderboard_vote_baselines`: email-free, undated historical TBO/LINE vote totals keyed by normalized X username. The leaderboard adds these totals in every period and merges new activity by username.
- `mark_vote_completed`: a constrained database function that records the current authenticated member as the voter.
- `leaderboard_votes` and `leaderboard_submissions`: read-only views used to rank completed votes and submitted accounts by member. Vote rankings use email-free daily totals; `admin_leaderboard_votes` is restricted to administrators, and the admin history service joins voter roles from profiles.

`src/lib/supabase.ts` reads only the public project URL and anon key from environment variables. `src/services/votingAccounts.ts`, `src/services/votingHistory.ts`, `src/services/accountSubmissions.ts`, and `src/services/leaderboard.ts` own database operations. Errors are surfaced in the UI rather than replaced with demo data. Member account requests are submitted and reviewed through admin-checked database functions; approval creates an active voting account while preserving the original submitter. Personal vote-history rows are restricted by RLS to the authenticated voter, including for administrators. `personal_voting_history` exposes only the signed-in user's vote/removal events and associated account emails; admin audit views remain separate.

`src/services/realtime.ts` centralizes debounced, table-scoped Postgres-change subscriptions and shares an active channel among consumers with identical table/filter configurations. Subscriptions report initial connection separately from reconnection: screens perform one initial fetch, refresh on relevant changes, and revalidate after a reconnect without repeating the initial fetch on first `SUBSCRIBED`. Admin history listens only to vote and removal history; account-submission history listens only to submission requests. Dashboard account lists subscribe only to voting-account changes; leaderboard rankings, voter registration lists, approved-voter lists, and the signed-in profile refresh from their own source rows. The dashboard uses a shared Supabase Presence channel for online status without writing profile heartbeat timestamps, avoiding repeated tracking for the same profile in one browser runtime. Dashboard vote totals are aggregated in an authenticated database function so historical activity rows are not transferred to every dashboard client. Submission counts use the Asia/Manila calendar day; **Used Today** vote counts reset at 1:00 a.m. Asia/Manila time, with indexed date-range scans for activity counts and LINE resets. The browser coalesces successful daily-reset RPC calls within the same reset window; cross-tab/device coordination remains a database concern. The TBO total combines the live completed-vote aggregate with imported leaderboard baselines; the LINE total combines live completed LINE votes with imported LINE leaderboard baselines. The Realtime publication is configured by `supabase/migrations/202612250006_realtime_application_data.sql`, with later migrations adding tables as needed; RLS continues to enforce row visibility.

The separately invoked `supabase/scripts/reset_practice_data_and_import_legacy_leaderboard.sql` clears account/activity data and pending registration requests, resets lifetime dashboard totals, and imports historical leaderboard totals without deleting profiles or Auth users. It is destructive and must only be run intentionally.

See [the Supabase setup guide](supabase-setup.md) for project configuration, schema deployment, and owner-managed member provisioning.

## Browser Installation

The app provides a web app manifest at `public/site.webmanifest`, linked from `index.html`, with favicon, home-screen, and PWA icons generated from `public/images/mascots/Kawaii Bunny Vote App Icon.png`. The maskable icon adds safe padding for adaptive device icon shapes. On an HTTPS deployment, Chrome can install the app from its install control or browser menu. Installation does not add offline functionality; authentication and voting still require a network connection.

## Styling and Testing

Tailwind CSS v4 is integrated through its official Vite plugin. Global CSS variables and Tailwind theme colors are defined in `src/styles/index.css`; follow [the design system](design-system.md) when adding UI.

Vitest runs in jsdom. React Testing Library and user-event are available for behavior-oriented tests. Keep focused tests colocated with their source unless a broader integration scenario warrants a dedicated test file.

## Dashboard

- `src/components/dashboard/DashboardSidebar.tsx`: brand, authenticated profile name, navigation, and mobile menu.
- `src/pages/DashboardPage.tsx`: lifetime account totals, active platform lists, cumulative TBO/LINE vote totals (including historical baselines and all live LINE vote history), vote status, and pagination.
- `src/pages/AdminPage.tsx`: admin-only account submission and review, plus vote and removed-account histories with Manila-local timestamps.
- `src/pages/AccountSubmissionPage.tsx`: member single and bulk account submissions with a shared batch history showing submitter, date/time, account count, platform, and status totals without exposing email addresses.
- `src/pages/BulkInboxGeneratorPage.tsx`: a separate admin-only OpenInbox test-inbox manager. Its requests go through `supabase/functions/openinbox-admin`; it does not read or write voter, voting-account, or leaderboard tables.
- `src/pages/LeaderboardPage.tsx`: member rankings aggregated from completed vote and account-submission records plus the undated historical baseline.
- `src/types/dashboard.ts`: account, profile, platform, and role types.

The dashboard never displays or copies TBO/LINE account passwords. The account form accepts email addresses, platform, status, and optional notes only.

The Bulk Inbox Generator uses the OpenInbox API only for temporary test-inbox metadata and lifecycle operations. The Edge Function independently verifies the signed-in Supabase user and `profiles.role === 'admin'`, and reads `OPENINBOX_API_KEY` from its server environment. The key is not available to the React app. See [the OpenInbox integration guide](openinbox-integration.md) for deployment and API limits.

## LUMI Verification Page

`src/pages/LoginPage.tsx` composes the Team Verification experience from:

- `src/components/layout/LoginHeader.tsx`: brand and results navigation.
- `src/components/shared/FantasyBackground.tsx`: decorative portal atmosphere.
- `src/components/shared/LumiMascot.tsx`: the separate LUMI mascot asset and missing-asset fallback.
- `src/components/ui/VerificationCard.tsx`: X username, security code, Supabase sign-in, validation, and code visibility.
