import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { serve, probe } from './transport.mjs';
import { check, safeError, Fault } from './common.mjs';

const args = process.argv.slice(2);
const live = args.includes('--live');
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => /^P1S_(GRANT_FILE|STATE_DIR|ROUTE|PROXY)$/.test(key)),
);
async function verify(transport, mode, real) {
  const client = new Client({ name: 'p1s-doctor', version: '1.0.0' });
  async function call(name, input = {}) {
    const r = await client.callTool({ name, arguments: input });
    if (r.isError) throw new Fault(r.structuredContent?.error?.match(/^[a-z_]+$/)?.[0] ?? 'tool_error');
    return r;
  }
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    check(
      tools.map((x) => x.name).join() === 'discover,status,track,camera,control,chamber',
      'tools_mismatch',
    );
    const discover = (await call('discover')).structuredContent;
    if (!real) {
      check(discover.gate === 'P1S-PROBE-OK' && discover.dispatch === false, 'probe_failed');
      console.log(mode, 'P1S-PROBE-OK', tools.length, 'tools, dispatch=false');
      return;
    }
    check(discover.mode === 'read', 'expected_read_mode');
    const state = (await call('status')).structuredContent;
    console.log(
      'status',
      JSON.stringify({
        route: state.route,
        phase: state.print?.phase,
        percent: state.print?.percent,
        layer: state.print?.layer,
        layers: state.print?.layers,
        minutes: state.print?.remainingMin,
        chamberC: state.chamber.tempC,
        targetC: state.chamber.targetC,
        live: state.chamber.live,
        regulating: state.chamber.regulating,
      }),
    );
    const tracked = (await call('track', { after: state.cursor, waitSec: 2 })).structuredContent;
    check(tracked.cursor && typeof tracked.changed === 'boolean', 'track_failed');
    console.log('track', tracked.changed ? 'changed' : 'same');
    for (const [name, action] of [
      ['control', 'lightOn'],
      ['chamber', 'chamberOff'],
    ]) {
      const preview = (await call(name, { action, preview: true })).structuredContent;
      check(preview.status === 'preview' && preview.dispatch === false, 'preview_failed');
      console.log(name, 'preview only, dispatch=false');
    }
    if (args.includes('--camera')) {
      const photo = await call('camera');
      const image = photo.content.find((p) => p.type === 'image');
      check(
        image?.mimeType === 'image/jpeg' &&
          Buffer.from(image.data, 'base64').length === photo.structuredContent.bytes,
        'image_failed',
      );
      console.log('camera JPEG', photo.structuredContent.bytes, 'bytes');
    }
  } finally {
    await client.close();
  }
}
async function main() {
  check(
    args.every((v) => v === '--live' || v === '--camera') && (!args.includes('--camera') || live),
    'invalid_options',
  );
  const stdio = (real) =>
    new StdioClientTransport({
      command: process.execPath,
      args: [join(import.meta.dirname, 'main.mjs'), ...(real ? [] : ['--probe'])],
      env: { ...env, P1S_MODE: 'read' },
    });
  await verify(stdio(false), 'stdio', false);
  const secret = randomBytes(32).toString('hex');
  const listener = await serve(probe(), { port: 0, secret });
  try {
    const url = new URL('http://127.0.0.1:' + listener.address().port + '/mcp');
    await verify(
      new StreamableHTTPClientTransport(url, {
        requestInit: { headers: { Authorization: 'Bearer ' + secret } },
      }),
      'HTTP',
      false,
    );
  } finally {
    listener.closeAllConnections();
    listener.close();
  }
  if (live) await verify(stdio(true), 'live', true);
}
main().catch((e) => {
  console.error(safeError(e));
  process.exitCode = 1;
});
