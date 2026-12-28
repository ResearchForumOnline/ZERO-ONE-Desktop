'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { createManagedLocalRuntime, allowedDownload, manifest, readFirstAction } = require('./managed-local-runtime.cjs');
const digest = b => crypto.createHash('sha256').update(b).digest('hex');
async function fixture(overrides = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'zero-local-test-')); const runtimeDir = path.join(root, 'runtime'); const dataDir = path.join(root, 'models'); await fs.mkdir(runtimeDir); await fs.mkdir(dataDir);
  const bin = Buffer.from('test runtime'); await fs.writeFile(path.join(runtimeDir, 'llama-server.exe'), bin);
  await fs.writeFile(path.join(runtimeDir, 'provenance.json'), JSON.stringify({ runtimeVersion: manifest.runtimeVersion, platform: 'win32-x64', archiveSha256: manifest.platforms['win32-x64'].sha256, files: [{ file: 'llama-server.exe', sha256: digest(bin) }] }));
  const modelBytes = Buffer.from('GGUF verified test model');
  const model = { ...(overrides.fit3 ? manifest.fit3 : manifest.model), bytes: modelBytes.length, sha256: digest(modelBytes) };
  if (overrides.fit3) {
    overrides.selectedFile = path.join(root, model.file + (overrides.recovered ? '.recovered.gguf' : ''));
    await fs.writeFile(overrides.selectedFile, modelBytes);
  }
  let killed = 0, spawned = [], requests = [];
  const spawnImpl = (exe, args, opts) => { spawned.push({ exe, args, opts }); const child = new EventEmitter(); child.kill = () => { killed++; child.killed = true; child.emit('exit'); }; return child; };
  const fetchImpl = async (url, opts) => { requests.push({ url, opts }); if (url.endsWith('/health')) return new Response('{}'); if (url.endsWith('/tokenize')) return new Response('{"tokens":[1,2,3]}'); if (url.endsWith('/v1/chat/completions')) { const content = JSON.parse(opts.body).response_format ? '{"tool":"finish","arguments":{"answer":"done"}}' : 'A real mock answer'; return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\ndata: ' + JSON.stringify({ choices: [], usage: { prompt_tokens: 2, completion_tokens: 3, total_tokens: 5 } }) + '\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } }); } return new Response(modelBytes, { headers: { 'content-length': String(modelBytes.length) } }); };
  const manager = createManagedLocalRuntime({ dataDir, runtimeDir, platform: 'win32', arch: 'x64', model, totalRamBytes: 32 * 1024 ** 3, statfsImpl: async () => ({ bavail: 1e10, bsize: 4096 }), portImpl: async () => 54321, spawnImpl, fetchImpl, ...overrides });
  return { manager, root, dataDir, runtimeDir, modelBytes, spawned, requests, get killed() { return killed; }, cleanup: async () => { manager.stop(); await fs.rm(root, { recursive: true, force: true }); } };
}
test('model and runtime pins are full immutable digests and sizes', () => { assert.match(manifest.model.revision, /^[a-f0-9]{40}$/); assert.match(manifest.model.sha256, /^[a-f0-9]{64}$/); assert.equal(manifest.model.bytes, 3416119872); for (const p of Object.values(manifest.platforms)) assert.match(p.sha256, /^[a-f0-9]{64}$/); });
test('Fit 3 original and recovered copies are checked in place, offline and never removed', async () => {
  assert.equal(manifest.fit3.sha256, '75bba0741abaccc7b28513815943cce13413792bbaf8ab43ef89161b577075bb');
  assert.equal(manifest.fit3.bytes, 30130932032);
  assert.equal(manifest.runtimeVersion, 'b12969');
  for (const recovered of [false, true]) {
    const f = await fixture({ fit3: true, recovered });
    try {
      const value = await f.manager.complete({ messages: [{ role: 'user', content: 'Hello' }] });
      assert.equal(value.text, 'A real mock answer');
      const { args } = f.spawned[0];
      assert.ok(args.includes(f.manager.modelPath));
      assert.ok(args.includes('--offline'));
      assert.equal(args[args.indexOf('--alias') + 1], 'spectramind-q');
      assert.ok(f.requests.every(r => r.url.startsWith('http://127.0.0.1:54321/')));
      assert.equal(JSON.parse(f.requests.find(r => r.url.endsWith('/v1/chat/completions')).opts.body).model, 'spectramind-q');
      await f.manager.resetModel();
      assert.deepEqual(await fs.readdir(f.dataDir), []);
      assert.deepEqual(await fs.readFile(f.manager.modelPath), f.modelBytes);
    } finally { await f.cleanup(); }
  }
});
test('Fit 3 rejects incomplete and same-size damaged files without download or mutation', async () => {
  const f = await fixture({ fit3: true });
  try {
    for (const data of [f.modelBytes.subarray(0, 10), Buffer.alloc(f.modelBytes.length)]) {
      await fs.writeFile(f.manager.modelPath, data);
      await assert.rejects(f.manager.ensureReady(), /size mismatch|verification failed/i);
      assert.deepEqual(await fs.readFile(f.manager.modelPath), data);
      assert.equal(f.spawned.length + f.requests.length, 0);
    }
  } finally { await f.cleanup(); }
});
test('Fit 3 blocks setup below its memory floor and rejects unselected paths', async () => {
  const { fit3Filename } = require('./fit3.cjs');
  assert.equal(fit3Filename(manifest.fit3.file), false);
  assert.equal(fit3Filename('//host/share/' + manifest.fit3.file), false);
  assert.equal(fit3Filename(path.resolve('other.gguf')), false);
  const f = await fixture({ fit3: true, totalRamBytes: 12 * 1024 ** 3 });
  try {
    await assert.rejects(f.manager.ensureReady(), /16 GB RAM/);
    assert.equal(f.spawned.length + f.requests.length, 0);
  } finally { await f.cleanup(); }
});
test('Fit 3 can cancel during verification and retry without a stale engine', async () => {
  let cancel = true;
  const f = await fixture({ fit3: true, onStatus: state => {
    if (cancel && state.phase === 'verifying' && state.downloadedBytes) f.manager.cancelSetup();
  } });
  try {
    await assert.rejects(f.manager.ensureReady(), /cancel/i);
    assert.equal(f.spawned.length + f.requests.length, 0);
    assert.deepEqual(await fs.readFile(f.manager.modelPath), f.modelBytes);
    cancel = false;
    assert.equal((await f.manager.ensureReady()).phase, 'ready');
  } finally { await f.cleanup(); }
});
test('an earlier engine exiting late never clears the replacement engine', async () => {
  const children = [];
  const f = await fixture({fit3: true, spawnImpl: () => {
    const child = new EventEmitter();
    child.kill = () => { child.killed = true; };
    children.push(child);
    return child;
  }});
  try {
    await f.manager.ensureReady();
    f.manager.stop();
    await f.manager.ensureReady();
    children[0].emit('exit');
    assert.equal(f.manager.status().phase, 'ready');
    children[1].emit('exit');
    assert.equal(f.manager.status().phase, 'error');
  } finally { await f.cleanup(); }
});
test('download allowlist refuses remote HTTP, credentials and attacker suffixes', () => { assert.match(allowedDownload('https://cas-bridge.xethub.hf.co/file'), /^https:/); for (const u of ['http://huggingface.co/a', 'https://huggingface.co.evil.test/a', 'https://u:p@huggingface.co/a', 'https://127.0.0.1/a']) assert.throws(() => allowedDownload(u)); });
test('verified download then authenticated hidden CPU child and completion', async () => { const f = await fixture(); try { const result = await f.manager.complete({ messages: [{ role: 'user', content: 'Hi' }] }); assert.equal(result.text, 'A real mock answer'); assert.equal(f.manager.status().phase, 'ready'); assert.equal(f.manager.status().contextSize, 8192); const s = f.spawned[0]; assert.equal(s.opts.shell, false); assert.equal(s.opts.windowsHide, true); assert.equal(s.args[s.args.indexOf('-ngl') + 1], '0'); assert.equal(s.args[s.args.indexOf('--host') + 1], '127.0.0.1'); assert.equal(s.args.includes(s.opts.env.LLAMA_API_KEY), false); assert.ok(f.requests.filter(r => r.url.startsWith('http:')).every(r => r.opts.headers.Authorization.startsWith('Bearer '))); assert.deepEqual(await fs.readFile(f.manager.modelPath), f.modelBytes); f.manager.stop(); assert.equal(f.killed, 1); } finally { await f.cleanup(); } });
test('preexisting model avoids network download and concurrent setup spawns once', async () => { const f = await fixture(); try { await fs.writeFile(f.manager.modelPath, f.modelBytes); await Promise.all([f.manager.ensureReady(), f.manager.ensureReady()]); assert.equal(f.requests.some(r => r.url.startsWith('https:')), false); assert.equal(f.spawned.length, 1); } finally { await f.cleanup(); } });
test('damaged model is preserved and replaced automatically', async () => { const f = await fixture(); try { await fs.writeFile(f.manager.modelPath, 'damage'); await f.manager.ensureReady(); assert.ok((await fs.readdir(f.dataDir)).some(n => n.includes('.invalid-'))); assert.deepEqual(await fs.readFile(f.manager.modelPath), f.modelBytes); } finally { await f.cleanup(); } });
test('insufficient disk never downloads or starts', async () => { const f = await fixture({ statfsImpl: async () => ({ bavail: 1, bsize: 4096 }) }); try { await assert.rejects(f.manager.ensureReady(), /free disk/); assert.equal(f.requests.length, 0); assert.equal(f.spawned.length, 0); } finally { await f.cleanup(); } });
test('under 8GB RAM is refused with API alternative', async () => { const f = await fixture({ totalRamBytes: 4 * 1024 ** 3 }); try { await assert.rejects(f.manager.ensureReady(), /at least 8 GB RAM/); assert.equal(f.spawned.length, 0); } finally { await f.cleanup(); } });
test('tampered bundled executable never launches', async () => { const f = await fixture(); try { await fs.writeFile(path.join(f.runtimeDir, 'llama-server.exe'), 'tamper'); await assert.rejects(f.manager.ensureReady(), /verification failed/); assert.equal(f.spawned.length, 0); } finally { await f.cleanup(); } });
test('bad model SHA removes partial and never launches', async () => { const f = await fixture({ fetchImpl: async () => new Response('bad') }); try { await assert.rejects(f.manager.ensureReady(), /interrupted|verification/); assert.equal(f.spawned.length, 0); } finally { await f.cleanup(); } });
test('resume uses exact checked byte range', async () => { let range; const bytes = Buffer.from('GGUF verified test model'); const f = await fixture({ fetchImpl: async (url, opts) => { if (url.endsWith('/health')) return new Response('{}'); range = opts.headers.Range; return new Response(bytes.subarray(4), { status: 206, headers: { 'content-range': `bytes 4-${bytes.length - 1}/${bytes.length}`, 'content-length': String(bytes.length - 4) } }); } }); try { await fs.writeFile(f.manager.modelPath + '.partial', bytes.subarray(0, 4)); await f.manager.ensureReady(); assert.equal(range, 'bytes=4-'); assert.deepEqual(await fs.readFile(f.manager.modelPath), bytes); } finally { await f.cleanup(); } });
test('unsafe redirect refuses before fetching attacker host', async () => { let count = 0; const f = await fixture({ fetchImpl: async () => { count++; return new Response(null, { status: 302, headers: { location: 'https://evil.test/a' } }); } }); try { await assert.rejects(f.manager.ensureReady(), /redirect was refused/); assert.equal(count, 1); } finally { await f.cleanup(); } });
test('cancelled download leaves resumable partial and no child', async () => {
  const bytes = Buffer.from('GGUF');
  const f = await fixture({ fetchImpl: async (_u, opts) => new Response(new ReadableStream({ start(c) { c.enqueue(bytes); opts.signal.addEventListener('abort', () => c.error(new Error('cancelled')), { once: true }); } })) });
  const setup = f.manager.ensureReady();
  // Attach a handler while waiting so an early setup failure is not unhandled.
  void setup.catch(() => {});
  try {
    // Cancel after the first chunk has actually reached the partial file. A
    // fixed delay races fixture setup and filesystem writes on loaded CI hosts.
    const deadline = Date.now() + 10000;
    for (;;) {
      let partial;
      try { partial = await fs.readFile(f.manager.modelPath + '.partial'); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (partial?.equals(bytes)) break;
      assert.ok(Date.now() < deadline, 'first download chunk was not persisted before cancellation');
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    f.manager.cancelSetup();
    await assert.rejects(setup, /cancelled/);
    assert.equal(f.manager.status().phase, 'cancelled');
    assert.equal(f.spawned.length, 0);
    assert.deepEqual(await fs.readFile(f.manager.modelPath + '.partial'), bytes);
  } finally {
    f.manager.cancelSetup();
    await setup.catch(() => {});
    await f.cleanup();
  }
});
test('oversized context is explicit and never silently truncated', async () => { const f = await fixture(); try { await assert.rejects(f.manager.complete({ messages: [{ role: 'user', content: 'a'.repeat(24001) }] }), /no content has been silently removed/); assert.equal(f.requests.length, 0); } finally { await f.cleanup(); } });
test('token budget failure never invokes generation', async () => { const f = await fixture({ fetchImpl: async url => url.endsWith('/tokenize') ? new Response(JSON.stringify({ tokens: Array(8000).fill(1) })) : new Response('{}') }); try { await fs.writeFile(f.manager.modelPath, f.modelBytes); await assert.rejects(f.manager.complete({ messages: [{ role: 'user', content: 'Hi' }] }), /context is full/); } finally { await f.cleanup(); } });
test('reset removes only owned model and partial', async () => { const f = await fixture(); try { await fs.writeFile(f.manager.modelPath, f.modelBytes); await fs.writeFile(path.join(f.dataDir, 'unrelated'), 'keep'); await f.manager.resetModel(); assert.deepEqual(await fs.readdir(f.dataDir), ['unrelated']); } finally { await f.cleanup(); } });
test('verification cancellation preserves installed model and never starts child', async () => { let f; f = await fixture({ onStatus: s => { if (s.phase === 'verifying') f.manager.cancelSetup(); } }); try { await fs.writeFile(f.manager.modelPath, f.modelBytes); await assert.rejects(f.manager.ensureReady(), /cancelled/); assert.equal(f.manager.status().phase, 'cancelled'); assert.equal(f.spawned.length, 0); assert.deepEqual(await fs.readFile(f.manager.modelPath), f.modelBytes); } finally { await f.cleanup(); } });
test('project-agent requests official llama.cpp constrained JSON schema while chat stays plain', async () => { const f = await fixture(); try { const input = { messages: [{ role: 'user', content: 'Create hello' }] }; await f.manager.complete({ ...input, stage: 'project-agent' }); await f.manager.complete(input); const bodies = f.requests.filter(r => r.url.endsWith('/v1/chat/completions')).map(r => JSON.parse(r.opts.body)); assert.equal(bodies[0].response_format.type, 'json_schema'); assert.deepEqual(bodies[0].response_format.schema, require('./agent-action-schema.cjs').AGENT_ACTION_SCHEMA); assert.equal(bodies[1].response_format, undefined); } finally { await f.cleanup(); } });
test('joining caller cancellation rejects promptly without cancelling owner setup', async () => { let release; const bytes = Buffer.from('GGUF verified test model'); const f = await fixture({ fetchImpl: async url => url.endsWith('/health') ? new Response('{}') : new Promise(r => { release = () => r(new Response(bytes)); }) }); try { const owner = f.manager.ensureReady(); while (!release) await new Promise(r => setTimeout(r, 1)); const c = new AbortController(); const joined = f.manager.ensureReady({ signal: c.signal }); c.abort(); await assert.rejects(joined, { name: 'AbortError' }); assert.equal(f.manager.status().phase, 'downloading'); release(); await owner; assert.equal(f.manager.status().phase, 'ready'); assert.equal(f.spawned.length, 1); } finally { await f.cleanup(); } });
function sseResponse(events, { split = false, open = false } = {}) { let cancelled = false; const raw = Buffer.from(events.map(e => 'data: ' + (typeof e === 'string' ? e : JSON.stringify(e)) + '\r\n\r\n').join('')); const response = new Response(new ReadableStream({ start(c) { if (split) { for (const b of raw) c.enqueue(Uint8Array.of(b)); } else c.enqueue(raw); if (!open) c.close(); }, cancel() { cancelled = true; } }), { headers: { 'content-type': 'text/event-stream' } }); return { response, get cancelled() { return cancelled; } }; }
const delta = content => ({ choices: [{ delta: { content } }] });
test('first-action SSE parsing handles split UTF8 strings escaped quotes and braces', async () => { const action = { tool: 'write_file', arguments: { path: 'hello.cjs', content: 'const x = "}\\\"{ café";' } }; const text = JSON.stringify(action); const s = sseResponse([delta(text.slice(0, 20)), delta(text.slice(20)), delta('later invented continuation')], { split: true, open: true }); let aborted = false; const got = await readFirstAction(s.response, { abortGeneration: () => { aborted = true; } }); assert.equal(got, text); assert.equal(s.cancelled, true); assert.equal(aborted, true); });
test('first-action returns complete object without trusting unknown output metadata', async () => { const text = '{"tool":"finish","arguments":{"answer":"done"},"result":"invented success"}'; const s = sseResponse([delta(text), delta('extra')], { open: true }); assert.equal(await readFirstAction(s.response), text); assert.throws(() => require('./zerothink-agent.cjs').parseAction(text), /unknown|Ambiguous/); assert.equal(s.cancelled, true); });
test('first-action SSE rejects prose invalid formats and truncated actions', async () => { for (const events of [[delta('prose {"tool":"finish"}')], [delta('{"tool":"finish"'), '[DONE]'], [delta('{"tool":"finish"')], [{ error: { message: 'untrusted detail' } }], [{ choices: [{ delta: { tool_calls: [{}] } }] }]]) { const s = sseResponse(events); await assert.rejects(readFirstAction(s.response)); } await assert.rejects(readFirstAction(new Response('{}', { headers: { 'content-type': 'application/json' } })), /event stream/); });
test('SSE reading cancellation stops a stalled stream', async () => { const s = sseResponse([delta('{')], { open: true }); const c = new AbortController(); const result = readFirstAction(s.response, { signal: c.signal }); setTimeout(() => c.abort(), 10); await assert.rejects(result, { name: 'AbortError' }); assert.equal(s.cancelled, true); });
test('ordinary SSE completion retains all text and actual terminal usage', async () => { const s = sseResponse([delta('Hello '), delta('world'), { choices: [], usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 }, timings: { predicted_per_second: 6, fake: 'ignore' } }, '[DONE]'], { split: true }); const result = await readFirstAction(s.response, { actionRequest: false }); assert.equal(result.text, 'Hello world'); assert.deepEqual(result.usage, { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 }); assert.deepEqual(result.timings, { predicted_per_second: 6 }); });
test('early streamed Agent action never fabricates terminal usage', async () => { const f = await fixture(); try { const result = await f.manager.complete({ messages: [{ role: 'user', content: 'finish' }], stage: 'project-agent' }); assert.equal(result.streamedAction, true); assert.equal(result.usage, undefined); assert.equal(result.timings, undefined); } finally { await f.cleanup(); } });
test('native engine uses pure content parsing because ZERO ONE owns tool validation', async () => { const f = await fixture(); try { await f.manager.ensureReady(); assert.ok(f.spawned[0].args.includes('--skip-chat-parsing')); assert.ok(f.spawned[0].args.includes('--jinja')); assert.equal(f.spawned[0].args[f.spawned[0].args.indexOf('--reasoning') + 1], 'off'); } finally { await f.cleanup(); } });
test('SSE transport and malformed UTF8 cannot exceed the bounded reader', async () => { const oversized = new Response(Buffer.alloc(2 * 1024 ** 2 + 1, 32), { headers: { 'content-type': 'text/event-stream' } }); await assert.rejects(readFirstAction(oversized), /byte limit/); const badUtf8 = new Response(Uint8Array.of(0xc3, 0x28), { headers: { 'content-type': 'text/event-stream' } }); await assert.rejects(readFirstAction(badUtf8)); });

test('ZMath plans both CPU switches from the process allocation and enforces model-specific RAM', async () => {
  for (const [gb, cores, allowed, expected, ctx] of [[8, 12, 3, 1, 4096], [16, 32, 6, 3, 8192], [24, 10, 99, 5, 8192], [32, 128, 64, 8, 8192]]) {
    const f = await fixture({ totalRamBytes: gb * 1024 ** 3, cpuCount: cores, availableCpuCount: allowed, fit3: gb >= 16 });
    try {
      await f.manager.ensureReady();
      const args = f.spawned[0].args;
      for (const [flag, value] of [['-t', expected], ['-tb', expected], ['-c', ctx]]) {
        assert.ok(args.includes(flag));
        assert.equal(args[args.indexOf(flag) + 1], String(value));
      }
      assert.equal(f.manager.status().contextSize, ctx);
    } finally { await f.cleanup(); }
  }
});

test('unknown hardware capacity cannot permit downloading or starting an engine', async () => {
  for (const overrides of [{ totalRamBytes: 0 }, { totalRamBytes: NaN },
    { statfsImpl: async () => ({ bavail: NaN, bsize: 4096 }) },
    { statfsImpl: async () => ({ bavail: 1e9, bsize: NaN }) }]) {
    const f = await fixture(overrides);
    try {
      await assert.rejects(f.manager.ensureReady(), /RAM|disk space/);
      assert.equal(f.requests.length, 0);
      assert.equal(f.spawned.length, 0);
    } finally { await f.cleanup(); }
  }
});

test('context and reply use one snapshot when the chat changes during tokenization', async () => {
  const messages = [{ role: 'user', content: 'initial' }];
  let seen, posted;
  const f = await fixture({ fit3: true, fetchImpl: async (url, opts) => {
    if (url.endsWith('/health')) return new Response('{}');
    if (url.endsWith('/tokenize')) {
      seen = JSON.parse(JSON.parse(opts.body).content);
      messages[0].content = 'another request'.repeat(4000);
      messages.push({ role: 'assistant', content: 'unverified' });
      return Response.json({ tokens: Array(5632).fill(1) });
    }
    assert.ok(url.endsWith('/v1/chat/completions'));
    posted = JSON.parse(opts.body);
    return sseResponse([delta('done'), '[DONE]']).response;
  } });
  try {
    await f.manager.complete({ messages, maxTokens: 9000 });
    assert.deepEqual(seen, [{role: 'user', content: 'initial'}]);
    assert.deepEqual(posted.messages, seen);
    assert.equal(posted.max_tokens, 2048);
  } finally { await f.cleanup(); }
});

test('unsafe token counts and malformed records never reach generation', async () => {
  let reply = 0, reading;
  const f = await fixture({ fit3: true, fetchImpl: async url => {
    if (url.endsWith('/health')) return new Response('{}');
    if (url.endsWith('/tokenize')) return Response.json({ tokens: reading });
    reply++; throw new Error('unexpected generation');
  } });
  try {
    for (reading of [[], [null], [1,-1], ['1'], [2.1], null, Array(5633).fill(1)]) {
      await assert.rejects(f.manager.complete({ messages: [{ role: 'user', content: 'x' }], maxTokens: 2048 }), /context/);
      assert.equal(f.manager.busy(), false);
    }
    assert.equal(reply, 0);
  } finally { await f.cleanup(); }
});

test('conversation size guard checks every message before startup', async () => {
  const f = await fixture({ totalRamBytes: 8 * 1024 ** 3 });
  try {
    for (const messages of [[], new Array(2), [null], [{role:'user', content: 1}], Array(65).fill({role:'user',content:'x'})]) {
      await assert.rejects(f.manager.complete({messages}), /request is invalid/);
    }
    await assert.rejects(f.manager.complete({messages:[{role:'user',content:'a'.repeat(9999)},{role:'assistant',content:'bc'}]}), /too long/);
    assert.equal(f.spawned.length, 0);
  } finally { await f.cleanup(); }
});

test('a server ignoring Range cannot truncate the previous partial on a short replay', async () => {
  const bytes = Buffer.from('GGUF verified test model');
  const requests = [];
  const f = await fixture({ fetchImpl: async (url, opts) => {
    if (url.endsWith('/health')) return new Response('{}');
    requests.push(opts.headers.Range);
    return new Response(requests.length === 1 ? bytes.subarray(0, 3) : bytes);
  } });
  try {
    const path = f.manager.modelPath + '.partial';
    await fs.writeFile(path, bytes.subarray(0, 9));
    await assert.rejects(f.manager.ensureReady(), /interrupted/);
    assert.deepEqual(await fs.readFile(path), bytes.subarray(0, 9));
    assert.equal(f.spawned.length, 0);
    await f.manager.ensureReady();
    assert.deepEqual(requests, ['bytes=9-', 'bytes=9-']);
    assert.deepEqual(await fs.readFile(f.manager.modelPath), bytes);
  } finally { await f.cleanup(); }
});

test('malformed lengths and ranges release the response without touching a partial', async () => {
  for (const [status, length, range] of [[200, '0'], [200, '1e2'], [200, '-1'],
    [200, '9007199254740992'], [206, '3', 'bytes 0-2/3'], [503, '2']]) {
    let cancelled = 0;
    const f = await fixture({fetchImpl: async () => new Response(
      new ReadableStream({ cancel() { cancelled++; } }),
      { status, headers: { 'content-length': length, 'content-range': range || '' } }
    )});
    try {
      const path = f.manager.modelPath + '.partial';
      await fs.writeFile(path, 'GGUF');
      await assert.rejects(f.manager.ensureReady(), /size|range|failed/);
      assert.equal(await fs.readFile(path, 'utf8'), 'GGUF');
      assert.equal(cancelled, 1);
      assert.equal(f.spawned.length, 0);
    } finally { await f.cleanup(); }
  }
});
