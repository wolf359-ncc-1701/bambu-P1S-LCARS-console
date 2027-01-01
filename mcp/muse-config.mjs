import { join } from 'node:path';
import { homedir } from 'node:os';
import { check, safeError } from './common.mjs';
try {
  const args = process.argv.slice(2);
  check(
    args.every((k) => ['--control', '--probe', '--desktop', '--local-proxy'].includes(k)),
    'invalid_options',
  );
  const probe = args.includes('--probe');
  check(!probe || args.length === 1, 'probe_isolated');
  const env = probe ? {} : { P1S_MODE: args.includes('--control') ? 'control' : 'read', P1S_ROUTE: 'auto' };
  if (!probe && !args.includes('--desktop')) env.P1S_GRANT_FILE = join(homedir(), '.p1s-mcp', 'team.json');
  if (args.includes('--local-proxy')) env.P1S_PROXY = 'http://127.0.0.1:7897';
  const server = {
    command: process.execPath,
    args: [join(import.meta.dirname, 'main.mjs'), ...(probe ? ['--probe'] : [])],
    env,
  };
  console.log(JSON.stringify({ mcpServers: { 'p1s-lcars': server } }, null, 2));
} catch (e) {
  console.error(safeError(e));
  process.exitCode = 1;
}
