# P1S LCARS · iPhone 与 G7 配置指南

**已在用 G7 画面中继的用户**　沿用原 Apple ID、应用 ID 和签名方式，覆盖安装 Full 1.0.3。打开 **打印控制 → 仓温**，同一台打印机已授权共享时会自动显示温度、目标和模式。无需再次扫码或填写仓温 MAC。打印时想让灵动岛在切后台后继续更新，点 **设置 → 连接 → 跟踪本单**。无需提供 Apple 密码、开发者密钥或推送证书。

| 你需要的功能 | 使用哪个组件 | 实际连接 |
| --- | --- | --- |
| 打印状态、进度、设备控制 | iPhone 主应用 | 直连拓竹云 HTTPS 和 MQTT over TLS |
| 灵动岛、锁屏实时活动、快捷组件 | Full 包内的扩展 | 前台读拓竹云，iOS 26 允许本单后台任务时读 G7。锁屏不显示账号、文件名或密钥 |
| 控制仓温、查曲线和历史 | iPhone 与 G7 配套控制台 | 局域网或已配置的公网中继加密通信，恒温由 G7 执行 |
| 外网看打印仓 | G7 独立中继应用与 Cloudflare Worker | G7 主动上传 JPEG，iPhone 用独立密钥经 HTTPS 查看 |

## 01 · 签名安装与云登录

1. iPhone 需要 **iOS 16.2 或以上**。优先选 `P1S-LCARS-1.0.3-Full-unsigned.ipa`。IPA 是真机 arm64 未签名包，需要在自己的签名工具中签名后安装。[Apple 设备签名与分发说明](https://developer.apple.com/documentation/xcode/distributing-apps-to-your-development-devices)
2. 签 Full 时保留 `PlugIns/LCARSWidgets.appex`。主程序原 ID 为 `com.wolf359.p1slcars`，扩展 ID 为 `com.wolf359.p1slcars.widgets`。如果工具改了主 ID，扩展也要改成新主 ID 加 `.widgets`。两者使用同一团队，各用匹配的描述文件，先签扩展再签主程序。不要开启“删除插件”。不需要 App Groups 或推送证书。
3. 若签名工具只支持单包，改用 `P1S-LCARS-1.0.3-Lite-unsigned.ipa`。它保留拓竹云、摄像头、仓温控制与长按图标菜单，移除了实时活动和系统组件。两版主 ID 相同，**二选一**即可。
4. 打开横屏控制台，点首页 **添加设备**，也可从 **设置 → 连接 → 账户** 进入。选择账号所属地区，中国区用手机号，全球区用邮箱，获取并输入验证码。登录后在已绑定设备中添加 P1S。
5. 确认首页能看到正确机名和状态。若机器处于仅局域网模式或云端不允许某类操作，先检查拓竹官方客户端里的账号、联网模式和设备权限。控制台遵循设备及云端返回结果。

账号令牌与查看配置写入仅本机解锁时可读的 [iOS 钥匙串](https://developer.apple.com/documentation/security/ksecattraccessiblewhenunlockedthisdeviceonly)。退出云账户会清除 iPhone 的查看配置并结束实时活动。换签名团队、换主 ID 后可能需要重新登录和导入。

### 自签工具修改应用 ID 时

工具保留原 ID 时直接签名即可。若工具自动改 ID，请让主程序、扩展及主程序 Info.plist 的 BGTaskSchedulerPermittedIdentifiers 同步使用新前缀。后两项需要为 新主ID.tracking.* 和 新主ID.tracking.active。苹果要求后台任务的标识以实际签名应用的 ID 开头。[Apple 任务标识说明](https://developer.apple.com/documentation/backgroundtasks/bgcontinuedprocessingtaskrequest/init(identifier:title:subtitle:))

Windows 有 Python 3 时，可把源码中的 tools/prepare-ipa.py 放在 Full 旁边运行。输入之前签名时使用的主 ID，或把已签名的旧 IPA 拖入命令窗口。工具只读旧包，输出文件名带 -custom 的新未签名包。签名工具应保留这个包的 ID 和扩展。若旧 ID 与原包相同，直接使用原包。签名后可用下面的命令核对关联声明，工具不读取私钥，也不验证签名证书。

```powershell
py -3 prepare-ipa.py
py -3 prepare-ipa.py --check "签完的 Full.ipa"
```

## 02 · 灵动岛、控制中心和仓温

- **锁屏和灵动岛**　使用 Full，允许系统的实时活动，进入 **设置 → 连接 → 灵动岛**，将「不用」切到「使用」。打印准备、运行或暂停时打开一次 App，等首页收到进度。支持灵动岛的机型可看百分比，长按展开可看层数、预计剩余时间和画面、仓温入口。没有灵动岛的机型可看锁屏。
- **后台跟踪**　iOS 26 及以上的 Full，在打印准备、运行或暂停期间，确认已收到同一台打印机的最新数据，进入 **设置 → 连接** 点 **跟踪本单**。任务获准后会显示「跟踪中」。普通切换应用或锁屏即可，别从多任务界面把 App 划掉。切走或锁屏后，原生任务约每 12 秒向 G7 取一次真实进度，不传画面，不发任何控制命令。暂停时停止倒计时。点「结束跟踪」只停本次后台任务，保留前台实时活动和恒温。结束、换单、长时间断线或系统收回资源后会结束跟踪，下一单可重新开启。
- **系统限制**　这版使用 [iOS 26 后台任务](https://developer.apple.com/documentation/BackgroundTasks/performing-long-running-tasks-on-ios-and-ipados)，系统会显示任务进度，也可能拒绝或提前结束任务。从多任务界面划掉 App 会取消任务。灵动岛超过约 90 秒没有收到新数据时会提示待刷新。没有配置远程推送，不保证退出进程后持续更新。回到 App 会重新核对打印机与当前任务，G7 的控制始终独立运行。
- **切回应用**　正常切换保留当前页面，先检查旧连接是否还能收到打印状态。系统回收网页进程后，恢复上次的可用页面、设置子页或文件分类，以及最近 30 分钟内的进度摘要。未收到新数据前禁用依赖实时数据的操作。旧摘要不含打印文件名、口令或待执行指令。
- **控制中心**　iOS 18 及以上，先启动一次 Full，再下拉控制中心，长按空白处，点「添加控制」，搜索 **P1S 仓温控制** 或 **P1S 摄像头**。两项只导航。没有配置摄像头时会打开连接页。[Apple 控制组件说明](https://developer.apple.com/documentation/widgetkit/creating-controls-to-perform-actions-across-the-system)
- **桌面与锁屏组件**　添加 **P1S 快捷入口**。小号和锁屏组件打开仓温，中号还可打开进度与画面。两种 IPA 都可长按主屏幕图标，选仓温控制、打印仓画面、iPhone 连接或打印进度。

### 同步仓温

**一台 G7 负责执行。** 其他已授权的终端读取它的传感器、目标、运行模式、定时、预约、本单结束关仓、曲线和历史。切换页面、锁屏或退出 iPhone 均不改变 G7 的控制状态。设定变化以 G7 的回报为准。两个终端同时改设置时，过期版本会被拒绝，重新读取后再决定是否操作。超时不会自动重发加热或继电器指令。

1. G7 已配置共享时，iPhone 在 **设置 → 连接** 登录有权访问同一台 P1S 的拓竹账户。若画面已能打开，直接继续。首次接入者导入 iphone.json，核对地址并点「测试并保存」。
2. 进入 **打印控制 → 仓温**，或从控制中心打开 **P1S 仓温控制**。首次通过加密中继确认 G7 身份与私网地址，之后优先用可用的局域网，外出自动回到公网。首次访问可允许[本地网络](https://support.apple.com/zh-cn/102229)。画面查看密钥本身没有控制权限。
3. **设置 → 仓温** 显示「已同步 · G7 执行」。LAN 为局域网，WSS 为加密公网。若提示未连接，先检查两端打印机、拓竹账户和 G7 共享，再点「重新同步」。iPhone 在本机钥匙串短期保存通过校验的授权，最长 6 小时。换账户、清除连接或换打印机会使之前的授权无法继续用于当前设备。
4. 若要使用旧版独立密钥，展开 **设置 → 仓温 → 手动连接**。同一 Wi-Fi 可扫 G7 生成的临时二维码，也可以导入专用 chamber-g7.json 文件。手动连接成功或点「断开」都会关闭本机自动连接，点「自动同步」可恢复。若只接入温度模块，可选「仅看温度」。仅查看模式不运行恒温算法。

**首次部署新 G7 的维护者**　先完成下方中继配置。安装配套 V1.3.6-G7.2，保留原签名和数据。在 G7 上选择已联网的打印机和仓温模块，确认已开启仓温共享。在保存着本机中继配置的可信电脑上，用 Node.js 24 和已授权 ADB 执行一次下方命令。这一步仅需在 G7 侧做一次，多台 iPhone 无需逐台配置。工具支持本分支提供的可调试 G7 控制台与 LG G7，使用 run-as 写入应用私有目录。正式版若禁用了调试则可用手动连接。一般用户日常同步不依赖电脑、ADB 或 iPhone VPN。

```powershell
adb devices
$DeviceSerial = Read-Host '输入 G7 的 ADB 序列号'
node tools/g7-share.mjs $DeviceSerial
```

换机、轮换画面密钥、更换打印机访问码或仓温模块后，重新执行一次授权。用相同命令加 --disable 可撤销自动接入，手动密钥保持独立。G7 上关闭共享或重置仓温密钥会使旧共享授权失效。不要公开访问码、二维码或导入文件。

**通信边界**　G7 只接受通过认证的请求。私网用 TCP 8891，公网用 WSS 和相同的 [AES-GCM](https://developer.apple.com/documentation/cryptokit/aes/gcm) 消息。中继不持有仓温明文、打印机访问码或仓温密钥。无需映射 8891、ADB、控制台或打印机端口。手机之间只共享 Android 实际控制器，iPhone 不在后台计算 PID。

### 全屏和声音

横屏舞台按屏高等比缩放，利用两侧宽度，镜头一侧保留触控空间。升级后 iOS 独立保存对齐设置。如仍有偏移，去 **设置 → 界面** 重置对齐。原生播放 LCARS 按键和提示音，首次使用默认开启，沿用已经保存的开关。无声时先查 **设置 → 界面 → 提示音**、媒体音量和蓝牙输出。

在支持 [ProMotion](https://developer.apple.com/documentation/quartzcore/optimizing-iphone-and-ipad-apps-to-support-promotion-displays) 的设备上，交互期间请求更高刷新率。实际帧率由系统和 WebKit 调度，低电量、发热和辅助功能设置都会影响结果。

**进度的时效**　系统可以拒绝或中断后台任务。在切换器里上划强退会终止任务。这一版不依赖 APNs 远程推送。没有新测量值时，保留最后一次百分比并标记过期，剩余时间只代表上次预计，不会按时间推算完成。重新打开会校准状态。[Apple 后台任务说明](https://developer.apple.com/documentation/backgroundtasks/performing-long-running-tasks-on-ios-and-ipados) 和 [实时活动过期时间](https://developer.apple.com/documentation/activitykit/activitycontent/staledate)

## 03 · 准备免自建服务器的中继

需要一台临时用于部署的电脑、自己的 Cloudflare 账户、能访问打印机局域网的 G7。部署后电脑可以关机，iPhone 不用 VPN。无需 VPS、固定公网 IP、自有域名、路由器端口映射或手机 Root。

1. 登录 [Cloudflare 控制台](https://dash.cloudflare.com/)，进入 **Workers & Pages**。首次使用时按提示注册账户的 `workers.dev` 子域名。默认方案使用 [workers.dev 地址](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) 和一个 SQLite 类型的 Durable Object。
2. 在 Windows 安装 [Node.js 24 LTS](https://nodejs.org/)。把交付压缩包解压到一个普通文件夹，进入 `Cloudflare`。若使用源码，则进入独立分支的 `relay/worker`。
3. 双击 **deploy.cmd**。它会安装锁定版本的工具、跑本地测试和试打包，再由官方 Wrangler 调用浏览器登录。选择自己的账号，核对随机生成的 `lcars-camera-…` 服务名。首次部署需你在浏览器授权。**不要把 Cloudflare API 令牌、拓竹账号、访问码或两份 JSON 发给别人。**
4. 看到「HTTPS、匿名拒绝、密钥分工已验证」即可继续。显示 G7 暂未连接是正常的。自检只访问状态接口，不会打开摄像头。

也可以在上述目录打开终端，依次执行以下命令。Windows 若拦截 `npm.ps1`，逐行使用 `npm.cmd` 即可。

```sh
npm ci --no-audit --no-fund
npm test
npm run check
npm run deploy
```

**费用与网络**　个人短时查看可先使用免费套餐。Workers 和 Durable Objects 的免费请求额度分别为每天 10 万次，另有运行时长等限制。画面打开时每轮请求完成后约 1.2 秒再取下一帧。不要把页面当成持续录像服务。免费额度用完、域名受限或连接失败时，画面可能暂时不可用。以 [Workers 限制](https://developers.cloudflare.com/workers/platform/limits/) 和 [Durable Objects 定价](https://developers.cloudflare.com/durable-objects/platform/pricing/) 为准。

## 04 · 分开保管上传和查看密钥

首次部署成功后，在 Windows 文件资源管理器地址栏输入 `%USERPROFILE%\.lcars-camera`。macOS 和 Linux 使用 `~/.lcars-camera`。部署工具根据自身配置生成不同的 64 位小写十六进制密钥，不把密钥印在屏幕上。

| 文件 | 只交给 | 内容 |
| --- | --- | --- |
| `g7.json` | LG G7 | `origin` 与 `PUBLISH_TOKEN`，仅允许上传 |
| `iphone.json` | iPhone | `origin` 与 `VIEW_TOKEN`，查看状态与画面、请求加密转发，单独使用不能控制仓温 |
| `deployment.json` | 留在部署电脑 | 服务名、账户标识、域名和通道。保留用于更新 |
| `pending.json` | 不传给手机 | 未完成部署的恢复文件，可能含两把密钥。完成后由程序移除 |

两份画面导入文件是**明文凭证**。仓温配对文件 `chamber-g7.json` 独立管理，不会被 Cloudflare 部署工具生成。用你信任的方式分别传到对应手机的本机「文件」中，导入后删除多余副本，保留受保护的电脑备份。不要将整个目录发给两台手机，不要放到公开网盘、代码库或聊天截图里。Worker 端通过 [Cloudflare Secrets](https://developers.cloudflare.com/workers/configuration/secrets/) 配置凭证。

## 05 · 在 G7 上启动上传

1. 安装 `LCARS-Camera-G7-1.1.2.apk`，名称 **LCARS 画面中继**，包名 `com.wolf359.lcarsrelay`。它与原来的 BambuLab Screen 分开安装，不需要卸载或更新控制台。保持 G7 接电并连到可以访问 P1S 的网络，允许中继前台服务通知。此版本同时转发公网仓温控制。G7 每 20 秒发送一次心跳，连续 55 秒收不到回复时重新连接。中继超过 75 秒未收到心跳会将这条连接标记为离线。
2. 填写**打印机**的局域网 IPv4 和 8 位 LAN 访问码。两者只在 G7 使用。若网络重启后地址会变，可在路由器上给打印机绑定 DHCP 地址。
3. 选择 **从文件导入中继地址和发布密钥**，选 `g7.json`。核对域名与电脑输出一致。默认直连。若 G7 的本机 HTTP 代理正在监听 `127.0.0.1:7897` 且能访问中继，可勾选 **仅中继连接使用本机 HTTP 代理**。打印机摄像头仍走局域网。点 **核对并启动**。
4. 首次连接会显示打印机 TLS 证书 SHA-256 指纹。先核对 IP 与指纹，再点 **信任并启动**。首次探测不会发送访问码。若 IP、证书或转发域名变更，会要求重新确认。指纹异常时先停下核实。
5. 状态变成 **在线 · 等待查看** 后，切回原 LCARS 即可。有人查看时才会占用打印机摄像头。停止查看约 12 秒后释放连接。G7 重启后需要再次打开中继并启动。若系统经常回收中继，可仅对这个应用调整电池后台限制。

如有同一可信局域网内的 Windows 电脑和 Git for Windows，可在 PowerShell 用以下命令比对指纹。输入实际的打印机局域网 IP。忽略指纹的冒号和换行，核对完整 64 位。此命令不读访问码。

```powershell
$printerIP = Read-Host 'P1S 局域网 IPv4'
$openssl = 'C:\Program Files\Git\usr\bin\openssl.exe'
'' | & $openssl s_client -connect "$($printerIP):6000" -showcerts 2>$null |
  & $openssl x509 -noout -fingerprint -sha256
```

工作时 G7 主动向 Worker 建立加密 WebSocket。上传密钥与打印机访问码通过 [Android Keystore](https://developer.android.com/privacy-and-security/keystore) 管理的密钥加密保存在本机。它读取 P1S 自带的摄像头，不使用 G7 的摄像头或麦克风。仓温控制请求到达时，中继只连接本机 `127.0.0.1:8891`，把 G7 控制台生成的挑战和 iPhone 发来的 AES-GCM 密文逐字节转发，不解析、不保存、不改写。

## 06 · iPhone 看图与外网验收

1. 在 iPhone 上选中对应的云端 P1S。进 **设置 → 连接 → 导入**，选择 `iphone.json`。核对域名，然后点 **测试并保存**。也可手填 HTTPS 根地址和查看密钥，地址不带路径、端口或查询参数。
2. 看到 **已保存 · G7 在线**，点 **查看画面**。首次取图要等待 G7 建立相机连接。P1S 提供连续 JPEG 快照，实际刷新率取决于打印机和网络。
3. 在 iPhone 上关掉 Wi-Fi，使用蜂窝数据测试。观察画面编号和帧龄变化，确认不是旧图。无需在 iPhone 开 Tailscale、Clash 或 VPN。
4. 已启用仓温共享时，在同一蜂窝网络下进入 **打印控制 → 仓温**，确认能读取实时温度，并核对 G7 的当前目标和实际模式。若成功，公网仓温控制即已可用。
5. 离开画面和首页，或把 App 切到后台，G7 应回到 **在线 · 等待查看**。如果首页仍显示摄像头，首页也会请求画面。可在 **设置 → 界面 → 待机 → 首页显示摄像头** 中关闭。
6. 仅需临时停用时，在 G7 通知点 **停止**，或在中继中点 **停止转发**。拓竹云控制不依赖此中继。公网仓温控制会随中继停止而锁定，但 G7 本机恒温继续独立执行。

**网络边界**　打印机的访问码和局域网 IP 不上传。G7 只向授权的中继发送画面，Worker 只在内存中保留最新一张，约 5 秒后过期，不做录像或写入数据库。TLS 分两段终止于 Cloudflare，服务提供方技术上能处理明文画面。不要将镜头对准敏感区域。此方案无需公开 G7 的 8888、ADB 5555 或打印机的 6000、8883、990 端口。

## 07 · 故障排查与撤销

| 现象 | 优先检查 |
| --- | --- |
| 签名或安装报扩展错误 | 检查扩展 ID 前缀、同团队和两个描述文件。工具不支持嵌套签名就安装 Lite |
| 找不到灵动岛或小组件 | 检查装的是 Full，签名工具保留了扩展，已首次打开 App 并允许实时活动。控制中心需 iOS 18 以上 |
| 云登录失败、没有进度 | 核对地区、验证码和官方账号设备列表。部分固件或账号会要求额外验证。检查网络能否出站访问拓竹云 HTTPS 及 MQTT TLS 8883 |
| 部署时域名未生效 | 在 Cloudflare 确认 Worker 的 `workers.dev` 路由已开启，稍后运行 `npm run verify`。若部署中断，重新运行 `npm run deploy` 会沿用未完成配置 |
| 电脑能连，手机不能连 | 两部手机分别在浏览器直达自己的 `https://主机名/v1/status`。无密钥返回空白 401 属预期。超时或域名解析失败需换可达网络，或配置自己的 [Worker 自定义域名](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)，再在两端手动填写新根地址 |
| 密钥无效、401 或 403 | 检查两份文件是否放反、密钥是否已轮换。不要把密钥放在 URL 里。需要浏览器登录的额外访问策略或跨域跳转会阻止应用直连 |
| 找不到跟踪本单 | 确认 iOS 26 以上、Full、实时活动权限、签名 ID 与后台声明。按钮灰色时检查当前打印任务和 G7 是否在线 |
| 仓温无法自动同步 | 两端选择同一打印机，确认中继画面和 G7 共享已开。在设置里点重新同步，换过密钥或设备需重新授权 G7 |
| 手动配对失败 | 确认两台手机能互访、iPhone 允许本地网络、G7 已开启共享。核对 IP、端口和导入文件类型，不要用画面密钥代替 |
| 仓温控制锁定 | 确认两端选择同一打印机，G7 正在运行且收到新鲜、有效的传感器读数。退出模拟模式，检查故障和停机状态 |
| 本地代理超时 | 在 G7 检查代理是否运行、所选线路是否能访问目标 HTTPS 域名。必要时停止中继，切换应用内代理选项并重新启动。无需重装 IPA 或轮换密钥 |
| 已保存但 G7 离线、503 | 检查通知栏中继是否运行、G7 能否建立到该域名的加密 WebSocket。`npm run verify` 可以只查中继状态 |
| G7 在线却没有画面 | 在线只代表中继已连。核对打印机 IP、访问码、证书与 Wi-Fi 隔离。若 Bambu Studio 或原 G7 首页占用相机，先关闭其画面。原控制台只需关闭首页摄像头，无需退出或停恒温 |
| 退出后仍担心密钥有效 | 「清除」只删除当前 iPhone 的保存项。彻底撤销要轮换密钥或删除 Worker |

**密钥轮换**　如有中断的部署，先用 `npm run deploy` 完成它。在原部署目录运行 `npm run rotate`，按提示输入 `ROTATE`。部署完成后两把旧密钥同时失效。先停止旧 G7 中继，分别重新导入新文件。换密钥时画面通道也会更换，需在 G7 上重新授权自动共享。要永久下线，停止 G7 后在 Cloudflare 控制台删除相应 Worker，清除两台手机中保存的配置。

## 08 · 版本范围与验证

iOS 1.0.3 与配套的 G7.2 控制台、G7 中继 1.1.2 基于 Android V1.3.6，源码保存在 [独立分支](https://github.com/wolf359-ncc-1701/bambu-P1S-LCARS-console/tree/ios/v1.3.6-g7)。安装包中未预置个人账户、打印机访问码、仓温控制密钥或画面密钥。语音唤醒、Root 充电保护和局域网 FTPS 仍由 Android 端提供。

构建检查包含两份 IPA 的真机架构、包内资源、扩展差异与未签名状态。苹果模拟器使用测试数据，验证全屏舞台、原生音频、控制组件导航、与 Android 编解码器的加密通信和 ActivityKit。浏览器使用模拟的两区登录、MQTT、摄像头和 G7 状态，检查操作回读、设备不匹配和断线锁定。模拟器无法验证实机听感或持续帧率。签名前在解压目录运行 `Get-FileHash -Algorithm SHA256 -Path .\*.ipa, .\*.apk`，对照 `SHA256SUMS.txt`。
