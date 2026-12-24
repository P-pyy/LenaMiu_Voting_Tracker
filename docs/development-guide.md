# Development Guide

## Required Software

- Node.js 20.19+ or 22.12+ (current supported Vite requirement).
- npm (bundled with Node.js).
- Git is recommended for version control.
- The Microsoft Playwright CLI is available through the existing developer tooling; do not install a duplicate project copy unless the project later adopts a documented browser-test workflow.

## Install and Run

From the repository root:

```sh
npm install
npm run dev
```

Vite serves locally at `http://127.0.0.1:5173`. The server uses a strict port so it fails clearly if that port is already occupied. Copy `.env.example` to `.env.local` only when local public configuration is needed. Never put secrets in `VITE_*` variables; these are exposed to browser code.

## Commands

- `npm run dev`: start the development server.
- `npm run build`: type-check and create the production bundle in `dist/`.
- `npm run preview`: serve the production bundle locally.
- `npm run typecheck`: run strict TypeScript checks.
- `npm run lint`: run ESLint.
- `npm run format`: format supported project files with Prettier.
- `npm run format:check`: verify formatting without writing changes.
- `npm run test`: run Vitest once.
- `npm run test:watch`: run Vitest in watch mode.

## Dependency Management

Use npm and commit `package-lock.json` with intentional dependency changes. Prefer existing packages and stable compatible releases. Review package size, maintenance, and security implications before adding dependencies. Tailwind CSS v4 uses `@tailwindcss/vite`; avoid adding the legacy PostCSS setup unless compatibility requirements change.

## Formatting and Linting

Run `npm run format` before submitting broad edits, and `npm run format:check` plus `npm run lint` to validate. ESLint uses flat configuration with TypeScript and React Hooks rules.

## Testing

Use Vitest and React Testing Library. Assert user-observable behavior rather than implementation details. Use `@testing-library/user-event` for realistic interactions as feature tests are added.

## Production Build

Run `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test`, and `npm run build`. `npm run preview` can then serve the generated bundle for a local smoke check.

## Vercel SPA Routing

The app uses React Router's `BrowserRouter`. `vercel.json` rewrites direct requests to application routes to `/index.html`, allowing client-side routes to load when opened or refreshed. Redeploy after changing this configuration.

## Install in Chrome

The app manifest and icons are served from `public/`. On the deployed HTTPS site, use Chrome's **Install app** control in the address bar or select **Install page as app** from the browser menu. Localhost is also treated as a secure origin for development. The installed app still requires a network connection for authentication and voting.

## Dashboard Preview

The development server exposes a fictional dashboard at `http://127.0.0.1:5173/dashboard`. It is not a production route or authenticated screen. The route is omitted outside `import.meta.env.DEV`, and its records are synthetic `demo@example.com`-style accounts. Do not connect this preview to real credentials until authentication, authorization, and a secure account service are implemented.
