# Roadmap and acceptance gates

**Nuska** is the product name. `SPEC.md` remains the agreed V1 contract. This roadmap preserves the completed V1 stages and proposes a sequence through V4, updated 9 October 2026.

**Direction:** anonymous publishing stays the default. Accounts arrive later as an optional convenience. Anyone can continue creating, reading, editing, and deleting an anonymous paste without signing in.

**Scope boundary:** planning a milestone does not authorize its implementation. All future milestones below are proposed, not started. Assign specific milestone IDs before coding. Conditional tracks require a separate product decision and do not block the core release.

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
| 11 | Done | Local drafts (`nuska:draft:new`, `nuska:draft:edit:<slug>`) autosaved and restored with a conflict choice; `/mine` lists browser-saved pastes with per-slug metadata fetch, stale marking, and forget; opt-in key-saving button after publishing; edit page prefills saved keys. | **Checkpoint 5:** reload keeps drafts and known pastes; no implicit server edits. |
| 12 | Done | Expired published-page UX, API/raw 410 coverage, and physical-removal/not-found regression coverage. | Raw/API reads return 410 while expired records exist, published pages show noindex expired state, and TTL-removed records return 404. |
| 13 | Done | Security headers + CSP via `next.config.ts` (self + Turnstile hosts, no user HTML surface), `robots.ts` disallowing api/mine/edit/raw routes, noindex metadata on unlisted pages, no server-side logging of keys or source. | No key/credential/source leaks; hostile Markdown tests pass. |
| 14 | Done | Firestore fixed-window limiter keyed on HMAC'd client IP (`rate_limits` collection); actions `paste:create/update/delete`, `markdown:preview`, `edit-key:failure` with lockout check; dev falls back to in-memory limiter; production fails closed without `RATE_LIMIT_SECRET`; optional server-verified Turnstile on create. | Production writes, failed-key attempts, and preview rendering cannot run under a no-op limiter. |
| 15 | Done | Glass/water design, shared reading typography, responsive tabs, persisted three-icon system/light/dark switcher with OS sync, icon actions, compact create-page layout, icon-only reader actions, `/about`, branded 404/error states. | Owner-provided visual direction reviewed; mobile article and editor usable. |
| 16 | Done | Unit/integration tests, CI, and a Playwright smoke journey (create → view → raw → delete) via `bun run test:e2e`. | **Checkpoint 6:** lint, typecheck, tests, and build pass. |
| 17 | Done | Zero-config Next.js deploy; README documents required Vercel env vars, Firestore Native-mode prerequisite, and fail-closed behavior without `RATE_LIMIT_SECRET`. | Deployable with user-provided Firebase/Vercel credentials, without secret values in git. |

Work through stages with small focused commits if git is configured. Example commit subjects: `chore: bootstrap Next.js app`, `feat: add paste domain`, `feat: implement Firestore repository`, `feat: secure anonymous edits`, `feat: render safe Markdown`, `feat: add Markdown editor`, `test: cover paste lifecycle`, `chore: configure deployment`. Do not make one huge application commit. Do not claim a stage is verified before running the checks it names.

## Release sequence

| Release | Outcome | Core dependency | Status |
| --- | --- | --- | --- |
| V1.0 verification | Prove the existing publishing system works locally and in its deployment environment. | Existing V1 implementation | Verification pending in this session |
| V1.1 | Make reading, writing, sharing, and exporting easier without accounts. | V1.0 gate | Proposed |
| V1.2 | Protect authors from stale edits and add bounded revision recovery. | V1.1; retention decision | Proposed |
| V2 | Offer optional accounts, cross-device access, and personal collections. | V1.2; ownership/session design | Proposed |
| V3 | Support automation and portable publishing through a controlled API and CLI. | V2; token/abuse controls | Proposed |
| V4 | Make the service sustainable to operate and easy to leave; add advanced publishing only where demand supports it. | V3; operating evidence | Proposed |

This is an order of work, not a calendar promise. Release dates and effort estimates need available engineering capacity and a scoped implementation plan. Ship useful minor releases instead of waiting for every conditional feature.

## Evidence and current baseline

The V1 table above records project status, not fresh proof of every gate. On 9 October 2026, local lint, typecheck, build, and a full rerun of 21 unit tests passed. The initial suite had one preview/published parity failure involving PHP highlighting, followed by successful focused and full reruns. Emulator integration, browser tests, and deployed CRUD were not rerun. Java on PATH was 17; the documented emulator prerequisite is Java 21.

Reuse these boundaries rather than rebuilding the application:

| Concern | Existing evidence | Roadmap consequence |
| --- | --- | --- |
| Paste domain | `src/lib/pastes/model.ts:1`, `src/lib/pastes/service.ts:30`, `src/lib/pastes/validation.ts:23` | Extend validated domain rules; do not put new authorization rules in UI code. |
| Atomic writes | `src/lib/pastes/repository.ts:3`, `src/lib/pastes/firestore-repository.ts:52` | Claims, revision creation, and stale-write checks must share the transaction protecting the mutation. |
| Edit authority | `src/lib/security/edit-keys.ts:3`, `SPEC.md:44` | Preserve anonymous keys. A slug or browser list never establishes account ownership. |
| Current visibility | `src/lib/pastes/model.ts:5`, `src/lib/pastes/service.ts:51`, `SPEC.md:30` | Existing and newly migrated pastes remain unlisted by default; public discovery is a separate track. |
| Rendering | `src/lib/markdown/renderer.tsx:175`, `src/lib/markdown/preview.tsx:4`, `src/components/markdown/enhance.tsx:183` | Every new rendering path uses the same safe contract, including revisions and API previews. |
| Browser state | `src/lib/local.ts:27`, `src/lib/local.ts:42`, `src/components/editor/paste-editor.tsx:133` | Drafts and saved keys remain browser-local until the user explicitly opts into account features. |
| Abuse controls | `src/lib/pastes/rate-limit.ts:9`, `src/lib/pastes/http.ts:3`, `SPEC.md:89` | Add effective limits and bounded input before exposing each new endpoint. |
| Test surfaces | `tests/integration/firestore.test.ts:58`, `tests/integration/http.test.ts:33`, `tests/e2e/smoke.spec.ts:5` | Extend domain tests, emulator races, and browser journeys alongside each milestone. |

## V1.0 verification: release confidence before expansion

**Outcome:** the existing V1 is demonstrably safe and operable. These tasks verify and repair the current scope; they add no new product features.

| ID | Work | Acceptance gate | Implementation surface |
| --- | --- | --- | --- |
| R0.1 | Reproduce the highlighting parity failure under cold and warm rendering; determine whether the tokenizer time budget causes different output. Correct the README's 32-character edit-key claim to the actual 43-character base64url value. | A regression exercises repeated preview/published rendering, preserves exact code text and escaping, and passes without weakening safety assertions. Documentation matches key generation. | `src/lib/markdown/renderer.tsx:124`, `tests/unit/markdown.test.ts:97`, `src/lib/security/edit-keys.ts:4`, `README.md` |
| R0.2 | Establish the Java 21 emulator environment; run real repository and HTTP integration gates. Add coverage for production limiter concurrency and unavailable storage if missing. | CRUD, duplicate creates, transaction retries, wrong-key writes, expired records, and physical deletion pass against the emulator. Missing production secrets or limiter failures reject protected requests. | `firebase.json`, `tests/integration/`, `src/lib/pastes/rate-limit.ts`, `.github/workflows/ci.yml` |
| R0.3 | Run browser journeys against an isolated writable backend; add edit and draft-conflict checks to the existing smoke coverage. | Publish, edit, read, raw, and delete succeed; invalid-key requests fail; failed saves preserve drafts; `/mine` and footer regressions pass at supported widths and themes. | `tests/e2e/smoke.spec.ts`, `playwright.config.ts`, `src/components/editor/paste-editor.tsx` |
| R0.4 | Document the deployment procedure, secrets ownership, datastore provisioning, basic backup/restore policy, expiry cleanup, and emergency removal. Verify operator procedures locally; record a separate staging launch gate. | Local operator removal and fail-closed checks pass; logs contain no source, keys, credentials, or raw IPs. Before public launch, staging CRUD and limiter smoke must pass with the required credentials and authorization. Missing external access is a recorded deployment prerequisite, not a block on later local development. | `README.md`, `.env.example`, `firestore.rules`, future narrowly scoped maintenance script |

**Local development exit:** R0.1-R0.3 and the local/documentation portion of R0.4 pass. **Public launch exit:** the R0.4 staging gate also passes; credentials and deployment authorization are prerequisites. Keep the anonymous journey operational before every later release.

## V1.1: better anonymous reading and writing

**Outcome:** a paste is easier to write, navigate, share, and take elsewhere. Keep the current full-width Text/Preview/How editor and glass/water visual direction.

| ID | Work | Acceptance gate | Dependencies / surface |
| --- | --- | --- | --- |
| R1.1 | Add a collapsible table of contents for documents with at least three headings and copy-heading links. Extract heading information from the existing parsed/rendered document; do not introduce another Markdown parser. | Duplicate headings, Unicode text, and links resolve to the existing `user-content-` IDs; preview and publication match; keyboard navigation works; short documents show no empty TOC. | R0; renderer, Markdown enhancer, published page |
| R1.2 | Add `.md` download and fork into a new draft. Use the existing raw contract for published downloads; fork copies source/title, never edit rights. | Download is original UTF-8 Markdown with a safe filename. Fork checks draft conflicts, submits nothing until Publish, and receives a new slug and key. Expired or deleted sources cannot be fetched. | R0; raw route, editor, local draft utility |
| R1.3 | Add a small formatting toolbar: bold, italic, link, list, and fenced code, plus advertised keyboard shortcuts. Reuse CodeMirror selection/transaction behavior. | Commands operate on selections and cursor positions without losing text; undo works; controls have accessible names; shortcuts do not interfere with normal typing. Ctrl/Cmd+S respects validation and busy state. | R0; editor, editor/browser tests |
| R1.4 | Add a small allowlisted set of reading themes while keeping site light/dark/system preference distinct. Ship only themes with owner-provided visual direction. | Theme values are validated; arbitrary CSS is rejected; text, code, math, tables, and diagram controls remain legible in both light and dark modes; old records use the default. | R1.1-R1.3; model/validation if stored, shared typography, renderer palette tests |

**Exit:** all selected core gates pass with unchanged anonymous authorization, size limits, and renderer safety. QR sharing is optional polish after these gates, not a release prerequisite.

**Deferred within V1.x:** front matter until there is a concrete need beyond existing title/theme fields. If added, specify an allowlist, parser budget, field precedence, and export behavior first; unknown fields must never become executable settings.

## V1.2: safer edits and bounded recovery

**Outcome:** authors can identify stale edits and recover earlier content while the paste remains active. History does not change the confidentiality of an unlisted paste.

| ID | Work | Acceptance gate | Dependencies / surface |
| --- | --- | --- | --- |
| R12.1 | Add an explicit paste version and optimistic concurrency for editor saves. Deploy version-aware readers/editor first, then require a version on updates before the V1.2 release gate. Existing records default to version zero. Older unversioned clients must refresh instead of overwriting. | Two editors saving the same version produce one success and one conflict; the rejected editor retains its draft and offers reload/compare. Transaction retries recheck key, expiry, and version. Release tests prove missing versions are rejected and legacy records accept a valid version-zero edit. During transitional rollout, stale-write protection is not claimed for unversioned writes. | R1; model, service, repository, API, editor, emulator races |
| R12.2 | Add bounded revisions for successful edits. Proposed initial limits: at most 20 prior revisions and 30 days of history per paste; validate storage cost before committing those values. No history backfill for existing content. | Revision and current paste are written atomically; no-op edits do not create revisions; authorization, size caps, and expiry apply to history reads; pruning is bounded; raw keys and hashes never enter history DTOs. History is author-only and excluded from public reads. | R12.1; retention decision; repository revision operations, service, authenticated history routes |
| R12.3 | Add author-only history inspection, simple textual diff, and restore-as-new-edit. | Wrong keys cannot list/read/restore revisions. Restore requires the latest paste version, preserves the slug and edit authority, creates a new revision, and cannot revive an expired/deleted paste. Rendered historical previews use the same sanitizer. | R12.2; history UI, renderer, API tests |
| R12.4 | Implement deletion/expiry cleanup for revisions and document the physical retention window. Keep a safe access cutoff independent of asynchronous deletion. | Immediately after delete/expiry, every history and raw path denies access; eventual cleanup removes retained revision data within the documented window. A recreated slug cannot see a prior paste's revisions. Cleanup retries do not affect unrelated pastes. | R12.2-R12.3; stable paste identity or lifecycle generation, cleanup operator/TTL design, emulator tests |

**Exit:** concurrent saves are covered by emulator tests, retention is explicit, and deletion removes access to every associated content path. Do not introduce realtime collaboration here.

## V2: optional accounts and personal collections

**Outcome:** authors who choose an account can manage work across devices. Anonymous users keep the complete existing workflow. Account features do not automatically make a paste private.

Before implementation, write a V2 specification covering one authentication method, session lifetime/revocation, ownership claims, edit-key precedence, account deletion, and browser import consent. Provider selection is a separate, version-aware dependency decision; no new SDK is selected by this roadmap.

| ID | Work | Acceptance gate | Dependencies / surface |
| --- | --- | --- | --- |
| R2.1 | Add optional sign-in/sign-out with server-verified sessions, secure cookies, and CSRF/origin protection for cookie-authorized mutations. Keep privileged storage behind repository adapters. | Anonymous create/edit/delete still pass without a session. Invalid, expired, and revoked sessions cannot access account endpoints. Sign-out clears access; cross-origin mutation tests fail safely. Tokens/credentials never appear in URLs or logs. | R12; approved session/auth design; future auth service and account routes |
| R2.2 | Add explicit claiming of an active anonymous paste using its valid edit key, plus an unchecked Save to my account option when publishing while signed in. Default creation stays anonymous; explicit account creation atomically stores ownership and returns an edit key once. Claiming adds account access and preserves the key; ownership transfer is excluded. Rotate/revoke a key only through a separate explicit action. | Signed-in default creation has no account owner; opted-in creation appears in that account's library with no claim step. Claim checks active state, key, and current ownership transactionally; another account cannot steal a claimed paste. A slug or browser list alone cannot claim it. Key rotation invalidates the old key and reveals the new one once. Revoked sessions lose account access. | R2.1; service/repository authorization, editor/API, ownership matrix tests |
| R2.3 | Add a paginated account library and cross-device access to account-owned published pastes. Offer manual import of selected browser-saved pastes with explicit consent and individual claim results. | Account A cannot list/read account B's library metadata; query scope is server-enforced. Anonymous `/mine` remains available. Failed imports preserve local keys/drafts; importing never bulk-uploads browser secrets or treats public knowledge as ownership. | R2.2; account library UI/routes, existing local store, repository indexes |
| R2.4 | Add simple personal collections and title/tag filtering. Collections organize authorized references; they grant no extra paste rights. Avoid a full-text service unless measured needs exceed datastore queries. | Duplicate membership is idempotent; removing a collection leaves pastes intact; deletion/expiry produces no accessible stale content; filter results stay within the account's authorized set; pagination is tested. | R2.3; collection repository/service, scoped indexes, browser tests |
| R2.5 | Add account export and deletion. Proposed default: account deletion deletes account-owned pastes and associated revisions, after an explicit confirmation and export opportunity; never silently converts them back to anonymous ownership. | Export includes only owned source and safe metadata, not edit keys/hashes or other users' data. Deletion revokes sessions/access immediately and completes bounded cleanup with retryable progress. Anonymous unclaimed pastes remain unaffected. | R2.2-R2.4; deletion policy decision; export/cleanup services and integration tests |

**Exit:** authorization tests cover anonymous key, account owner, different account, stale session, rotated key, expired paste, and deleted account. No account prerequisite appears in the anonymous publishing journey.

**Not promised in V2:** cloud autosave, confidential access controls, password-protected or encrypted pastes, public profiles, social feeds, or billing. Synchronizing local drafts needs its own conflict and consent design.

## V3: controlled automation and portable publishing

**Outcome:** optional account users can automate the same validated publishing workflow. Existing anonymous endpoints remain bounded; API promotion follows effective anti-abuse protection, as required by `SPEC.md:183`.

| ID | Work | Acceptance gate | Dependencies / surface |
| --- | --- | --- | --- |
| R3.1 | Add scoped, expiring, revocable personal API tokens for account-owned pastes. Store token digests; show secrets once. Set per-token, per-account, and request-size limits before publishing API documentation. | Read-only tokens cannot mutate; revoked/expired tokens fail immediately; tokens cannot affect other accounts or anonymous unclaimed pastes. Missing limiter configuration fails closed. Logs contain only safe token identifiers. | R2; token storage/security design; API authorization and limiter services |
| R3.2 | Publish a versioned API contract using the current service/repository boundaries. Define create/read/update/delete/export behavior, status codes, pagination, and concurrency requirements. Use a request identifier for create retries only where needed to prevent duplicate pastes. | Contract tests cover statuses, byte limits, stale-write conflicts, and secret-free DTOs. Retrying a create with the same identifier does not make duplicate pastes; changed input for that identifier is rejected. Account-owned creation does not silently issue anonymous authority. | R3.1; existing paste service and HTTP routes; new versioned route surface |
| R3.3 | Add a minimal CLI for publish, fetch, update, and delete of UTF-8 Markdown files, with stdin/stdout support. Specify supported local credential storage; never require secret command-line arguments. | CLI lifecycle passes against an isolated backend; retry/network failures preserve local files; destructive commands identify the target and support confirmation; normal output excludes tokens/keys; unsupported credential storage fails with a clear setup message. | R3.2; CLI package decision and platform scope; isolated CLI tests |
| R3.4 | Add safe imports/exports and a documented migration format. First support Markdown files and a bounded source/metadata export; do not add URL scraping or arbitrary archive ingestion by default. | Imports enforce existing byte limits, generate fresh authority, reject executable settings, and do not overwrite a draft without a choice. Export/import preserves UTF-8 source and documented metadata; expired/deleted records remain inaccessible. | R3.2-R3.3; editor/import service, export format tests |

**Exit:** API/CLI CRUD and revocation tests pass, anonymous journeys remain unchanged, and limits/documentation match implementation. OAuth app ecosystems and plugins are outside this release.

**Conditional track C3.1: webhooks.** Add only for a named integration use case after R3.2. Specify signed events, bounded retries, retention, endpoint verification, and egress controls. Acceptance must reject private/link-local destinations and DNS rebinding, verify signatures and replay handling, and keep source/secrets out of default payloads. A worker/queue becomes justified only when this delivery contract requires one.

## V4: sustainable publishing, operations, and optional expansion

**Outcome:** Nuska can grow without losing its anonymous core, trapping authors' content, or creating unbounded operating costs. V4 core is operational maturity and portability. Advanced publishing and team work are separate conditional tracks.

| ID | Work | Acceptance gate | Dependencies / surface |
| --- | --- | --- | --- |
| R4.1 | Establish measured service targets and quotas using safe metrics: latency, error rate, renderer cost, limiter load, reads/writes, and stored bytes. Record a baseline before changing infrastructure. | A staging load test reports p50/p95 latency and failure rate for read/create/preview; agreed budgets have alerts and tested quota responses. Metrics/log tests exclude Markdown, keys, credentials, and raw IPs. Read requests do not write view counters. | R3; service instrumentation, limiter/renderer, operations docs; targets decided from baseline |
| R4.2 | Add documented backup/restore and incident runbooks. Define recovery targets and how deletion/expiry is reapplied during restore so removed content is not accidentally republished. | A restore drill in an isolated project verifies source integrity, active access policy, and exclusion of expired/deleted records. Key-pepper handling is documented; a simulated credential/pepper incident follows a tested procedure without logging secrets. | R4.1; backup/provider capabilities evaluated at implementation time; operational scripts/docs |
| R4.3 | Complete portability and retention controls: bounded bulk export, visible deletion progress where cleanup is asynchronous, and documented data retention by category. | Large exports are paginated or chunked within measured limits; authorization applies to every chunk; cancellation is safe. Paste/account deletion covers revisions and any enabled derived stores. Retention docs distinguish access cutoff, physical cleanup, and backups. | R3.4 and R4.2; export/cleanup services, integration tests |
| R4.4 | Consolidate compatibility, accessibility, and release automation. Make new dependencies/infrastructure conditional on measured gaps, not version numbers. | Upgrade tests preserve source/authorization and renderer fixtures; keyboard and 320px/200% text checks pass for core journeys; CI exercises emulator and stable browser gates; a migration and rollback drill passes before a schema-changing release. | R4.1-R4.3; CI, integration/browser suites, migrations/runbooks |

**Exit:** the chosen operating/recovery targets are measured and demonstrated, authors can export their work, and every expanded data store has deletion/expiry coverage.

### Conditional V4 tracks

These tracks are alternatives driven by demand, not a checklist needed to call the core release V4.

| ID | Trigger and scope | Prerequisites | Acceptance gate |
| --- | --- | --- | --- |
| C4.1 | Public publishing/discovery: explicit opt-in visibility, public profiles or listing, then scoped public search if needed. | Actual demand; indexing policy; real abuse contact/reporting, removal workflow, moderation capacity and listing limits before exposure. | Existing records remain unlisted. Only opted-in active records appear. Visibility change, expiry, deletion, and moderation removal immediately stop app/API access through discovery; external crawler/cache removal cannot be promised. Listing/search never return keys, revisions, or anonymous unlisted records. |
| C4.2 | Custom publishing domains for account-owned public content. | C4.1; provider and cost decision; verified domain ownership; canonical/redirect policy. | Unverified domains cannot route content; host headers cannot establish authorization; HTTPS setup/removal is tested; removing a domain leaves the canonical paste URL usable. Slugs remain stable. |
| C4.3 | Small team workspaces with owner/editor/viewer roles and explicit sharing. Start with sequential saves and optimistic conflicts. Roles protect workspace metadata, history, and management; existing unlisted source stays readable to anyone with its URL. | Demonstrated team use; R2 authorization and R12 conflict control; workspace ownership/removal decisions and explicit handling of existing edit keys during transfer. | Server-side permissions cover workspace/history/export/write paths; removed members lose workspace access; invitations expire and are single-use; account deletion cannot orphan a workspace. Authorized transfer never silently retains a key that bypasses team write policy. UI explains that removing membership does not revoke public URL reading. |
| C4.4 | Live collaboration for teams. | C4.3; evidence that conflict-based sequential editing is insufficient; transport/CRDT evaluation and a distinct cost/security specification. | Concurrent/offline edits converge in deterministic tests; removed members cannot reconnect or receive content; presence/transport cannot expose keys; reconnect cannot overwrite newer content; resource limits are load-tested. |
| C4.5 | Image/file attachments with strict ownership and quotas. Start with bounded raster images only. | Explicit upload demand; object-storage/provider decision; MIME/content validation; cleanup and abuse handling. | Disallowed HTML/SVG/scripts and oversized files are rejected; uploads have server-enforced ownership and byte quotas; orphan cleanup is bounded; deleted/expired content stops serving through application-controlled URLs; backup/cache retention is disclosed. |

Password gates and end-to-end encryption are deferred beyond this roadmap until confidentiality is an explicit product goal. They require separate read/raw/preview/cache/search/backup contracts and cannot be inferred from accounts, unlisted URLs, or workspace roles. Payments, enterprise SSO, marketplaces, social engagement, and arbitrary themes/embeds are also uncommitted.

## Migration and authorization rules across releases

1. **Default safely.** Old records without optional fields remain anonymous and unlisted. Existing slugs, source, keys, and expiry keep their meaning. Add fields only when their milestone needs them.
2. **Keep old content readable during migrations.** Deploy tolerant readers first, migrate in bounded retryable batches, verify counts/policy, then require new write fields. Rollback must not remove new data or bypass authorization.
3. **Give each paste lifecycle a stable identity before attaching history/assets.** A reused slug must never inherit prior revisions, ownership, collection references, or attachments.
4. **Centralize authority.** Anonymous keys, account sessions, API tokens, and team membership resolve to narrowly scoped authorization in services, checked against current state inside mutations. UI visibility is not access control.
5. **Specify authority transitions.** Claiming, rotating keys, deleting accounts, and transferring to teams need explicit rules and a tested transition matrix. Keeping a key means keeping bearer edit rights until explicitly revoked.
6. **Gate access immediately; clean up separately.** Delete/expiry/revocation block every relevant route immediately. Derived data, uploads, backups, and external caches have documented physical retention constraints.
7. **Preserve the renderer contract.** No raw HTML, MDX, arbitrary user CSS/JS, or unrestricted embeds in any release. Themes/front matter remain allowlisted data; renderer input remains bounded.
8. **Use real abuse controls.** Limits, quotas, and safe failure paths precede new public endpoints. Read-only public discovery requires abuse protection too. No source or bearer secrets in logs or analytics.

## Decisions needed at milestone boundaries

Do not ask every question now. Decide each before implementing the dependent milestone and update its acceptance criteria.

| Before | Decision | Proposed default |
| --- | --- | --- |
| R1.4 | Which reading themes have approved visual direction? | Keep the default until direction exists; ship other V1.1 work independently. |
| R12.2 | Revision count, retention, visibility, and cleanup target | Author-only; 20 prior revisions / 30 days as a cost-validation starting point. |
| R2.1 | Authentication method and session lifecycle | One supported method first; no required sign-in for anonymous use. |
| R2.2 | Claim/key precedence and rotation | Claim preserves the edit key; explicit rotation can revoke it. No automatic claim. |
| R2.5 | Account deletion and content disposition | Export opportunity, then delete account-owned content; no silent ownership downgrade. |
| R3.1 | Token scopes, expiry defaults, account quotas | Least privilege; expiring and revocable tokens; account-owned resources only. |
| R4.1-R4.2 | Latency/cost/recovery targets | Measure first; set numeric targets from workload and operating budget. |
| Any C-track | Is there a concrete use case and capacity for its ongoing cost? | Leave disabled/unimplemented until its prerequisite decision is recorded. |

## Verification and execution contract

For each assigned milestone:

1. Read the relevant `SPEC.md` contract and this milestone; write a bounded implementation plan with affected callers, routes, storage, migrations, and tests.
2. Add focused tests for new domain/security behavior. For bug fixes, reproduce the failure first. Use emulator tests for transactional guarantees, not only in-memory fakes.
3. Implement the smallest complete slice and keep a focused diff. Do not prebuild later schemas, integrations, queues, or abstractions.
4. Run `bun run lint`, `bun run typecheck`, `bun run test`, and `bun run build`. Run `bun run firebase:emulator:exec` when storage/authorization changes; make sure emulator suites execute rather than skip.
5. Run relevant browser gates: `bun run test:e2e --grep "saved pastes layout"` needs no writable backend; the full lifecycle needs an isolated backend. Include footer, drafts, keyboard, theme, and overflow checks when those surfaces change.
6. For migrations, test legacy records, interrupted/retried batches, authorization during rollout, and rollback before deployment. For new providers, verify current official documentation during implementation.
7. Record commands/results, exact validation gaps, and deployment prerequisites; only then mark the milestone Done. Make focused stage commits. Deployment, publication, and external production changes require the relevant authorization.

## Recommended next assignment

Start with **R0.1**, then **R0.2-R0.4**, before V1.1. The bounded first task is to investigate and fix renderer parity under cold/warm highlighting, correct the edit-key documentation, and run the local gates. It does not include accounts or future features.

Example implementation prompt:

> Read `AGENTS.md`, `SPEC.md`, and `ROADMAP.md`. Implement R0.1 only. Reproduce the intermittent preview/published highlighting mismatch, fix its root cause while preserving rendering budgets and source safety, correct the README edit-key length, add a focused regression, and run lint/typecheck/unit tests/build. Report results and keep every other milestone proposed.
