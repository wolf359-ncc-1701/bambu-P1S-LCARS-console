# Bambu P1S LCARS Console

> **iPhone 独立分支**　[签名、系统组件与 G7 公网画面配置指南](./docs/iOS-G7.zh.md) · [构建和测试中继](./relay/README.md)
> 在本分支的 iPhone 工作流下载未签名 Full 或 Lite。下面的 Android 正式版说明仍适用于原控制台。

[English](./README.md) · [简体中文](./README.zh.md) · [V1.3.6](https://github.com/wolf359-ncc-1701/bambu-P1S-LCARS-console/releases/tag/V1.3.6) · [MIT](./LICENSE)

面向横屏常驻设备的 P1S 控制台，基于 [bambulab-p1screen](https://github.com/0x5e/bambulab-p1screen)。主页显示打印进度、设备线框和摄像头。打印控制、AMS、文件及设置分列在左侧。点击顶部状态可查看告警记录。

![模拟打印主页](./screenshot/lcars-zh-home.png)
![模拟打印任务中询问剩余时间](./screenshot/lcars-zh-voice.png)
![模拟仓温历史](./screenshot/lcars-zh-history.png)
![模拟仓温曲线](./screenshot/lcars-zh-curve.png)
![模拟缺料告警](./screenshot/lcars-zh-alert.png)

## Android 语音控制

进入「设置 → 界面 → 语音」，打开麦克风并允许录音。说 **电脑** 或 **Computer**，听到双音后，试试「帮我看一下这单还得多久才好」。屏幕右侧会显示实时字幕和剩余时间。本地唤醒，麦克风和云端听写默认关闭。

在任意常规页面试试 **「电脑，播放最新录像」**、**「打开叫支架的文件」** 或 **「最近六小时仓温叠加热床再放大」**。一句最多三步。选中文件仅显示详情。「停止打印」只弹出红色确认框，15 秒内需触屏确认。

**「电脑，喷嘴二百二十度」会向打印机发出加热指令。** 还可以说「热床六十度」「辅助风扇开一半」「打印速度切到运动」「暂停打印」「继续打印」。只想看读数时问「喷嘴目标温度是多少」。每次控制打印机都要重新唤醒。停止打印、移轴和换料需触屏确认，故障暂停不能直接恢复。语音不验证说话人身份。详见[打印机语音控制](docs/kiosk.zh.md#打印机语音控制)与[离线语音手册](docs/LCARS-voice-zh.html)。

**「电脑，仓温三十五度」会启动恒温或调整目标**，不切换页面。需要连接独立仓温控制器，使用摄氏度并开启 PTC 保护。只想看读数时说「仓温三十五度了吗」。详见[仓温语音控制](docs/kiosk.zh.md#仓温语音控制)。

「语音 → 模型」可以配置兼容 Chat Completions 的地址、模型名和 API Key，默认关闭。文字模型只接收通过筛选的未匹配文字和页面类别。**明确的单句在手机上识别并执行**，包括设温、风扇、调速和正常暂停后的恢复。请说清数值和单位，例如「零件风扇开六成」或「零件风扇开百分之六」。单独授权 OpenCode Go 云端听写后，未听清、改口或复杂的指令可能向 MiMo 发送唤醒后最长 12 秒的音频。解析时轻触可取消。详见[模型接口](docs/voice-api.md)与[语音使用指南](docs/kiosk.zh.md)。新语音功能需要更新 Android 应用。

## 安装

从[发布页](https://github.com/wolf359-ncc-1701/bambu-P1S-LCARS-console/releases/latest)选择安装方式。**V1.3.6 接续 V1.3.55**，Android 版本码为 10319。由于版本号写法改变，V1.3.55 等旧版可能需要手动下载，请先阅读[升级说明](docs/V1.3.6.md)。

本版已包含 Chrome 66 和 76 的兼容修复。仓温曲线可按日回看。首次使用前请核对风扇接线对应的模型，切换模型不会改变实际接线。

- **Android**　文件名含 -preview 的 APK 为独立调试包，不能覆盖原应用。更新现有安装请使用相同包名、签名的 APK。保留原应用数据。
- **Web 服务**　解压 lcars-server.zip，安装 Node.js 22 或更高版本，在解压目录运行 `node server.cjs`。Windows 可双击 start.cmd。浏览器打开 `http://主机地址:8889/`，建议横屏全屏使用。
- **Docker**　使用下方命令或 `docker compose up -d`。Docker 映射端口为 8888。

```sh
docker run -d -p 8888:8888 ghcr.io/wolf359-ncc-1701/bambu-p1s-lcars-console:latest
```

服务只部署在可信局域网。打印机控制取决于固件及局域网设置，文件和相机需要可用的本地连接。仓温功能需要独立温控器。恒温与定时在当前页面执行，只在一台设备启用并保持运行。

## 从源码构建

```sh
npm ci
npm test
npm run build
node dist/server/index.js
```

## 常驻屏运维
摄像头取景、待机画面、背光、网页在线更新、报错落盘和无线调试见 [docs/kiosk.zh.md](docs/kiosk.zh.md)。

## 硬件部分
- [P1S 屏幕改装 - 红米2直供电版](https://makerworld.com.cn/zh/models/2134336)
- [P1S 屏幕改装 - iPhone7/Plus版](https://makerworld.com.cn/zh/models/1945893)

## 参考内容
- [P1 系列屏幕操作指南](https://wiki.bambulab.com/en/p1/manual/screen-operation)
- [P2S 屏幕操作指南](https://wiki.bambulab.com/en/p2s/manual/screen-operation)
- [局域网控制协议文档（OpenBambuAPI）](https://github.com/Doridian/OpenBambuAPI/)
- [局域网控制协议实现（bambulabs_api）](https://github.com/BambuTools/bambulabs_api)
- [打印状态码参考（ha-bambulab）](https://github.com/greghesp/ha-bambulab/blob/main/custom_components/bambu_lab/pybambu/const.py)
- [bambu-printer-manager > docs](https://github.com/synman/bambu-printer-manager/tree/main/docs)
