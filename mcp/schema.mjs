import { z } from 'zod';
import { check } from './common.mjs';

export const catalog = {
  control: {
    pausePrint: ['暂停打印'],
    resumePrint: ['恢复打印', null, true],
    stopPrint: ['终止本单打印，无法继续', null, true],
    lightOn: ['打开照明'],
    lightOff: ['关闭照明'],
    partFanSet: ['部件风扇', [0, 100, 1, '%']],
    auxFanSet: ['辅助风扇', [0, 100, 1, '%']],
    chamberFanSet: ['机箱风扇', [0, 100, 1, '%']],
    speedSet: ['速度档位，1 静音、2 标准、3 运动、4 狂飙', [1, 4, 1, '档']],
    nozzleSet: ['喷嘴目标温度', [0, 300, 1, '°C'], true],
    bedSet: ['热床目标温度', [0, 100, 1, '°C'], true],
  },
  chamber: {
    chamberSet: ['启动恒温或调整目标', [20, 55, 0.1, '°C'], true],
    chamberOff: ['关闭仓温加热'],
    chamberAfter: ['本单打印结束关闭仓温'],
    afterOff: ['取消本单结束关仓', null, true],
    chamberStopIn: ['定时关仓，保留更早的停机时间', [1, 720, 1, '分钟']],
  },
};
const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/);
const delay = z.number().int().min(0).max(20).optional();
const action = (group) =>
  z.strictObject({
    action: z.enum(Object.keys(catalog[group])),
    value: z
      .number()
      .finite()
      .optional()
      .describe('温度用摄氏度，风扇用百分数，速度用档位，定时用分钟。无参数动作必须省略。'),
    preview: z.boolean().optional().describe('默认 true 只预览，false 请求实际执行。'),
    requestId: id
      .optional()
      .describe('实际执行必填，8–64 个英数字、下划线或短横线，首次用英数字开头。每项新操作用新 ID。'),
  });
const definitions = {
  discover: [z.strictObject({}), '查看 P1S 能力、单位、动作范围、确认方式及当前授权，不连接打印机。'],
  status: [
    z.strictObject({}),
    '读取 G7 当前打印进度、层数、剩余分钟、故障、喷嘴、热床、风扇、速度、灯和仓温。',
  ],
  track: [
    z.strictObject({
      after: z
        .string()
        .regex(/^[a-f0-9]{24}$/)
        .optional(),
      waitSec: delay,
      requestId: id.optional(),
    }),
    '传上次 cursor 作为 after，等待打印进度变化，waitSec 为 0–20 秒。或只传 requestId 查操作回执。',
  ],
  camera: [
    z.strictObject({ quality: z.enum(['preview', 'still']).optional() }),
    '仅在用户要求看画面时获取一帧 JPEG。默认 preview，still 为高清。',
  ],
  control: [
    action('control'),
    '一次打印机操作。默认只预览。停印、恢复和温控需人工确认。禁止自动重试未知结果。',
  ],
  chamber: [
    action('chamber'),
    '操作 G7 执行的仓温控制。chamberSet 使用 20–55°C，精度 0.1，可能启动加热。默认只预览。',
  ],
};
export const tools = Object.entries(definitions).map(([name, [schema, description]]) => {
  const inputSchema = z.toJSONSchema(schema, { target: 'draft-7' });
  delete inputSchema.$schema;
  const write = Object.hasOwn(catalog, name);
  return {
    name,
    description,
    inputSchema,
    annotations: {
      readOnlyHint: !write,
      destructiveHint: write,
      idempotentHint: true,
      openWorldHint: name !== 'discover',
    },
  };
});
export function parse(name, args) {
  check(Object.hasOwn(definitions, name), 'unknown_tool');
  const out = definitions[name][0].safeParse(args);
  check(out.success, 'invalid_arguments');
  const a = out.data;
  if (name === 'track')
    check(a.requestId ? !a.after && a.waitSec === undefined : !a.waitSec || !!a.after, 'invalid_track');
  if (!Object.hasOwn(catalog, name)) return a;
  const [label, range, human = false] = catalog[name][a.action];
  const factor = a.action === 'chamberSet' ? 10 : 1;
  if (range)
    check(
      Number.isInteger(a.value * factor) && a.value >= range[0] && a.value <= range[1],
      'invalid_value',
    );
  else check(a.value === undefined, 'unexpected_value');
  check(a.preview !== false || a.requestId, 'request_id_required');
  return {
    group: name,
    action: a.action,
    ...(range ? { value: a.value } : {}),
    human,
    label: label + (range ? ' ' + a.value + range[3] : ''),
    id: a.requestId,
    preview: a.preview !== false,
  };
}
export function commands() {
  return Object.entries(catalog).flatMap(([tool, list]) =>
    Object.entries(list).map(([action, [label, r, human = false]]) => ({
      tool,
      action,
      label,
      human,
      ...(r ? { min: r[0], max: r[1], step: r[2], unit: r[3] } : {}),
    })),
  );
}
const n = z.number().finite().nullable(),
  b = z.boolean(),
  int = z.number().int();
export const revision = z.string().regex(/^[a-f0-9]{32}$/);
const state = z.object({
  ok: z.literal(true),
  version: z.literal(1),
  revision,
  busy: b,
  print: z
    .object({
      phase: z.enum(['IDLE', 'RUNNING', 'PREPARE', 'PAUSE', 'FINISH', 'FAILED']),
      percent: int.min(0).max(100),
      layer: int,
      layers: int,
      minutes: int,
      active: b,
      fault: b,
      writable: b,
      light: b.nullable(),
      bed: n,
      bedTarget: n,
      nozzle: n,
      nozzleTarget: n,
      speed: n,
      fans: z.tuple([n, n, n]),
    })
    .nullable(),
  chamber: z.object({
    live: b,
    writable: b,
    temp: n,
    target: n,
    hold: b,
    stopped: b,
    relay: b,
    guard: b,
    phase: z.enum(['off', 'wait', 'warm', 'hold', 'trim', 'ptc', 'cutoff']),
    duty: n,
    after: b,
    stopStatus: z.enum(['idle', 'failed', 'pending']),
    timer: n,
  }),
});
export function sanitize(raw) {
  const res = state.safeParse(raw);
  check(res.success, 'bad_state');
  return res.data;
}
export function gate(s, op) {
  if (s.busy) return 'busy';
  const p = s.print,
    c = s.chamber,
    a = op.action;
  if (op.group === 'chamber') {
    if (!c.writable || !c.live) return 'chamber_offline';
    if (a === 'chamberSet' && (!c.guard || c.stopStatus !== 'idle')) return 'heater_locked';
    if (a === 'chamberAfter' && !p?.active) return 'no_active_print';
    if (a === 'afterOff' && !c.after) return 'not_armed';
  } else {
    if (!p?.writable) return 'printer_offline_or_stale';
    if (p.fault && !['pausePrint', 'stopPrint'].includes(a)) return 'printer_fault';
    if (['pausePrint', 'resumePrint', 'stopPrint', 'speedSet'].includes(a) && !p.active)
      return 'no_active_print';
    if (a === 'pausePrint' && p.phase !== 'RUNNING') return 'not_running';
    if (a === 'resumePrint' && p.phase !== 'PAUSE') return 'not_paused';
  }
  return null;
}
