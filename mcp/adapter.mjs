import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { check, safeError, unknown } from './common.mjs';
import { tools, commands, parse, sanitize, gate, revision } from './schema.mjs';
import { gateway } from './wire.mjs';
import { ledger } from './ledger.mjs';

const hex = (s) => createHash('sha256').update(JSON.stringify(s)).digest('hex').slice(0, 24);
const approvedMs = 25000;
const refused = (reason) => ({ status: 'refused', reason, retry: false });
function project(s, route) {
  const { print: p, chamber: c, busy } = s;
  const cursor = hex([
    p?.phase,
    p?.percent,
    p?.layer,
    p?.layers,
    p?.minutes,
    p?.fault,
    p?.writable,
    c.live,
    c.stopped,
    c.after,
    c.stopStatus,
  ]);
  return {
    cursor,
    route,
    observedAt: new Date().toISOString(),
    busy,
    print: p && {
      phase: p.phase,
      percent: p.percent,
      layer: p.layer,
      layers: p.layers,
      remainingMin: p.minutes,
      active: p.active,
      fault: p.fault,
      writable: p.writable,
      light: p.light,
      speedLevel: p.speed,
      nozzleC: p.nozzle,
      nozzleTargetC: p.nozzleTarget,
      bedC: p.bed,
      bedTargetC: p.bedTarget,
      fansPct: { part: p.fans[0], aux: p.fans[1], chamber: p.fans[2] },
    },
    chamber: {
      live: c.live,
      writable: c.writable,
      tempC: c.live ? c.temp : null,
      targetC: c.target,
      holdEnabled: c.hold,
      stopped: c.stopped,
      regulating: c.live && c.hold && !c.stopped,
      relayOn: c.live ? c.relay : null,
      protection: c.guard,
      phase: c.phase,
      dutyPct: c.duty,
      stopAfterPrint: c.after,
      stopStatus: c.stopStatus,
      stopInMin: c.timer,
    },
  };
}

export async function createAdapter(cfg, link = gateway(cfg)) {
  const control = cfg.mode === 'control';
  const db = control ? await ledger(cfg) : null;
  let lastRead = 0;
  async function snapshot(signal) {
    if (Date.now() - lastRead < 500) await delay(510 - (Date.now() - lastRead), null, { signal });
    check(!signal?.aborted, 'cancelled');
    const { data, route } = await link.read('state', signal);
    lastRead = Date.now();
    const state = sanitize(data);
    return { state, route, view: project(state, route) };
  }
  function record(id, op) {
    const row = db?.get(id);
    check(row, 'receipt_not_found');
    if (op)
      check(
        op.action === row.op.action && op.value === row.op.value && op.group === row.op.group,
        'request_id_conflict',
      );
    const info = { requestId: id, action: row.op.action, label: row.op.label };
    if (row.result) return { ...info, ...row.result };
    if (row.state === 'sending') return { ...info, ...unknown };
    if (Date.now() < row.created || Date.now() - row.created >= approvedMs)
      return { ...info, ...refused('expired') };
    return {
      ...info,
      status: 'waiting_human',
      expiresAt: new Date(row.created + approvedMs).toISOString(),
      message: '请用户在宿主终端亲自运行 node approve.mjs ' + id + ' 确认。禁止代理代为批准。',
    };
  }
  async function commit(id, signal, initial) {
    const row = db.get(id);
    check(row && row.state === 'waiting', 'not_pending');
    const op = row.op;
    check(db.claim(id), 'already_claimed');
    let result,
      submitted = false;
    try {
      const { state: s, route } = initial ?? (await snapshot(signal));
      const block = gate(s, op);
      check(!block, block);
      check(row.rev === s.revision, 'stale');
      function current() {
        check(!signal?.aborted, 'cancelled');
        check(Date.now() >= row.created && Date.now() - row.created < approvedMs, 'expired');
      }
      current();
      const args = { cmd: op.action, revision: s.revision };
      if (op.value !== undefined)
        args.value = op.action === 'chamberSet' ? Math.round(op.value * 10) : op.value;
      if (op.human) {
        const issued = Date.now();
        const reply = await link.request(route, { call: 'prepare', ...args }, signal);
        check(
          reply.ok === true && revision.safeParse(reply.confirm).success && Date.now() - issued < 10500,
          'confirm_failed',
        );
        args.confirm = reply.confirm;
      }
      current();
      // Durable claim precedes the only send. A missing answer is never replayed.
      submitted = true;
      const reply = await link.request(route, { call: 'send', ...args }, signal);
      result = reply.ok === true ? { status: 'accepted', route, verifyWith: 'status' } : unknown;
    } catch (e) {
      const reason = safeError(e);
      result =
        submitted && !['busy', 'stale', 'confirm', 'locked', 'job', 'invalid', 'refused'].includes(reason)
          ? unknown
          : refused(reason);
    }
    db.finish(id, result);
    return record(id);
  }
  async function operate(op, { signal, prompt }) {
    if (!op.preview) {
      check(control, 'read_only');
      if (db.get(op.id)) return record(op.id, op);
    }
    const snap = await snapshot(signal);
    const block = gate(snap.state, op);
    if (op.preview)
      return {
        status: 'preview',
        dispatch: false,
        action: op.action,
        label: op.label,
        human: op.human,
        mode: cfg.mode,
        deviceBlock: block,
        printPhase: snap.state.print?.phase ?? null,
      };
    check(!block, block);
    if (db.get(op.id)) return record(op.id, op);
    const row = db.start(op, snap.state.revision, Date.now());
    const existing = record(op.id, op);
    if (row.state !== 'waiting' || row.rev !== snap.state.revision) return existing;
    if (!op.human) return commit(op.id, signal, snap);
    if (!prompt) return existing;
    let yes = false;
    try {
      yes = await prompt(op.label, op.id, signal);
    } catch {}
    if (!yes) {
      db.finish(op.id, refused('confirmation_declined'), 'waiting');
      return record(op.id);
    }
    return commit(op.id, signal);
  }
  async function call(name, input, ctx = {}) {
    const a = parse(name, input);
    check(!ctx.signal?.aborted, 'cancelled');
    if (name === 'discover')
      return {
        service: 'p1s-lcars',
        version: '1.0.0',
        mode: cfg.mode,
        route: cfg.route,
        tools: tools.map((t) => t.name),
        actions: commands(),
        previewDefault: true,
        confirmation: ctx.prompt ? 'human_form' : 'local_operator',
        note: '状态以 G7 为准。摄像头返回 JPEG。仅允许列出的单项动作。unknown 时先核对状态，不得自动重发。',
      };
    if (name === 'status') return (await snapshot(ctx.signal)).view;
    if (name === 'track') {
      if (a.requestId) return record(a.requestId);
      const end = Date.now() + (a.waitSec ?? 0) * 1000;
      let view = (await snapshot(ctx.signal)).view;
      while (a.after === view.cursor && Date.now() + 1200 < end) {
        await delay(1200, null, { signal: ctx.signal });
        try {
          view = (
            await snapshot(
              AbortSignal.any([
                AbortSignal.timeout(Math.max(1, end - Date.now())),
                ...(ctx.signal ? [ctx.signal] : []),
              ]),
            )
          ).view;
        } catch (e) {
          if (Date.now() >= end && !ctx.signal?.aborted) break;
          throw e;
        }
      }
      return {
        ...view,
        changed: a.after ? view.cursor !== a.after : null,
        timedOut: !!a.waitSec && a.after === view.cursor,
      };
    }
    if (name === 'camera') {
      const quality = a.quality ?? 'preview';
      const call = quality === 'preview' ? 'frame' : 'still';
      let response;
      try {
        response = await link.read(call, ctx.signal);
      } catch (e) {
        // A cold G7 camera may still be warming up at the first 4.8 s deadline.
        if (e.message !== 'camera') throw e;
        await delay(800, null, { signal: ctx.signal });
        response = await link.read(call, ctx.signal);
      }
      const { data, route } = response;
      check(Buffer.isBuffer(data) && data.length > 4 && data.length <= 2097152, 'bad_image');
      return { quality, route, bytes: data.length, receivedAt: new Date().toISOString(), image: data };
    }
    return operate(a, ctx);
  }
  return {
    tools,
    call,
    close: () => {
      link.close?.();
      db?.close();
    },
    async authorize(id, ask) {
      check(control, 'read_only');
      parse('track', { requestId: id });
      const receipt = record(id);
      check(receipt.status === 'waiting_human' && db.get(id).op.human, 'not_pending');
      if (await ask(receipt.label, id)) return commit(id);
      db.finish(id, refused('confirmation_declined'), 'waiting');
      return record(id);
    },
  };
}
