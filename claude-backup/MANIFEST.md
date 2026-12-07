# bambu-P1S-LCARS-console Non-Git Context & Artifacts Backup

- **Branch**: `Claude-backup`
- **Backup Date**: 2026-12-07
- **Code Baseline**: branch `lcars-console` @ `caab0e9` (`V1.3.2beta2`)

## Archive Mapping

| Directory in `claude-backup/` | Original Local Path |
|---|---|
| `claude-context/projects/E--claude-BAMBU-CTRL/` | `C:\Users\user\.claude\projects\E--claude-BAMBU-CTRL` |
| `claude-context/desktop-sessions/` | Claude Desktop session metadata JSONs (`local_12451e9f...`, `local_aa448e6c...`, `local_9a818bb5...`, `local_2d0c61da...`) |
| `skills/lcars-design/` | `C:\Users\user\.claude\skills\lcars-design` |
| `skills/lcars-pro/` | `C:\Users\user\.claude\skills\lcars-pro` |
| `skills/local-router-model/` | `C:\Users\user\.claude\skills\local-router-model` (`config.local.json` excluded) |
| `skills/lcars-previews/` | `E:\agent\claude\lcars-previews` |
| `workspace-non-git/.claude/` | `E:\agent\claude\BAMBU CTRL\.claude` |
| `workspace-non-git/icon/` | `E:\agent\claude\BAMBU CTRL\icon` |
| `workspace-non-git/router-runs/` | `E:\agent\claude\BAMBU CTRL\router-runs` |
| `workspace-non-git/font-work/` | `E:\agent\claude\BAMBU CTRL\font-work` |
| `workspace-non-git/psforge_debug.log` | `E:\agent\claude\BAMBU CTRL\psforge_debug.log` |
| `repo-untracked/ios/` | `E:\agent\claude\BAMBU CTRL\bambulab-p1screen\ios` |
| `repo-untracked/logs/frontend.log` | `E:\agent\claude\BAMBU CTRL\bambulab-p1screen\logs\frontend.log` |

## Sanitization & Splitting Notes

- **API Keys Excluded**: `skills/local-router-model/config.local.json` was excluded, and any standalone `sk-...` tokens were redacted as `[REDACTED_SK_KEY]`.
- **IPv4 Encryption**: IPv4 addresses (excluding loopback `127.*`, `0.0.0.0`, `255.255.255.255`, multicast `224-239.*`, leading-zero firmware strings, and low-octet version numbers) are deterministically encrypted as `[IPENC:<8hex>]` via a 4-round HMAC-SHA256 Feistel cipher over 32-bit IPv4. The passphrase is NOT stored in this repository.
- **Line-Aligned JSONL Splits (<= 45 MB per file)**:
- `claude-context/projects/E--claude-BAMBU-CTRL/12451e9f-2379-4971-9745-53ea9968e844.jsonl` (17947 lines) -> `12451e9f-2379-4971-9745-53ea9968e844.part01.jsonl` (44.97 MB), `12451e9f-2379-4971-9745-53ea9968e844.part02.jsonl` (44.97 MB), `12451e9f-2379-4971-9745-53ea9968e844.part03.jsonl` (28.66 MB)
- `claude-context/projects/E--claude-BAMBU-CTRL/aa448e6c-480d-4450-90e2-e7b25cbbbec0.jsonl` (13641 lines) -> `aa448e6c-480d-4450-90e2-e7b25cbbbec0.part01.jsonl` (44.97 MB), `aa448e6c-480d-4450-90e2-e7b25cbbbec0.part02.jsonl` (44.92 MB), `aa448e6c-480d-4450-90e2-e7b25cbbbec0.part03.jsonl` (7.87 MB)

Reassemble split JSONL files (for example in bash / PowerShell):
```bash
cat 12451e9f-2379-4971-9745-53ea9968e844.part*.jsonl > 12451e9f-2379-4971-9745-53ea9968e844.jsonl
```
