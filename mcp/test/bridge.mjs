import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { once } from 'node:events';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ElicitRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { serverFor, serve, probe } from '../transport.mjs';
import { gateway } from '../wire.mjs';
import { createAdapter } from '../adapter.mjs';
import { validate } from '../config.mjs';
import { Fault } from '../common.mjs';

const plant = {
  ok: true,
  version: 1,
  busy: false,
  revision: 'e'.repeat(32),
  print: {
    phase: 'RUNNING',
    active: true,
    fault: false,
    writable: true,
    percent: 73,
    layer: 10,
    layers: 12,
    minutes: 5,
    light: true,
    bed: 54,
    bedTarget: 55,
    nozzle: 210,
    nozzleTarget: 210,
    speed: 2,
    fans: [75, 25, 0],
  },
  chamber: {
    live: true,
    writable: true,
    temp: 32.5,
    target: 35,
    hold: true,
    stopped: false,
    relay: true,
    guard: true,
    duty: 25,
    phase: 'hold',
    after: false,
    timer: null,
    stopStatus: 'idle',
  },
  extra: 'NEVER_RETURN_THIS',
};
async function fixture(t) {
  const key = randomBytes(32),
    calls = [],
    photo = Buffer.from('ffd8ffe10000ffd9', 'hex');
  const srv = net.createServer((sock) => {
    const q = randomBytes(16);
    sock.write(q.subarray(0, 8));
    sock.write(q.subarray(8));
    let packet = Buffer.alloc(0);
    sock.on('error', () => {});
    sock.on('data', (chunk) => {
      packet = Buffer.concat([packet, chunk]);
      if (packet.length < 4 || packet.readUInt32BE() > packet.length - 4) return;
      const raw = packet.subarray(4),
        nonce = raw.subarray(0, 12);
      const d = createDecipheriv('aes-256-gcm', key, nonce);
      d.setAAD(Buffer.concat([Buffer.from('LCARS-G7/1/request'), q]));
      d.setAuthTag(raw.subarray(-16));
      const req = JSON.parse(Buffer.concat([d.update(raw.subarray(12, -16)), d.final()]).toString());
      calls.push(req);
      const json =
        req.call === 'state'
          ? plant
          : req.call === 'prepare'
            ? { ok: true, confirm: 'c'.repeat(32) }
            : { ok: true };
      const body = ['frame', 'still'].includes(req.call) ? photo : Buffer.from(JSON.stringify(json));
      const iv = randomBytes(12),
        c = createCipheriv('aes-256-gcm', key, iv);
      c.setAAD(Buffer.concat([Buffer.from('LCARS-G7/1/reply'), q, nonce]));
      const reply = Buffer.concat([iv, c.update(body), c.final(), c.getAuthTag()]);
      const len = Buffer.alloc(4);
      len.writeUInt32BE(reply.length);
      sock.write(len);
      sock.end(reply);
    });
  });
  srv.listen(0, '127.0.0.1');
  await once(srv, 'listening');
  const dir = mkdtempSync(join(tmpdir(), 'p1s-mcp-'));
  const cfg = {
    address: '127.0.0.1',
    key,
    route: 'direct',
    testPort: srv.address().port,
    mode: 'control',
    dir,
    scope: 'fixture',
  };
  const adapter = await createAdapter(cfg);
  const server = serverFor(adapter);
  const [a, b] = InMemoryTransport.createLinkedPair();
  let consent = false;
  const client = new Client(
    { name: 'test', version: '1' },
    { capabilities: { elicitation: { form: {} } } },
  );
  client.setRequestHandler(ElicitRequestSchema, async () =>
    consent ? { action: 'accept', content: { approve: true } } : { action: 'decline' },
  );
  await server.connect(b);
  await client.connect(a);
  t.after(async () => {
    await client.close();
    await server.close();
    adapter.close();
    srv.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return {
    calls,
    client,
    allow() {
      consent = true;
    },
    ask: (name, args, meta) => client.callTool({ name, arguments: args, _meta: meta }),
  };
}
test('end-to-end SDK and encrypted loopback, no physical device', async (t) => {
  const { client, ask, calls, allow } = await fixture(t);
  assert.equal((await client.listTools()).tools.length, 6);
  assert.equal((await ask('discover', {})).structuredContent.confirmation, 'human_form');
  const state = await ask('status', {});
  assert.equal(state.structuredContent.print.percent, 73);
  assert.doesNotMatch(JSON.stringify(state), /NEVER_RETURN_THIS|eeeeeeeeeee/);
  assert.equal(
    (await ask('track', { after: state.structuredContent.cursor })).structuredContent.changed,
    false,
  );
  const camera = await ask('camera', {});
  assert.equal(camera.content[1].type, 'image');
  assert.equal(camera.content[1].mimeType, 'image/jpeg');
  assert.equal(camera.structuredContent.image, undefined);
  const pre = await ask('control', { action: 'lightOff', preview: false, requestId: 'light-001' });
  assert.equal(pre.structuredContent.status, 'accepted');
  const args = { action: 'chamberSet', value: 35.5, preview: false, requestId: 'heating-001' };
  const denied = await ask('chamber', args);
  assert.equal(denied.structuredContent.status, 'refused');
  assert.equal(calls.filter((x) => x.call === 'send').length, 1);
  allow();
  const ok = await ask('chamber', { ...args, requestId: 'heating-002' });
  assert.equal(ok.structuredContent.status, 'accepted');
  assert.equal(calls.at(-1).value, 355);
  assert.equal(calls.at(-1).confirm, 'c'.repeat(32));
  assert.equal(calls.at(-2).call, 'prepare');
  assert.equal((await ask('status', {}, { callDepth: 1 })).isError, true);
  assert.equal((await ask('control', { action: 'rawGCode' })).isError, true);
});
test('reads fail over, write never changes channel or retries', async () => {
  const seen = [];
  const g = gateway({ route: 'auto' }, async (_c, route, req) => {
    seen.push(route + ':' + req.call);
    if (route === 'direct' || req.call === 'send') throw new Fault('timeout');
    return Buffer.from(JSON.stringify(plant));
  });
  const { route } = await g.read('state');
  assert.equal(route, 'relay');
  await assert.rejects(g.request(route, { call: 'send' }), /timeout/);
  await assert.rejects(g.read('send'), /invalid_read/);
  assert.deepEqual(seen, ['direct:state', 'relay:state', 'relay:send']);
});
test('auth errors never fall through to other routes', async () => {
  let n = 0;
  const g = gateway({ route: 'auto' }, async () => {
    n++;
    throw new Fault('access_denied');
  });
  await assert.rejects(g.read('state'), /access_denied/);
  assert.equal(n, 1);
});
test('strict grant file allowlist', () => {
  const record = {
    address: '100.90.0.2',
    key: randomBytes(32).toString('base64'),
    origin: 'https://lcars-camera-abcdef123456.demo.workers.dev',
    token: randomBytes(32).toString('hex'),
  };
  validate(record);
  for (const extra of [
    { origin: 'https://another.invalid' },
    { address: '127.0.0.1' },
    { local: 'x' },
    { address: '100.128.0.1' },
    { token: '' },
  ]) {
    assert.throws(() => validate({ ...record, ...extra }));
  }
});
test('HTTP bearer and browser-origin gates', async (t) => {
  const secret = randomBytes(32).toString('hex');
  const http = await serve(probe(), { port: 0, secret });
  t.after(() => {
    http.closeAllConnections();
    http.close();
  });
  const url = 'http://127.0.0.1:' + http.address().port + '/mcp';
  assert.equal((await fetch(url)).status, 401);
  const authorization = 'Bearer ' + secret;
  assert.equal((await fetch(url, { headers: { authorization } })).status, 405);
  assert.equal(
    (await fetch(url, { method: 'POST', headers: { authorization, origin: 'http://invalid.local' } }))
      .status,
    403,
  );
  assert.equal((await fetch(url, { method: 'POST', headers: { authorization } })).status, 415);
});
