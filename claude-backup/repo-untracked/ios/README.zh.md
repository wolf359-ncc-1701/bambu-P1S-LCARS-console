# LCARS CONSOLE · V1.3.2beta2 for iPhone

基线为 `V1.3.2beta2`（`caab0e9`）。iOS 应用以横屏 WKWebView 运行控制台。局域网后端为网页提供 MQTT、FTPS、摄像头与 HTTPS 转发。

## 安装和连接

1. 将 IPA 交给能使用你的 Apple 签名和描述文件的安装工具，完成签名并安装到 iPhone。此构建未附带 Apple 分发签名或描述文件。
2. 在能访问打印机的电脑上解压服务器包，安装 Node.js 22 或更新版，然后双击 `start.cmd`，也可以运行 `node start.cjs`。服务默认监听 8888，供受信任的局域网设备访问。
3. 在 iPhone 打开 LCARS CONSOLE，服务器地址填 `http://电脑的局域网IP:8888/`。右下角的「服务器设置」可重新填写地址。
4. 在控制台内按原项目流程添加打印机。

## iPhone Air

应用按 UIKit 安全区布局，支持两种横屏，WebView 保留原设备像素比。ProMotion 可用性通过 `CADisableMinimumFrameDurationOnPhone` 声明。页面动画以 `requestAnimationFrame` 的时间戳驱动，实际帧率由系统与 WebKit 调节。

## 重建

先执行 `npm ci` 和 `npm run build`，构建时将环境变量 `TAG_NAME` 设为 `V1.3.2beta2`。运行 `python ios/package_server.py` 打包后端服务器。在有 iPhoneOS SDK 的 Mac 上运行 `python3 ios/build_ipa.py` 打包应用。
