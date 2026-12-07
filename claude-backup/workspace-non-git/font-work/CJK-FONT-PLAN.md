# LCARS console 中文字体接入方案（简体 + 繁体）

来源：字体设计会话「P1S CONSOLE 字体设计优化」，2026-11-26。用户已确认采用本方案，并提出两点改进：
1. 标签用的滑油字**稍微放大**；
2. **数字（Antonio）和中文要对齐**，简体、繁体都要。

## 1. 选定字体

| 用途 | 简体 | 繁体 | 字重 | 授权 |
|---|---|---|---|---|
| 标签：按钮、标题条、侧栏、页签、胶囊、开关名（≥13px） | WD-XL 滑油字 SC（WDXL Lubrifont SC） | WD-XL 滑油字 TC | 单一字重 | OFL 1.1 |
| 正文：数据行、说明、提示、键盘提示、确认框正文、≤12px 的字 | 未来荧黑 SC 窄体（Glow Sans SC Condensed） | 未来荧黑 TC 窄体 | Regular 400 / Medium 500 / Bold 600–700 | OFL 1.1 |

- 英文、数字、°、%、·、• 仍由 Antonio 提供。中文字体的子集**不包含 ASCII 和 Latin**，保证数字始终是 Antonio。
- 两份 OFL 都没有声明保留字体名（Reserved Font Name），裁剪后可以保留原名。为了清楚，仍改名为 `LCARS Label SC` 这类名字（见 §3）。
- 在 App 里加一个授权说明：把两份 `OFL.txt` 放进 `src/lcars/fonts/`，旁边已有 `OFL-antonio.txt`。

源文件在 `E:\claude\BAMBU CTRL\font-work\src\`，不在仓库里：
- `WDXLLubrifontSC-Regular.ttf`、`WDXLLubrifontTC-Regular.ttf`（来自 GitHub google/fonts，约 10 MB）
- `GlowSansSC-Condensed-{Regular,Medium,Bold}.otf`、`GlowSansTC-Condensed-{Regular,Medium,Bold}.otf`（来自 welai/glow-sans v0.93）
- `OFL-WDXL-Lubrifont.txt`、`OFL-Glow-Sans.txt`

样张在 `E:\claude\BAMBU CTRL\font-work\specimen\`。specimen2.png 第 4 段就是用户认可的搭配。

## 2. 对齐：实测数据（字号 1000 单位，基线为 0，向上为正）

| 字体 | 墨迹范围（字「中」，数字用「0」） | 中心 | 字面宽 |
|---|---|---|---|
| Antonio 大写 H | 0 … 859 | 430 | — |
| Antonio 数字 0 | −16 … 875 | 430 | 449 |
| 未来荧黑窄体（SC/TC 相同） | −78 … 844 | 383 | 900 |
| 滑油字（SC/TC 相同） | −125 … 844 | 360 | 765 |
| 行高度量：Antonio hhea | 上 1155 / 下 139 | | |
| 行高度量：未来荧黑 hhea | 上 1160 / 下 288 | | |
| 行高度量：滑油字 hhea | 上 945 / 下 235 | | |

问题：在同一条基线上，中文的视觉中心比 Antonio 数字低。未来荧黑低 47，滑油字低 70，单位是千分之一字号。所以「喷嘴 220°」里的数字看着偏高。纯中文按钮和纯英文按钮在胶囊里的竖直位置也不一样。另外，中文字体的行高度量和 Antonio 不同，混排的行会被撑高。

做法：**在生成子集字体时，直接把轮廓"烘焙"进字体**，不靠 CSS 打补丁（`@font-face` 没有平移字形的描述符；给每个中文片段包 span 也不现实）。具体是：
1. 先按比例 `s` 缩放（以基线原点为中心，横向和纵向一起缩放，字宽也乘 `s`）；
2. 再纵向平移 `dy`，使墨迹中心 = 430（Antonio 大写和数字的中心）。`dy = 430 − s × 墨迹中心`；
3. 把子集的 `hhea.ascent/descent`、`OS/2 sTypoAscender/Descender/LineGap`、`usWinAscent/Descent` 都改成 Antonio 的值（1155 / 139，LineGap 0）。这样中文、英文、混排的行盒完全一样，胶囊里的竖直居中自然一致。

起始参数（以 1000 单位计，最终要在 G7 上调）：

| 字体 | s | dy | 处理后墨迹 | 处理后字宽 |
|---|---|---|---|---|
| 未来荧黑窄体 | 1.00 | +47 | −31 … 891 | 900 |
| 滑油字（用户要求放大） | **1.08**（可调范围 1.05–1.12） | +41 | −94 … 952 | 826 |

- 繁体用同样的参数。SC 和 TC 的度量完全相同，但脚本要分别量测，不要假设相同。
- 墨迹中心建议取多个代表字的平均：「中 国 喷 嘴 温 度 一 口 噴 溫」，用 fontTools 的 BoundsPen 量。不要用 em 框，滑油字的 em 框和墨迹并不对应。
- 放大后滑油字的墨迹顶到 952，低于新的上沿 1155，不会被裁掉。底到 −94，也在新的下沿 139 以内。

## 3. 构建脚本：`frontend/scripts/build-cjk-fonts.py`

用 Python 和 fontTools，**手动运行，生成的字体文件提交进仓库**，CI 不需要装 fontTools。需要 `pip install fonttools brotli`；本机目前没有 brotli，所以样张用的是 WOFF。

步骤：
1. **收集字符**：
   - `src/lcars/i18n.ts` 里 zh 和 zh-Hant 两套消息的全部文字；
   - LCARS 组件和视图（`src/lcars/**/*.vue`、`*.ts`）里写死的中文；
   - 全角标点 `，。：；？！、（）「」『』—…`，以及 `▴ ▾`；
   - 只保留 U+2E80 以上的字符，不要 ASCII 和 Latin。
2. **动态文字**（文件名、任务名、HMS 错误说明、AMS 耗材名）：正文字体（未来荧黑）的 **Regular 和 Medium** 额外加入常用字表。简体用《通用规范汉字表》一级 3500 字，繁体用教育部常用 4808 字。这样动态内容也不会退回系统字体。
   - Bold 和滑油字只放界面用字。
   - 先量体积：预计常用字版每个字重约 1–1.5 MB WOFF2。如果太大，只给 Regular 加。
3. **处理每个字体**：子集化 → 缩放和平移轮廓 → 改度量 → 改名 → 存成 WOFF2。
   - 滑油字是 TTF（glyf）：用 `TransformPen` 接 `TTGlyphPen` 重画。
   - 未来荧黑是 OTF（CFF）：用 `T2CharStringPen` 重画，或者先用 `otf2ttf` 转成 TTF 再统一处理。
   - 同时缩放 `hmtx` 字宽（以及 `vmtx`，如果有）。
   - 改名用的族名：`LCARS Label SC`、`LCARS Label TC`、`LCARS Hei SC`、`LCARS Hei TC`。
4. **输出到 `src/lcars/fonts/`**：
   - `lcars-label-sc.woff2`、`lcars-label-tc.woff2`
   - `lcars-hei-sc-{400,500,700}.woff2`、`lcars-hei-tc-{400,500,700}.woff2`
5. **自检**：
   - 打印每个文件的大小；
   - 检查第 1 步收集的每个字在对应字体里都有，缺字就报错退出；
   - 打印处理后几个代表字的墨迹范围，确认中心是 430 ± 5。
   - 注意：未来荧黑**超窄体**繁体缺「值 告 填 清 真」，我们用的是窄体，不受影响。但脚本要保留这项检查。
6. **加一个 vitest**（`src/lcars/fonts.test.ts`）：读取 i18n.ts 的中文和生成的字体 cmap，缺字就失败。这样以后改文案忘了重新生成字体，测试会报出来。字体 cmap 可以由构建脚本同时导出成一个 json（如 `fonts/cjk-coverage.json`），测试只读 json，不必在测试里解析字体。

## 4. CSS（`src/lcars/lcars.css`）

```css
@font-face { font-family: 'LCARS Label SC'; src: url(./fonts/lcars-label-sc.woff2) format('woff2'); font-weight: 100 900; font-display: block; }
@font-face { font-family: 'LCARS Label TC'; src: url(./fonts/lcars-label-tc.woff2) format('woff2'); font-weight: 100 900; font-display: block; }
@font-face { font-family: 'LCARS Hei SC'; src: url(./fonts/lcars-hei-sc-400.woff2) format('woff2'); font-weight: 400; font-display: block; }
@font-face { font-family: 'LCARS Hei SC'; src: url(./fonts/lcars-hei-sc-500.woff2) format('woff2'); font-weight: 500; font-display: block; }
@font-face { font-family: 'LCARS Hei SC'; src: url(./fonts/lcars-hei-sc-700.woff2) format('woff2'); font-weight: 600 700; font-display: block; }
/* TC 同样四条 */

:root {
  --cjk-label: 'LCARS Label SC';
  --cjk-hei: 'LCARS Hei SC';
  --lfont: Antonio, var(--cjk-label), var(--cjk-hei), 'Noto Sans SC', sans-serif;      /* 默认：标签 */
  --lfont-body: Antonio, var(--cjk-hei), 'Noto Sans SC', sans-serif;                    /* 正文 */
}
.lcars[lang=zh-Hant] { --cjk-label: 'LCARS Label TC'; --cjk-hei: 'LCARS Hei TC'; }
.lcars { font-synthesis: none; }   /* 滑油字只有一个字重，禁止浏览器合成粗体 */
```

- 注意：`var()` 放进 `font-family` 时，自定义属性要在使用它的元素或其祖先上重新计算。`--lfont` 是在 `:root` 上拼的，在 `.lcars[lang=zh-Hant]` 里改 `--cjk-label` **不会**更新 `--lfont`。所以要么在 `.lcars` 上重新声明 `--lfont` 和 `--lfont-body`，要么直接写两条 `.lcars[lang=zh] {font-family:…}` 和 `.lcars[lang=zh-Hant] {font-family:…}`。实现时选一种，并在浏览器里确认 computed font-family。
- 字体只在被用到时才下载：简体模式不会加载 TC 文件，英文模式两套都不加载。
- 当前的 `.zh` / `.lcars[lang=zh]` 规则把字距设为 0，并强制 `font-weight: 500`。改为：
  - 滑油字标签加 `letter-spacing: .02em`（≥13px 时，样张里显得略挤）；
  - 正文保持 0；
  - 字重交给各元素自己的设置。
- **默认用标签字体，正文要显式切换**：LCARS 界面大多是标签，所以 `.lcars` 默认 `--lfont`。下面这些改成 `font-family: var(--lfont-body)`：
  - `.cap`、`.lb .lb-s`（按钮角上的小字）；
  - 各面板的数据行和说明（如 `fan_*_d` 这类描述）、提示文字（`core_cold` 这类）；
  - 确认框正文（LConfirm）、键盘的单位和范围提示（LKeypad）、告警列表正文（AlertsView）、文件列表（LibraryView）；
  - 待机屏的日期，HMS 和错误说明（LRedAlert）；
  - 所有 font-size ≤ 12px 的中文。
- 这份清单要靠审计补全。在浏览器里切到中文，跑下面这段，列出所有含中文、字号小于 13px 却还在用标签字体的元素，逐个改：
  ```js
  [...document.querySelectorAll('.lcars *')].filter(e => /[\u4e00-\u9fff]/.test([...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join('')) && parseFloat(getComputedStyle(e).fontSize) < 13 && !getComputedStyle(e).fontFamily.includes('Hei')).map(e => e.className + ' ' + getComputedStyle(e).fontSize + ' ' + e.textContent.trim().slice(0, 20))
  ```
- 字号：中文字形已在字体里放大并对齐，**CSS 里中英文用同一个 font-size**，不要再给中文单独缩放。

## 5. 繁体（zh-Hant）语言

- `src/i18n/index.ts`：
  - `AppLocale` 加 `'zh-Hant'`；
  - 自动检测时 `zh-TW`、`zh-HK`、`zh-MO`、`zh-Hant*` 判为 `zh-Hant`，其余 `zh*` 判为 `zh`；
  - 存储值允许 `'zh-Hant'`；
  - 设置里的语言切换加「繁體中文」。
- `src/lcars/i18n.ts` 加 `zhHant` 消息：
  - 由简体用 OpenCC `s2tw` 转换（只转字形，**不换用词**，保持「打印」等原用词，和样张一致）；
  - 转完人工过一遍明显的错，比如「干/幹/乾」「后/後」「面/麵」「发/發/髮」「只/隻」「台/臺」「里/裡」「系/係/繫」。
  - 用户之前没要求台湾用词，所以不用 `s2twp`。如果以后要「列印」这类用词，再换。
- `.lcars` 根元素的 `lang` 属性跟随 locale：`zh` / `zh-Hant` / `en`。现有代码大量用 `locale.startsWith('zh')` 判断中文，`zh-Hant` 也满足，基本不用改。逐个检查这些地方：
  - `LStandby.vue` 的日期，`toLocaleDateString` 在繁体时用 `'zh-TW'`；
  - `hms.ts` 的 HMS 表：只有 `zh-cn` 和 `en`。繁体模式下沿用 `zh-cn` 的说明，并给这段文字加 `lang="zh-Hans"`，让它用简体字体显示。或者也可以用 opencc-js 在运行时转换，但要多打包约 1 MB 的词典，不建议。
  - `App.vue:162` 的 hmsList 同理。

## 6. 验证（必须在 780×360 和 G7 上看）

1. 用 `font-work/specimen/spec2.html` 的方式做一页"对齐检查"：每个按钮同时放 `NOZZLE 220°`、`喷嘴 220°`、`噴嘴 220°`、`喷嘴` 和 `220°`。用 canvas 的 `actualBoundingBoxAscent/Descent` 量每段的墨迹中心，误差 ≤ 0.5 CSS px（14px 字号时）才算对齐。
2. 依次切换简体、繁体、英文，跑一遍主页、打印控制、AMS、OPS 七个分页、键盘、确认框、模拟面板、对齐模式，截图对比。重点看：
   - 胶囊和栏条里的中文是否竖直居中；
   - 混排数字是否和中文中线对齐；
   - 中文行高和英文是否一致，有没有被撑高的行；
   - 9–12px 的地方是否都换成了正文字体。
3. 滑油字放大比例 `s` 在 G7 实机上定（1.05 / 1.08 / 1.12 各出一版截图让用户选）。
4. typecheck、lint、vitest（含新的缺字测试）、build 全过。
5. 包体：记录新增字体的总大小，写进提交说明。

## 7. 交付

按用户规则：提交时打 `VX.x` 版本号（下一个是 **V1.3**），提交后直接合并进 lcars/main 并推送，不用再问。
