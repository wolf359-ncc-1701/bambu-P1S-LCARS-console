import net from 'node:net';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import WebSocket from 'ws';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { SocksProxyAgent } from 'socks-proxy-agent';
import { check, Fault } from './common.mjs';

const MAX = 2 * 1024 * 1024;
const concat = (...args) => Buffer.concat(args);
function session(key, question, request) {
  check(question.length === 16, 'bad_challenge');
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(concat(Buffer.from('LCARS-G7/1/request'), question));
  const data = concat(
    nonce,
    cipher.update(JSON.stringify(request), 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  );
  check(data.length <= 1024, 'oversize');
  return {
    data,
    open(box) {
      check(box.length >= 28 && box.length <= MAX, 'bad_reply');
      const d = createDecipheriv('aes-256-gcm', key, box.subarray(0, 12));
      d.setAAD(concat(Buffer.from('LCARS-G7/1/reply'), question, nonce));
      d.setAuthTag(box.subarray(-16));
      try {
        return concat(d.update(box.subarray(12, -16)), d.final());
      } catch {
        throw new Fault('invalid_authentication');
      }
    },
  };
}
function connect(cfg, route, req, signal, ms, pool) {
  return new Promise((resolve, reject) => {
    const direct = route === 'direct';
    let sock,
      done = false,
      packet;
    const finish = (err, body) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (direct) sock?.destroy();
      else if (!err && sock && sock.readyState === WebSocket.OPEN && !pool.idle && !pool.closed) {
        sock.removeAllListeners('message');
        sock.removeAllListeners('error');
        sock.removeAllListeners('close');
        const expire = () => {
          if (pool.idle === sock) pool.idle = undefined;
          clearTimeout(sock.idleTimer);
          if (sock.readyState === WebSocket.OPEN) sock.terminate();
        };
        sock.once('error', expire);
        sock.once('close', expire);
        sock.once('message', expire);
        pool.idle = sock;
        sock.idleTimer = setTimeout(expire, 30000).unref();
      } else sock?.terminate();
      if (err) reject(err instanceof Fault ? err : new Fault('offline'));
      else resolve(body);
    };
    const abort = () => finish(new Fault('cancelled'));
    const guard =
      (fn) =>
      (...args) => {
        if (!done)
          try {
            fn(...args);
          } catch (e) {
            finish(e);
          }
      };
    const timer = setTimeout(() => finish(new Fault('timeout')), ms);
    if (signal?.aborted) return abort();
    signal?.addEventListener('abort', abort, { once: true });
    try {
      if (direct) {
        sock = net.createConnection({ host: cfg.address, port: cfg.testPort ?? 8894, family: 4 });
        let buf = Buffer.alloc(0),
          size = 0;
        sock.on(
          'data',
          guard((chunk) => {
            buf = concat(buf, chunk);
            if (!packet) {
              if (buf.length < 16) return;
              check(buf.length === 16, 'bad_challenge');
              packet = session(cfg.key, buf, req);
              buf = Buffer.alloc(0);
              const len = Buffer.alloc(4);
              len.writeUInt32BE(packet.data.length);
              sock.write(concat(len, packet.data));
              return;
            }
            if (!size && buf.length >= 4) {
              size = buf.readUInt32BE();
              check(size >= 28 && size <= MAX, 'bad_reply');
            }
            if (size && buf.length >= size + 4) {
              check(buf.length === size + 4, 'bad_reply');
              finish(null, packet.open(buf.subarray(4)));
            }
          }),
        );
      } else {
        const spare = pool.idle;
        pool.idle = undefined;
        if (spare && spare.readyState === WebSocket.OPEN && Date.now() - spare.born < 255000) {
          sock = spare;
          clearTimeout(sock.idleTimer);
          for (const event of ['error', 'message', 'close']) sock.removeAllListeners(event);
        } else {
          spare?.terminate();
          const agent = !cfg.proxy
            ? undefined
            : cfg.proxy.startsWith('http:')
              ? new HttpsProxyAgent(cfg.proxy)
              : new SocksProxyAgent(cfg.proxy);
          sock = new WebSocket(cfg.origin.replace(/^https:/, 'wss:') + '/v1/team', {
            headers: { Authorization: 'Bearer ' + cfg.token },
            agent,
            followRedirects: false,
            perMessageDeflate: false,
            handshakeTimeout: Math.min(ms, 7000),
            maxPayload: MAX + 17,
            rejectUnauthorized: true,
          });
          sock.born = Date.now();
        }
        const id = randomBytes(16);
        if (sock.readyState !== WebSocket.OPEN)
          sock.once('unexpected-response', (_r, res) => {
            res.destroy();
            finish(
              new Fault(
                [401, 403].includes(res.statusCode)
                  ? 'access_denied'
                  : res.statusCode === 429
                    ? 'busy'
                    : 'offline',
              ),
            );
          });
        const hello = guard(() => sock.send(concat(Buffer.from([17]), id)));
        if (sock.readyState === WebSocket.OPEN) queueMicrotask(hello);
        else sock.once('open', hello);
        sock.on(
          'message',
          guard((bytes, binary) => {
            check(
              binary &&
                bytes.length >= 17 &&
                bytes[0] === (packet ? 18 : 17) &&
                bytes.subarray(1, 17).equals(id),
              'bad_reply',
            );
            if (!packet) {
              packet = session(cfg.key, bytes.subarray(17), req);
              sock.send(concat(Buffer.from([18]), id, packet.data));
            } else finish(null, packet.open(bytes.subarray(17)));
          }),
        );
      }
      sock.once('error', () => finish(new Fault('offline')));
      sock.once('close', () => finish(new Fault('offline')));
    } catch (e) {
      finish(e);
    }
  });
}

export function gateway(cfg, transact = connect) {
  const pool = {};
  const station = randomBytes(5).toString('hex');
  let directAt = 0;
  async function request(route, payload, signal) {
    const photo = ['frame', 'still'].includes(payload.call);
    const limit = photo
      ? payload.call === 'still'
        ? 30000
        : 14000
      : route === 'direct' && cfg.route === 'auto' && payload.call === 'state'
        ? 3200
        : 10500;
    const raw = await transact(cfg, route, { ...payload, station }, signal, limit, pool);
    if (
      photo &&
      raw.length > 4 &&
      raw[0] === 255 &&
      raw[1] === 216 &&
      raw.at(-2) === 255 &&
      raw.at(-1) === 217
    )
      return raw;
    check(raw.length <= 16384, 'bad_reply');
    let data;
    try {
      data = JSON.parse(raw.toString('utf8'));
    } catch {
      throw new Fault('bad_reply');
    }
    check(data && typeof data === 'object' && !Array.isArray(data), 'bad_reply');
    if (!data.ok) {
      const reason = [
        'busy',
        'offline',
        'stale',
        'confirm',
        'job',
        'locked',
        'camera',
        'invalid',
        'refused',
        'unconfirmed',
        'timeout',
        'unknown',
      ].includes(data.error)
        ? data.error
        : 'unknown';
      throw new Fault(reason);
    }
    check(!photo && data.ok === true, 'bad_reply');
    return data;
  }
  async function read(call, signal) {
    const first = cfg.route === 'auto' ? (Date.now() < directAt ? 'relay' : 'direct') : cfg.route;
    check(['state', 'frame', 'still'].includes(call), 'invalid_read');
    const routes =
      cfg.route === 'auto'
        ? first === 'direct'
          ? ['direct', 'relay', 'relay']
          : ['relay', 'direct', 'relay']
        : first === 'relay'
          ? ['relay', 'relay']
          : ['direct'];
    for (const [index, route] of routes.entries()) {
      try {
        const data = await request(route, { call }, signal);
        if (route === 'direct') directAt = 0;
        return { data, route };
      } catch (e) {
        if (!['offline', 'timeout'].includes(e.message) || index === routes.length - 1) throw e;
        if (route === 'direct') directAt = Date.now() + 20000;
      }
    }
  }
  return {
    read,
    request,
    close() {
      pool.closed = true;
      pool.idle?.terminate();
      pool.idle = undefined;
    },
  };
}
