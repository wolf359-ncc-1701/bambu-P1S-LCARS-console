export class Fault extends Error {}
export const check = (ok, code) => {
  if (!ok) throw new Fault(code);
};
export const safeError = (e) => (e instanceof Fault ? e.message : 'operation_failed');
export const unknown = {
  status: 'unknown',
  retry: false,
  message: '未收到明确回执。请查询实际状态，不要重发。',
};
