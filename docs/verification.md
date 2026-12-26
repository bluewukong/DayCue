# Verification Report — DayCue 日刻

> **日期**：2026-12-26 ｜ **实现依据**：`.specify/features/001-ephemeral-reminders/tasks.md`（74 任务，全部完成）｜ **规格**：`spec.md`（42 FR / 11 SC）
> **环境**：Windows 11（10.0.26300）x64、Node v24.5.0、npm 11.9.0、PowerShell 5.1、Python 3.13.6 + Pillow 13.0.0；无 macOS 环境（D-03 边界）。
> **结论**：Windows 构建/测试/打包/冒烟全部通过；macOS 交付源码、平台适配、脚本、CI 配置与人工验收清单，运行时待 macOS 验收（未伪造通过）。

---

## 1. 最终命令与结果

| 命令 / 检查 | 结果 | 说明 |
|-------------|------|------|
| `npm run typecheck` | ✅ 通过（exit 0） | `tsc --noEmit` 双配置：node（shared/main/preload/tests/unit/configs）+ web（renderer/shared） |
| `npm run test`（Vitest） | ✅ **208 / 208 通过**，38 个 suite，0 失败 | 明细见 §2 |
| `npm run build` | ✅ 通过（约 1.7–1.9 秒） | 产物：`out/main/index.js`、`out/preload/index.js`、`out/renderer/index.html`（含 CSP）+ assets |
| `npm run test:e2e` / Playwright `app.spec.ts` | ✅ **19 / 19 通过**（约 67 秒 / 1.1 分钟） | 0 失败、0 跳过；列表见 §3 |
| Playwright `screenshots.spec.ts` | ✅ **8 通过，1 跳过** | 跳过项为仅 macOS 条件截图；Windows 8 张状态图已生成并视觉评审 |
| `npm run verify`（typecheck + test + build + E2E） | ✅ **exit 0** | 最终运行日志 `.tmp-verify.log`（临时文件已清理）；19 passed (1.1m) |
| `npm run package:win` | ✅ 通过 | `dist/DayCue-1.0.0-Setup.exe` **96,916,410 bytes ≈ 92.43 MB**（目标 ≤ 120 MB）；`dist/win-unpacked/` 完整 |
| NSIS 静默安装 / 卸载冒烟 | ✅ 通过 | `DayCue-1.0.0-Setup.exe /S /D=<temp>` → `INSTALL_EXIT=0`，目标目录 `DayCue.exe` 存在（188,823,552 bytes）；`Uninstall*.exe /S` → `UNINSTALL_EXIT=0` |
| 打包后应用烟测（Playwright 驱动 `dist/win-unpacked/DayCue.exe`） | ✅ 通过 | `isPackaged=true`、`version=1.0.0`、`voiceMode=windows`、`frame=custom`；填写「交周报」→ 默认 10 分钟提醒创建成功；关闭按钮隐藏窗口（tray 启用，`isVisible=false`）且进程存活；启动第二个实例 → 立即退出码 0、首实例窗口恢复可见且窗口数仍为 1；`resources/tray.png` 存在；0 pageerror / console error。详见 §5 |
| `node scripts/measure.mjs` | ✅ 通过 | 冷启动 0.78s、空闲 CPU 0.09%、active private memory 145.0MB、安装包 92.43MB、0 网络、0 语音进程。详见 §4 与 `docs/measurements.md` |
| `npm ci --dry-run --no-audit --no-fund` | ✅ 通过（up to date in 2s） | 校验 lockfile 与 `package.json` 一致；未执行破坏性重装（首次 `npm install` 用时约 11 分钟，见 §8） |
| `bash -n scripts/build-voice-macos.sh scripts/make-icns.sh` | ✅ 语法通过 | 使用系统 Git Bash 做静态语法检查；实际执行需 macOS |
| YAML 解析（js-yaml）`electron-builder.yml`、`.github/workflows/ci.yml` | ✅ 通过 | electron-builder 配置已被 `package:win` 实际加载；ci.yml jobs = `windows`, `macos` |
| 生产 CSP 检查（`out/renderer/index.html`） | ✅ 存在严格 CSP | `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; media-src 'none'; object-src 'none'; base-uri 'none'; frame-src 'none'` |
| `npm audit --omit=dev --json` | ✅ 0 vulnerabilities | 所有依赖均在 devDependencies，产物不携带 node_modules |

---

## 2. 单元 / 服务层测试明细（Vitest，208 通过）

| 文件 | 测试数 | 覆盖重点 |
|------|--------|----------|
| `tests/unit/parser.test.ts` | 108 | 相对时长（中文数字、半、一刻/三刻、小时+分钟+秒、天单位与 24h 边界）；钟点（时段、跨日/跨年、无时段小时最近未来、晚间/凌晨语义、日期边界、非法日期/时刻）；默认 10 分钟；越界/长期/不完整表达不套默认；「一点」副词 vs 时间；标题清洗（保留 去/在、含下周标题与显式时间并存）；120/60 码点限制；规范化错误文案 |
| `tests/unit/reminder-service.test.ts` | 26 | 启动恢复/`flushStartupRinging`；到点仅一次 `onDue`/广播/持久化；取消与到点竞态；完成幂等与物理删除；推迟 300000ms + 周期重置 + 再次响铃；重复/异常点击；多提醒排队；时钟前跳/回拨；保存失败回滚；到期保存失败 dirty 重试；`DAYCUE_E2E_SNOOZE_MS` 仅 E2E 生效且范围 500–60000 |
| `tests/unit/reminders.test.ts` | 21 | 纯状态迁移、排序（dueAt→createdAt→id）、selectors、`progressFraction`、`sanitizeReminder` 全字段约束（不重查创建期 24h/`dueAt > now`） |
| `tests/unit/voice-bridge.test.ts` | 19 | 模式检测；fixture 精确时序；1.5 秒静默自动结束（新活动重置）；15 秒无最终结果超时（hypothesis 不延长）；唯一终止事件；手动 stop；新 start 终止旧会话；helper 错误/关闭/异常；JSON 行缓冲解析；macOS 模式；fixture env 仅 E2E 生效 |
| `tests/unit/store.test.ts` | 11 | 缺失/读写/排序；损坏 JSON 备份 + 空恢复；不支持 schema 备份；部分非法条目+重复清理备份；唯一备份名；临时路径为目录/rename EIO 失败清理（不删目录）；EPERM 重试；非 ENOENT 读错误降级；**日志不含标题** |
| `tests/unit/voice-text.test.ts` | 9 | 7 个错误码 canonical 文案 + 未知映射；草稿追加规则（中文直连/英文空格/空值/不替换）；120/121 码点边界 |
| `tests/unit/time.test.ts` | 7 | 码点计数、24h 钟点、今天/明天/防御性日期、相对时间向上取整、倒计时阈值、无障碍剩余时间 |
| `tests/unit/notifier.test.ts` | 7 | 通知标题/正文精确；每次调用恰好构造/展示一次；点击只恢复窗口；禁用/不支持不构造；构造/展示异常不抛出；focus 钩子调用与失败隔离 |

---

## 3. 端到端测试明细（Playwright Electron，19/19 通过）

| 用例 | 结果 | 验证要点 |
|------|------|----------|
| E2E-01 空闲单屏 | ✅ | 标题含 DayCue；输入自动聚焦；计时盘空闲 aria-label；空状态；无导航/日期/时间选择器/设置；0 console/page error；0 外部请求 |
| E2E-02 显式时间创建与预览 | ✅ | 「20 分钟后关火」预览含标题/相对时间/钟点；Enter 后清空+聚焦；列表/计时盘（20:00|19:59）；store `timeSource=explicit` 且 dueAt−createdAt ≈ 20 分钟 |
| E2E-03 无时间默认 10 分钟 | ✅ | 预览精确匹配 `默认 10 分钟后 · HH:mm 提醒「交周报」`；无 dialog/alertdialog；创建后列表相对时间 10 分钟后；store `timeSource=default` 且差值 = 600000ms |
| E2E-04 越界/不完整/过去错误且不套默认 | ✅ | `下周一 9 点开会`→unsupported_time；`明早提醒我交周报`→incomplete_time；`后天 9 点开会`→too_far；`今天 0 点吃药`→past；Enter 不创建、原文保留、0 行、store 无记录 |
| E2E-05 快捷胶囊只填充不创建 | ✅ | 点击 15 分钟 → 输入框「15 分钟后提醒我」+ 预览，列表空；Enter 后创建「计时结束」；悬停取消回空态；store 空 |
| E2E-06 中文输入法组合回车不提交 | ✅ | compositionstart 后 Enter 不创建；compositionend 后 Enter 正常创建「开会」 |
| E2E-07 到点响铃并完成删除 | ✅ | 4 秒提醒到点出现响铃卡片（标题/原定时间）；默认聚焦「完成了」；Enter 后卡片消失、空态、store `reminders=[]` |
| E2E-08 点击完成按钮与重启不复活 | ✅ | 点击完成→清空；退出重启同 userData→空态、0 行、无覆盖层、页面不含标题 |
| E2E-09 窗口关闭到后台在到点后恢复 | ✅ | 关闭（平台感知 helper）→ `isVisible=false`；到点后恢复可见并显示「后台测试」卡片；完成→空态 |
| E2E-10 未到期退出后重启保留 | ✅ | 5 分钟后提醒退出重启仍在，相对时间 5/4 分钟后；取消→空态、store 空 |
| E2E-11 已到期退出后重启立即响铃 | ✅ | 3 秒后提醒退出后等待 3.6 秒重启→立即响铃「过期测试」；完成→空态、store 空 |
| E2E-12 取消与空状态 | ✅ | 悬停取消按钮→立即消失、空态、计时盘空闲摘要、store 空、无对话框 |
| E2E-13 语音夹具正常路径（不自动创建） | ✅ | 点一次麦克风→aria-pressed/标签切换→输入框「十分钟后关火」+预览→列表仍空→自动结束后焦点回输入框→Enter 创建，store 标题正确 |
| E2E-14 语音混合草稿、立即回车与错误恢复 | ✅ | 草稿「20 分钟后」+语音「关火」→聆听中（autoEnd=3000）按 Enter 立即结束并创建「关火」；`!no-audio` 夹具→canonical 错误、按钮恢复、草稿保留、Enter 仍可创建 |
| E2E-15 响铃焦点与推迟（加速夹具） | ✅ | 默认焦点完成 + 提示「按 Enter 完成」；Tab→推迟按钮聚焦 + 提示「按 Enter 推迟」；Enter 推迟→列表重新出现、计时盘重置并显示 00:03/00:02/00:01；约 2.5 秒后再次响铃（焦点/提示复位）；Enter 完成→空态、store 空 |
| E2E-16 多提醒排队 | ✅ | 3 秒 A + 4 秒 B：A 卡片出现，B 到期后显示「之后还有 1 个，会一个个来」；完成 A 后立即切到 B（无队列提示）；完成 B 后空态、store 空 |
| E2E-17 置顶切换与窗口最小尺寸 | ✅ | 置顶 `aria-pressed` 在 false/true/false 切换；15 分钟后喝水创建；窗口 940×640：计时盘/输入/麦克风/发送/4 胶囊/列表/行均在视口内，composer 不与列表重叠、dial 在 composer 左侧、无横向滚动、胶囊文字不裁切 |
| E2E-18 损坏存储文件备份后空启动 | ✅ | 预置 `{ not-json` → 空态、无覆盖层、生成 1 个 `reminders.corrupt-*.json` 且内容等于原文、`reminders.json` 恢复为空 store、可继续创建「交周报」、无 pageerror |
| E2E-19 保存失败保留草稿与可重试 | ✅ | 预建 `reminders.json.tmp` 目录 → 提交显示精确 `store_error` 文案、输入保留、0 行、空态、页面列表不含标题、目录仍存在、store 无记录；删除目录后重试→错误消失、提醒创建、store 1 条 |

> 截图测试（`tests/e2e/screenshots.spec.ts`）：`01-idle.png`、`02-active.png`、`03-default-preview.png`、`04-error-preview.png`、`05-listening.png`、`06-alarm.png`、`07-alarm-queue.png`、`08-min-size.png` 生成成功；`09-macos-idle/active.png` 因 `process.platform !== 'darwin'` 条件跳过（未生成，未伪造）。

---

## 4. 小巧高效测量（打包应用；完整数据见 `docs/measurements.md`）

| 指标 | 实测 | 目标 | 结论 |
|------|------|------|------|
| 冷启动（5 次中位数） | **0.78 秒**（1.06 / 0.78 / 0.76 / 0.73 / 0.82） | ≤ 2.00 秒 | ✅ 达标 |
| 空闲 60 秒平均 CPU（packaged，disableHardwareAcceleration） | **0.09%**（峰值 0.30%） | ≤ 2% | ✅ 达标 |
| 空闲 active private working set（60 秒平均 / 峰值） | **145.0 MB / 146.7 MB** | 平均 ≤ 300 MB | ✅ 达标 |
| 参考：workingSetSize 直接求和（重复计入共享页） | 平均 378.4 MB / 峰值 379.8 MB | 仅记录 | 口径差异见 `measurements.md` §1 |
| Windows 安装包 | **92.43 MB**（96,916,410 bytes） | 目标 ≤ 120 MB | ✅ 达标 |
| 渲染层资源 / app.asar | 9.68 MB / 9.77 MB | 记录并精简 | 已记录 |
| 外部网络请求（采集期间） | **0** | 0 | ✅ 达标 |
| 空闲语音辅助进程 | **0** | 0 | ✅ 达标 |

**优化说明**：首轮测量（启用 GPU）时工作集异常偏高（GPU 进程 alone 约 250 MB，active private 约 354 MB）；应用在 ready 前调用 `app.disableHardwareAcceleration()` 后，active private 内存降至约 145 MB，CPU 仍仅约 0.09%，冷启动保持 < 1 秒。4Hz 轻量静态界面在软件渲染下体验无可见损失。测量脚本与口径（`app.getAppMetrics()`，active private working set 与任务管理器「内存」列一致）记录在 `docs/measurements.md`。

---

## 5. 打包后应用冒烟记录（Windows）

- **被测对象**：`dist/win-unpacked/DayCue.exe`（由 `npm run package:win` 产出，`electronDist` 复用 `node_modules/electron/dist` 避免重复下载；NSIS 安装包 92.43 MB）。
- **启动与元信息**：Playwright `_electron.launch({ executablePath: 'dist/win-unpacked/DayCue.exe' })` 成功；`app:info` = `{ platform: 'win32', version: '1.0.0', voiceMode: 'windows', isPackaged: true, chimeEnabled: true, frame: 'custom' }`；`app.getVersion() = 1.0.0`。
- **创建**：在打包窗口输入「交周报」并 Enter → 列表 1 行；`reminders.json` 中 `title=交周报`、`timeSource=default`（10 分钟）。发送按钮在预览有效时启用。
- **托盘与关闭隐藏**：未设置 `DAYCUE_DISABLE_TRAY`；点击自绘关闭按钮→ `BrowserWindow.isVisible() === false`，进程仍存活（tray 常驻语义），`resources/tray.png`、`trayTemplate.png`、`trayTemplate@2x.png` 均存在于打包资源；`resources/voice/windows-dictation.ps1` 已随包分发；随后通过窗口 `show()` 恢复可见。
- **单实例与聚焦**：首实例窗口隐藏后启动第二个 `DayCue.exe`（同 env）→ 第二进程退出码 0；约 0.7 秒后首实例 `BrowserWindow.isVisible()` 由 `false` 恢复为 `true`，`BrowserWindow.getAllWindows().length === 1`（未出现第二窗口）。
- **无错误**：页面 0 pageerror、0 console error。
- **NSIS 安装包冒烟**：静默安装 `/S /D=%TEMP%\daycue-installed-smoke` → 退出码 0，目标 `DayCue.exe` 存在（188,823,552 bytes）；运行卸载程序 `/S` → 退出码 0，临时安装目录清理。
- **未在打包后自动验证**：真实 Windows Toast 展示（需系统通知权限/桌面会话，自动化中已禁用原生通知）、托盘图标鼠标交互（左键打开/菜单退出由代码与资源核对，E2E 使用 `DAYCUE_DISABLE_TRAY=1` 覆盖隐藏/恢复逻辑）、真实麦克风听写——列入 §7 人工验收清单。

---

## 6. 语音辅助程序验证

### 6.1 Windows PowerShell 本地听写（协议已实测）

- 使用系统 `System.Speech.Synthesis.SpeechSynthesizer`（zh-CN 语音 Microsoft Huihui Desktop）合成 WAV（「十分钟后关火」，101,644 bytes），再运行：
  `powershell.exe -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File resources\voice\windows-dictation.ps1 -WavePath <wav>`
- **stdout 输出（UTF-8 JSON 行）**：`{"locale":"zh-CN","type":"ready"}` → 多条 `hypothesis` → `{"confidence":0.1287,"type":"result","text":"…"}` → `{"type":"end"}`；退出干净，stderr 为空。
- **协议结论**：UTF-8 JSON 行、`ready → hypothesis → result → end` 事件流与缓冲解析符合 `contracts/voice-protocol.md` §3.2；`-WavePath` 仅用于诊断，生产启动命令不带该参数。
- **识别质量风险（如实记录）**：本机仅安装旧版桌面听写引擎 `MS-2052-80-DESK`（zh-CN），对上述合成语音的识别文本准确度较低（识别为无关字词，confidence ≈ 0.13）。这属于系统桌面听写引擎的质量限制，而非协议/桥接故障；真实现场识别质量需在带麦克风的 Windows 上人工试用；产品已用「语音不自动提交、可编辑草稿、失败可重试、文字输入兜底」缓解。未进行真人麦克风测试（自动化环境无人声输入），在 §7 记录为待人工验证项。

### 6.2 macOS Swift 辅助程序（静态核对，未编译/未运行）

- `resources/voice/macos-dictation.swift`：`SFSpeechRecognizer` 语言 `zh-CN` 回退 `Locale.current`；Speech 授权 + 麦克风授权（拒绝 → `no-permission`）；`supportsOnDeviceRecognition` 为假直接 `unavailable`（不启用服务器/在线识别）；`requiresOnDeviceRecognition = true`；`AVAudioEngine` 输入 tap + 部分/最终结果 JSON 行；错误码映射到协议允许集合；`ready` 后 `RunLoop.main.run()`。
- `scripts/build-voice-macos.sh`：仅 macOS 且 `swiftc` 存在时编译 `-O -framework Speech -framework AVFoundation`，输出 `resources/voice/daycue-dictation-macos` 并 `chmod +x`；`bash -n` 通过。
- `electron-builder.yml`：`mac.extendInfo` 写入 `NSMicrophoneUsageDescription`、`NSSpeechRecognitionUsageDescription`；`identity: null`、`hardenedRuntime: false`（未签名/未公证，正式发布需凭据）；`resources/voice` 通过 `extraResources` 复制到 `voice/`。
- `.github/workflows/ci.yml` macOS job：`npm ci → typecheck → test → npm run voice:mac → build → make-icns.sh → electron-builder --mac dmg zip --x64 --arm64`；E2E/screenshots 为 `continue-on-error: true` 的非阻塞记录步骤（runner 可能无 GUI 会话），产物与日志始终上传。
- **未完成（需要 macOS）**：`swiftc` 编译、辅助程序运行与 TCC 授权弹窗、设备端听写可用性、真实麦克风识别、通知中心/权限、红绿灯位置与透明圆角视觉、Dock/菜单栏交互、DMG/ZIP 产物、签名/公证。**未生成 macOS 产物与截图，未声称通过**。

---

## 7. 人工验收清单（待在有条件的环境执行）

按 `.specify/features/001-ephemeral-reminders/quickstart.md` §7 执行并回填：

**Windows 本机待人工项**
- [ ] 真实麦克风听写：点击麦克风说「十分钟后关火」「明早八点半提醒我交周报」；验证识别文本、1.5 秒自动结束、继续说话保持聆听；记录识别准确度。
- [ ] 15 秒无最终结果超时提示；无麦克风/权限场景文案（夹具已覆盖 UI 路径）。
- [ ] 已安装 NSIS 版本（`dist/DayCue-1.0.0-Setup.exe`）的真实 Windows Toast 展示、点击通知恢复窗口、可听提示音、托盘左键打开与菜单退出。
- [ ] 真实重启/睡眠唤醒后的响铃行为（服务层假时钟已覆盖，现场复核一次）。

**macOS 环境待验收项**
- [ ] 未签名 `.app` 右键打开/Gatekeeper 行为；`icon.icns` 生成；`npm run voice:mac` 编译成功；`npm run package:mac` 产出 x64/arm64 DMG+ZIP 并记录体积。
- [ ] 窗口 1120×740/940×640：红绿灯不遮品牌、日期居中、透明圆角无黑边、置顶可用；生成 `09-macos-*.png` 截图。
- [ ] 菜单栏模板图标深浅色清晰；左键打开、右键菜单「打开 DayCue / 退出 DayCue」；Dock 图标保留、关闭红绿灯后隐藏、点击 Dock 恢复；⌘Q 真正退出。
- [ ] 语音 TCC 弹窗（`NSMicrophoneUsageDescription` / `NSSpeechRecognitionUsageDescription`）；允许后设备端听写可用、自动结束/Enter 创建；拒绝时 `no-permission` 文案且文字可用；设备端不支持时 `unavailable` 文案且不调用在线识别。
- [ ] 到点卡片 + Dock 弹跳 + 通知中心 + 提示音；点击通知恢复；睡眠超时后唤醒 1 秒内响铃。
- [ ] 按 `docs/measurements.md` §1 口径补记 macOS 冷启动/CPU/内存/产物大小；运行 `ci.yml` macOS job 并记录结果（如当前无法运行，写明原因）。

---

## 8. 与计划的偏差、限制与说明

1. **macOS 运行时（D-03 已批准）**：无 macOS 环境；仅静态核验源码/脚本/配置/CI，运行时、产物与签名待 macOS 验收。未伪造任何 macOS 结果或截图。
2. **真实语音识别质量**：Windows 桌面听写引擎对合成语音识别较差（见 §6.1）；真实麦克风为准，列为人工验收项。
3. **未签名产物**：Windows NSIS 无 Authenticode 签名（SmartScreen 可能提示）；macOS 为未签名配置。正式分发前需凭据签名/公证。
4. **系统通知/声音自动验证边界**：自动化 E2E 禁用原生通知与铃声；按 Analyze 修订后的 SC-004/SC-007，自动化验证响铃状态/卡片、调度层到点回调一次与通知构造一次（`notifier.test.ts` + `reminder-service.test.ts`），实际 Toast/可听声音/权限由人工验收清单确认。
5. **Electron 版本**：固定 33.4.11（环境已有缓存、稳定组合）；后续应升级至受支持版本并重跑验证（`docs/security-audit.md` §5）。
6. **`npm ci` 清洁重装**：未执行会删除并重装 `node_modules` 的 `npm ci`（首次 `npm install` 在本环境耗时约 11 分钟，受网络/Electron 下载影响）；已通过 `npm ci --dry-run` 验证 lockfile 一致性，且其余 quickstart 命令（typecheck/test/build/E2E/screenshots/package/measure）均实际运行。
7. **打包耗时/稳定性**：首次 `npm run package:win` 成功（约 1 分钟）；第二次因 electron-builder 重新下载 Electron 停滞，已通过 `electron-builder.yml` 增加 `electronDist: node_modules/electron/dist` 改为复用本机 npm 安装的 Electron 分发，之后打包稳定在更短时间内完成。构建脚本/配置已同步。
8. **性能测量口径**：CPU/内存在 `app.disableHardwareAcceleration()` 下用 `app.getAppMetrics()` 采集；active private working set 与任务管理器「内存」列口径一致，同时如实给出 `workingSetSize` 直接求和（含重复共享页）供对照。未修目标数值。
9. **无障碍**：完成自动化/计算/代码审查；未执行 NVDA/VoiceOver 人工读屏会话（见 `docs/accessibility-audit.md`）。
10. **需求范围**：未加入任何范围外功能（周期、日历、历史、编辑、设置页、账户、云同步、网络）；实现中仅按 Analyze 修复增加 notifier 单测、E2E-18/19、焦点感知提示、平台感知关闭 helper 与加载期校验说明。

---

## 9. 交付物清单

- **可运行安装包 / 应用**：`dist/DayCue-1.0.0-Setup.exe`（96,916,410 bytes）、`dist/win-unpacked/DayCue.exe`。
- **源码**：`src/{shared,main,preload,renderer}/`、`resources/`、`scripts/`。
- **测试**：`tests/unit/`（8 文件 / 208 测试）、`tests/e2e/{helpers.ts,app.spec.ts,screenshots.spec.ts}`。
- **文档**：`README.md`；`docs/screenshots/01…08*.png`；`docs/measurements.md`；`docs/accessibility-audit.md`；`docs/security-audit.md`；`docs/verification.md`（本文件）。
- **规格/过程制品**：`.specify/features/001-ephemeral-reminders/`（intake/research/problem/concept/decision/spec/plan/data-model/contracts/quickstart/tasks/analyze-report/gate-status）、`.specify/memory/constitution.md`。
- **CI**：`.github/workflows/ci.yml`（Windows + macOS；macOS E2E 非阻塞如实记录）。
