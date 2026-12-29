# Security

## Reporting a vulnerability

Please don't open a public issue. Use **Report a vulnerability** on this
repository's Security tab to send a private report. Include the steps to
reproduce it and what an attacker could do. Test against your own local copy,
not other people's pastes or the live site.

## Dependency security maintenance

Use Node.js 24.22.1 or a later patched Node 24 release. Volta, `.nvmrc`, and CI
select 24.22.1. Hosting providers must supply at least that patch version;
changing the manifest does not update an existing deployment by itself.

The October 2026 dependency fixes are recorded in `package.json` overrides and
`bun.lock`. KaTeX is overridden for the actual `rehype-katex` renderer as well
as the direct import. OpenTelemetry Core 2.12.0 and UUID 11.1.1 override older
Firebase CLI transitive requirements; `bun run test:security` checks the trace
propagation, baggage limits, Pub/Sub construction, and UUID v4 compatibility.

### Braces CVE-2026-93687

No patched npm release exists as of 22 October 2026. The checked-in Bun patch
limits parser nesting and recursive compile, expand, and stringify AST walks
to 128 levels. `bun install --frozen-lockfile` applies it automatically.
`bun run test:security` checks deeply nested brace and parenthesis strings,
direct AST inputs, normal glob matching, and brace expansion.

`bun audit` still reports GHSA-vfj7-8cjw-p6xm because the upstream version is
3.0.3. This alert is not suppressed. Replace the patch with an upstream fixed
release when available, and keep the regression checks.

Use Bun only as a package manager/script launcher until a stable release
containing oven-sh/bun#46392 is verified. Application and regression commands
use Node.js. The Brotli check uses Node's published CVE-2026-111497 vector.

Sources:

- https://nodejs.org/en/blog/vulnerability/october-2026-security-releases
- https://github.com/oven-sh/bun/issues/46352
- https://github.com/advisories/GHSA-vfj7-8cjw-p6xm
- https://github.com/advisories/GHSA-238p-pmpm-9mq7
