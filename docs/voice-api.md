# Voice actions v1 · 语音动作接口

Android V1.3.52 可以把听不懂的复杂口令交给用户选择的模型。语音识别、本地口令、短时续说和执行授权都在手机上完成。普通网页可读取[动作清单](../frontend/public/voice/v1.json)，没有远程执行接口。

## 在手机上配置

1. 进入「设置 → 界面 → 语音 → 模型」，打开模型开关。麦克风和模型是独立开关，首次使用语音还需要允许录音。
2. 填入服务商给出的地址和模型 ID。支持 HTTPS 站点、版本根路径、自定义前缀和完整的 Chat Completions 路径。地址里不要写密钥、用户名、查询串或片段。
3. 点 API Key 旁的填写按钮。在 Android 弹窗内核对目标地址和模型，粘贴密钥并保存。无密钥服务可直接点保存。改到不同的目标地址时，重新输入密钥或先移除旧密钥。关闭开关后保存可停用服务，清除密钥需要单独点移除。
4. 点「测试」。手机只发送固定短句 `Go home` 和协议说明，期望收到单步 `home`。测试通过也不会跳转页面。401/403 检查授权，429 检查服务配额。测试会使用服务的正常推理额度。
5. 说「电脑」，试一个需要解释的请求。屏幕会标明本机或模型。通过校验的普通请求直接执行，轻触或离开前台会取消待处理的请求。

OpenCode Go 使用 `https://opencode.ai/zen/go/v1`。若配置为 `deepseek-v4.1-flash_low`，客户端保留这个设置，在发往该服务的请求中拆分为 `model: "deepseek-v4.1-flash"` 和 `reasoning_effort: "low"`。其他服务的模型 ID 原样发送。OpenCode Go 使用控制台自己的 User-Agent 和随机会话 ID，服务面向编程场景，适用范围、配额和限制以[服务方说明](https://opencode.ai/docs/console/go/)为准。

| 输入的地址 | 请求目标 |
| --- | --- |
| `https://api.example.org` | `https://api.example.org/v1/chat/completions` |
| `https://api.example.org/gateway/v1/` | `https://api.example.org/gateway/v1/chat/completions` |
| `https://api.example.org/gateway/chat/completions` | 同一地址 |
| `http://192.168.1.20:8080/v1` | `http://192.168.1.20:8080/v1/chat/completions`，只允许无密钥服务 |

只有数字形式的回环、RFC 1918 IPv4 和 IPv6 本地地址允许无密钥 HTTP。局域网明文可能被其他设备看见，请优先使用 HTTPS。手机上的 127.0.0.1 指向手机自身。安卓壳不跟随重定向，不自动重发，超时约 7 秒。仅支持非流式文本回复。

## 请求和响应

静态清单 `GET /voice/v1.json` 随 Web 包发布。APK 内另存一份同版本清单供原生层使用。以实际安装的 APK 为准。接入参考 [OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create/) 的 `POST` 请求和 `Authorization: Bearer …`。无密钥时不加此请求头。以下请求省略了完整动作清单。

```json
{
  "model": "your-model-id",
  "stream": false,
  "messages": [
    {"role":"system","content":"<fixed instructions and voice/v1.json>\nCurrent screen: home"},
    {"role":"user","content":"把屏幕调到四成，再看看最近六小时仓温走势"}
  ]
}
```

服务需在 `choices[0].message.content` 返回一个 JSON 字符串，顶层只有 `version` 和 `actions`。每条动作是清单中的标识。例子只演示传输格式，同一句话也可能在本地直接命中。

```json
{
  "choices": [{
    "finish_reason": "stop",
    "message": {
      "role": "assistant",
      "content": "{\"version\":1,\"actions\":[\"brightnessLevel:40\",\"historySix\"]}"
    }
  }]
}
```

- 模型权限共 **65** 项，最多执行三步。仅 `brightnessLevel:5` 至 `brightnessLevel:100`、`volumeLevel:0` 至 `volumeLevel:100` 可带整数参数。没有随意点击、脚本、URL、发送 G 代码、Root 或打印操作。
- 否定、条件、冲突、危险或无法表达的需求应返回 `{"version":1,"actions":[]}`。返回空计划时不会执行。解释文字、Markdown 围栏、未知动作、多余字段、重复步骤、超限数值或截断结果均会被拒绝。
- Android 和界面均检查清单、轮次、顺序和参数。音量和亮度调整还要与原话对应。模型不需要用户再次口述确认，校验失败直接拒绝。解析时轻触屏幕、切换页面、重新唤醒、离开前台或超时都会使旧结果失效。
- 每步在执行前独立领取约 2.2 秒有效的一次性凭证。步骤失败即停止，已完成的步骤保留。模型不能开启摄像头、播放录像、操作仓灯、启动外部应用或修改模型和监听设置。停印请求仅支持本地单独唤醒，必须在屏幕确认，模型无权发起或确认。

## 数据范围

默认关闭。明确唤醒后，若本地未匹配且通过主题、否定和隐私筛选，才发送本句最终文本、粗略页面类别、固定协议和模型名。不发送音频、实时字幕流、历史对话、设备配置、屏幕截图、文件列表或打印状态快照。续说和列表选择只在本地处理。筛选器无法识别所有私人内容，请勿在指令中口述敏感信息。服务端的留存和费用遵循你选择的服务商。

密钥通过 Android 原生输入框填写，应用用 [Android Keystore](https://developer.android.com/privacy-and-security/keystore) 的 AES-GCM 密钥加密并绑定到请求目标。Android 6 及以上且密钥库可用时才支持保存。网页仅得到是否已有密钥等配置状态。加密记录在应用私有的免备份目录中，卸载或清除数据会丢失设置。

## 开发检查

从项目根运行 `android/gradlew -p android :app:testVoiceModel`。该任务使用本地测试服务器、模拟响应和独立的 JVM 适配器，核对协议、请求头、配置保存、取消、超时和错误处理。它不需要实际服务密钥，不测试真机密钥库。Android APK 的依赖和语音模型不包含这些测试适配器。
