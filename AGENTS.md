# Repository instructions for coding agents

Read `SPEC.md` and `ROADMAP.md` before architectural or scope decisions. This is an anonymous Markdown publishing system using Next.js App Router, Vercel, Firebase Admin (server only), and Firestore. The product name is **Nuska**; do not assume a domain has been registered.

## Priorities

1. Security and protection of edit keys / server credentials.
2. Correctness, especially expiry, authorization, slug creation, and renderer safety.
3. Simple domain/services/repository boundaries.
4. Markdown quality and reading experience.
5. Speed, accessibility, and UI polish.

## Implementation rules

- Only implement the agreed V1 and the stages the user explicitly assigned. `ROADMAP.md` lists V1.1/V2 as future scope.
- Never accept or render arbitrary raw HTML, MDX, JS, user CSS, arbitrary embeds, or user-supplied React.
- Never expose Firebase Admin credentials, edit keys, stored hashes, secret env values, or full source content in logs/analytics. Edit keys never go into URLs.
- Route handlers delegate validation/domain rules to services. All Firestore access goes through the repository adapter. No direct client-side Firestore SDK access.
- Prefer Server Components for published content. Isolate interactive editor and Mermaid behavior to client components.
- Use one safe Markdown parsing/rendering contract for editor preview and published pages. Bound and rate-limit public preview rendering; escape/sanitize any highlighted or diagram output.
- Create slugs atomically; perform edit-key verification, expiry checks, and mutations in one repository transaction. Enforce byte caps and validation in services/API boundaries.
- Dev fake/no-op rate limiting is only for development/tests. Production write and preview endpoints must fail closed without an effective limiter.
- Check `.env.example` for variable names. Ignore local secrets in Git; never commit `.env.local`, Firebase keys, generated credentials, or real paste edit keys.
- Make focused commits for major stages when working in a git repo; do not alter user git history unnecessarily.

## Verification and reporting

At relevant gates run `bun run lint`, `bun run typecheck`, `bun run test`, and `bun run build`. Use emulator integration tests for Firestore races and real CRUD; use focused domain and sanitizer tests for attack cases. Report what was run, failures, assumptions, and remaining work. If credentials or a deployed service are unavailable, complete everything verifiable locally and state the exact deployment prerequisite.

The My pastes browser regression runs with `bun run test:e2e --grep "saved pastes layout"`. It uses browser-local test keys and mocked paste reads, so it does not need a writable Firebase backend. The separate create/view/raw/delete smoke test still needs a writable backend.

## Website copy

Use plain, conversational English for website text, including metadata, errors, and accessible labels. Do not use em or en dashes, marketing filler, or dramatic slogans. Keep the How guide detailed and the Markdown examples intact. Check factual claims against the implementation; do not promise private or unguessable URLs, guaranteed draft recovery, or that preview text stays entirely in the browser.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
