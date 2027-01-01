import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createAdapter } from '../adapter.mjs';
import { catalog, parse, tools, commands } from '../schema.mjs';
import { Fault } from '../common.mjs';

const state = () => ({
  ok: true,
  version: 1,
  revision: 'a'.repeat(32),
  busy: false,
  print: {
    phase: 'RUNNING',
    active: true,
    percent: 33,
    minutes: 22,
    layer: 6,
    layers: 18,
    fault: false,
    writable: true,
    light: true,
    bed: 50,
    bedTarget: 55,
    nozzle: 211,
    nozzleTarget: 210,
    speed: 2,
    fans: [100, 0, 0],
    serial: 'DO_NOT_SHOW',
  },
  chamber: {
    live: true,
    writable: true,
    temp: 35.1,
    target: 35,
    hold: true,
    stopped: false,
    relay: false,
    guard: true,
    phase: 'hold',
    duty: 0,
    after: true,
    stopStatus: 'idle',
    timer: null,
    mac: 'DO_NOT_SHOW',
  },
});
async function setup(t, mode = 'control') {
  const dir = mkdtempSync(join(tmpdir(), 'p1s-test-'));
  const cfg = { mode, route: 'auto', dir, scope: 'unit' };
  const plant = state(),
    sent = [],
    link = {
      async read(call) {
        assert.equal(call, 'state');
        return { route: 'direct', data: structuredClone(plant) };
      },
      async request(route, arg) {
        assert.equal(route, 'direct');
        sent.push(arg);
        return arg.call === 'prepare' ? { ok: true, confirm: 'b'.repeat(32) } : { ok: true };
      },
    };
  const clients = [];
  async function open() {
    const c = await createAdapter(cfg, link);
    clients.push(c);
    return c;
  }
  t.after(() => {
    for (const c of clients) c.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const a = await open();
  return { a, open, plant, sent, link, dir };
}
const execute = (action, value) => ({
  requestId: 'test-12345678',
  action,
  preview: false,
  ...(value === undefined ? {} : { value }),
});
test('exactly six narrow schemas, state projected', async (t) => {
  const { a } = await setup(t, 'read');
  assert.equal(tools.length, 6);
  assert.equal(commands().length, 16);
  const data = await a.call('status', {});
  assert.equal(data.print.remainingMin, 22);
  assert.equal(data.chamber.regulating, true);
  assert.doesNotMatch(JSON.stringify(data), /DO_NOT_SHOW|revision/);
  await assert.rejects(a.call('control', execute('lightOff')), /read_only/);
  await assert.rejects(a.call('status', { station: 'other' }), /invalid_arguments/);
  await assert.rejects(a.call('file', {}), /unknown_tool/);
});
test('default preview is always dry and does not prepare', async (t) => {
  const { a, sent } = await setup(t);
  const r = await a.call('chamber', { action: 'chamberSet', value: 35.2 });
  assert.equal(r.dispatch, false);
  assert.equal(r.human, true);
  assert.equal(sent.length, 0);
});
test('validation rejects arbitrary commands, out of bounds, wrong units, typos', () => {
  for (const [tool, action, val] of [
    ['control', 'gcode'],
    ['control', '__proto__'],
    ['control', 'nozzleSet', 301],
    ['control', 'bedSet', 101],
    ['control', 'lightOn', 1],
    ['control', 'speedSet', 0],
    ['control', 'partFanSet', 2.2],
    ['control', 'chamberSet', 41],
    ['chamber', 'chamberSet', 350],
    ['chamber', 'chamberSet', 34.05],
    ['chamber', 'chamberStopIn', 721],
    ['chamber', 'chamberSet', '35'],
    ['chamber', 'chamberSet', NaN],
    ['chamber', 'chamberSet', Infinity],
  ])
    assert.throws(() => parse(tool, execute(action, val)));
  assert.throws(() => parse('control', { action: 'lightOff', preview: false }));
  assert.throws(() => parse('track', { waitSec: 1 }));
  assert.throws(() => parse('track', { requestId: 'test-12345678', after: 'f'.repeat(24) }));
  assert.throws(() => parse('camera', { url: 'http://localhost' }));
  assert.throws(() => parse('control', { ...execute('stopPrint'), confirm: 'yes' }));
});
for (const [group, actions] of Object.entries(catalog))
  for (const [action, [, range, human]] of Object.entries(actions)) {
    test(group + ' / ' + action + ' forwards exact type and route once', async (t) => {
      const { a, sent, plant } = await setup(t);
      if (action === 'resumePrint') plant.print.phase = 'PAUSE';
      const value = action === 'chamberSet' ? 35.2 : range?.[1];
      const input = execute(action, value);
      const result = await a.call(group, input, { prompt: async () => true });
      assert.equal(result.status, 'accepted');
      assert.deepEqual(
        sent.map((r) => r.call),
        human ? ['prepare', 'send'] : ['send'],
      );
      assert.equal(sent.at(-1).value, action === 'chamberSet' ? 352 : value);
      assert.equal(sent.at(-1).cmd, action);
      assert.equal(sent.at(-1).confirm, human ? 'b'.repeat(32) : undefined);
      assert.doesNotMatch(JSON.stringify(result), /bbbbbbbbbbbb|aaaaaaaaaaaa/);
      assert.deepEqual(await a.call(group, input), result);
      assert.deepEqual(await a.call('track', { requestId: input.requestId }), result);
      assert.equal(sent.filter((x) => x.call === 'send').length, 1);
    });
  }
test('sensitive request never becomes a device command without the human', async (t) => {
  const { a, open, sent } = await setup(t);
  const input = execute('stopPrint');
  assert.equal((await a.call('control', input)).status, 'waiting_human');
  assert.equal((await a.call('control', input, { prompt: async () => true })).status, 'waiting_human');
  assert.equal(sent.length, 0);
  const b = await open();
  assert.equal((await b.authorize(input.requestId, async () => false)).status, 'refused');
  assert.equal(sent.length, 0);
});
test('terminal authorization, stale revision, conflicting ID, concurrent claim', async (t) => {
  const { a, open, plant, sent } = await setup(t);
  const input = execute('chamberSet', 35);
  await a.call('chamber', input);
  await assert.rejects(a.call('chamber', execute('chamberSet', 40)), /request_id_conflict/);
  plant.revision = 'c'.repeat(32);
  const b = await open();
  const result = await b.authorize(input.requestId, async () => true);
  assert.equal(result.reason, 'stale');
  assert.equal(sent.length, 0);
  const c = await open();
  await Promise.allSettled([
    c.call('control', { ...execute('lightOn'), requestId: 'parallel-1' }),
    b.call('control', { ...execute('lightOn'), requestId: 'parallel-1' }),
  ]);
  assert.equal(sent.length, 1);
});
test('if G7 fails to acknowledge, another client must not submit again', async (t) => {
  const { a, open, link } = await setup(t);
  let n = 0;
  link.request = async () => {
    n++;
    throw new Fault('timeout');
  };
  const input = execute('pausePrint');
  assert.equal((await a.call('control', input)).status, 'unknown');
  const b = await open();
  assert.equal((await b.call('control', input)).status, 'unknown');
  assert.equal(n, 1);
});
test('human accepted, then job changed: prepare and send both blocked', async (t) => {
  const { a, plant, sent } = await setup(t);
  const r = await a
    .call('control', execute('resumePrint'), { prompt: async () => true })
    .catch((e) => e.message);
  assert.equal(r, 'not_paused');
  const verdict = await a.call('control', execute('stopPrint'), {
    prompt: async () => {
      plant.revision = 'c'.repeat(32);
      return true;
    },
  });
  assert.equal(verdict.reason, 'stale');
  assert.equal(sent.length, 0);
});
test('busy, disabled protection, fault and stale connection are locked', async (t) => {
  const { a, plant, sent } = await setup(t);
  plant.chamber.guard = false;
  await assert.rejects(a.call('chamber', execute('chamberSet', 35)), /heater_locked/);
  plant.print.fault = true;
  await assert.rejects(a.call('control', execute('bedSet', 50)), /printer_fault/);
  plant.print.writable = false;
  await assert.rejects(a.call('control', execute('pausePrint')), /printer_offline_or_stale/);
  plant.busy = true;
  await assert.rejects(a.call('chamber', execute('chamberOff')), /busy/);
  assert.equal(sent.length, 0);
});
test('tracking ignores jitter, detects phase change and stopped thermostat', async (t) => {
  const { a, plant } = await setup(t, 'read');
  const before = await a.call('status', {});
  plant.chamber.temp = 35.4;
  assert.equal((await a.call('track', { after: before.cursor })).changed, false);
  plant.print.phase = 'FINISH';
  plant.chamber.stopped = true;
  const r = await a.call('track', { after: before.cursor });
  assert.equal(r.changed, true);
  assert.equal(r.chamber.regulating, false);
});

test('expired operator approval cannot prepare, even if G7 revision is unchanged', async (t) => {
  const { a, sent } = await setup(t);
  const input = execute('stopPrint');
  await a.call('control', input);
  const now = Date.now();
  t.mock.method(Date, 'now', () => now + 26000);
  assert.equal((await a.call('track', { requestId: input.requestId })).reason, 'expired');
  await assert.rejects(
    a.authorize(input.requestId, async () => true),
    /not_pending/,
  );
  assert.equal(sent.length, 0);
});
test('stop confirmed via independent terminal process path only once', async (t) => {
  const { a, open, sent } = await setup(t);
  const input = execute('stopPrint');
  await a.call('control', input);
  const operator = await open();
  const verdict = await operator.authorize(input.requestId, async () => true);
  assert.equal(verdict.status, 'accepted');
  assert.equal((await a.call('track', { requestId: input.requestId })).status, 'accepted');
  await assert.rejects(
    operator.authorize(input.requestId, async () => true),
    /not_pending/,
  );
  assert.equal(sent.length, 2);
});
test('chamber status does not claim a stale heater is regulating', async (t) => {
  const { a, plant } = await setup(t, 'read');
  plant.chamber.live = false;
  plant.print = null;
  const s = await a.call('status', {});
  assert.equal(s.print, null);
  assert.equal(s.chamber.regulating, false);
  assert.equal(s.chamber.tempC, null);
  assert.equal(s.chamber.relayOn, null);
});
test('one cold camera retry, no retry on access denial', async (t) => {
  const { a, link } = await setup(t, 'read');
  let n = 0;
  link.read = async () => {
    if (!n++) throw new Fault('camera');
    return { route: 'direct', data: Buffer.from('ffd8ffe000ffd9', 'hex') };
  };
  assert.equal((await a.call('camera', {})).bytes, 7);
  assert.equal(n, 2);
  link.read = async () => {
    n++;
    throw new Fault('access_denied');
  };
  await assert.rejects(a.call('camera', {}), /access_denied/);
  assert.equal(n, 3);
});
test('another tool cannot replace the current target or bypass the human step', async (t) => {
  const { a, sent } = await setup(t);
  await assert.rejects(a.call('control', { ...execute('stopPrint'), approved: true }), /invalid_arguments/);
  await assert.rejects(
    a.call('chamber', { ...execute('chamberSet', 32), host: 'printer' }),
    /invalid_arguments/,
  );
  const signal = AbortSignal.abort();
  await assert.rejects(a.call('control', execute('pausePrint'), { signal }), /cancelled/);
  assert.equal(sent.length, 0);
});
