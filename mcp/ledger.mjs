import { mkdirSync, lstatSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { check } from './common.mjs';

export async function ledger(cfg) {
  const { DatabaseSync } = await import('node:sqlite');
  mkdirSync(cfg.dir, { recursive: true, mode: 0o700 });
  const st = lstatSync(cfg.dir);
  check(
    st.isDirectory() &&
      (process.platform === 'win32' || (!(st.mode & 0o077) && st.uid === process.getuid())),
    'private_state_dir_required',
  );
  const path = join(cfg.dir, 'ops-' + cfg.scope + '.sqlite');
  const db = new DatabaseSync(path);
  if (process.platform !== 'win32') chmodSync(path, 0o600);
  db.exec(
    'PRAGMA busy_timeout=2500; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS ops(id TEXT PRIMARY KEY, op TEXT, rev TEXT, created INTEGER, state TEXT, result TEXT)',
  );
  const get = (id) => {
    const r = db.prepare('SELECT * FROM ops WHERE id=?').get(id);
    if (!r) return undefined;
    return { ...r, op: JSON.parse(r.op), result: r.result ? JSON.parse(r.result) : null };
  };
  return {
    get,
    close: () => db.close(),
    start(op, rev, now) {
      db.prepare("INSERT OR IGNORE INTO ops VALUES (?,?,?,?,'waiting',NULL)").run(
        op.id,
        JSON.stringify(op),
        rev,
        now,
      );
      return get(op.id);
    },
    claim(id) {
      return (
        db.prepare("UPDATE ops SET state='sending' WHERE id=? AND state='waiting'").run(id).changes === 1
      );
    },
    finish(id, result, from = 'sending') {
      return (
        db
          .prepare("UPDATE ops SET state='done',result=? WHERE id=? AND state=?")
          .run(JSON.stringify(result), id, from).changes === 1
      );
    },
  };
}
