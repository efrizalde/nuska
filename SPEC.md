# Anonymous Markdown publishing — product and engineering spec

Status: implementation handoff, 25 September 2026. Product name: **Nuska**; no domain availability or trademark check is implied. This document consolidates the product discussion into an implementable contract. `ROADMAP.md` controls scope; `AGENTS.md` controls how a coding agent works on this repository.

## 1. Product goal

Build a fast, readable, Rentry-like place to write, publish, and share Markdown with no account. Treat it as a **Markdown publishing engine with an anonymous paste UX**. The order of product priorities is reading, writing, sharing, safety, speed, then administration. Avoid a generic dashboard experience.

The author creates a paste, receives a public URL and a secret edit key, and can later edit or delete it with that key. Readers only need the URL. Loss of the key means loss of edit access: there is no identity proof, reset, or support recovery. The product starts with **unlisted** pastes: any person with the URL can read them. Unlisted is not confidential or encrypted and should not be described as private.

Stack agreed in the discussion: Next.js App Router (Next.js 16 was the proposed starting point), TypeScript, Bun (package manager and script runner), Vercel, Firebase Admin SDK on the server, Firestore, CodeMirror 6, unified with remark/rehype, Shiki, KaTeX, Mermaid, Tailwind, Zod, Vitest, Playwright, and a Firestore emulator. Check package/version compatibility when implementing. Do not need accounts, Redis, search, object storage, or background workers for V1.

## 2. Routes and user journeys

| Path | Behavior |
| --- | --- |
| `/` | Landing/create entry point; show the product purpose and clear create action. |
| `/new` | Create editor with optional title and custom slug, Markdown editor, preview, optional expiry, and collapsed advanced options. |
| `/:slug` | Server-rendered published page with readable Markdown and actions for raw, copy, edit, and sharing. |
| `/:slug/raw` | Plain UTF-8 source Markdown as `text/plain; charset=utf-8`, `X-Content-Type-Options: nosniff`, and `Content-Disposition: inline`. |
| `/:slug/edit` | Editor for authors with a locally stored key or a key they enter. |
| `/mine` | List slugs saved in *this browser*, fetching only those slugs individually. No server-side ownership claim. |
| `/about` | Explain unlisted links, edit-key responsibility, and the supported Markdown contract. |
| `POST /api/pastes` | Create paste and reveal a fresh edit key in this response only. |
| `POST /api/markdown/preview` | Render a bounded Markdown source using the same server renderer as published pages; return sanitized preview markup, never a paste edit key. |
| `GET /api/pastes/:slug` | Read this known slug for the browser editor/`/mine`; never return hashes or credentials. Enforce expiry. |
| `PATCH /api/pastes/:slug` | Update an existing paste using `X-Paste-Edit-Key`. |
| `DELETE /api/pastes/:slug` | Delete an existing paste using `X-Paste-Edit-Key`. |

The browser must never put an edit key in a URL, query parameter, HTML page, analytics event, or logs. Avoid caching any response containing the key. Do not include a full list or search endpoint for anonymous pastes. Route static paths must take precedence over slugs; reserve them in slug validation as well.

### Create flow

Optional title (maximum 200 characters), optional custom slug, source Markdown, and optional expiry. Generate a short, high-entropy URL-safe slug when none is given; on collision, retry a bounded number of times. Enforce the same validation at the API and service levels. Create atomically in Firestore (`transaction.create` or an equivalent create-if-absent operation); never implement a separate read followed by an unprotected write. Custom slug collisions return 409. Never silently change a requested custom slug.

On success show the canonical URL and edit key once, plus Copy URL, Copy edit key, and Open paste. Explicitly explain that loss of the key prevents future edits. Offer a button to save the key in this browser; store it only on explicit activation. Show a saved confirmation with a brief checkmark animation only after successful storage, offer a separate Remove action, and respect reduced-motion preferences. If storage fails, keep the action available and explain how to keep the key safe. A create success clears the corresponding new-paste local draft only after the request succeeds.

The create response can contain `{slug, url, editKey}` plus safe metadata. `GET` returns public `{slug, title, content, createdAt, updatedAt, expiresAt}` for a known URL; it must omit `editKeyHash`. `PATCH` returns only safe paste data and does not issue a new key. Keep response contracts typed and tested. Do not treat knowledge of a slug as proof of edit rights.

### Slug contract

Recommended custom slug validation: 3–80 characters, lowercase ASCII letters, digits, and interior hyphens; no leading/trailing hyphen. Normalize user input to lowercase before validation only if the UI explains it; otherwise reject invalid input consistently. Use one shared validator in create, read, and routes. Reserve at least `api`, `new`, `mine`, `about`, `edit`, `raw`, `admin`, `login`, `logout`, `signup`, `register`, `settings`, `dashboard`, `robots`, `robots.txt`, `sitemap`, `sitemap.xml`, `favicon.ico`, and any other actual/static route or Next.js metadata route. Slugs are immutable after creation. Generated slugs derive from the title (or the first Markdown heading when no title is given): lowercase alphanumeric with interior hyphens, max 64 chars, minimum 3. On collision the timestamp suffixes `YYYYMMDD-HHmm` then `YYYYMMDD-HHmmss` (UTC) are tried before falling back to a random 20-hex-character slug from 80 random bits; custom slugs never change on collision. When the title is omitted it is derived from the first `#`–`######` heading in the source.

### Edit/delete flow

Read a saved key from this browser or request one from the author. Server verifies it for every mutation. An author may update content, title, or expiry while the paste is unexpired; an expired paste cannot be revived. Check the key and expiry against the current record inside the same Firestore transaction as an update or delete so a concurrent delete, expiry change, or mutation cannot be overwritten. Delete is permanent and should have a clear confirmation. On successful deletion, remove the local saved key and local edit draft. Do not promise recovery.

### Status/error behavior

| Situation | HTTP/result |
| --- | --- |
| Unknown or deleted slug | 404. Do not disclose deletion history. |
| Expired paste still in storage | 410 for raw/API reads; show a clear, noindex expired state on the published page. Return HTTP 410 there only if the chosen Next.js route can do so without losing server-rendered article behavior. |
| Invalid or missing edit key | 403 for edit/delete; be consistent and avoid key-existence hints. |
| Requested custom slug already exists | 409. |
| Markdown exceeds 512 KiB UTF-8 | 413. Measure bytes, not JavaScript characters. |
| Validation failure | 400 with a safe field-level error. |
| Rate limit | 429 with a useful retry indication if supported. |
| Unexpected error | 500 with no credentials, paste content, or key in response/logs. |

## 3. Storage, services, and authorization

Firestore collection `pastes/{slug}`. Draft record shape (adjust exact timestamp representation in one repository adapter):

```ts
type PasteRecord = {
  slug: string;
  title: string | null;
  content: string;                // canonical Markdown source
  visibility: 'unlisted';         // public listing is a later version
  editKeyHash: string;            // never return in read DTOs
  createdAt: Timestamp;
  updatedAt: Timestamp;
  expiresAt: Timestamp | null;
  renderVersion: number;
};
```

`renderVersion` is an optional explicit compatibility marker if renderer changes require one; do not overbuild revision storage. Store source, not generated HTML. Reads must not update `updatedAt`, `lastViewedAt`, or a view counter. In future, independent `pasteRevisions/{id}`, `users/{uid}`, and `reports/{id}` collections can be added when needed.

Expose a narrow `PasteRepository` interface (`create`, `getBySlug`, `update`, `delete`) with a Firestore implementation and an in-memory fake for service tests. Put authorization, expiry rules, slug validation, and size checks in domain/service functions rather than in React or route handlers. For updates/deletes, have the service provide a guard that the repository runs on the current record inside the write transaction; the fake must honor the same contract. Do not authorize with a separate read followed by a write. Never send Firebase Admin credentials or privileged SDK operations to the browser. Firestore rules should deny direct client reads/writes if Admin is the only access path.

Generate 256 random bits for each edit key with a cryptographic RNG. Return raw key once. Store only `HMAC-SHA-256(EDIT_KEY_PEPPER, rawEditKey)`; a plain SHA hash of a high-entropy key could be sufficient, but the agreed design uses a server-held pepper. Compare fixed-length digests in constant time. Losing/rotating the pepper invalidates existing keys unless a migration/rotation plan is added. Never log key or full Markdown. Use `X-Paste-Edit-Key` on writes and appropriate `Cache-Control: no-store` on secret responses. A local browser key is convenience, not transferable identity.

### Expiration

Optional: never, 1 hour, 1 day, 7 days, 30 days. Record the absolute expiry timestamp on create. Treat expiry as effective at the time of every published/raw/API read and every mutation, regardless of when Firestore TTL physically removes the record. Firestore TTL can clean up later; it is not access control. After TTL removes a record, return 404 rather than keeping tombstones just to preserve 410. Server-generated metadata should also respect expiry. Never expose an expired paste through raw or paste-read APIs; preview renders submitted source only and must not look up stored pastes.

### Rate limiting and bot protection

Define a small `RateLimiter` interface with actions `paste:create`, `paste:update`, `paste:delete`, `markdown:preview`, and `edit-key:failure`. Use a no-op only for local development/tests. Production create/edit/delete, preview rendering, and failed-key attempts must have a real effective limit before public launch. HMAC IP identifiers with a separate rate-limit secret if stored in an external/ephemeral limiter; avoid permanent raw-IP logging. Support optional Cloudflare Turnstile for suspicious create/write traffic, verify tokens server-side, and do not mark a placeholder integration as protection. Provider selection and concrete thresholds are implementation decisions to record. Never create an unprotected public API/CLI advertisement ahead of effective anti-abuse controls.

## 4. Markdown rendering contract

Use **one centralized renderer/configuration** for published Markdown and preview, with the smallest possible browser-only island for Mermaid and editor interactivity. Published content should arrive as useful server-rendered HTML to browsers and crawlers; do not require client-side JavaScript for the article text, headings, tables, code, or math. Preview uses `POST /api/markdown/preview` to call the same server renderer, parser, plugins, security policy, typography, heading ID behavior, and code fence handling as published pages. Bound submitted Markdown to the paste byte limit and the total request body to a small overhead above it, rate-limit the public render endpoint, and sanitize any HTML returned to the editor before insertion. The implementation must verify preview/published parity.

Support headings, emphasis, strikethrough, blockquotes, lists, rules, safe links and remote images, GFM tables and task lists, footnotes, fenced code, inline `$...$` and display `$$...$$` math, and `mermaid` fences. UTF-8 must accept Indonesian text, emoji, Japanese, Arabic, Chinese, etc. Keep Markdown content <=512 KiB UTF-8. Prefer a single `MarkdownRenderer` contract accepting source and context, not caller-controlled `allowUnsafeHtml` flags.

Recognize bare `<br>`, `<br/>`, and `<br />` tags (case-insensitive) as line breaks, including inside table cells. Convert only these exact, attribute-free tags into renderer-generated break elements; do not parse arbitrary HTML. Escaped tags and tags inside code stay literal.

As an extension to GFM, preserve unescaped pipes inside balanced, single-line backtick code spans in table headers and body cells, including JSON. Match equal-length backtick delimiters and preserve existing `\|` escapes. Ordinary pipes outside code spans remain column separators; quotes alone do not protect them. Apply this in the shared parser for preview and publication without changing stored or raw Markdown, non-table code, or fenced code.

Pipeline: one unified/remark/rehype processor for published HTML and preview, with `remark-gfm`, later `remark-math`/`rehype-katex`, heading IDs, centralized URL handling, and `rehype-sanitize` before serializing. Next.js 16 rejects `react-dom/server` inside the App Router build, so both contexts use the same sanitized HTML output rather than maintaining separate React and HTML parsers. Check plugin compatibility/order and explicitly allow only the class/attributes KaTeX and syntax highlighting actually need. Do not enable `rehype-raw` or MDX. Never insert untrusted source or highlighted output as raw HTML; only insert markup generated from the sanitized tree. Disallow arbitrary user HTML, scripts, style, custom CSS, iframes, embedded React, HTML widgets, SVG scripts, and unsafe URL schemes (`javascript:`, `data:` links, etc.). Test real hostile Markdown with harmless expected rendering still preserved. Disallow unsupported image protocols; external image URLs may leak reader referrer/IP to their original host, so use native `<img loading="lazy" referrerPolicy="no-referrer">` with responsive max-width and a safe URL policy. Do not automatically proxy arbitrary images through Next Image.

External links can use `target="_blank" rel="noopener noreferrer"`; internal anchors (`#install`) and same-site paths should navigate within the page/site. Stable heading IDs use a `user-content-` prefix against DOM clobbering, with duplicates as `user-content-hello`, `user-content-hello-1`, etc.; use the exact same slugger for TOC and copy-link behavior when those features arrive. Copy-heading-link is a small optional polish item.

### Code blocks

Use Shiki for syntax highlighting with a cached singleton highlighter on the server, not initialization per fence. Load a limited common language set: `text`, `bash`, `shell`, `javascript`, `typescript`, `jsx`, `tsx`, `json`, `yaml`, `toml`, `css`, `html`, `markdown`, `python`, `go`, `rust`, `java`, `c`, `cpp`, `csharp` (including `c#`/`cs` aliases), `php`, `sql`, `dockerfile`, `nginx`; gracefully escape/fallback to plaintext for unknown labels. Each code fence is a single frame with a language indicator and integrated header Copy control. Generate both light and dark token palettes on the server; theme switching uses CSS without re-rendering source. Keep code surfaces and token contrast consistent with the active theme, and copy exact source text without header labels. Copy success/failure must be accessible. Design the parser so `title="server.ts"` code fence metadata can be added later, but do not need line highlighting in V1. Never interpret highlighted output as unsanitized user HTML.

### Math and diagrams

Rendering is synchronous after highlighting languages load, and runs under a time limit that grows with source size. Over the limit, or when nesting overflows the parser, show the escaped source with a short notice. Highlight at most 256 KiB of code per document. Keep rendered HTML in a bounded in-memory cache keyed by a hash of the source; expiry and access checks always run before it is read.

KaTeX handles inline and block math in both published and preview. Cap unusually large math expressions or otherwise enforce a measured render budget if abuse becomes a problem.

Mermaid is a small client component. Initialize with `securityLevel: 'strict'` and an appropriate theme. Limit each Mermaid block to 50 KiB of UTF-8 source, but do not impose a diagram-count cap. Pastes with 1,000 small diagrams are eligible within the overall 512 KiB paste limit; render them incrementally near the viewport rather than all at once. Escape source/errors, avoid unsafe HTML injection, show a human-readable fallback on parse errors, and let readers copy/view the source. A broken diagram must never crash the whole article. Preview responses should return inert Mermaid placeholders/source that the editor's client island renders under the same limits and security policy as published pages; do not treat server-returned HTML as permission to execute diagrams. Load Mermaid and DOMPurify only when an eligible diagram enters a 240px viewport buffer (or receives keyboard focus). Render diagrams serially because Mermaid configuration is global. Theme changes invalidate cached diagram output but only queue near-viewport diagrams; off-screen diagrams update when approached. Browsers without IntersectionObserver use scroll/resize detection throttled through requestAnimationFrame, keeping rendering near-viewport rather than eagerly rendering the whole document. Keep source and Copy controls available for oversized diagrams, with a specific size notice. Match Mermaid's internal text limit to the 50 KiB source-byte cap, and prevent diagram directives from overriding application security, limits, HTML-label policy, logging, or theme configuration. Do not render diagrams in the server process with unrestricted user code execution.

## 5. Reading, editor, and browser-local UX

Published page: simple header with site name and actions (Raw, Edit, Copy URL, Save as PDF); time left before expiry and update time; article width about 800–900px, good typography, readable code blocks, dark/light/system theme. Avoid admin-dashboard chrome. Ask the owner for brand direction (mood, palette, typography, and any logo) before building the UI; use a text-only Nuska wordmark until an asset is approved. Mobile reading must reflow tables and code without breaking the viewport. For sufficiently long documents (roughly >=3 headings), a collapsible table of contents is a V1.1 enhancement, not a prerequisite for launch.

The expiry countdown is informational; the server stays the authority. When it reaches zero, the open page asks the server again so expired content is replaced. Save as PDF uses the browser's print window and a light print stylesheet, after loading images and Mermaid diagrams that normally wait for scrolling. It adds no server-side PDF renderer.

Create/edit editor: optional title, slug input for new pastes, CodeMirror Markdown editor, live preview, byte count, Create/Save button, collapsed expiry options. Use full-width Text, Preview, and How tabs on desktop and mobile, following the owner's October 2026 design direction; never show editor and preview side by side. Preserve keyboard navigation and accessible names. Suggested shortcuts: Ctrl/Cmd+S save or create; Ctrl/Cmd+Shift+P toggle preview; Ctrl/Cmd+B/I bold/italic, if toolbar commands are implemented. A small formatting toolbar can follow basic editor work.

Save drafts *locally* with keys `mdpaste:draft:new` and `mdpaste:draft:edit:<slug>` (prefix can be renamed with brand). Include updated timestamp and input fields. Local draft autosave never submits an edit to the server. On reload restore draft with a clear choice when it conflicts with saved content; use a `beforeunload` warning for unsaved changes. Local storage can fail or be cleared, so fail gracefully. Draft only clears after successful save/create.

Locally saved edit-key store may have a versioned form:

```json
{"version":1,"pastes":{"example":{"editKey":"secret","savedAt":"2026-09-25T00:00:00Z"}}}
```

Warn that browser storage contains the bearer secret and can be lost/available to someone with this browser profile; do not claim it is a secure account. `/mine` lists saved slugs after fetching their public metadata one at a time, and removes stale/deleted ones carefully. No endpoint returning every paste "owned" by an anonymous browser. If the author chooses not to store the key, support manual key entry for later edits.

On errors show distinct not found and expired pages, clear field errors, and invalid-key states. The expired page should not show stale article content or metadata; Next.js page components may not support setting HTTP 410 directly, so verify the actual status rather than assuming it. Raw/API 410 responses are required while the document still exists. Unlisted explanation should read: **Anyone with the URL can view this paste; it will not appear in public listings.** Do not imply that `noindex` prevents someone with the URL from reading or sharing it.

## 6. Metadata, robots, caching, and HTTP

Document title: `{title} · Nuska` or `{slug} · Nuska`; if metadata description is needed, derive a short safe plaintext excerpt, omitting sensitive-looking content as appropriate. Unlisted published pages should emit `noindex,nofollow`; do not enumerate unlisted slugs in robots.txt. robots.txt can disallow `/api/` and `/mine` as a coarse crawler hint. Apply matching noindex behavior to relevant edit/mine routes. A public-indexed visibility option/listing belongs to a later scope decision.

Published pages are server-renderable. Correctness after edit/delete and expiry must be immediate or have explicitly tested invalidation; time-based expiry cannot rely on a cached page outliving its timestamp. Cache by `paste:${slug}` with invalidation on update/delete if framework primitives make it straightforward; otherwise use no stale page cache at first. Do not accidentally cache create/edit-key responses. Raw endpoint should work with `curl https://example.com/example/raw` and return original Markdown unchanged. An alternative `/foo.md` URL is a later idea; use only `/foo/raw` initially.

Target a restrictive CSP over time: `default-src 'self'`, `object-src 'none'`, `frame-src 'none'`, `base-uri 'self'`, `form-action 'self'`; constrain scripts, fonts, images, and styles after measuring Next.js/KaTeX/Mermaid needs. Do not paste a CSP that silently breaks the app. Disable frame embedding unless needed.

## 7. Environment, operations, and tests

`.env.example` lists Firebase project ID, client email, private key, `APP_URL`, `EDIT_KEY_PEPPER`, emulator host, optional Turnstile site/secret keys, and a separate limiter secret/provider config. Never commit `.env.local` or production credentials. Validate server env at startup/first server initialization with Zod and a useful error; avoid importing strict production validation in build-only/client paths. Firebase private keys may arrive with escaped newlines and can be normalized via `replace(/\\n/g, '\n')`. `NODE_ENV` is set by runtime, not a required user secret. Have separate production/development env checks and fail closed on missing production secrets or limiter setup.

Recommended scripts: `bun run dev`, `bun run build`, `bun run start`, `bun run lint`, `bun run typecheck`, `bun run test`, `bun run test:watch`, `bun run test:e2e`, `bun run firebase:emulator`, and `bun run check` (lint, typecheck, unit tests). Use Bun for installation and scripts; run Next.js and Firebase Admin on Node.js and the Firebase emulator on Java unless runtime compatibility is verified separately. Run a Firestore emulator locally using `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`; keep integration tests separate from domain tests. CI should use `bun install --frozen-lockfile` and run lint, typecheck, unit tests, and build; add stable E2E when the emulator/test environment is ready. Tests should cover collisions, expiry before and after record removal, byte limits, key checks and concurrent mutations, preview/published parity, safe Markdown fixtures, and the create→edit→raw→delete lifecycle. Use an in-memory fake for quick domain tests, emulator for Firestore transaction integration, and Playwright for a small user journey. Test both plain ASCII and multilingual/emoji source.

Structured logs can include event name, slug, status, and duration; never edit keys, Firebase credentials, full source Markdown, IP addresses, or request bodies. Ship a small server-only maintenance CLI to delete an abusive/leaked paste (no admin UI). A `Report abuse` mailto link can be added once a real contact address is configured; do not fabricate an abuse mailbox.

## 8. Deployment and cost shape

Vercel hosts Next.js; server runtime calls Firestore with Firebase Admin credentials; optional Turnstile protects suspicious writes. Keep the topology simple. Cost drivers are Vercel invocations/bandwidth and Firestore document reads/writes/storage. Do not mutate Firestore on every read for views or `lastViewedAt`. Introduce more services only for measured needs.

### Proposed repository layout

Use one Next.js app, not separate frontend/backend packages. App files handle routing; `lib/pastes` owns validation and the service/repository boundary; `lib/markdown` owns the shared server renderer; browser-only editor, local storage, and Mermaid code stay out of server libraries.

```text
.
├── AGENTS.md, README.md, ROADMAP.md, SPEC.md
├── .env.example, .gitignore, package.json, bun.lock
├── firebase.json, firestore.rules
├── src/
│   ├── app/
│   │   ├── page.tsx, new/page.tsx, mine/page.tsx, about/page.tsx
│   │   ├── [slug]/page.tsx, [slug]/edit/page.tsx, [slug]/raw/route.ts
│   │   ├── api/pastes/route.ts, api/pastes/[slug]/route.ts
│   │   └── api/markdown/preview/route.ts
│   ├── components/editor/, components/markdown/, components/paste/
│   └── lib/
│       ├── env.ts, firebase/admin.ts
│       ├── pastes/            (model, validation, service, repository, Firestore adapter)
│       ├── markdown/          (shared server renderer and safe URL/code policy)
│       └── security/          (edit keys, rate limiter, optional Turnstile)
├── scripts/                  (maintenance CLI when needed)
├── tests/unit/, tests/integration/, tests/e2e/
└── .github/workflows/        (CI when tests and build exist)
```

This tree is a map, not a list of files to scaffold up front. Add directories and framework/config files only when a stage needs them. Keep in-memory repository fakes for tests out of production imports, and put browser-local storage utilities beside the editor or `/mine` instead of importing server code into client components.

## 9. Explicit exclusions and later ideas

**Outside V1:** accounts, OAuth, private/encrypted/password-protected pastes, file or image uploads, raw HTML/MDX, arbitrary CSS or JS, social embeds/iframes, public directory/search, revision history, collaboration, domains, permanent view counters, public API tokens, a CLI, and an admin dashboard. A simple fork action that preloads `/new` without carrying edit rights is a potential V1.1 item.

**V1.1 candidates:** safe themes (default/paper/GitHub/terminal), allowlisted front matter (`title`, `description`, `theme`, `toc`), collapsible TOC, richer toolbar, `.md` export, QR sharing, better Mermaid controls, revisions, fork, optional public listing. Treat these as choices to revisit, not unrequested work. **V2 candidates:** accounts, private/encrypted pastes, uploads and blob storage, custom domains, API tokens/CLI, folders, search, teams, collaboration, webhooks. See `ROADMAP.md` for phase gates.
