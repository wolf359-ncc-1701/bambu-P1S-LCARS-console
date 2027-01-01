# Bambu P1S LCARS Console

[English](README.md) · [V1 发布包](https://github.com/wolf359-ncc-1701/bambu-P1S-LCARS-console/releases) · [G7 常驻屏](docs/kiosk.zh.md) · [iPhone 配置](docs/iOS-G7.zh.md) · [MIT 许可证](LICENSE)

这是一套基于 [bambulab-p1screen](https://github.com/0x5e/bambulab-p1screen) 的拓竹 P1S 横屏控制台。浏览器和 Android 常驻屏都可以查看任务、相机、告警、AMS 和文件。需要多端协作时，可用 G7 统一管理仓温，把同一台打印机的状态共享给 iPhone、Android 队员端和 MCP 客户端。

![LCARS 控制台模拟打印主页](screenshot/lcars-zh-home.png)

## 从哪一端开始

| 使用场景 | 组件和源码版本 | 当前能力与限制 |
| --- | --- | --- |
| 电脑上打开控制台 | [网页](frontend/) 与 [服务端](backend/) · V1.3.6 系列 | 适合可信局域网。历史发布包见 [V1.3.6 升级说明](docs/V1.3.6.md)。 |
| 打印机旁的常驻屏 | [Android G7](android/) · V1.3.6-G7.4，版本码 10323 | 已在 G7 验证相机提前断开时的闪退修复，支持离线语音、仓温曲线和定时任务。 |
| iPhone 个人使用 | [iOS](ios/) · 1.0.3 | iOS 16.2 起支持 Full 和 Lite 未签名包。Full 含小组件与灵动岛，后台时长仍需真机确认。 |
| 给队员使用 | [LCARS Team](team/README.md) · Android 1.0.2 | 直连与中继自动切换。配置过授权的 APK 只能私下分发给指定队员。 |
| 跨网络看相机和仓温 | [G7 中继](relay/README.md) · 1.1.6 与 [Worker](relay/worker/) | G7 主动建立出站连接，发布端、个人查看端与队员端分别授权。 |
| 让 Muse 或其他客户端接入 | [P1S LCARS MCP](mcp/README.md) · 1.0.0 | 支持本机或 AWS 部署。可离线验证 6 个工具，再按需接入设备。 |
| 体验交互剖面 | `preview/v2.0.x` · V2.0.0-preview.1 | 独立测试分支，有模拟数据、单独包名和更新通道。切换到该分支查看测试手册。 |

表格列出源码和已验证的版本。公开下载内容以对应发布页为准。覆盖安装 Android 应用前，请核对包名与签名证书。

## 先在浏览器运行

在仓库根目录使用 Node.js 24 和 npm。构建会执行 lint、类型检查以及前后端编译。

```sh
npm ci
npm test
npm run build
node dist/server/index.js
```

打开 [localhost:8889](http://localhost:8889/)。开发时运行 `npm run dev` 并访问 [localhost:8888](http://localhost:8888/)。如需直接运行已发布的容器镜像，使用 `docker compose up -d`，映射端口也是 8888。控制台只应在可信网络开放。

需要分发 Web 包时，在构建后执行 `node tools/package-server.mjs`。解压 `dist/assets/lcars-server.zip`，在解压目录执行 `node server.cjs`，Windows 也可双击 `start.cmd`。在线更新用的 `version.json` 和 `web.zip` 必须来自同一次构建。

## 架构与目录

```mermaid
flowchart LR
  W[浏览器] --> S[Node 服务端]
  S --> P[P1S 打印机]
  G[G7 主控] --> P
  G --> H[独立仓温控制器]
  I[iPhone] --> B[拓竹云]
  B --> P
  I -->|本地仓温同步| G
  I -->|画面和仓温| C[Cloudflare Worker]
  R[G7 中继应用] -->|主动建立连接| C
  R -->|本机通信| G
  A[队员端与 MCP] -->|Tailscale 直连| R
  A -->|备用线路| C
```

恒温目标、定时和本单结束关仓都由 G7 执行，需要独立仓温控制器。手机离线不会取消已经设好的任务。两条队员线路依赖同一台 G7，主机断网时都无法连接。写入后若没有收到回执，先查真实状态，避免重复操作。

| 目录 | 从这里查什么 |
| --- | --- |
| [frontend/src/lcars](frontend/src/lcars/) | Vue 页面、仓温同步、队员操作和语音界面 |
| [backend](backend/)、[packages/printer-api](packages/printer-api/) | 网页服务、连接转发、共享打印机协议 |
| [android](android/)、[ios](ios/) | G7 主控与原生语音、iPhone 应用和扩展 |
| [relay/android](relay/android/)、[relay/worker](relay/worker/) | G7 伴侣应用、相机和授权 WebSocket 通道 |
| [team](team/)、[mcp](mcp/) | 队员界面与原生网络层、Node MCP 适配器 |
| [simulator](simulator/)、[tools](tools/)、[docs](docs/) | 模拟环境、打包工具、验收和操作手册 |

## 分端构建与验收

先安装根目录依赖。以下命令使用 POSIX Shell。Windows 可将 `./android/gradlew` 换成 `.\android\gradlew.bat`，环境变量用 PowerShell 的 `$env:变量名` 设置。

**G7 主控**需要 JDK 21、Android SDK 36 和 Build Tools 36.0.0。首次构建会下载并校验语音模型。以下命令生成包名独立的预览 APK，随后用本机回环连接验证相机提前断开的处理。

```sh
LCARS_PREVIEW=1 ./android/gradlew -p android :app:assembleDebug
python android/tests/bridge/replay.py
```

产物在 `dist/apk/debug/`。正式版请先看[签名与验收说明](docs/operations.md)。常驻屏的相机、待机和更新配置见[运维指南](docs/kiosk.zh.md)，另有[离线语音手册](docs/LCARS-voice-zh.html)和[语音接口](docs/voice-api.md)。语音唤醒不验证说话人身份，控制指令会实际操作已连接的打印机。

**iPhone** 使用 macOS 与 Xcode 26。在 [iOS 工作流](.github/workflows/ios-standalone.yml) 查看真机二进制核验步骤。按[安装指南](docs/iOS-G7.zh.md)自签 Full 时保留扩展。iOS 26 的「跟踪本单」由系统调度，需在真机测试长时间锁屏。

```sh
LCARS_IOS=1 LEGACY=0 TAG_NAME=V1.0.3-iOS npm run build:web
bash ios/package.sh
bash ios/test-simulator.sh
```

**中继和队员端**共用 Gradle wrapper，各自独立构建。下面生成未签名中继、在本地测试 Worker，并构建队员网页。实际部署和验收见[中继说明](relay/README.md)。Go、NDK、外部私有暂存区和队员授权见[队员端指南](team/README.md)。

```sh
./android/gradlew -p relay/android :app:assembleRelease :app:lintRelease
(cd relay/worker && npm ci && npm test && npm run check)
npx --no-install vite build --config team/web/vite.config.mjs
```

**MCP** 使用自己的依赖锁文件。下面的探针会验证 `discover`、`status`、`track`、`camera`、`control` 和 `chamber` 均已注册，并确认禁止下发操作。详见 [Muse 接入](mcp/Muse-接入.md)与 [AWS 部署流程](docs/operations.md#deploy-the-mcp-adapter)。

```sh
cd mcp
npm ci --ignore-scripts
npm test
npm run doctor
node muse-config.mjs --probe
```

## 分支与协作

- `main` 为默认分支。`lcars-console` 保留 V1.3.6 发布线，`ios/v1.3.6-g7` 为 iOS 1.0.3 基线，`android/lcars-team-g7` 汇集后续 G7、队员端、中继和 MCP 变更。
- `preview/v2.0.x` 独立维护。它的包名、端口和更新文件与 V1 不同，同时开发时建议分开工作树。
- 从准备合入的目标分支创建短期分支。每次提交只做一件事，附回归测试。在合并请求中说明已运行的[检查项](docs/operations.md)和真机验证范围。
- 设备授权、签名包、现场截图和专用部署脚本留在仓库外。标签会触发发布工作流，发布评审完成后再打标签。

<details>
<summary>语音示例与更多界面截图</summary>

进入「设置 → 界面 → 语音」，打开麦克风并允许录音。说 **电脑** 或 **Computer**，听到双音后，试试「帮我看一下这单还得多久才好」。屏幕右侧会显示实时字幕和剩余时间。本地唤醒，麦克风和云端听写默认关闭。

在任意常规页面试试 **「电脑，播放最新录像」**、**「打开叫支架的文件」** 或 **「最近六小时仓温叠加热床再放大」**。一句最多三步。选中文件仅显示详情。「停止打印」只弹出红色确认框，15 秒内需触屏确认。

**「电脑，喷嘴二百二十度」会向打印机发出加热指令。** 还可以说「热床六十度」「辅助风扇开一半」「打印速度切到运动」「暂停打印」「继续打印」。只想看读数时问「喷嘴目标温度是多少」。每次控制打印机都要重新唤醒。停止打印、移轴和换料需触屏确认，故障暂停不能直接恢复。语音不验证说话人身份。详见[打印机语音控制](docs/kiosk.zh.md#打印机语音控制)与[离线语音手册](docs/LCARS-voice-zh.html)。

**「电脑，仓温三十五度」会启动恒温或调整目标**，不切换页面。需要连接独立仓温控制器，使用摄氏度并开启 PTC 保护。只想看读数时说「仓温三十五度了吗」。详见[仓温语音控制](docs/kiosk.zh.md#仓温语音控制)。

「语音 → 模型」可以配置兼容 Chat Completions 的地址、模型名和 API Key，默认关闭。文字模型只接收通过筛选的未匹配文字和页面类别。**明确的单句在手机上识别并执行**，包括设温、风扇、调速和正常暂停后的恢复。请说清数值和单位，例如「零件风扇开六成」或「零件风扇开百分之六」。单独授权 OpenCode Go 云端听写后，未听清、改口或复杂的指令可能向 MiMo 发送唤醒后最长 12 秒的音频。解析时轻触可取消。详见[模型接口](docs/voice-api.md)与[语音使用指南](docs/kiosk.zh.md)。新语音功能需要更新 Android 应用。

![模拟打印任务中询问剩余时间](./screenshot/lcars-zh-voice.png)
![模拟仓温历史](./screenshot/lcars-zh-history.png)
![模拟仓温曲线](./screenshot/lcars-zh-curve.png)
![模拟缺料告警](./screenshot/lcars-zh-alert.png)

</details>

<details>
<summary>硬件改装与协议参考</summary>

### 硬件部分
- [P1S 屏幕改装 - 红米2直供电版](https://makerworld.com.cn/zh/models/2134336)
- [P1S 屏幕改装 - iPhone7/Plus版](https://makerworld.com.cn/zh/models/1945893)

### 参考内容
- [P1 系列屏幕操作指南](https://wiki.bambulab.com/en/p1/manual/screen-operation)
- [P2S 屏幕操作指南](https://wiki.bambulab.com/en/p2s/manual/screen-operation)
- [局域网控制协议文档（OpenBambuAPI）](https://github.com/Doridian/OpenBambuAPI/)
- [局域网控制协议实现（bambulabs_api）](https://github.com/BambuTools/bambulabs_api)
- [打印状态码参考（ha-bambulab）](https://github.com/greghesp/ha-bambulab/blob/main/custom_components/bambu_lab/pybambu/const.py)
- [bambu-printer-manager > docs](https://github.com/synman/bambu-printer-manager/tree/main/docs)

</details>
