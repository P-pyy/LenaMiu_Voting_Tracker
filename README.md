# LenaMiu Partylist - Voting Tracker

A React and TypeScript web application for a partylist voting tracker, with Supabase-backed team authentication, voting-account metadata, admin review, and leaderboard views.

## Quick Start

Requirements: Node.js 20.19+ or 22.12+, npm, and Git (optional for local development).

```sh
npm install
npm run dev
```

For a connected sign-in and dashboard, follow [the Supabase setup guide](docs/supabase-setup.md) before running the app. Without the public project URL and anon key, the app reports that Supabase is not configured.
See [docs/development-guide.md](docs/development-guide.md) for all commands and setup details.

## Documentation

- [Project overview and documentation index](docs/README.md)
- [Architecture](docs/architecture.md)
- [Development guide](docs/development-guide.md)
- [Minimal Blush design system](docs/design-system.md)
- [Roadmap](docs/roadmap.md)
- [Architecture decision records](docs/decisions/README.md)

## Current Foundation

React, TypeScript, Vite, Tailwind CSS v4, React Router, Zustand, Lucide React, Vitest, React Testing Library, ESLint, and Prettier are configured. The Playwright CLI is supplied by the existing developer environment and is intentionally not duplicated as a project dependency.
