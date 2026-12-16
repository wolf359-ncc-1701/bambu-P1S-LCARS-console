# Bambu P1S LCARS Console · V2.0.0-preview.1

[English](./README.md) · [简体中文](./README.zh.md) · [测试手册](docs/V2.0.0-preview.1.md) · [V1 正式版](https://github.com/wolf359-ncc-1701/bambu-P1S-LCARS-console/blob/lcars-console/README.zh.md) · [MIT](./LICENSE)

**这是独立的 V2.0.x 测试分支。** Android 应用名为「拓竹打印屏 V2 测试」，包名为 `com.bambulab.p1screen.v2`。V1 的安装、配置和更新通道保持独立。初次从主页地址进入时，未配置设备的 V2 会在「系统剖面」启动模拟打印。

![V2 系统剖面，模拟打印中的喷嘴被选中，独立仓温探头未接入](./screenshot/lcars-v2-zh.png)

1. 点右上 **喷嘴**，或点图上喷嘴旁的圆点。图和读数会同步选中。按 **放大** 查看剖面。
2. 点左侧 **辅助风扇**，再选右侧 **排气风扇**，对比送风与排风结构。按 **全图** 返回，切换 **玻璃、光效、移焦**。
3. 选择部件和切换图层只会改变显示。**工程面板** 进入相应的操作页。要退出模拟，按 **返回 → 模拟 ▴ → 退出模拟**。

## 原有控制台

面向横屏常驻设备的 P1S 控制台，基于 [bambulab-p1screen](https://github.com/0x5e/bambulab-p1screen)。主页显示打印进度、设备线框和摄像头。打印控制、AMS、文件及设置分列在左侧。点击顶部状态可查看告警记录。

![模拟打印主页](./screenshot/lcars-zh-home.png)
![模拟打印任务中询问剩余时间](./screenshot/lcars-zh-voice.png)
![模拟仓温历史](./screenshot/lcars-zh-history.png)
![模拟仓温曲线](./screenshot/lcars-zh-curve.png)
![模拟缺料告警](./screenshot/lcars-zh-alert.png)

## Android 语音控制

进入「设置 → 界面 → 语音」，打开麦克风并允许录音。说 **电脑** 或 **Computer**，听到双音后，试试「帮我看一下这单还得多久才好」。屏幕右侧会显示实时字幕和剩余时间。识别在手机本地完成，麦克风默认关闭。

[语音指南](docs/kiosk.zh.md)列出了双语口令、追问和撤销的用法。也可以[下载离线口令手册](https://github.com/wolf359-ncc-1701/bambu-P1S-LCARS-console/releases/download/V1.3.5/LCARS-voice-zh.html)，搜索示例和试听提示音。旧版 Android 壳需要更新 APK 才能使用本机识别。

## 试用 V2

- **Android**　安装此分支构建的 V2 调试包。启动器上有单独的 V2 图标。保留原版应用，若系统要求替换原版请取消操作。
- **Web 服务**　将 `lcars-v2-server.zip` 解压到独立目录，使用 Node.js 22 或更新版本运行 `node server.cjs`。Windows 也可双击 `start.cmd`。访问 `http://127.0.0.1:8899/`。
- **Docker**　在此分支运行 `docker compose up --build -d`，使用本地测试镜像和 8898 端口。测试版的构建流程不发布正式标签。

服务只部署在可信局域网。打印机控制取决于固件及局域网设置，文件和相机需要可用的本地连接。仓温功能需要独立温控器。恒温与定时在当前页面执行，只在一台设备启用并保持运行。

## 从源码构建

```sh
npm ci
npm test
npm run build
node dist/server/index.js
```

## 常驻屏运维
摄像头取景、待机画面、背光、网页在线更新、报错落盘和无线调试见 [docs/kiosk.zh.md](docs/kiosk.zh.md)。该文保留 V1 环境示例。V2 的包名、端口、构建与更新请以[测试手册](docs/V2.0.0-preview.1.md)为准。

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
