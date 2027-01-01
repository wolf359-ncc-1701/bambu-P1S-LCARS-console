import { createInterface } from 'node:readline/promises';
import { createAdapter } from './adapter.mjs';
import { config } from './config.mjs';
import { check, safeError } from './common.mjs';
let app;
try {
  check(
    process.stdin.isTTY && process.stdout.isTTY && process.argv.length === 3,
    'interactive_terminal_required',
  );
  const cfg = config();
  check(cfg.mode === 'control', 'control_mode_required');
  app = await createAdapter(cfg);
  const receipt = await app.authorize(process.argv[2], async (label, id) => {
    const io = createInterface({ input: process.stdin, output: process.stdout });
    try {
      console.log('P1S · 确认真实设备操作 ' + label);
      return (await io.question('输入请求 ID ' + id + ' 执行，其他输入取消 ')) === id;
    } finally {
      io.close();
    }
  });
  console.log(JSON.stringify(receipt));
} catch (e) {
  console.error(safeError(e));
  process.exitCode = 1;
} finally {
  app?.close();
}
