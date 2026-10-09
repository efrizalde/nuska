# Roadmap and acceptance gates

**Nuska** is the product name. Implement the V1 product contract in `SPEC.md`; future ideas below are outside the current build.

## V1 scope

- Anonymous creation with generated/custom slug; title, source Markdown, optional expiry, unlisted sharing.
- Cryptographic edit key returned once; edit, delete, raw Markdown, and locally saved keys in `/mine`.
- CodeMirror editor, live renderer-matched preview, responsive layout, local drafts and unsaved-change protection.
- GFM, task lists, tables, footnotes, Shiki code, KaTeX math, Mermaid diagrams; safe links/images, hostile Markdown isolation.
- Dark/light/system preference, useful metadata and `noindex` for unlisted pages.
- Server-only Firebase Admin + Firestore emulator; service/repository separation.
- Effective production write, preview, and failed-key rate limits; optional verified Turnstile challenge for suspicious traffic.
- Tests, CI, production build, Vercel configuration and documented environment setup.

## Implementation order and inspectable checkpoints

| Stage | Status | Work | Gate / deliverable |
| --- | --- | --- | --- |
| 1 | Done | Bootstrap Next.js/TypeScript/Bun, lint/test scripts, `.gitignore`, `.env.example`, emulator config. | Project starts, ignores local secrets, and has a reproducible basic CI check. |
| 2 | Done | Domain model, Zod validation, slug rules, expiry, byte limit, repository interface, in-memory fake. | Domain tests pass with no Firebase credentials. |
| 3 | Done | Firebase Admin server init and Firestore repository; atomic create/mutation contract and emulator tests. | **Checkpoint 1:** layout review. **Checkpoint 2:** create/read/update/delete via emulator, duplicate slug conflict and concurrent mutation behavior verified. |
| 4 | Done | Local-only HTTP create/read/raw routes, status mapping, and service rules; do not expose mutation routes without authorization. | Curl/emulator create/read/raw succeeds with correct statuses, including expiry; production writes fail closed until stage 14. |
| 5 | Done | Generate/hash/verify 256-bit edit keys; add authenticated edit/delete routes with no secret leakage. | **Checkpoint 3:** full CRUD lifecycle, wrong-key, and key-storage regression tests pass. |
| 6 | Done | Central safe Markdown renderer and bounded preview endpoint with GFM/footnotes; fail closed in production until a real limiter is configured. | Harmful Markdown fixture neutralized; article SSR and preview response match. |
| 7 | Done | Cached Shiki highlighting, graceful unknown language fallback. | Code block examples render/escape safely. |
| 8 | Done | KaTeX math. | Inline and block math display in both contexts. |
| 9 | Done | Mermaid client island with viewport-lazy imports/rendering, serial rendering, near-viewport theme refresh, strict security, retry states, size notices preserving copyable source, pinch/drag zoom, and theme-aware ER/flowchart palettes. No diagram-count cap; large collections render incrementally. | **Checkpoint 4:** all supported Markdown renders safely; invalid diagram leaves page usable. |
| 10 | Done | CodeMirror editor, live preview, full-width Text/Preview/How tabs on all screen sizes; owner-requested glass/water design and shared article typography. | Create and edit flows work by mouse and keyboard. |
| 11 | Done | Local drafts (`nuska:draft:new`, `nuska:draft:edit:<slug>`) autosaved and restored with a conflict choice; `/mine` lists browser-saved pastes with per-slug metadata fetch, stale marking, and forget; opt-in key storage checkbox on publish; edit page prefills saved keys. | **Checkpoint 5:** reload keeps drafts and known pastes; no implicit server edits. |
| 12 | Done | Expired published-page UX, API/raw 410 coverage, and physical-removal/not-found regression coverage. | Raw/API reads return 410 while expired records exist, published pages show noindex expired state, and TTL-removed records return 404. |
| 13 | Done | Security headers + CSP via `next.config.ts` (self + Turnstile hosts, no user HTML surface), `robots.ts` disallowing api/mine/edit/raw routes, noindex metadata on unlisted pages, no server-side logging of keys or source. | No key/credential/source leaks; hostile Markdown tests pass. |
| 14 | Done | Firestore fixed-window limiter keyed on HMAC'd client IP (`rate_limits` collection); actions `paste:create/update/delete`, `markdown:preview`, `edit-key:failure` with lockout check; dev falls back to in-memory limiter; production fails closed without `RATE_LIMIT_SECRET`; optional server-verified Turnstile on create. | Production writes, failed-key attempts, and preview rendering cannot run under a no-op limiter. |
| 15 | Done | Glass/water design, shared reading typography, responsive tabs, persisted three-icon system/light/dark switcher with OS sync, icon actions, compact create-page layout, icon-only reader actions, `/about`, branded 404/error states. | Owner-provided visual direction reviewed; mobile article and editor usable. |
| 16 | Done | Unit/integration tests, CI, and a Playwright smoke journey (create → view → raw → delete) via `bun run test:e2e`. | **Checkpoint 6:** lint, typecheck, tests, and build pass. |
| 17 | Done | Zero-config Next.js deploy; README documents required Vercel env vars, Firestore Native-mode prerequisite, and fail-closed behavior without `RATE_LIMIT_SECRET`. | Deployable with user-provided Firebase/Vercel credentials, without secret values in git. |

Work through stages with small focused commits if git is configured. Example commit subjects: `chore: bootstrap Next.js app`, `feat: add paste domain`, `feat: implement Firestore repository`, `feat: secure anonymous edits`, `feat: render safe Markdown`, `feat: add Markdown editor`, `test: cover paste lifecycle`, `chore: configure deployment`. Do not make one huge application commit. Do not claim a stage is verified before running the checks it names.

## V1.1 backlog (do not implement by default)

Safe presentation themes; allowlisted front matter; automatic collapsible TOC; improved formatting toolbar; download/export `.md`; QR link sharing; richer Mermaid controls; revision history; fork/copy-to-new without edit ownership; optional public listing. Decide the public/indexing behavior explicitly before exposing visibility controls.

## V2 backlog (do not implement by default)

Accounts and OAuth; confidential/encrypted/password-protected pastes; uploads and blob storage; user domains; public API tokens and CLI; collections; full-text search; teams and live collaboration; webhooks; revision diffs. A future CLI could upload a Markdown file and return its paste URL, but anonymous API abuse protection must precede promotion.

## First prompt for a device coding agent

> Read `AGENTS.md`, `SPEC.md`, and `ROADMAP.md`. Implement roadmap stages 1–3 only, including tests against the Firestore emulator. Stop at the stage-3 checkpoint with a concise summary of code changes, commands/results, and decisions that need review. Do not implement V1.1 or V2.

After inspection: ask it to continue stages 4–6, then 7–9, and so on, keeping the same gates.
