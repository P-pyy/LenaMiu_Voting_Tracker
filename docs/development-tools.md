# Frontend Design and Browser Tools

This setup adds three Agent Skills, one design-reference library, and Microsoft Playwright CLI. No application UI, voting workflow, backend, or authentication behavior was added.

## Installation Summary

| Tool                     | Installed version or revision                                                                                                          | Location                                                                                                 | Verification                                                                                                                         |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Taste Skill              | 2.6.0; tag commit `7de35f0ae302b709f3d3e402d637288bd0298632`                                                                           | `.github/skills/design-taste-frontend/`                                                                  | Official release ZIP SHA-256 matched publisher manifest; skill files and frontmatter present.                                        |
| Web Design Guidelines    | Skill `1.1.0`; repository commit `18e8440f8e9eebe072fe1617bf19af957e942a97`                                                            | `.github/skills/web-design-guidelines/`                                                                  | Original skill and bundled rules file downloaded at pinned commit; hashes recorded below.                                            |
| Image to Code            | Repository commit `beb16b0d0f4dae9a6f5cb04ea41e97b93a54ab8e`; skill name `image-to-code`                                               | `.github/skills/image-to-code/`                                                                          | Official Skills CLI reported successful install and Safe / Low Risk assessment; single skill copy retained for Copilot.              |
| Awesome Design           | Repository commit `f263c872e7ca1d41581cfee762df0017ce9018cc`; Tailwind `DESIGN.md` Git blob `1e03150f99c4b0eed9bb523b1ae17d2bb5b3a345` | Root `DESIGN.md`                                                                                         | Git blob hash matches the upstream file; treated as a supplementary layout reference only.                                           |
| Microsoft Playwright CLI | CLI `0.1.27`; CLI source commit `d699ce8a1bab86b75e25caf3c465b821b1ca24a1`; bundled Playwright `1.67.0-alpha-2026-12-17`               | Global npm install; project config `.playwright/cli.config.json`; skill `.github/skills/playwright-cli/` | CLI opened the local app in Chromium and returned its title and DOM snapshot. Matching Chromium and headless-shell builds installed. |

## Taste Skill

- **Official source:** [tasteskill.dev](https://www.tasteskill.dev/) and [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill).
- **Official recommended command:** `npx skills add Leonxlnx/taste-skill --skill design-taste-frontend`.
- **Installed method:** the Skills CLI could not finish cloning this large repository in this environment. The official 2.6.0 compact release ZIP was downloaded and extracted instead. Its SHA-256, `9b7262eb51a2d6c08e924cf037743f3dc72870dd9405ddf4d73c56a29e67c02`, matched the publisher's `SHA256SUMS.txt` before extraction.
- **Purpose and use:** design direction, page composition, typography, asset analysis, and browser-based visual checks. Use for new or redesigned frontend screens; keep the existing stack and design tokens.
- **Copilot access:** VS Code discovers project Agent Skills from `.github/skills/`. Start a fresh Copilot chat and invoke `/design-taste-frontend` or describe a matching design task.

## Web Design Guidelines

- **Official source:** [Vercel Agent Skills](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines).
- **Official recommended command:** `npx skills add vercel-labs/agent-skills --skill web-design-guidelines`.
- **Installed method:** the exact upstream `SKILL.md` and `references/command.md` were fetched from repository commit `18e8440f8e9eebe072fe1617bf19af957e942a97`. The original instructions and required reference are preserved without edits. Skill SHA-256: `eab88675b4b2b02b47ab6eaa325da34b2841b9f4f3cccb99e4a8cc65f4c33531`; reference SHA-256: `d246b026f4f29b5823a9cc857f9edf3d2507002e055e32040cadeaf3b38e0234`.
- **Purpose and use:** audit specified UI files for accessibility, responsive behavior, interaction, and interface consistency. When reviewing, read the bundled `references/command.md` first; the skill explicitly requires this.
- **Copilot access:** `.github/skills/web-design-guidelines/`; invoke `/web-design-guidelines <file-or-pattern>` in a fresh chat or ask for a UI/accessibility review.

## Image to Code

- **Official source:** [Leonxlnx/imagegen-skills](https://github.com/Leonxlnx/imagegen-skills). The linked legacy path under `taste-skill/skills/image-to-code-skill/` now returns 404; the publisher moved and renamed it to `image-to-code`.
- **Official recommended command:** `npx skills add https://github.com/Leonxlnx/imagegen-skills --skill image-to-code`.
- **Installed command:** `npx skills add Leonxlnx/imagegen-skills --skill image-to-code --copy --no-gitignore --no-telemetry --yes`. The CLI installed from commit `beb16b0d0f4dae9a6f5cb04ea41e97b93a54ab8e` and reported Safe / Low Risk. One copy was retained under `.github/skills` for Copilot; installer-generated copies for other harnesses were removed to avoid duplicate skill files.
- **Purpose and use:** translate supplied screenshot/design references into frontend code. The skill requests image generation first for visually important work, so use that workflow only when the active agent has image-generation capability. Preserve project requirements and Minimal Blush colors.
- **Copilot access:** `.github/skills/image-to-code/`; invoke `/image-to-code` for screenshot-to-code tasks in a fresh chat.

## Awesome Design

- **Official source:** [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md/). Its README defines the repository as a curated library of `DESIGN.md` documents, not an Agent Skill or runtime package. Its recommended usage is to copy a design document into a project and tell the coding agent when to use it.
- **Integrated resource:** `design-md/tailwindcss/DESIGN.md`, fetched unchanged at commit `f263c872e7ca1d41581cfee762df0017ce9018cc` into root `DESIGN.md`.
- **Purpose and use:** supplementary reference for layout rhythm, typography hierarchy, spacing, component descriptions, and responsive design documentation. It was chosen because this project uses Tailwind CSS.
- **Palette protection:** the reference describes Tailwind's own black/blue/pink visual system. It is not the product's color authority. `docs/design-system.md` and its Minimal Blush tokens take precedence; do not copy the reference palette or replace the project's colors.
- **Copilot access:** the project instructions direct Copilot to read `DESIGN.md` for structural ideas and `docs/design-system.md` for all actual product styling and colors.

## Microsoft Playwright CLI

- **Official source:** [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli).
- **Official install/update command:** `npm install -g @playwright/cli@0.1.27`. The existing global `0.1.22` installation was upgraded in place; no duplicate project dependency was added.
- **Browser command:** `playwright-cli install-browser chromium`. This installed Chromium `160.0.8195.19` (Playwright browser build `v1259`) and its matching headless shell/FFmpeg.
- **Project config:** `.playwright/cli.config.json` selects Chromium, headless mode, a 1440x900 default viewport, TypeScript code generation, relative file paths, and `.playwright-cli/` output. The CLI loads this config automatically.
- **Skill command:** `playwright-cli install --skills=agents` is the official universal-agent installer. The installed skill is kept once at `.github/skills/playwright-cli/` for VS Code Copilot.
- **Use:** run `playwright-cli open http://127.0.0.1:5173/`, inspect with `snapshot`, resize with `resize 390 844`, and capture with `screenshot`. This CLI is separate from the Playwright Test package; no `playwright` or `@playwright/test` project dependency was added.
- **Copilot access:** the `playwright-cli` Agent Skill is in `.github/skills/`; the `playwright-cli` executable is on the global npm PATH. VS Code's supported skill location applies; use a fresh Copilot chat for skill discovery.

## Copilot Skill Discovery

VS Code documents `.github/skills/<skill-name>/SKILL.md` as the supported project location for GitHub Copilot. The four skill directories use matching `name` frontmatter and include their required supporting files. This verifies installation location and format, but the live slash-command menu is session-specific and was not observable from this terminal. Start a new Copilot chat and inspect `/` for the four skills. No VS Code restart should be needed.

## Google Stitch MCP Authentication

The workspace MCP server uses the OAuth access token from Google Cloud CLI rather than an API key. Install Google Cloud CLI, run `gcloud auth login` as the Google account that can access the Stitch project, and set the active Cloud project with `gcloud config set project daymark-510613`. The launcher obtains a short-lived token with `gcloud auth print-access-token` when VS Code starts the server; it does not write the token to the repository or environment. Access tokens expire, so restart the MCP server to obtain a fresh token if Stitch reports an authentication error. Never commit API keys, access tokens, or OAuth client secrets.

## Checks and Notes

- `playwright-cli --version`: `0.1.27`.
- `playwright-cli install-browser --list`: matching Chromium `v1259` is available.
- `playwright-cli open http://127.0.0.1:5173/`: succeeded; title was `LenaMiu Partylist | Voting Tracker` and a DOM snapshot was generated.
- The browser log contained one existing `/favicon.ico` 404; the app currently has no favicon. No application UI or assets were changed to address it.
- No project dependencies were added or changed by this tooling task. The regular Playwright test runner remains separate and is not installed.
