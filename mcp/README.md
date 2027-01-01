# P1S LCARS MCP 1.0.0

Muse 用六个工具读取 G7，并通过 G7 控制一台 P1S。只需 Node.js 22.13 以上，推荐 24 或 26。便携包带运行依赖，无需执行安装脚本。它不包含设备凭据、Tailscale 入网密钥、打印机账号或 ADB。G7 负责打印机连接、仓温算法和保护。

## 一分钟验证

在解压后的 p1s-lcars-mcp 目录运行。前两条检查只用本机模拟设备。第三条输出适合这台宿主的 MCP 配置，不修改 Muse。

```sh
node doctor.mjs
node --test test/actions.mjs test/bridge.mjs
node muse-config.mjs --probe
```

把输出中 `mcpServers` 下的 `p1s-lcars` 合并到 Muse 原有配置中。重新加载该服务，查看六个工具，调用 `discover({})`，预期 `P1S-PROBE-OK` 和 `dispatch=false`。探针禁止其他调用。若使用源码包，先运行 `npm ci --ignore-scripts --no-audit --no-fund`。

## 本机接入

在原 Windows 电脑上以配置 G7 的同一用户启动，沿用现有队员通道。下面的 PowerShell 命令让中继经本机代理连接。直接通道仍走 Tailscale。若没有该代理，请省略代理环境变量和 --local-proxy。

```powershell
$env:P1S_PROXY='http://127.0.0.1:7897'
node doctor.mjs --live --camera
node muse-config.mjs --desktop --control --local-proxy
```

用最后一条命令输出的配置替换探针条目。省去 `--control` 时只读。实际启动的是 `node /绝对路径/main.mjs`，使用 stdio，日志不会写入协议数据。不要同时注册两个指向同一台 P1S 的可写适配器。

## 其他 Muse 宿主

1. 把无密钥便携包解压到普通用户目录。先按上面的流程运行探针。原电脑的代理端口不能直接用于另一台主机。
2. 若管理员决定授权这台主机，可在原电脑上单独执行下面的导出命令。它只取队员网关地址、队员加密密钥、指定中继地址和队员中继令牌。目标必须在安装目录外且不存在。这个命令不会上传任何文件。

```powershell
node export-grant.mjs --team-access "$HOME\.lcars-camera\team\muse-p1s.json"
```

3. 由管理员通过私密文件通道把授权文件放在宿主的 `~/.p1s-mcp/team.json`。不要贴给模型、写进 MCP 配置正文或放进安装包。Linux/macOS 下目录归本人并设为 700，文件归本人并设为 600。Windows 下使用个人私有目录。只给受信任的顶层宿主使用。该文件等同队员控制权限，同一用户下能直接读取文件的程序也可能操作设备。只读模式限制的是接口。撤销时需处理两条通道，删除 MCP 配置本身不能吊销已经复制的队员凭据。
4. 进入解压目录并执行下列命令。将最后一条输出的 `p1s-lcars` 单项合并到 Muse 配置。不要覆盖其他服务。

```sh
chmod 700 "$HOME/.p1s-mcp"
chmod 600 "$HOME/.p1s-mcp/team.json"
export P1S_GRANT_FILE="$HOME/.p1s-mcp/team.json"
export P1S_MODE=control
node doctor.mjs --live --camera
node muse-config.mjs --control
```

`doctor --live` 强制只读，检查真实状态、进度和两类控制预览。加 `--camera` 才取图。工具不会写入相机图片文件。调用 camera 会将真实图片交给调用方，仅在用户要求看画面时使用。

## 六个工具

| 工具 | 示例参数 | 返回或行为 |
|---|---|---|
| discover | `{}` | 工具、授权模式、动作与范围、确认方式 |
| status | `{}` | 进度百分数、层数、剩余分钟、故障、喷嘴/热床、灯、风扇、仓温及 cursor |
| track | `{"after":"上一次的cursor","waitSec":10}` | 等待进度、故障或运行状态变化。返回 changed、timedOut 和最近快照 |
| camera | `{"quality":"preview"}` | 一张 JPEG 图片块，也支持 still 高清抓图 |
| control | `{"action":"lightOn","preview":true}` | 打印控制预览，含设备当前限制 |
| chamber | `{"action":"chamberSet","value":35,"preview":true}` | 预览 35°C 恒温，需要人工确认才可执行 |

`track` 也可以单独传 `{"requestId":"lamp-20261229-01"}` 查询本机操作记录，不与 after 或 waitSec 混用。waitSec 范围为 0–20，客户端超时建议大于 45 秒。不带 after 时直接读最新进度。每次调用有明确时限，不会后台驻留轮询。温度小幅波动不会触发进度变化，需要精确温度时用 status。

`print:null` 表示没有当前有效的打印数据。不要推断已完成。`chamber.regulating` 表示恒温生效，`relayOn` 是本次采样时的开关状态，`targetC` 可保留上次设定。三者含义不同。判断故障时同时看 fault、writable、live 和 stopStatus。

### 可执行动作

| 工具 | action | value |
|---|---|---|
| control | pausePrint、resumePrint、stopPrint、lightOn、lightOff | 省略 |
| control | nozzleSet、bedSet | 喷嘴 0–300，热床 0–100，整数 °C。0 表示关闭 |
| control | partFanSet、auxFanSet、chamberFanSet | 0–100 的整数百分数 |
| control | speedSet | 1 静音、2 标准、3 运动、4 狂飙 |
| chamber | chamberSet | 20–55°C，精确到 0.1，可能启动实体加热 |
| chamber | chamberOff、chamberAfter、afterOff | 关闭、打印结束关仓、取消结束关仓。省略 value |
| chamber | chamberStopIn | 1–720 整数分钟，已设更早的关仓时间优先 |

不提供通用 G-code、任意地址、文件、轴移动、ADB 或用户凭据接口。G7 仍会校验当前任务、状态版本、故障、保护和授权。

### 执行和确认

用户明确要求操作后才提交。一次只做一个动作。默认只预览。以下示例会真实开灯，需启用控制模式。

```json
{"action":"lightOn","preview":false,"requestId":"lamp-20261229-01"}
```

- 每次新操作用唯一 requestId，8–64 个英数字、下划线或短横线，以英数字开头。重复使用同一 ID 和同样参数会读取已有记录。不同参数会被拒绝。记录仅在同一台宿主、同一状态目录和授权范围内共享。
- 停印、恢复、喷嘴、热床、启动或调整恒温、取消结束关仓，需要人确认。支持 MCP 表单的 stdio 客户端会弹出确认。其余客户端返回 waiting_human。由操作者在 MCP 宿主的交互终端使用相同环境和工作目录，运行 `node approve.mjs 请求ID`，核对动作并亲自输入相同 ID。禁止模型代填、自动批准或转交其他代理执行。终端也需要 P1S_MODE=control 和相同的授权、代理及状态目录。
- 确认窗口最长 25 秒，G7 状态变化或轮换版本时可能更早失效。届时重新查状态，由用户决定是否重新发起。G7 最终执行之前还会重新校验，自动绑定对应的短时确认。
- accepted 表示 G7 接受指令，随后再查 status 确认设备变化。等待回执时连接断开或进程异常退出会返回 unknown。先查 track 和实际设备状态，禁止自动重发或换 ID 重试。refused 表示操作被拒绝。请保留状态目录，删除它将丢失本机去重记录。

## 网络和故障排查

| 配置项 | 含义 |
|---|---|
| P1S_MODE | 默认 read，显式设为 control 启用写入 |
| P1S_GRANT_FILE | 外部授权文件的绝对路径。未设置时读取原电脑已有的 .lcars-camera 配置 |
| P1S_STATE_DIR | 本地操作记录目录，默认 ~/.p1s-mcp。存放 SQLite 数据库，不随包分发 |
| P1S_ROUTE | 默认 auto，另可选 direct 或 relay |
| P1S_PROXY | 仅中继使用，可选 http://127.0.0.1:端口 或 socks5h://127.0.0.1:端口，不带用户名或口令 |
| P1S_CALL_DEPTH | 仅允许未设置或 0。不要把本服务和授权传给下游代理 |

自动模式优先 Tailscale 到 G7 的 TCP 8894。直连读超时后尝试已有的加密中继，约 20 秒后再试直连。远端没有系统级 Tailscale 路由时可以指定 relay。直连权限校验失败不会拿写请求跨通道重试。授权和中继地址由固定配置读取。无法访问 G7 时返回 offline 或 timeout。若 busy 请稍后重新读取。camera 表示相机暂时未就绪。镜头冷启动时会有限重试一次。

可选回环 HTTP 仅供本机使用。由宿主密钥管理器给进程设置单独的 P1S_LOCAL_KEY，使用 32–128 位随机 URL 安全字符，客户端原生请求携带同值的 Authorization Bearer 头。运行 `node main.mjs --http`，默认入口为 `http://127.0.0.1:4188/mcp`，端口可用 P1S_PORT 修改。仅接受无 Origin 的 POST，不要发布公网、配置反向代理或复用设备密钥。能力检测时可加 --probe。

## 维护

源代码独立放在控制台项目的 mcp 子目录。使用 npm test 跑隔离回归测试。仿照 GLCACS 的 stdio 与本机 HTTP 适配模式，许可证见 LICENSE 和 LICENSE-GLCACS。修改依赖后使用锁文件重新安装，在独立目录验证再打包。包内不得包含任何授权、状态库、日志或现场照片。
