import { exportGrant } from './config.mjs';
import { check, safeError } from './common.mjs';
try {
  check(process.argv.length === 4 && process.argv[2] === '--team-access', 'explicit_team_access_required');
  exportGrant(process.argv[3]);
  console.log('已创建队员级授权文件。持有者可以操作真实打印机和仓温，请勿随包分发。');
} catch (e) {
  console.error(safeError(e));
  process.exitCode = 1;
}
