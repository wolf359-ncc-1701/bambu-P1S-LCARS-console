import { config } from './config.mjs';
import { createAdapter } from './adapter.mjs';
import { serve, probe } from './transport.mjs';
import { check, safeError } from './common.mjs';

async function launch() {
  const args = process.argv.slice(2);
  check(
    args.every((x) => ['--probe', '--http'].includes(x)),
    'invalid_options',
  );
  check(!process.env.P1S_CALL_DEPTH || process.env.P1S_CALL_DEPTH === '0', 'recursive_call');
  const http = args.includes('--http'),
    secret = process.env.P1S_LOCAL_KEY;
  const cfg = args.includes('--probe') ? null : config();
  if (http && cfg)
    check(secret !== cfg.token && secret !== cfg.key.toString('base64url'), 'separate_local_auth_required');
  const adapter = cfg ? await createAdapter(cfg) : probe();
  const transport = await serve(
    adapter,
    http ? { port: Number(process.env.P1S_PORT || 4188), secret } : {},
  );
  if (http) console.error('P1S MCP listening on 127.0.0.1:' + transport.address().port + '/mcp');
}
launch().catch((e) => {
  console.error(safeError(e));
  process.exitCode = 1;
});
