<!-- markdownlint-disable MD033 MD041 MD026 -->
<div align="center">

# nuska.

**Anonymous Markdown publishing.** Write, publish, share the link. No accounts.

[![CI](https://github.com/efrizalde/nuska/actions/workflows/ci.yml/badge.svg)](https://github.com/efrizalde/nuska/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/efrizalde/nuska)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org)
[![Bun](https://img.shields.io/badge/Bun-1.3-f9f1e1?logo=bun&logoColor=black)](https://bun.sh)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fefrizalde%2Fnuska&project-name=nuska&repository-name=nuska&env=FIREBASE_PROJECT_ID%2CFIREBASE_CLIENT_EMAIL%2CFIREBASE_PRIVATE_KEY%2CEDIT_KEY_PEPPER%2CRATE_LIMIT_SECRET&envDescription=Three%20values%20from%20your%20Firebase%20service%20account%2C%20and%20two%20different%20random%20secrets%20of%20at%20least%2032%20bytes.&envLink=https%3A%2F%2Fgithub.com%2Fefrizalde%2Fnuska%23deployment-vercel)

<a href="https://nuska.efri.day">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="./.github/readme-images/demo-still.png" />
    <img src="./.github/readme-images/demo.webp" width="100%" alt="Demo: Markdown is typed in the Nuska editor, previewed, published to a link, given an expiry time, and saved as a PDF. Three scenes then show 18 more features, covering Markdown formatting, publishing options, and safety. The features are listed below." />
  </picture>
</a>

</div>

Write Markdown, get a public URL and a secret edit key. The link is unlisted, not private: anyone who has it can read the paste. The edit key is a bearer credential that lets you edit or delete it later. No sign up, no tracking, nothing to lose but the key itself.

## Features

<details open>
<summary><h3>Markdown</h3></summary>

- Full GFM: tables, task lists, strikethrough, autolinks, footnotes
- Preview uses the same renderer as the published page
- Shiki highlighting for 24 languages, with light and dark themes and a copy button
- KaTeX math, inline and display
- Mermaid syntax rendered with Pele: viewport-lazy loading, CSS-variable themes, fullscreen, drag to pan, Ctrl/Cmd+wheel to zoom, and keyboard `+`, `-`, `0`, and arrow controls. Diagram links and images are disabled; SVG output is sanitized with DOMPurify. Each diagram is limited to 50 KiB UTF-8 source, 500 edges, and 4,000,000 SVG characters.
- Sanitized output only. No raw HTML, scripts, or embeds
- HTTPS images with lazy loading and no referrer leakage

</details>

<details open>
<summary><h3>Publishing</h3></summary>

- No accounts. An edit key is generated per paste, shown once
- Custom slugs, or a smart slug built from your title
- Expiry: 1 hour, 1 day, 7 days, 30 days, or never
- Live countdown on pastes with an expiry
- Save as PDF through the browser's print window, with selectable text and drawn diagrams
- Raw Markdown at `/your-paste/raw`
- Draft autosave to your browser, restored on reload
- Edit or delete a paste with its edit key until it expires
- `/mine` lists pastes you chose to remember in this browser
- Link previews with the paste's title and opening text
- Light, dark, and system themes
- Up to 512 KiB of Markdown per paste

</details>

<details open>
<summary><h3>Safety</h3></summary>

- Edit keys are hashed server side and never put in URLs
- Rate limits on publishing, editing, deleting, previews, and wrong edit keys. Production refuses these requests if the limiter isn't configured
- Optional Cloudflare Turnstile on publish
- Rendering has a time limit. Markdown that is too complex to format is shown as plain text
- `noindex` on every paste, and a CSP that blocks outside scripts, frames, and plugins except Turnstile
- No analytics or ads. Images in a paste load from their own hosts, and Turnstile loads from Cloudflare when enabled

</details>

## How it works

1. Write in the editor at `/new`. Preview uses the same renderer as published pages.
2. Publish. You get a URL and a 43 character edit key.
3. Share the URL. Keep the key somewhere safe; it cannot be recovered.
4. Edit or delete later at `/your-paste/edit` with the key.

## Local setup

Install Bun 1.3.13, Node.js 24, and Java 21 (the Firebase emulator needs JDK 21+; if `java -version` shows an older JDK, set `JAVA_HOME` to your JDK 21 install and prepend its `bin` to `PATH`).

```bash
bun install --frozen-lockfile
bun run check          # lint, typecheck, unit tests
bun run build
```

Local `.env` for emulator-backed development:

```env
FIREBASE_PROJECT_ID=demo-nuska
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
APP_URL=http://localhost:3000
EDIT_KEY_PEPPER=<at least 32 random bytes>
```

The demo project ID prevents accidental live Firestore access. Start the emulator with `bun run firebase:emulator`, or run `bun run firebase:emulator:exec` to run integration tests against it (`bun run test:integration` when an emulator is already running). E2E: install browsers once with `bunx playwright install chromium`, then `bun run test:e2e` (spins up `bun run dev` itself).

## Deployment (Vercel)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fefrizalde%2Fnuska&project-name=nuska&repository-name=nuska&env=FIREBASE_PROJECT_ID%2CFIREBASE_CLIENT_EMAIL%2CFIREBASE_PRIVATE_KEY%2CEDIT_KEY_PEPPER%2CRATE_LIMIT_SECRET&envDescription=Three%20values%20from%20your%20Firebase%20service%20account%2C%20and%20two%20different%20random%20secrets%20of%20at%20least%2032%20bytes.&envLink=https%3A%2F%2Fgithub.com%2Fefrizalde%2Fnuska%23deployment-vercel)

Before you click, set up Firebase:

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com).
2. Under Build → Firestore Database, create a database in Native mode.
3. Under Project settings → Service accounts, generate a private key. Keep the JSON file private.

The button copies the repo to your GitHub account and asks for the three Firebase values and two secrets. Run this twice to make the secrets:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

You can also import the repo yourself. Either way, these are the variables:

- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`: service-account JSON from Firebase Console → Project settings → Service accounts. Keep the private key's `\n` escapes.
- Optional on Vercel: `APP_URL`, your canonical HTTPS origin. Without it, the app uses the project's Vercel production domain. If publishing fails, set `APP_URL` or turn on **Enable access to System Environment Variables** in the project settings.
- `EDIT_KEY_PEPPER`, `RATE_LIMIT_SECRET`: two independent ≥32-byte random secrets.
- Optional: `ADMIN_PASSWORD`, a separate random password of at least 32 bytes. Without it, production admin sign-in is disabled.
- Optional: `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` (both or neither).
- Do **not** set `FIRESTORE_EMULATOR_HOST` in production.
- Rate limits use the client IP from `X-Forwarded-For`, which Vercel sets. If you host it elsewhere, run it behind a proxy that overwrites that header.

Rate limiting stores fixed-window counters in a `rate_limits` collection; enabling Firestore TTL on the `expiresAt` field is optional cleanup, windows self-expire logically.

Production write/preview endpoints fail closed (503) if `RATE_LIMIT_SECRET` or Firebase credentials are missing.

## Admin panel

Open `/admin` to list published paste metadata and permanently remove a paste. The list is private and does not show Markdown source or edit keys. Sign-in attempts are rate limited, and sessions expire after one hour. With the local Firestore emulator, the default password is `2202`. Production requires `ADMIN_PASSWORD` and `RATE_LIMIT_SECRET`; the local default is never accepted there.

Signed-in admins can change their password from the admin panel. The new password is stored as a salted scrypt hash in Firestore, and changing it signs out all admin sessions. To recover access, replace `ADMIN_PASSWORD` with a new random value of at least 32 bytes in Vercel and redeploy production. This resets the in-app password and invalidates existing sessions.

## Docs

- `SPEC.md`: product and engineering requirements: routes, data, rendering, security, UX, operations
- `ROADMAP.md`: V1 stages with acceptance gates, plus the V1.1/V2 backlog
- `AGENTS.md`: rules for coding agents working in this repository
- `.env.example`: every variable, no credentials

## Contributing

Pull requests are welcome. For major changes, open an issue first to discuss what you want to change. Run `bun run check` and `bun run firebase:emulator:exec` before submitting.

## License

[MIT](LICENSE) · © 2026 efri.day
