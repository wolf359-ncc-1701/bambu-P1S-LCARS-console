import { readFileSync, lstatSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { check } from './common.mjs';

const base = join(homedir(), '.lcars-camera');
function read(file) {
  try {
    const info = lstatSync(file);
    check(
      isAbsolute(file) &&
        info.isFile() &&
        info.size <= 8192 &&
        (process.platform === 'win32' || (!(info.mode & 0o077) && info.uid === process.getuid())),
      'grant_permissions',
    );
    return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    check(false, 'grant_missing_or_not_private');
  }
}
function desktop() {
  const g = read(join(base, 'team', 'gateway.json')),
    c = read(join(base, 'team', 'cloud.json'));
  check(c.origin === read(join(base, 'deployment.json')).origin, 'origin_mismatch');
  return { address: g.listen, key: g.key, origin: c.origin, token: c.TEAM_TOKEN };
}
export function validate(raw) {
  check(
    raw && typeof raw === 'object' && Object.keys(raw).sort().join() === 'address,key,origin,token',
    'grant_fields',
  );
  const { address, key, origin, token } = raw;
  check(
    [address, key, origin, token].every((v) => typeof v === 'string'),
    'invalid_grant',
  );
  const ip = address.split('.').map(Number);
  check(
    ip.length === 4 &&
      ip.join('.') === address &&
      ip.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) &&
      ip[0] === 100 &&
      ip[1] >= 64 &&
      ip[1] < 128,
    'invalid_address',
  );
  check(
    /^https:\/\/lcars-camera-[a-f0-9]{12}\.[a-z0-9][a-z0-9-]{0,62}\.workers\.dev$/.test(origin),
    'invalid_origin',
  );
  check(
    /^[0-9a-f]{64}$/.test(token) &&
      Buffer.from(key, 'base64').length === 32 &&
      Buffer.from(key, 'base64').toString('base64') === key,
    'invalid_grant',
  );
  return { address, key: Buffer.from(key, 'base64'), origin, token };
}
export function config(env = process.env) {
  const cfg = validate(env.P1S_GRANT_FILE ? read(env.P1S_GRANT_FILE) : desktop());
  const mode = env.P1S_MODE || 'read',
    route = env.P1S_ROUTE || 'auto',
    proxy = env.P1S_PROXY || '';
  check(
    ['read', 'control'].includes(mode) && ['auto', 'direct', 'relay'].includes(route),
    'invalid_options',
  );
  if (proxy)
    check(
      /^(http|socks5h):\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(proxy) && +proxy.split(':')[2] <= 65535,
      'invalid_proxy',
    );
  const dir = env.P1S_STATE_DIR || join(homedir(), '.p1s-mcp');
  check(isAbsolute(dir), 'absolute_state_dir_required');
  const scope = createHash('sha256').update(cfg.key).update(cfg.address).digest('hex').slice(0, 20);
  return { ...cfg, scope, dir, proxy, mode, route };
}
export function exportGrant(path) {
  check(
    path && isAbsolute(path) && !resolve(path).startsWith(resolve(import.meta.dirname)),
    'choose_private_external_path',
  );
  const data = desktop();
  validate(data);
  writeFileSync(path, JSON.stringify(data), { mode: 0o600, flag: 'wx' });
}
