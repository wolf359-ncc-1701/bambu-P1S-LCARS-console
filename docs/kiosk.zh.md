# 常驻屏运维（LCARS 控制台）

本文说明把手机当作打印机旁常驻屏时的几项运维功能。

## 语音控制 · 电脑 / Computer

在带语音模块的 Android 安装包中，进入「设置 → 界面 → 语音」，打开「麦克风」并在系统授权框中允许录音。首次加载完成后，标题栏会出现 MIC，设置页显示「等待唤醒」。旧版壳和普通网页只展示口令。

说 **电脑** 或 **Computer**，听见「滴滴」就可以发令。两个唤醒词同时有效，无需切换界面语言。打印机风扇较响时可以先试「电脑」，停一秒，再说「返回主页」。也可以连说 **电脑，打开摄像头** 或 **Computer, main screen**。停顿时请在约 6 秒内开口，已经开口的指令最长等到唤醒后 8.5 秒。每次唤醒只处理一条，取消可以说「取消指令」或 *Cancel*。请使用简短的肯定指令，避免把多个动作连在一起。关键词识别可能听错，也不能验证说话人的身份。聊天时提到「电脑」或播放含有唤醒词的声音，也有可能进入等待指令状态。

| 想做的事 | 中文口令 | English |
| --- | --- | --- |
| 查看打印机画面，需局域网连接 | 打开摄像头 | On screen |
| 查看当前任务 | 打印进度 | Print progress |
| 显示仓温历史曲线 | 仓温历史 | Temperature history |
| 进入电池与充电保护页 | 手机电量 | Battery status |
| 进入控制台待机画面 | 进入待机 | Stand by |
| 显示内置指令表 | 语音设置 | Voice controls |
| 停止监听 | 关闭麦克风 | Stop listening |

语音页可以翻阅全部指令。项目内的[基础口令表](../frontend/src/lcars/voice/commands.json)和[自然表达示例](../frontend/src/lcars/voice/natural.json)列出了中英文说法。说「手机拍照」只会打开系统相机，不会触发拍照。

### 看懂语音窗口

唤醒后，语音窗口从右边缘向左滑出。右上角的电平条与两只左肘周围的细光边跟随声音变化。大字是本轮实时识别的文字，可能在句末修正。下方一行显示等待、追问、执行结果或失败原因。成功提示「嘟滴滴」的第一声响起时，贴着内弧的细线从右上角开始逆时针消隐，约 0.6 秒走完。文字会继续停留一会儿，再随窗口向右收回。关闭提示音仍会显示同样的成功动效。开启系统的减少动态效果选项后，窗口可以直接显隐。

看到「本机实时识别」时，可以用口语提问，或在同一句中改口。语音模块只会执行支持的动作。遇到未听清、否定句或多个互相冲突的请求，请等这一轮结束再发令。

| 可以试着说 | 控制台的反应 |
| --- | --- |
| 帮我看一下这单还得多久才好 | 显示打印机报告的剩余分钟数 |
| 这次大概几点能打完 | 根据当前剩余时间估算完成时刻 |
| 还有多少层没打 | 显示剩余层数，缺少数据时给出提示 |
| 给我一份舰桥简报 / 给我看看各个温度 | 打开状态简报或温度看板 |
| 看看过去六个小时的温度变化 | 直接打开对应时间范围的仓温历史 |
| 进入夜间值守 / 收起简报 | 打开或收起夜间看板 |
| 把屏幕调到三十，不对，六十五 | 在同一句里把目标亮度改为 65% |
| 音量调成四成 | 调整媒体音量，结果以手机实际档位为准 |
| 撤销刚才的调整 | 在 30 秒内恢复上一次可撤销的语音亮度或音量调整 |

没有明确对象时，窗口会给出两个选项。比如说「再大一点」，再说「亮度」或「音量」。也可以说「第一个」或「第二个」。这一轮不必再喊唤醒词，约 6 秒内回答即可。说「还剩多少」时可以选剩余时间或打印进度。刚调整过亮度或音量，30 秒内再次唤醒并说「再大一点」会沿用刚才的对象。

### 提示与回复

- 默认只播放提示音。「滴滴」表示已开始听指令，「嘟滴滴」表示控制台已受理。动作无需等提示音播放完。静音或媒体音量为零时仍可看状态栏。
- 「电脑原声」使用本地固定录音，包括确认、请求文件库和无法执行。打开「系统读数」才会另用 Android 上已安装的离线英语语音播报数值、时间或日期。缺少语音包或有效数据时，只给固定答复。关闭「电脑原声」也会关闭「系统读数」。
- 两段提示音取自仓库的 `computerbeep_54.mp3` 和 `computerbeep_55.mp3`。顺序参考 [VOY 第六季第四集中的医生片段](https://www.moviesoundclips.net/download.php?ft=wav&id=3730)，停顿由说话人掌握。

### 录音与操作范围

麦克风默认关闭。开启后，控制台在前台和自身待机时用本机模型识别，包括控制台允许系统熄屏的情况。切到其他应用时暂停，返回控制台后恢复。点击 G7 的监听通知或关闭语音页的麦克风即可停止。关闭后要手动重新启用。

常听阶段只运行唤醒检测。实时转写仅在唤醒后运行，识别模块不保存或上传录音。控制台页面收到本轮文字和 0–12 级音量用于显示，窗口收起后会清除文字。实时字幕无法触发动作。执行时另外核对动作和一次性请求序号。若无法载入实时识别模型，基础口令仍可用，设置页会显示固定口令模式。

Android 弹出麦克风权限框时，控制台会保留打印机连接。此时尚未开始收音。待机时可以喊「电脑」或 Computer 唤醒。只有控制台回到前台后，才能执行本轮指令。若来电或其他应用在亮屏时接管前台，控制台会暂停收音。每条动作都要在执行前与原生层核对，页面重载、切到后台、停用监听或超过 2.2 秒后，排队的旧动作会失效。

打印机操作以查看为主。控制仓灯或切到手机设置、相机、时钟、计算器时，控制台会用两种起点分析同一段语音，判断一致才执行。只需说一次口令。加热、移动、开始或结束打印、确认弹窗、Root 命令均不在语音指令表中。打印、恒温控制和待执行的仓温定时任务会阻止语音切到外部应用。模拟模式、校准和弹窗期间仅保留关闭麦克风。语音不能解锁手机。

### 构建与回放

构建机首次联网构建时，`android/voice/engine.gradle` 下载并校验固定版本的 [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx/releases/tag/v1.13.8)、[中英文关键词模型](https://k2-fsa.github.io/sherpa/onnx/kws/pretrained_models/)和 [X-ASR 160 ms 流式转写模型](https://k2-fsa.github.io/sherpa/onnx/x-asr/index.html)。这里的 160 ms 是模型分块时长。实际响应还取决于语句停顿、设备算力和执行耗时。之后可复用 `android/.gradle/lcars-voice/` 离线构建。模型随 APK 安装。仅更新网页资源无法给旧壳增加识别功能。

只为 G7 生成安装包时，在 Android 工程目录执行 `./gradlew :app:assembleDebug -PlcarsArm64=true`。这会只打包 ARM64 原生库，默认构建仍包含其余架构。

改动口令表后，安装 `sherpa-onnx` 和 `pypinyin`，执行 `python android/voice/prepare_grammar.py <解压后的模型目录>` 和 `python frontend/scripts/build-zh-hant.py`，再运行字体和口令测试。纯 Java 的时间窗口测试见 `android/tests/VoiceTurnTest.java`，前后台切换、待机与过期指令测试见 `android/tests/VoiceSessionTest.java`。

真机回放可在 Android 工程中设置环境变量 `LCARS_PREVIEW=1`，传入 `-PlcarsVoiceFixtures=<本地测试目录>`，一起构建 `:app:assembleDebug` 和 `:app:assembleDebugAndroidTest`。安装后检查插桩目标为 `com.bambulab.p1screen.preview`。Android 插桩会停止目标包，使用单独的预览包可避免中断常驻屏。目录格式见 [VoiceReplay.java](../android/app/src/androidTest/java/com/bambulab/p1screen/VoiceReplay.java)。测试只把 PCM 样本送入识别器，不调用麦克风、控制台动作或打印机。

回放报告中，`offsetMs` 是相对于参考语音结束位置的检测偏移，`computeMs` 是根据每块计算耗时估算的队列延迟，`partials` 是最终决定前的文字更新次数。报告不包含扬声器、现场噪声或页面渲染的实测耗时。纯 Java 的数字范围、判断和追问测试见 [VoiceLanguageTest](../android/tests/VoiceLanguageTest.java)，句尾和双路判断测试见 [VoiceEndpointTest](../android/tests/VoiceEndpointTest.java)。

## 首页摄像头

- 局域网模式下，首页左侧显示打印仓摄像头画面，三维模型移到了待机画面。
- 轻触画面可以放大，再点一下收回。
- 云端模式下拿不到摄像头画面，首页仍显示三维模型。

摄像头协议和取帧方式：

- P1 系列的摄像头在 TLS 6000 端口，每 1–2 秒一帧 JPEG。
- 打印机主控很弱，最多只能同时服务一两个客户端。
- **Node 后端**：同一台打印机只向打印机拉一路流，再分发给所有在看的页面。新加入的页面立刻收到最新一帧。最后一个页面离开 5 秒后断开。
- **Android 壳**：页面本身就是唯一的客户端，所以直接转发。
- 页面不可见或进入待机画面时，摄像头连接会断开。

可以在「设置 → 界面 → 待机」里关掉首页摄像头。

## 待机画面与背光

第三方应用画不进 LG 的息屏显示（AOD），所以控制台自带一个待机画面：

- **进入**：3 分钟没有触摸，且没有新告警时进入。
- **内容**：
  - 三维模型，以约 12 帧/秒绘制；
  - 时钟；
  - 打印进度、层、剩余时间、温度；
  - 正在执行的 G-code 前后几行。
- **防残影**：整个画面每 90 秒平移一次，最多约 ±14 px。
- **退出**：触摸、在听筒上方挥一下手、出现告警、打印结束，都会退出待机。启用语音后，喊「电脑」或 Computer 也能退出待机。

G-code 的来源：

- 页面通过 FTPS 下载当前任务的 .3mf，取出其中的 G-code，并按层建立索引。
- 如果打印机上报了当前行号（`mc_print_line_number`），窗口就精确跟随这一行。
- 如果没有上报行号，就显示当前层的内容，并标注「位置为估算」。
- 只有局域网模式能读取 G-code。

背光亮度（通过 Android 壳设置窗口亮度）：

| 状态 | 亮度 |
|---|---|
| 有人操作（5 分钟内触摸过）或有告警 | 跟随系统 |
| 打印中，无人操作 | 50% |
| 待机画面，打印中或刚结束 10 分钟内 | 8% |
| 待机画面，空闲 | 3.5% |
| 空闲熄屏（可选） | 交给系统超时熄屏 |

关于空闲熄屏：

- 打开「空闲时熄屏」后，没有打印任务时由系统的屏幕超时把屏幕关掉，所以要在系统设置里把超时设短一些。
- 熄屏期间 CPU 保持唤醒（手机一直插着电），控制台会继续跟踪打印机。
- 开始打印、出现告警或挥手时，屏幕自动点亮。开启语音控制后也能用「电脑」或 Computer 唤醒。
- 控制台显示「双击唤醒」时，在同一位置点两下即可退出。系统彻底关屏后的双击由手机本身的唤醒功能处理。唤醒不会跳过系统锁屏。

挥手唤醒用的是距离传感器：

- 有效距离只有 3–5 cm，需要在听筒附近挥一下。
- 遮住传感器超过 1.5 秒不算挥手，比如手机正面朝下放置时。

## 手机电池

「设置 → 界面 → 电池」会显示电量、温度、充电状态和可读取的电流。G7 启用充电保护后，需要在 Magisk 确认授权。电量达到上限时暂停输入，降到下限时恢复。两次切换之间保留当前状态，避免在上限附近反复开关。原有的「仅提醒」偏好不会自动变成 Root 控制。

以界面的实际状态为准。G7 暂停输入时可能显示已经断开外接电源，此时电量会继续下降。未授权、机型不支持或开关无法确认时，页面会显示对应提示。关闭保护会释放应用发起的暂停。语音只能查看这一页，不能改变阈值或 Root 授权。

## 网页在线更新

每次构建都会在 `dist/web` 里生成两个文件：

- `version.json`：本次构建的编号，以及更新包的大小和 SHA-256；
- `web.zip`：整套网页。

页面每 5 分钟读一次自己所在服务器上的 `/version.json`。发现编号变了，就在 10 分钟无人操作时自动刷新。

- **Node 后端 / Docker**：重新部署 `dist/web` 即可。
- **Android 壳**：先在「设置 → 固件」里填写更新来源，例如电脑上运行的后端 `http://192.168.1.10:8889`。调试版安装包也可以用 adb 设置（正式版不接受这个参数，因为手机上任何应用都能发出同样的指令）：

  ```powershell
  adb shell am start -n com.bambulab.p1screen/.MainActivity --es webOrigin http://192.168.1.10:8889
  ```

  Android 壳每 15 分钟检查一次更新来源，安装过程如下：

  1. 下载 `web.zip`。
  2. 校验大小和 SHA-256。
  3. 解压到应用私有目录，整体切换。
  4. 新版本从开始加载起 20 秒内没有成功启动（页面没有回报），就自动回退到上一个能用的版本，并且不会再装这个版本。

  新版本还在等待启动确认时，不会安装更新的版本，等下一次检查再装。解压后的总大小超过 256 MB 的更新包会被拒绝。

  更新来源连不上时，继续使用已经装好的版本；如果还没有装过任何版本，就使用安装包内置的版本。来源留空时，恢复使用内置版本。

## 前端报错落盘

页面里未捕获的错误每 5 秒批量上报一次：

- **Node 后端**：写入 `logs/frontend.log`，超过 2 MB 时轮转，可通过 `GET /api/log` 查看。
- **Android 壳**：写入应用私有目录的 `logs/frontend.log`，超过 1 MB 时轮转。在同一局域网的电脑上打开 `http://<手机IP>:8888/api/log` 就能查看。

## 仓温日志库与 ADB 调优

控制台会将每一次仓温采样（普通采样最短间隔 4 秒，继电器或保护状态跳变时最短间隔 2 秒）批量写入本地每日 JSONL 日志库（最多 90 个日文件，总计最多 64 MiB，先达到的限制生效），用于控制台的历史曲线与离线分析。

- **Android 壳落盘路径**（位于外部应用私有目录，调试版与正式版均无需 root 即可直接 `adb` 访问）：
  `/sdcard/Android/data/com.bambulab.p1screen/files/chamber-logs/chamber-YYYY-MM-DD.jsonl`
- **Node 后端落盘路径**：
  `logs/chamber/chamber-YYYY-MM-DD.jsonl`

以下示例适用于主应用包名。预览版包名末尾另有 .preview。只有运行 Android 壳或配套 Node 服务，才能使用日志接口。

```bash
# 查看手机上已记录的所有仓温日志文件
adb shell ls -lh /sdcard/Android/data/com.bambulab.p1screen/files/chamber-logs/

# 整目录拉取到本地做离线 PID 分析
adb pull /sdcard/Android/data/com.bambulab.p1screen/files/chamber-logs/ ./chamber-logs/

# 查看当日最后 100 条 JSONL 遥测记录
adb shell tail -n 100 /sdcard/Android/data/com.bambulab.p1screen/files/chamber-logs/chamber-YYYY-MM-DD.jsonl

# 局域网 HTTP 接口（手机 8888 / Node 8889 均一致）
curl http://<手机IP>:8888/api/chamber-log/files
curl "http://<手机IP>:8888/api/chamber-log?date=YYYY-MM-DD&format=jsonl"
```

单条 JSONL 主要字段：`ts`、`iso`、`temp`（当前仓温）、`target`、`startT`、`stopT`、`ptc`、`ptcIn`、`relay`、`duty`、`rawDuty`、`dutyCap`、`phase`、`err`、`rate`、`bed`、`bedTarget`、`bedZ`、`bedComp`、`cFan`、`aFan`、`guard`、`cutoffs`、`mode`、`fanOn`（1=常开风扇 / 0=并联风扇）、`ptcGuard`。

## 无线调试

手机先用数据线连电脑一次，打开无线 ADB：

```powershell
adb tcpip 5555
```

拔掉数据线后，按手机 IP 连接：

```powershell
adb connect 192.168.1.50:5555
```

之后可以：

- 在电脑 Chrome 打开 `chrome://inspect` 调试 WebView。应用里已开启 WebView 调试。
- 用 [scrcpy](https://github.com/Genymobile/scrcpy) 远程查看和操作屏幕：

  ```powershell
  scrcpy --stay-awake --turn-screen-off
  ```

  这里的 `--turn-screen-off` 只关手机屏幕，不影响电脑上的画面，适合长时间远程操作时保护背光。

Android 13 及以上也可以在开发者选项里打开「无线调试」，配对后用 `adb pair` 和 `adb connect` 连接。

## 编译 Android 壳

- 需要 Android SDK（platform 36、build-tools、platform-tools），在 `android/local.properties` 里写上 `sdk.dir`。
- 仓库里没有发布用的签名文件 `keystore.jks`，所以调试包改用 SDK 自带的调试密钥签名。
- 调试密钥签名的安装包不能覆盖安装正式签名的版本，需要先卸载旧版。

```powershell
cd android; .\gradlew.bat :app:assembleDebug
```
