# Bambu P1S LCARS Console

[English](./README.md) · [简体中文](./README.zh.md) · [V1.3.11](https://github.com/wolf359-ncc-1701/bambu-P1S-LCARS-console/releases/tag/V1.3.11) · [MIT](./LICENSE)

面向横屏常驻设备的 P1S 控制台，基于 [bambulab-p1screen](https://github.com/0x5e/bambulab-p1screen)。主页显示打印进度、设备线框和摄像头。打印控制、AMS、文件及设置分列在左侧。点击顶部状态可查看告警记录。

![模拟打印主页](./screenshot/lcars-zh-home.png)
![模拟仓温曲线](./screenshot/lcars-zh-curve.png)
![模拟缺料告警](./screenshot/lcars-zh-alert.png)

## 安装

从 [发布页](https://github.com/wolf359-ncc-1701/bambu-P1S-LCARS-console/releases/latest) 选择下列一种方式。新版本涉及仓温任务，请先阅读[升级说明](docs/V1.3.11.md)。

旧版 WebView（Chrome 66 至 76）请使用补充包 lcars-server-V1.3.11-Chrome66.zip，配套的 web.zip 与 version.json 在压缩包内的 dist/web 目录中。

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
