import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { brotliDecompressSync } from 'node:zlib';

const projectRequire = createRequire(import.meta.url);
const braces = projectRequire('braces');

// Node's CVE-2026-111497 regression vector must fail before block decoding.
assert.throws(() => brotliDecompressSync(Buffer.from(
  '200010414141fcffff07002228f00b60f7f41f000000', 'hex',
)), { code: 'ERR__ERROR_FORMAT_BLOCK_SWITCH', errno: -17 });

for (const [open, close] of [['{', '}'], ['(', ')']]) {
  const pattern = open.repeat(4000) + 'a,b' + close.repeat(4000);
  for (const operation of [braces, braces.parse, braces.expand]) {
    assert.throws(() => operation(pattern), {
      name: 'SyntaxError', message: /maximum nesting depth/,
    });
  }
}
for (const operation of [braces.compile, braces.expand, braces.stringify]) {
  let ast = { type: 'text', value: 'x' };
  for (let i = 0; i < 10000; i++) ast = { type: 'root', nodes: [ast] };
  assert.throws(() => operation(ast), {
    name: 'SyntaxError', message: /maximum nesting depth/,
  });
}
assert.deepEqual(braces.expand('file-{a,b}.{js,ts}'), [
  'file-a.js', 'file-a.ts', 'file-b.js', 'file-b.ts',
]);
assert.deepEqual(braces.expand('{1..3}'), ['1', '2', '3']);
assert.deepEqual(projectRequire('micromatch')(['a.ts', 'b.js'], '*.{ts,tsx}'), ['a.ts']);

const rendererRequire = createRequire(projectRequire.resolve('rehype-katex'));
const katex = rendererRequire('katex');
assert.equal(katex.version, '0.19.0');
assert.match(katex.renderToString('x^2'), /katex/);
try {
  Object.prototype.trust = true;
  assert.doesNotMatch(katex.renderToString(String.raw`\href{javascript:alert(1)}{x}`), /href=/);
} finally {
  delete Object.prototype.trust;
}

const pubsubRequire = createRequire(projectRequire.resolve('@google-cloud/pubsub'));
const core = pubsubRequire('@opentelemetry/core');
const api = pubsubRequire('@opentelemetry/api');
const context = new core.W3CTraceContextPropagator().extract(api.ROOT_CONTEXT, {
  traceparent: '00-0123456789abcdef0123456789abcdef-0123456789abcdef-01',
}, api.defaultTextMapGetter);
assert.equal(api.trace.getSpanContext(context).traceId, '0123456789abcdef0123456789abcdef');
const oversized = new core.W3CBaggagePropagator().extract(api.ROOT_CONTEXT, {
  baggage: 'key=' + 'x'.repeat(20000),
}, api.defaultTextMapGetter);
assert.equal(api.propagation.getBaggage(oversized)?.getEntry('key'), undefined);
const gaxiosRequire = createRequire(projectRequire.resolve('gaxios'));
assert.match(gaxiosRequire('uuid').v4(), /^[0-9a-f-]{36}$/);
new (projectRequire('gaxios').Gaxios)();
const pubsub = new (projectRequire('@google-cloud/pubsub').PubSub)({ projectId: 'demo-nuska' });
assert.equal(pubsub.topic('security-check').name, 'projects/demo-nuska/topics/security-check');
await pubsub.close();
console.log('Security regressions passed: Brotli, braces, KaTeX, telemetry and UUID compatibility.');
