# Research — DayCue 评估与技术研究

> **阶段**：Assess（评估）+ Plan Phase 0 技术研究 · **版本**：v1.0 · **日期**：2026-12-26
> **状态**：Assess 已批准（A，D-01 至 D-08 按推荐）+ 追加要求（输入含时间直接用、未设时间默认 10 分钟后、减少交互、小巧高效、Windows + macOS 双平台）；Clarify 5/5 已确认；**Part B 为 Plan 阶段技术研究，等待人工确认 Plan**。
> **关联**：[intake.md](./intake.md) · [problem.md](./problem.md) · [concept.md](./concept.md) · [decision.md](./decision.md) · [spec.md](./spec.md) · [plan.md](./plan.md) · [data-model.md](./data-model.md) · [contracts/](./contracts/) · [quickstart.md](./quickstart.md)
>
> **阅读方式**：Part A（§1–§10）是 Assess 阶段的产品与平台先验研究，保留历史结论；**Part B（§B1–§B12）是 Plan Phase 0 的正式技术决策**。两者不一致时以 Part B 与 `plan.md` 为准（例如字体与图标依赖在 Part B 中被精简，Web Speech API 在 Part B 中被移除）。

---

## 1. 研究范围与方法

本阶段只研究「值不值得立项、能不能在 Windows 与 macOS 上做成」，不产出实现方案。方法：

1. **替代方案模式扫描**：比较主流提醒/待办、计时器、便签与专注工具的交互模式，找出未被同时满足的需求。
2. **平台能力桌面研究**：基于 Electron 官方能力与操作系统机制，列出 Windows / macOS 的差异与风险。
3. **本机环境探测**（仅 Windows）：确认 Node、包管理、Electron 缓存、Windows 本地语音识别器可用性；不编写产品代码。
4. **失败模式预演**：针对时间语义、语音、后台常驻、通知、分发与双平台验证边界做风险评估。

> 研究结论是决策输入，不等同于用户验证；真实用户验证计划见 [problem.md](./problem.md) §10。

---

## 2. 替代方案模式扫描

| 类别 | 代表模式 | 强项 | 反复出现的短板 | 对 DayCue 的启示 |
|------|----------|------|----------------|------------------|
| 系统提醒 / 语音助手 | 手机与电脑系统提醒、语音助手一句话建提醒 | 语音入口自然；系统级通知可靠 | 提醒列表长期保留；电脑端与手机端割裂；语音助手建提醒常需多轮确认 | 语音要自然，但结果必须落到用户正在看着的桌面现场 |
| 待办 / 任务管理 | Microsoft To Do、Apple Reminders、TickTick、滴答清单等 | 项目、标签、重复、协作、跨端同步 | 捕获路径长；长期列表累积成心理负担；历史/已完成需要手动清理 | 不与功能全面性竞争；用「范围限制」作为差异化 |
| 日历 | 系统日历、Google Calendar 等 | 时间轴精确、共享方便 | 小型临时承诺污染日历；创建事件步骤多；视觉密度高 | 做成计时器而不是日程表 |
| 桌面便签 | Sticky Notes 类工具 | 零摩擦、始终可见 | 没有定时响铃；便签越积越多 | 「始终可见」不是核心，「到点可靠出现」才是 |
| 厨房计时器 / 手机计时器 | 实体厨房计时器、系统时钟计时器 | 心智极轻；倒计时直观；响铃明确；通常有稍后/重置 | 没有任务名与上下文；不能自然语言同时表达「何时 + 何事」；多在手机或独立硬件上 | 把「倒计时盘」与「一句话事项」合为一体，并放在桌面现场 |
| 番茄钟 / 专注计时 | Pomodoro 类工具 | 有节奏感、统计与成就感 | 目标是专注管理，不是记起临时小事；设置与统计重 | 不引入统计、连续打卡或「专注」概念 |
| 极客脚本 / 自动化 | 终端命令、快捷指令、IFTTT 类自动化 | 可定制 | 普通用户门槛高；维护成本高；无统一界面 | 面向普通用户，零配置 |

**模式洞察**：

1. 所有替代方案都在「捕获摩擦」与「长期管理能力」之间取舍；DayCue 选择 **把后者做到极小**，换取前者接近零。
2. 厨房计时器的「稍后重置」不是「推迟 10 分钟」或「改时间」，而是**重新获得一个完整周期**；这直接启发 5 分钟后再提醒必须重置计时盘。
3. 用户能一句话说清的产品更容易被记住和使用：「只记 24 小时、到点响、确认就消失的桌面厨房计时提醒」。
4. 竞争壁垒不在技术，而在**范围纪律与体验完成度**（时间解析的质量、响铃的可靠、视觉的克制）。

---

## 3. 用户与场景研究假设

| 假设 | 观察线索 | 若假设不成立的应对 |
|------|----------|--------------------|
| 目标用户每天有 ≥ 3 次「24 小时内的小承诺」需要提醒 | 可用性测试中能快速说出最近的一次经历 | 重新评估场景是否过于狭窄 |
| 配置步骤是放弃使用的主要摩擦 | 测试中用户对「无需选日期」的反应 | 若用户反而期待表单，需在 clarify 阶段讨论交互表达 |
| 语音在双手占用时明显优于打字 | 双任务情境测试的偏好与成功率 | 若语音使用率低，仍保留为辅助输入，不扩大范围 |
| 「完成即消失」降低负担而非增加不安 | 心智模型测试中对删除的理解与情绪 | 若普遍不安，优先用文案与动效缓解，不轻易加历史 |
| 用户能接受拒绝 > 24 小时的提醒 | 边界测试中对拒绝提示的接受度 | 记录为范围外需求，不为个别场景放宽核心边界 |

---

## 4. 24 小时时间语义研究

**结论：24 小时窗口在语言上可解析，但必须把「歧义」显式规则化并表驱动测试，不能交给通用日期库。**

需要规则的歧义类型：

1. **无时段小时**：现在 14:00 说「3 点」通常指 15:00；17:00 说「3 点」更可能指次日 03:00；13:00 说「12 点」更可能指次日 00:00。规则：取最近的未来时刻（今天上午/下午/明天上午候选中最近者）。
2. **带时段但时间已过**：「晚上 8 点」在 21:00 说，通常指明天 20:00；「今晚 8 点」则已过去，应提示而不是改到明天。
3. **晚间跨日**：「晚上 1 点」「今晚 12 点」在中文口语中指次日凌晨 01:00 / 00:00，而不是当天 13:00 / 12:00。
4. **中文数字与口语量词**：「十分钟」「半小时」「一个半小时」「一刻钟」「八点半」「十点十五分」「两点」；语音转写可能输出阿拉伯数字或汉字数字，两者都要支持。
5. **具体日期跨年**：12 月 31 日输入「1 月 1 日 9 点」可能只有 23 小时；「明天 0 点 20 分」跨到次年。需要按本地时区构造日期并受 24 小时约束。
6. **无时间、无任务、超长（经人工追加要求修订）**：
   - 输入**完全不含时间表达**时自动采用默认 **10 分钟后**（预览明确标注「默认 10 分钟后」），不追问、不弹窗；这是「减少交互」的核心。
   - **越界或只写了一半的时间表达**不得被当作「没写时间」而套用默认值：
     - 越界/长期词：`后天`、`大后天`、`N 天后`（N>1，若支持「一天后」则恰为 24 小时）、`N 周后`、`N 个月后`、`N 年后`、`下周/下下周/下个星期…`、`周X/星期X/礼拜X`、`下个月`、`明年`、`后年`、`月底/月末/周末` 等 → 明确提示「只记 24 小时内的事，这个提醒太远了」；`N 天后` 可解析时按 24 小时边界裁决。
     - 不完整时间词：只有日期或时段而没有具体钟点（如「明早」「今天」「下午」「明天提醒我」）→ 提示补充具体钟点（如「明早 8 点」），不套默认。
     - `后天` 在任意时刻都严格超过 24 小时（最早为次日之后 00:00，距当前至少 24 小时 + 1 秒），因此可稳定判为越界。
   - 只有时间时给默认标题（时长/默认计时类「计时结束」，钟点类「提醒」）；按 Unicode 码点限制输入 120 字、标题 60 字。
   - 只有空白或标点的输入视为空，不创建、不报错。
7. **「一点」的副词歧义**：「快一点完成」「早一点交」中的「一点」不是时间，不应触发 01:00 或「不完整时间」错误；整句按无时间处理，默认 10 分钟后，标题保留「快一点完成」。需要对无时段、无分钟的中文「一点」做位置/前文判断。
8. **闰年与非法日期**：2 月 29 日、4 月 31 日等非法输入需要明确报错，不能滚到 5 月 1 日。
9. **默认值的呈现**：预览必须让用户看见「默认 10 分钟后」及到期钟点，避免用户误以为系统随意设定；列表仍按普通提醒展示钟点与相对时间。

这些规则将写入 `spec.md` 的 Assumptions 与 Functional Requirements，并通过 ≥ 50 条表驱动样例测试；`clarify` 阶段需要人工确认默认值是否取 10 分钟、越界/不完整时间词的拒绝边界与「一天后」是否纳入。

---

## 5. 厨房计时器交互模式研究

实体厨房计时器与系统计时器通常具备：设定时长 → 旋钮/数字显示剩余 → 时间到持续响铃 → 用户手动停止（或按「稍后/重置」）→ 清零。对本产品最有价值的可迁移机制：

| 机制 | 迁移到 DayCue | 理由 |
|------|---------------|------|
| 单一倒计时对象 | 中央计时盘只服务到期最早的一条 | 保持一眼可读，不被多个计时器分散注意力 |
| 只剩多少一眼可见 | 圆弧按**本次周期**剩余比例缩短，而不是固定在 24 小时刻度上 | 10 分钟提醒也清晰可见 |
| 手动停止才算结束 | 响铃状态只能由「完成了」或「5 分钟后再提醒」结束 | 不自动过期、不静默丢弃 |
| 响铃必须被听见 | 提示音循环、应用内卡片、系统通知三通道 | 覆盖静音/通知被屏蔽/窗口隐藏等情况 |
| 再拧一下就是稍后 | 「5 分钟后再提醒」重置为完整 5 分钟周期 | 比重新选择时间更符合心智，也避免用户重新配置 |
| 操作极少 | 响铃卡片只有 2 个按钮；Enter = 完成 | 降低到点时的决策成本 |

**不迁移**：多计时器并行展示、自定义铃声、预设收藏、计时历史、秒表/闹钟模式——这些会稀释「一句话 24 小时提醒」的焦点。

**与之配套的「少交互」机制（追加要求）**：

- 没写时间 → 默认 10 分钟后，而不是追问；用户只需输入 + Enter。
- 语音最终结果后短静默（1.5 秒）自动结束聆听，用户无需再点一次停止；仍可手动提前结束。
- 取消未到点提醒无需二次确认；响铃时 Enter 等同「完成了」；不设置引导页、设置页或确认弹窗。
- 快捷计时胶囊只填前缀，保留用户对标题与最终创建的控制；不增加额外模式或页面。

**「小巧高效」的实现含义（评估级）**：依赖保持最少（Electron + React + 轻量图标 + 字体 + 测试工具）；界面用原生 CSS/SVG，不引入重型组件库；字体按需子集化；提示音用 Web Audio 合成；语音辅助程序仅聆听期间启动；主进程到期核对与渲染更新频率控制在 4Hz 内；无后台服务、无网络请求。预算：冷启动 ≤ 2 秒；Windows 安装包目标 ≤ 120MB；参考机空闲 60 秒平均 CPU ≤ 2%、稳定空闲工作集目标 ≤ 300MB（`plan` 阶段确定测量方法，实现阶段记录实测）。

---

## 6. 平台能力矩阵（Windows vs macOS）

| 能力 | Windows 10/11 | macOS 12+ | 设计含义 |
|------|---------------|-----------|----------|
| 常驻入口 | 系统托盘图标（通知区域） | 菜单栏状态项（Menu Bar Extra）；Dock 图标 | 同一 `Tray` 抽象；macOS 使用 template 单色图标适配深浅色；菜单都含「打开」「退出」 |
| 关闭窗口 | 隐藏到托盘，可自定义无边框按钮 | 隐藏窗口，应用仍在 Dock 与菜单栏；原生红绿灯或自绘按钮 | 平台适配标题栏；Windows `frame:false`，macOS 优先 `hiddenInset` 保留红绿灯并验证透明圆角 |
| 系统通知 | Toast；依赖 `AppUserModelId` 与开始菜单快捷方式（安装包创建） | 通知中心；需要用户授权；应用打包/签名会影响身份与可靠性 | 通知都只是三通道之一，应用内卡片必须独立成立；到点调用 `Notification` 并处理点击回到窗口 |
| 到点抢焦点 | `win.show(); win.focus()` + `flashFrame(true)`；必要时短暂置顶 | `app.focus({ steal: true })` + `win.show()`/`focus()` + `app.dock.bounce('critical')` | 封装成 `bringToFront()` 平台策略 |
| 休眠/唤醒 | `powerMonitor` 的 `resume` / `unlock-screen`；时间变化靠 250ms 轮询 | `powerMonitor` 的 `resume` / `unlock-screen`；时间变化靠轮询 | 同一服务层核对绝对时间，不依赖系统事件完整性 |
| 窗口置顶 | `setAlwaysOnTop(true)` | `setAlwaysOnTop(true, 'floating')` 或默认层级 | 同一按钮，平台层级参数适配 |
| 键盘习惯 | Enter 提交、Tab、Alt+F4；中文输入法需处理组合输入 | Enter 提交、Tab、⌘W/⌘Q、Control+Command+F 等系统快捷键 | 应用内主操作一致；不拦截系统级快捷键 |
| 语音 | `System.Speech` 本地听写（需系统已安装听写语言，本机已验证 zh-CN 可用） | `Speech` 框架 `SFSpeechRecognizer`（需 `NSSpeechRecognitionUsageDescription` / `NSMicrophoneUsageDescription` 与 TCC 授权；设备端识别取决于语言与系统版本） | 统一 `VoiceBridge` 接口 + 平台辅助程序；失败文案与降级路径共享 |
| 应用图标 | `.ico` 多尺寸 | `.icns`（macOS 工具生成） | 同一套 SVG/PNG 源生成平台图标 |
| 安装包 | NSIS `.exe`（x64） | DMG + ZIP（arm64/x64 或 universal） | `electron-builder` 按平台配置；macOS 产物需在 macOS 构建 |
| 签名/公证 | 可选 Authenticode；未签名触发 SmartScreen 提示 | Developer ID 签名 + 公证；未签名/临时签名触发 Gatekeeper 拦截，需右键打开或移除隔离属性 | MVP 先产出未签名/临时签名产物并如实说明；正式发布需凭据 |
| 数据目录 | `%APPDATA%/DayCue` | `~/Library/Application Support/DayCue` | 都由 `app.getPath('userData')` 提供，存储层无需分叉 |

---

## 7. 技术可行性研究

### 7.1 桌面技术栈候选

**候选：Electron + React + TypeScript（electron-vite 构建）。**

- Electron 原生提供托盘、系统通知、无边框/隐藏标题栏窗口、置顶、单实例锁、`powerMonitor`、`app.getPath('userData')`；同一代码库覆盖 Windows 与 macOS。
- 界面用 Web 技术实现 SVG 计时盘、Fontsource 字体离线打包、CSS 动效与 `prefers-reduced-motion`，视觉迭代与截图评审速度快。
- 本机（Windows）探测结果：Node `v24.5.0`、npm `11.9.0`、pnpm `10.14.0`、Python `3.13.6`、Git、Rust、.NET 均可用；npm registry 可访问；本机已缓存适用于 Windows 的 Electron 33.4.11 二进制与 electron-builder 的 NSIS/winCodeSign 缓存（最终版本在 plan 阶段确认）。**未检测到 macOS 环境。**
- 对比 Tauri 2（包体小但需要 Rust 编译与各平台 WebView 差异调试，托盘/权限/语音适配更复杂）、WPF + SwiftUI 双端（两套界面与逻辑，成本翻倍）、纯 Web（无托盘/原生通知/后台常驻）。对首版单代码库双平台目标，Electron 风险最低。

### 7.2 Windows 语音可行性（已做本机探测）

- PowerShell 5.1 + `Add-Type -AssemblyName System.Speech` 可用；`SpeechRecognitionEngine.InstalledRecognizers()` 返回 `MS-2052-80-DESK`（zh-CN）；`SetInputToDefaultAudioDevice()` 成功。
- 可行方案：PowerShell 辅助程序加载 `DictationGrammar`，通过 JSON 行输出 `ready / hypothesis / result` 事件；主进程按需启动与终止子进程。
- 风险：听写语言包并非所有 Windows 机器都安装；无麦克风/权限被拒时需在启动前/启动时捕获并输出结构化错误；识别准确率受环境噪音影响。通过「不自动提交 + 可编辑草稿 + 明确错误提示」缓解。

### 7.3 macOS 语音可行性（未在本机验证）

| 方案 | 工作方式 | 优点 | 风险 / 成本 | 结论 |
|------|----------|------|-------------|------|
| A. Swift 辅助程序 + `SFSpeechRecognizer`（优先设备端） | 随应用打包编译好的 Swift 命令行程序；调用 Speech 框架请求授权、采集音频并输出 JSON 行 | 系统原生、隐私最好（设备端可用时不外发）；与 Windows 桥接协议一致 | Swift 程序需在 macOS 编译；需 `Info.plist` 权限说明与 TCC 授权；设备端识别依赖系统版本、语言与资源下载，不可用时需降级；Windows 本机无法编译/实测 | **推荐**，通过 macOS CI 编译并纳入平台验收清单 |
| B. Electron 内置 Web Speech API | Chromium 的在线语音识别 | 无需原生代码 | 在 Electron 中通常依赖在线服务与密钥，离线和隐私不可控，不能作为默认 | 仅作为非 Windows 的最后兜底并明确告知可能使用系统/在线服务，或直接不启用 |
| C. 内置本地 Whisper 模型（whisper.cpp / transformers.js） | 打包模型并本地推理 | 跨平台一致、可离线 | 模型 40MB–数百 MB；首次加载慢；需要各平台可用的原生/WASM 后端；包体与性能代价大 | 不推荐作为首版；可作为未来无系统听写能力时的候选 |
| D. 仅调用系统听写（用户按快捷键） | 麦克风按钮提示用户开启 macOS 听写，不直接采集 | 零原生代码、最稳 | 麦克风按钮名不副实，体验断裂 | 仅作为 A 失败时的降级说明，不是主方案 |

**推荐**：A 为主；权限被拒、设备端不可用或辅助程序缺失时，给出明确提示并保留文字输入（必要时提示可使用系统听写）。`clarify` 阶段确认语音降级的具体文案与是否允许在线降级。

### 7.4 通知、托盘/菜单栏与后台

- Electron 的 `Tray`、`Notification`、`BrowserWindow`、`powerMonitor` 在 Windows 与 macOS 均有实现；差异集中在图标格式、通知身份/权限、点击行为、Dock 行为与窗口装饰，均可在平台适配层封装。
- Windows 通知在开发模式（未安装开始菜单快捷方式）可能显示为 Electron 或无法正常展示；安装包（NSIS）创建快捷方式并设置 `AppUserModelId` 后为正常路径。E2E 通过环境变量关闭原生通知，应用内响铃与后续打包人工验证覆盖通知。
- macOS 通知需要用户授权；未签名构建可能影响通知身份与展示。因此「应用内响铃卡片」必须是可靠的主通道，通知与声音只是增强；交付说明需写明未签名构建的限制。
- 后台计时的可靠性来自主进程每 250ms 对绝对时间戳的核对，并在启动、唤醒、解锁等时刻主动核对；不依赖 long `setTimeout` 的准确性。

### 7.5 打包与分发

- Windows：electron-builder NSIS（x64），产出安装包；本机可构建与启动验证。未签名安装包会触发 SmartScreen 提示。
- macOS：electron-builder `dmg` + `zip`（arm64 / x64 或 universal）；需要 macOS 构建机。Swift 语音辅助程序需在同一 macOS 构建任务中编译并放入 `extraResources`；生成的安装包需在 macOS 上做挂载/启动/权限冒烟。
- 代码签名/公证：不是代码逻辑问题，但决定终端用户能否无警告打开。未提供 Apple Developer 凭据时，交付「未签名/临时签名产物 + 完整签名配置说明 + CI 构建流程」，并标注 Gatekeeper 绕过步骤。是否在本轮完成正式签名由人工确认（intake Q3）。

### 7.6 测试与验证可行性

| 层级 | 工具 / 环境 | 覆盖 | 限制 |
|------|-------------|------|------|
| 领域单元测试 | Vitest（跨平台） | 时间解析 ≥ 40 例、格式化、状态迁移、存储、服务层假时钟 | 无 |
| 桌面 E2E | Playwright 驱动真实 Electron 窗口 | Windows 本机运行；macOS 在 CI runner 尝试（图形环境可能受限） | macOS CI 的 GUI 会话与 TCC 权限行为需实测；语音/通知用测试夹具替代 |
| 原生语音 | Windows 本机真实麦克风/合成 WAV 诊断；macOS CI 编译 + 人工权限测试清单 | 协议级验证与冒烟 | macOS 真实麦克风识别与权限弹窗无法在本机验证 |
| 视觉 | 真实窗口截图 | Windows 全状态截图；macOS 截图需在 macOS 环境生成或标注未完成 | 无 macOS 截图环境时如实记录 |
| 安装包 | Windows 本机 NSIS 安装/启动；macOS CI 产物 | 产物生成与启动冒烟 | macOS 签名/公证需凭据 |

**验证边界建议**：Windows 本地完成全量验证；macOS 完成源码、平台适配、CI 编译/单测/打包流程与可执行检查，真实 GUI/权限/签名相关验收在有 macOS 环境时执行并在交付说明中记录。此边界需人工确认（intake Q1）。

### 7.7 离线字体与资源

- 采用 Fontsource 可变字体（Fraunces、Noto Sans SC、Noto Serif SC）随渲染包打包，避免运行期网络请求并保证两端中文字形一致；体积约 20MB 级，对桌面应用可接受。若包体或加载成为问题，`plan` 阶段评估仅保留所需字重/子集。
- 提示音使用 Web Audio 合成，无需音频素材；图标由 SVG/脚本生成，源文件可版本控制。

---

## 8. 隐私、合规与可访问性研究

- **隐私**：提醒标题可能包含用药、会议等个人信息，因此设计为纯本地、无网络、无遥测、无账户；语音不保存录音；Windows 辅助程序使用系统本地听写，macOS 优先 `requiresOnDeviceRecognition`；若某些系统环境必须走在线语音，应在 `clarify` 阶段决定是否禁用或明确告知，不能用默认在线替代。
- **合规**：不处理支付、健康数据诊断或儿童数据；无服务器收集，个人信息保护风险主要通过本地化与最小化数据面降低。
- **可访问性**：WCAG AA 对比度、键盘可达、可见焦点、`aria-label`、计时盘文字摘要、`prefers-reduced-motion`；后端无用户界面，仅桌面端。
- **中文排版**：两端使用相同内置字体，避免 Windows 与 macOS 默认中文字体差异导致视觉与换行偏差。

---

## 9. 待验证清单与 `plan` 阶段研究问题

**立项后、进入 `plan` 前需要在 `spec.md` 与 `clarify` 中关闭：**

1. 时间解析全部边界规则与示例（见 §4 与 `concept.md` §10），重点确认默认 10 分钟、越界/不完整时间词拒绝清单与「一天后/半天后」是否接受。
2. 语音语义：追加、超长、最终结果后 1.5 秒静默自动结束、15 秒无结果超时、错误文案、不自动提交、macOS 在线/离线降级选择。
3. 多提醒排队、取消与到点竞态、推迟无限次与 24 小时关系。
4. 首次关闭窗口是否需要提示；托盘/菜单栏交互细节。
5. macOS 窗口装饰、权限与签名口径；发布验收环境。
6. 「小巧高效」预算的测量口径与记录方式（Windows 本机实测；macOS 由 CI/人工补充）。

**`plan` 阶段需深化研究：**

1. 最终 Electron / electron-vite / React / Vite / Vitest / Playwright 版本兼容性（以本机缓存与 npm registry 实际为准）。
2. 主进程服务层、IPC 契约、存储原子写入与损坏恢复的具体设计。
3. Swift `SFSpeechRecognizer` 辅助程序的权限、设备端识别可用性检测、JSON 行协议与 CI 编译方式。
4. 两平台打包配置、图标生成（`.ico` / `.icns`）、CI 矩阵与签名占位。
5. 字体子集/加载性能、透明窗口在 Windows 与 macOS 的视觉验证。

---

## 10. 参考链接（实现阶段复核最新版本）

- Electron 文档：Notification — https://www.electronjs.org/docs/latest/api/notification
- Electron 文档：Tray — https://www.electronjs.org/docs/latest/api/tray
- Electron 文档：powerMonitor — https://www.electronjs.org/docs/latest/api/power-monitor
- Electron 文档：BrowserWindow（`titleBarStyle`、`transparent`、`setAlwaysOnTop`）— https://www.electronjs.org/docs/latest/api/browser-window
- Electron 教程：Notifications（Windows `AppUserModelId` 等）— https://www.electronjs.org/docs/latest/tutorial/notifications
- electron-builder 文档（NSIS / macOS / 签名与公证）— https://www.electron.build/
- Apple Developer：Speech 框架 `SFSpeechRecognizer` — https://developer.apple.com/documentation/speech/sfspeechrecognizer
- Microsoft Learn：`System.Speech.Recognition.SpeechRecognitionEngine` — https://learn.microsoft.com/dotnet/api/system.speech.recognition.speechrecognitionengine
- Fontsource 可变字体文档 — https://fontsource.org/docs/variable-fonts

> 链接用于后续阶段核对 API 与平台要求；本文的决策基于写作时已知的稳定能力，不依赖特定版本的新特性。

---
---

# Part B — Plan 阶段技术研究（Phase 0）

> **日期**：2026-12-26 · **状态**：Plan Phase 0 完成，等待人工确认后进入 Tasks
> **输入**：[spec.md](./spec.md)（Clarified，5/5）、[data-model.md](./data-model.md)、[contracts/](./contracts/)、[quickstart.md](./quickstart.md)
> 每条决策包含 **Decision / Rationale / Alternatives considered**。未标注「实现细节」的内容都是对后续 `tasks.md` 有约束力的架构决策。

## B1. 版本矩阵与依赖精简（D-T1）

**Decision**（已在本机用 `npm view` 于 2026-12-26 核实版本存在与 peer 约束）：

| 包 | 固定版本 | 用途 | 选择理由 |
|----|----------|------|----------|
| `electron` | `33.4.11` | 桌面运行时 | 本机缓存有完整 win32-x64 二进制（约 115MB），避免首次安装下载波动；Chromium 130 / Node 20.18 满足全部 UI 与 `powerMonitor` 需求 |
| `electron-vite` | `5.0.0` | main / preload / renderer 统一构建 | peer 支持 Vite 5/6/7，使用稳定的 esbuild 管线构建主进程；相比 6.0.0（引入 Rolldown）风险更低；Node 要求 `^20.19 || >=22.12`，本机 Node 24.5 满足 |
| `vite` | `7.3.8` | 渲染进程构建与开发服务器 | 与 electron-vite 5、plugin-react 5、Vitest 4 的 peer 范围全部兼容；比 Vite 8（Rolldown 新管线）更成熟 |
| `@vitejs/plugin-react` | `5.2.0` | React JSX 转换与 Fast Refresh | peer 明确支持 Vite 4–8；不引入 6.x 的额外可选编译依赖 |
| `react` / `react-dom` | `19.3.1` | 渲染界面 | 稳定版；`inert`、`useEffectEvent` 等现代能力可用 |
| `typescript` | `5.9.3` | 类型系统 | **避开 npm latest 7.1.2**（Go 原生编译器的破坏性变化）；5.9.3 成熟且与 electron-vite/Vitest/Playwright 类型兼容 |
| `electron-builder` | `26.18.0` | Windows NSIS / macOS DMG+ZIP | 本机缓存有 NSIS 3.0.4.1、nsis-resources 3.4.1、winCodeSign；macOS 配置在同一文件中 |
| `vitest` | `4.1.12` | 单元/服务层测试 | peer 支持 Vite 6/7/8；Node ≥ 24 满足；不引入 jsdom（领域层是纯 Node 测试） |
| `@playwright/test` | `1.66.1` | Electron 端到端与截图 | 通过 `_electron.launch` 驱动真实 Electron，无需下载浏览器 |
| `@types/node` | `24.x`（随 lockfile 固定） | Node 类型 | 与 Node 24 对齐（Vitest 4 peer 要求 ≥24 或 22） |
| `@types/react` / `@types/react-dom` | `19.3.x` | React 类型 | 与 React 19 对齐 |
| `@fontsource-variable/fraunces` | `6.0.0` | 品牌字标、倒计时、钟点数字 | 约 2MB 未压缩；提供带衬线的数字个性 |
| `@fontsource-variable/noto-sans-sc` | `6.0.0` | 全部中文文字（正文/标题/按钮） | 约 11.8MB 未压缩；跨平台中文字形一致，**取消 Noto Serif SC** 以省约 16MB 并保住安装包 ≤120MB 目标 |
| `@fontsource-variable/noto-serif-sc` | 不安装 | — | 评估阶段候选；为实现「小巧高效」砍掉，中文大标题改用 Noto Sans SC 700/800 + 字距，视觉评审若必须再加回并记录体积影响 |
| `lucide-react` | 不安装 | — | **改为 `src/renderer/src/components/icons.tsx` 自绘约 10 个 20×20 线性 SVG**（mic、arrow-up、pin、minus、x、bell、check、timer-reset、alert、clock/waveform 可选）；零运行时依赖、无版本风险、体积最小 |
| `concurrently` / `wait-on` 等 | 不安装 | — | electron-vite dev 自带 main/preload/renderer 并行启动；脚本用 Node 编写 |

- **包管理器**：`npm`（本机 11.9.0），提交 `package-lock.json`，CI 用 `npm ci`。不引入 pnpm workspace、monorepo 或额外构建工具。
- **版本固定策略**：`package.json` 使用精确版本（无 `^`/`~`），由 lockfile 兜底；升级必须单独提交并跑完整测试与体积/启动记录。
- **不引入的类别**：UI 组件库、CSS 框架、状态管理库（Zustand/Redux）、路由、i18n、日期库（dayjs/date-fns/luxon）、音频库、日志/遥测 SDK、自动更新器、原生 Node addon。

**Rationale**：Electron 33.4.11 已有本机缓存；electron-vite 5 + Vite 7 + plugin-react 5 + TS 5.9.3 + Vitest 4 是互相兼容且非前沿的稳定组合；去掉图标库与一套中文字体直接服务「小巧高效」预算；全部依赖均为构建/测试期，运行期仅 React、字体与 Electron。

**Alternatives considered**：
- **electron-vite 6 + Vite 8 + plugin-react 6.4 + TS 7.1**：均为最新版，但 Rolldown 管线、plugin-react 6 的可选 oxc peer 与 TS 7 破坏性变更叠加，首版风险不必要。
- **保留 lucide-react + Noto Serif SC**：视觉略丰富，但多约 16MB 字体与一个运行时依赖，直接挤压安装包预算；先按精简方案实现，若视觉评审不达标再以数据决定是否加回。
- **使用 pnpm workspace**：单包项目无需 workspace；npm 与 electron-builder 的兼容路径最成熟。

---

## B2. 构建与目录结构（D-T2）

**Decision**：采用单包 `electron-vite` 三段构建，输出到 `out/`：

```text
electron.vite.config.ts
  main:    entry src/main/index.ts        → out/main/index.js        (cjs, externalizeDeps)
  preload: entry src/preload/index.ts     → out/preload/index.js     (cjs)
  renderer: root src/renderer, entry index.html → out/renderer/index.html + assets
```

- `package.json` 不设 `"type": "module"`；main/preload 产物为 CommonJS，`__dirname` 可直接用于路径拼接；renderer 由 Vite 输出 ESM 与带 hash 的资源。
- `package.json` 的 `main` 指向 `out/main/index.js`；`files` 仅打包 `out/**` 与 `package.json`，`resources/` 通过 `extraResources` 复制。
- 渲染进程开发地址来自 electron-vite 注入的 `process.env['ELECTRON_RENDERER_URL']`；生产 `loadFile(join(__dirname, '../renderer/index.html'))`。不引入 `@electron-toolkit/utils`。
- TypeScript 使用三份配置：`tsconfig.json`（references / 公共严格选项）、`tsconfig.node.json`（main + preload + shared + tests/unit，types: node）、`tsconfig.web.json`（renderer + shared + preload 类型，jsx: react-jsx，DOM lib）。`npm run typecheck` 运行 `tsc --noEmit -p tsconfig.node.json && tsc --noEmit -p tsconfig.web.json`。
- 路径别名不做（避免 tsconfig/vitest/electron-vite 三处 alias 漂移与打包解析问题）；相对导入足够短（`../shared/...`）。
- `src/shared/` 禁止导入 `electron`、`node:*` 或 DOM 类型；它是纯 TypeScript 模块，被 main、preload 类型与 renderer 共用，也可被 Vitest 直接导入。

**Rationale**：electron-vite 的标准三段产物路径与 Playwright 启动方式（`electron out/main/index.js`）成熟；CJS main/preload 在 Electron 33 与 sandbox preload 下最稳；无别名减少工具链耦合。

**Alternatives considered**：自写 esbuild+vite 脚本（更多维护）；ESM main（Electron 33 支持但 electron-vite 与 preload sandbox 的 CJS 路径更简单）；路径别名（收益低）。

---

## B3. 共享领域层与解析器架构（D-T3）

**Decision**：`src/shared/` 包含：

| 文件 | 职责 |
|------|------|
| `constants.ts` | `HORIZON_MS=86_400_000`、`DEFAULT_DURATION_MS=600_000`、`SNOOZE_MS=300_000`、`MAX_INPUT_CODE_POINTS=120`、`MAX_TITLE_CODE_POINTS=60`、`VOICE_SILENCE_AUTO_END_MS=1_500`、`VOICE_NO_FINAL_TIMEOUT_MS=15_000`、`TICK_MS=250`、版本号等 |
| `types.ts` | `Reminder`、`ReminderStatus`、`TimeSource`、`ReminderSnapshot`、`VoiceEvent`、`VoiceErrorCode`、`ParserErrorCode` 等类型（见 `data-model.md`） |
| `time.ts` | 纯函数：`formatClock(ts)`（24 小时 `HH:mm`）、`formatDayTag(ts, now)`（今天/明天；更远日期防御性显示 `M 月 D 日`）、`formatRelativeShort(ms)`（向上取整：`N 秒后` / `N 分钟后` / `H 小时[ M 分钟后]`；`<=0` → `已到时间`）、`formatCountdown(remainingMs)`（`MM:SS` / `H:MM:SS`，向上取整）、`formatDateLabel(now)`（`12 月 26 日 · 周六`）、`formatClock` 等、`codePointLength(s)` |
| `parser.ts` | `parseReminderInput(text, now)` → 结构化结果或错误；无副作用、唯一解析实现 |
| `reminders.ts` | 纯状态函数：`createReminder`、`applyDue`、`cancelReminder`、`completeReminder`、`snoozeReminder`、`sortReminders`、`getRingingQueue`、`getNextScheduled`、`progressFraction`、`sanitizeReminder` |
| `ipc.ts` | IPC 通道名常量、`DayCueApi` 类型、结果类型（main/preload/renderer 共享） |
| `voice.ts` | `VoiceEvent`/`VoiceErrorCode` 类型、canonical 错误文案映射、`normalizeVoiceError(code)`（测试与 main/renderer 共用） |

**解析器流水线（确定性、自左向右）**：

1. **规范化与长度**：全角数字/冒号/小数点转录为半角；保留原文用于标题；按 Unicode 码点计数（trim 后）判断 `>120 → input_too_long`。去除首尾空白与标点后为空 → `empty`（UI 对空/纯标点不显示错误）。
2. **相对时长优先**：全局匹配「[时长表达式] + 后缀（之后|以后|后|之内|以内|内）」。时长表达式支持：秒/分钟/小时/天（`半天`、`一天`、`一天半`、`N 天`）；中文数字（〇零一二两三四五六七八九十百，支持到 999）、阿拉伯整数/小数、`半`、`一刻钟`/`三刻钟`、`一个半小时`/`两个半小时`/`一小时半` 等。`天` 单位按 24h 边界裁决（`>24h → too_far`）；`<=0 → invalid_time`；成功即返回 `timeKind:'duration', timeSource:'explicit'`。**找到时长表达后立即裁决并返回**（成功或对应错误），不再做钟点/标记扫描。
3. **钟点候选扫描**：自左向右查找钟点核心：`H 点[半|一刻|三刻|整|M 分|M]`、`H 时…`、`HH:MM`（允许一位分钟如 `3:5`，按 `3:05`）；小时/分钟可为中文数字或阿拉伯数字。对每个候选：
   - 取其**左侧紧邻前缀**（去掉尾部空白，最多约 16 个字符）识别：长期修饰（`下下周/下（个）周/周X/星期X/礼拜X/下（个）月[ D 号]/明年[ M 月 D 日]/后年/月底/月末/周末/N 周…后` 等）→ 立即返回 `unsupported_time`；`后天/大后天` → `too_far`；`N 周/星期/礼拜/个月/年后` 等 → `unsupported_time`。
   - 解析前缀末尾的日期/时段：时段词（凌晨/清晨/早上/早晨/上午/中午/下午/傍晚/晚上/夜里/夜间）与日期词（今天/今日/明天/明日/今晚/今早/明早/明晚；`M 月 D 日`；`D 号`）按「时段在内、日期在外」顺序剥离识别；合并词（今晚/明早/明晚/今早）同时提供日期与时段。无法识别的更早文字留给标题。
   - **「一点」副词规则**：小时为中文「一」、无分钟/半/刻、且左侧不是「输入开头」也不是允许的前导词（提醒我/提醒我一下/叫我/记得/别忘了/我/要/在/请/麻烦/帮我/时间日期词等）时，跳过该候选（不视为时间、不报错）；继续扫描后续候选。
   - 校验 24 小时制（小时 0–23、分钟 0–59；非法如 25:00、10:75 → `invalid_time`）。按 `spec.md` FR-007 的时段映射、无时段小时最近未来规则、日期/跨年/跨日规则计算到期时间。判定 `past` / `too_far`（`> now + 24h`）。
   - 候选被判定 `past`/`too_far`/`invalid_time` 时立即返回该错误（错误优先于继续扫描）；成功则从原文移除该候选及其前缀中被识别的日期/时段/修饰文字，返回 `timeKind:'clock', timeSource:'explicit'`。
4. **无合法钟点候选时做标记扫描**（此时才可安全判断）：若含长期标记（后天/大后天/下周/周X/星期X/礼拜X/下个月/明年/后年/月底/月末/周末/`N 周…`）→ `unsupported_time`（后天/大后天用 `too_far`）；否则若含不完整时间片段（今天/明天/今晚/明早/明晚/今早/凌晨/清晨/早上/早晨/上午/中午/下午/傍晚/晚上/夜里/夜间，或没有钟点的日期 `M 月 D 日` / `D 号`）→ `incomplete_time`。扫描时跳过标题中不构成时间词的片段（如「周报」不匹配「周X」，「月度」不匹配「下个月」）；与合法显式时间并存的标题由步骤 2/3 提前返回，不进入本步骤。测试用例须包含「12 月 27 日交周报」「27 号交周报」→ `incomplete_time`（不得默认 10 分钟）。
5. **默认时间**：以上均无 → `dueAt = now + 600_000`，`timeKind:'default'`, `timeSource:'default'`；从原文中不删除任何词（仅首尾填充短语在标题清洗中剥离）。
6. **标题清洗**：对成功结果，把移除时间片段后的文字 `trim` 并按首尾循环剥离填充**短语**（`请|麻烦|帮我|帮忙|我该|该|我要|我得|我需要|提醒我一下|提醒我|叫我一下|叫我|让我|记得|别忘了|别忘记|到时候`），并修剪首尾标点（中英文逗号、句号、感叹号、问号、冒号、顿号、分号、空白）；**不剥离**单字「去」「在」或单独「我」「要」。空标题：`duration`/`default` → `计时结束`；`clock` → `提醒`。标题 >60 码点 → `title_too_long`（不截断）。输入仅剩填充短语（如「提醒我」）→ 标题默认「计时结束」。
7. **返回**：`{ ok: true, dueAt, title, timeKind, timeSource, matchedText }` 或 `{ ok: false, code, message }`；错误消息为中文 canonical 文案（见 `data-model.md` §6）。日期计算全部使用本地时区 `new Date(y, m-1, d, h, min, 0, 0)` 并校验回读年月日，避免非法日期滚动。

**测试要求**：`tests/unit/parser.test.ts` 用表驱动夹具 ≥ 60 例，覆盖 `spec.md` 全部 Edge Cases、SC-002 要求、隐藏年月日/闰年/跨年、今天已过与无日期顺延的区别、晚间跨日、`一点` 副词与时间、越界/长期/不完整、合法时间与含时间词标题并存、标题清洗保留「去/在」、长度边界（120/121、60/61、emoji 码点）、默认来源标注、24h 恰好与 +1ms 边界。测试使用 `new Date(2026, 11, 26, 14, 0, 0)` 等**本地时间**构造，不依赖运行机器时区。

**Rationale**：规则数量多，必须单点实现、线性可追踪；把越界/不完整检查放在候选与无候选两条路径，避免误伤标题中的「下周」；中文数字、日期与时段全部在纯函数内完成，测试确定性高。

**Alternatives considered**：引入 chrono-node（中文时段/晚间/24h 习惯语义不可控）；正则一把梭（日期/标题边界易错）；让 LLM 解析（需网络、不可离线、不确定）。

---

## B4. 状态机、服务层与持久化（D-T4）

**Decision**：`src/shared/reminders.ts` 负责纯迁移；`src/main/reminder-service.ts` 是唯一权威。

- **字段与约束**：见 `data-model.md`（`Reminder.id/title/dueAt/createdAt/timerStartedAt/status/snoozeCount/timeSource`，存储 `schemaVersion: 1` + `reminders[]`）。不保存 `completed`、历史、删除标记或 UI 状态。
- **服务生命周期**：
  - `init()`：`store.load()` → 按 `now` 执行 `applyDue` → 若清理/迁移/恢复需要则保存 → 排序 → 启动 250ms 间隔定时器。`init` 只做恢复，不立即触发通知；窗口就绪后调用 `flushStartupRinging()`，对当前所有 `ringing` 提醒各触发一次 `onDue`（通知 + 聚焦），不重复持久化。
  - `tick()`：`applyDue(reminders, now)`；若有新响铃：先更新内存、广播、逐条触发 `onDue`，再尝试保存；**到期迁移的保存失败不得阻止响铃**（内存保持 ringing，标记 dirty，下次 tick 重试保存；崩溃后重启仍会按已持久化的过去 `dueAt` 判为到期，不丢提醒）。其它操作若保存失败则按操作类型回滚（见下）。
  - 定时核对由 `setInterval(250ms)` 驱动，并在 `init`、`powerMonitor.resume`、`powerMonitor.unlock-screen`、窗口恢复显示时主动 `tick()`；不依赖系统时钟事件。`dispose()` 清除定时器。
- **操作语义（服务层）**：

| 操作 | 前置校验（先 `tick()`） | 内存/存储变化 | 失败处理 |
|------|------------------------|----------------|----------|
| `create(text)` | `parseReminderInput(text, now)` 返回 ok；长度与 24h 已由解析器保证 | 生成 `id = randomUUID()`；`dueAt` 取解析结果；`createdAt = timerStartedAt = now`；`status='scheduled'`；`snoozeCount=0`；`timeSource` 取解析结果；保存成功后再提交内存并广播 | 解析错误原样返回（`ok:false,error`）；保存失败回滚、不广播、返回 `store_error` |
| `cancel(id)` | 存在；`status === 'scheduled'`；`dueAt > now` | 删除并保存 → 广播 | `not_found`；`already_ringing`（若刚好到点，tick 已转 ringing 并触发响铃）；`store_error` 保留原提醒 |
| `complete(id)` | 不存在 → 幂等成功返回当前快照；存在但 `status !== 'ringing'` → `not_ringing` | 仅 `ringing` 时物理删除并保存 → 广播 | `store_error` 时保留 ringing，由 UI 显示失败提示并允许重试 |
| `snooze(id)` | 存在；`status === 'ringing'` | `dueAt = now + snoozeMs`（生产 `SNOOZE_MS = 300000`；仅 `DAYCUE_E2E === '1'` 时允许 `DAYCUE_E2E_SNOOZE_MS` 覆盖用于测试）；`timerStartedAt = now`；`status='scheduled'`；`snoozeCount += 1`；排序后保存 → 广播 | `not_found`、`not_ringing`、`store_error` 时保持 ringing |

- **广播**：每次成功变更后通过 `onChange(snapshot)` 推送给所有窗口（当前单窗口）；快照包含排序后的全部提醒与 `now`。每个操作结果也携带 `snapshot`；渲染进程立即应用，同时监听 `reminders:changed`。
- **存储目录/文件**：`app.getPath('userData')/reminders.json`（Windows `%APPDATA%/DayCue/reminders.json`，macOS `~/Library/Application Support/DayCue/reminders.json`）；测试用 `DAYCUE_E2E=1` + `DAYCUE_USER_DATA=<tmp>` 覆盖 `userData`。
- **原子保存**：写 `reminders.json.tmp`（同目录）→ `fs.renameSync(tmp, file)`；Windows 上若 rename 遇到 `EPERM/EEXIST` 重试一次；失败时清理 tmp 并抛出。目录不存在则 `mkdirSync(recursive)`。
- **加载与损坏恢复**：
  - 文件不存在 → `{schemaVersion:1, reminders:[]}`。
  - JSON 解析失败、根不是对象、`schemaVersion !== 1`、`reminders` 非数组 → 将原文件重命名为 `reminders.corrupt-<epochMs>.json`（失败则记录错误），写空 store，返回空列表；记录不含标题的警告日志。
  - 根有效但个别条目非法 → 同样先备份原文件为 `reminders.corrupt-<epochMs>.json`，丢弃非法条目，立即保存清洗后的 store。
  - 条目校验：`id` 非空字符串（≤64）；`title` 去除首尾空白后 1–60 码点；`dueAt/createdAt/timerStartedAt` 为有限整数且 >0；`status ∈ {scheduled, ringing}`；`snoozeCount` 为 ≥0 的整数；`timeSource ∈ {explicit, default}`；`timerStartedAt ≤ dueAt`。不满足任一条即丢弃该条。
  - 加载后不因 `dueAt > now + 24h` 删除提醒（可能是时钟回拨），只按绝对时间工作；过期的 `scheduled` 在 init 的 `applyDue` 中转为 `ringing`。
- **顺序**：`dueAt` 升序 → `createdAt` 升序 → `id` 字典序（最后一项仅为确定性 tie-break）。`ringing` 队列与计时盘都使用此顺序。

**Rationale**：把「保存成功后再提交/广播」用于用户主动变更，确保 UI 绝不显示未落盘的提醒；到期响铃优先于落盘（提醒必须响，崩溃后仍可按已存 dueAt 恢复）；250ms 轮询最坏延迟 250ms 且实现简单。

**Alternatives considered**：SQLite（过重）；只在内存中保存并在退出时写盘（崩溃丢数据）；到期保存失败时不响铃（违背可靠提醒）；使用长 `setTimeout`（休眠/改时钟不可靠）。

---

## B5. IPC 契约与安全边界（D-T5）

**Decision**：严格 `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`；preload 通过 `contextBridge.exposeInMainWorld('daycue', api)` 暴露**仅白名单方法**。完整类型签名见 `contracts/ipc-contract.md`，要点：

- **reminders**：`getSnapshot()`、`create(text)`、`cancel(id)`、`complete(id)`、`snooze(id)`、`onChanged(listener) => unsubscribe`。
- **voice**：`start()`、`stop()`、`onEvent(listener) => unsubscribe`；事件仅来自主进程 `VoiceBridge`。
- **window**：`minimize()`、`hide()`（关闭按钮）、`togglePin(): Promise<boolean>`；无最大化/全屏/任意 IPC 通道。
- **app**：`getInfo(): Promise<{ platform, version, voiceMode, isPackaged }>`（`voiceMode: 'windows' | 'macos' | 'none'`；`platform` 用于标题栏布局与启动提示）。
- 主进程 handler 校验参数类型：`text` 必须为字符串（否则 `invalid_request`）；`id` 必须非空字符串（≤64）。不向渲染进程暴露 `ipcRenderer`、`require`、`fs`、`shell` 或任意 channel 调用。
- `reminders:changed` 与 `voice:event` 单向 `webContents.send`；`onChanged`/`onEvent` 在 preload 内部用 `ipcRenderer.on` 包装并返回解绑函数，回调只收到数据、不收到 event 对象。
- CSP 与导航：生产页面设置 meta CSP（`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' ws://localhost:* http://localhost:*; object-src 'none'; base-uri 'none'; frame-src 'none'`；开发模式如 HMR 需要可放宽 `connect-src`，但 `script-src` 保持无 `unsafe-eval`/无远程源）；`webContents.setWindowOpenHandler(() => ({action:'deny'}))`；`will-navigate` 阻止离开应用页面；不加载任何远程资源。
- `sandbox: true` 下 preload 只使用 `electron` 的 `contextBridge`/`ipcRenderer`，不访问 Node 模块。

**Rationale**：白名单 preload 是最小攻击面；共享 `ipc.ts` 类型避免主/渲染漂移；所有业务校验在 main 重复执行，渲染进程不可信。

**Alternatives considered**：`nodeIntegration: true`（不安全）；暴露泛型 `invoke(channel, ...args)`（绕过白名单）；渲染进程直接读写文件（破坏权威性）。

---

## B6. 语音桥接与平台辅助程序（D-T6）

**Decision**：统一 `VoiceBridge`（main）与 `useVoiceInput`（renderer）；协议与事件流见 `contracts/voice-protocol.md`。

- **Render 进程不直接访问麦克风/原生 API**；所有语音通过 main 的 `voice:start/stop` 与 `voice:event`。
- **平台模式**（`app:info.voiceMode`）：
  - Windows：`windows`，按需 `spawn('powershell.exe', ['-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File', script], { windowsHide: true })`。脚本用 `System.Speech` `SpeechRecognitionEngine` + `DictationGrammar`，`Register-ObjectEvent` + `Wait-Event` 事件循环输出 UTF-8 JSON 行（stdout 仅 JSON，诊断写 stderr）；`[Console]::OutputEncoding = UTF8`。可选 `-WavePath` 仅用于开发诊断。
  - macOS：`macos`，按需启动随包分发的 Swift 可执行文件 `resources/voice/daycue-dictation-ms`（由 `scripts/build-voice-macos.sh` 在 macOS 用 `swiftc -O` 编译 `resources/voice/macos-dictation.swift`）。使用 `SFSpeechRecognizer` + `AVAudioEngine`；先请求语音识别与麦克风授权，识别语言优先 `zh-CN`，其次系统首选语言；若 `supportsOnDeviceRecognition` 为真则 `requiresOnDeviceRecognition = true`；若不可用或权限被拒 → emit `error`（`unavailable`/`no-permission`/`no-audio`）并退出。**不启用网页语音识别 / 第三方在线语音服务**（评估阶段设想的 Web Speech 降级在 Plan 中取消：Electron 内置 Web Speech 依赖在线服务与密钥，不符合离线和隐私约束）。任何一方辅助程序缺失/异常 → 明确错误提示，文字输入始终可用。
  - 其它平台或辅助程序缺失：`voiceMode: 'none'`，点击麦克风立即返回 `unavailable` 错误文案。
- **主进程时序（关键）**：
  - 每次 `start` 创建 `sessionId`；同一时刻只允许一个会话（重复 start 先停旧会话）。
  - 事件转发：`ready` → 启动监听计时；`hypothesis`/`result` 转发；收到首个 `result` 起进入「静默自动结束」计时：**1.5 秒**内无任何新 `hypothesis` 或 `result` 则终止辅助进程并发送 `end`（正常结束）；期间任何新活动（hypothesis 或 result）重置 1.5 秒计时。
  - **15 秒无最终结果**：从 `start` 起 15 秒内未收到任何 `result`（即使有 `hypothesis` 也不延长）→ 终止辅助进程并发送 `error{code:'no-result'}`；这是唯一终止事件，不再发 `end`。
  - 手动 `stop`：立即终止辅助进程（如有）并发送 `end`（若尚无终止事件）。
  - 辅助程序退出/错误：若退出前无终止事件 → 发送 `error{code:'unavailable'}`（或解析其 stderr 中的结构化错误行；辅助程序自身异常时 stdout 可能已有 `{"type":"error"}`）；每个会话**恰好一个终止事件**（`end` 或 `error`），随后清理所有计时器与子进程引用。
  - 所有子进程在 `before-quit`、窗口销毁、会话结束/超时/失败时终止；空闲时无语音进程。
- **测试夹具（仅 `DAYCUE_E2E === '1'` 时启用）**：
  - `DAYCUE_VOICE_FIXTURE` 非空时，`VoiceBridge` 不启动真实辅助程序，按脚本发送：约 50ms 后 `ready`；约 120ms 后 `hypothesis`（文本=夹具值）；约 250ms 后 `result`（夹具值，`confidence: 1`）；`DAYCUE_VOICE_FIXTURE_AUTO_END_MS`（默认 80ms）后 `end`（或由测试手动 stop）。
  - 若夹具值以 `!` 开头，格式 `!code|message` → 发送 `ready` 后发送 `error{code, message}`（用于测试 `no-audio`、`no-permission` 等错误恢复）。
  - 其它测试环境开关：`DAYCUE_USER_DATA`（隔离数据目录）、`DAYCUE_DISABLE_NATIVE_NOTIFY=1`、`DAYCUE_DISABLE_TRAY=1`、`DAYCUE_E2E_SNOOZE_MS`（仅覆盖推迟时长，用于 2.5 秒加速验证「推迟→再次响铃」）。这些变量只在测试环境读取/生效，不影响正常用户行为。
- **错误码与文案**（canonical，见 `shared/voice.ts` 与 `contracts/voice-protocol.md`）：`no-audio`、`no-permission`、`unavailable`、`no-result`、`network`、`too-long`、`unknown`；辅助程序可返回 `code`，主进程映射为 canonical 中文 `message` 后发给 renderer。
- **macOS 打包权限**：`electron-builder.yml` 的 `mac.extendInfo` 写入 `NSMicrophoneUsageDescription` 与 `NSSpeechRecognitionUsageDescription`；签名发布时提供 `build/entitlements.mac.plist`（至少 `com.apple.security.device.audio-input`）。未签名/临时签名时 TCC 提示、辅助程序能否继承主应用授权需在 macOS 上实测并记录（D-03 边界）。

**Rationale**：将时序与终止逻辑放在 main 可单元测试（假计时器/假子进程），renderer 保持纯状态映射；不引入 Web Speech 消除在线依赖；自动结束与 15 秒超时精确对应已确认的 FR-013；测试夹具使无麦克风的 CI 也能覆盖语音 UI 与错误路径。

**Alternatives considered**：Web Speech API 兜底（在线服务、Electron 内不可靠，取消）；内置 Whisper 模型（包体与性能成本大）；renderer 直接 `getUserMedia` + 本地模型（复杂）；press-and-hold 模式（交互模型不同，未采用）。

---

## B7. 窗口、托盘/菜单栏、通知与平台适配（D-T7）

**Decision**：封装 `src/main/window.ts`（窗口/标题栏适配）、`tray.ts`（托盘/菜单栏）、`notifier.ts`、`platform.ts`（`isMac`、`isWindows`、`isE2E` 等）。

- **BrowserWindow 选项（平台分支）**：
  - 公共：`width:1120, height:740, minWidth:940, minHeight:640, show:false, backgroundColor:'#00000000', webPreferences:{ preload, contextIsolation:true, sandbox:true, nodeIntegration:false, spellcheck:false }`。
  - Windows：`frame:false, transparent:true`；macOS：`titleBarStyle:'hiddenInset', trafficLightPosition:{ x: 18, y: 22 }, transparent:true`（保留原生红绿灯；具体位置/透明圆角在 macOS 视觉验收时微调）。`maximizable:false` 可选不设；不阻止正常缩放。
  - 渲染页面外层 `10px` 透明留白 + `.app-shell` 圆角 28px；macOS 标题栏左侧为红绿灯留出约 78px 内边距并隐藏自绘的最小化/关闭按钮（保留置顶按钮在右侧）；Windows 使用自绘的最小化/关闭/置顶按钮。窗口拖拽区 `-webkit-app-region: drag`，按钮 `no-drag`。
- **窗口生命周期**：
  - `show:false`，`ready-to-show` 后 `show()` 并聚焦输入框（渲染进程 autoFocus）；启动时直接显示主窗口（不安静启动）。
  - `close` 事件：若 `!isQuitting` → `event.preventDefault(); win.hide()`（Windows 隐藏到托盘；macOS 隐藏窗口、应用留在 Dock 与菜单栏）。`before-quit` → `isQuitting = true`，释放 service/voice/tray；`window-all-closed` 不退出（Windows/macOS 托盘常驻）；macOS `activate` → `showMainWindow()`。
  - 单实例：`app.requestSingleInstanceLock()` 失败即 `app.quit()`；`second-instance` → `showMainWindow()`。
  - `showMainWindow()`：若窗口已销毁则重建；`if (win.isMinimized()) win.restore(); win.show(); win.focus();`；macOS 可 `app.focus({ steal: true })` 确保前台。
  - 置顶：`window:toggle-pin` → `win.setAlwaysOnTop(next, process.platform === 'darwin' ? 'floating' : 'normal')`，保存内存状态并返回 `next`；不持久化。
- **托盘/菜单栏**：
  - Windows：加载彩色 `resources/tray.png`（32×32），`tray.setContextMenu(menu)`，`tray.on('click', showMainWindow)`；菜单「打开 DayCue」「退出 DayCue」。
  - macOS：加载 `resources/trayTemplate.png`（16×16 + @2x 32×32 黑 alpha）并 `setTemplateImage(true)`；`tray.on('click', showMainWindow)`、`tray.on('right-click', () => tray.popUpContextMenu(menu))`（避免 setContextMenu 占用左键）；菜单项同上。
  - 提示：`tray.setToolTip('DayCue')`；有提醒时 `DayCue · N 个提醒`；有响铃时 `DayCue · 到时间了`；由快照更新；测试环境 `DAYCUE_DISABLE_TRAY=1` 跳过创建但隐藏/恢复逻辑仍保留。
- **到点置前与通知（`notifier.ts`）**：
  - `notify(reminder)`：若 `DAYCUE_DISABLE_NATIVE_NOTIFY !== '1'` 且 `Notification.isSupported()` → `new Notification({ title:'DayCue · 到时间了', body:`${title} · ${formatClock(dueAt)}` }).show()`；`notification.on('click', showMainWindow)`。无图标参数时使用应用图标；打包后由 `app.setAppUserModelId('com.daycue.app')` 与 NSIS 快捷方式保证 Windows Toast 身份。
  - 置前：`showMainWindow()`；Windows `win.flashFrame(true)`（窗口聚焦后停止闪烁，可在 focus 时 `flashFrame(false)`）；macOS `app.dock?.bounce('critical')`（`app.dock` 可能不存在时可选链）。响应外部通知点击时不额外弹卡片，只恢复窗口。
  - `app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required')` 必须在 `app.whenReady` 前调用，保证 Web Audio 提示音无手势可播放。
- **退出清理**：`before-quit` 顺序：`voiceBridge.dispose()` → `service.dispose()` → tray 销毁 → 允许窗口关闭。异常 `uncaughtException` 记录不含标题的日志，不弹出阻塞对话框。

**Rationale**：macOS 与 Windows 的平台惯例差异集中在这几个模块；macOS `hiddenInset` 保留原生红绿灯与拖拽体验，Windows 自绘标题栏达成品牌构图；macOS 托盘左键/右键行为需要与 Windows 的 `setContextMenu` 区分，否则无法同时满足「点击打开」与「菜单退出」。

**Alternatives considered**：macOS 也用 `frame:false` 全自绘（违背平台惯例且红绿灯位置需自管）；托盘左键弹菜单（与「点击打开」验收冲突）；关闭即退出（违背 FR-030）。

---

## B8. 界面架构、计时盘与听觉/动效（D-T8）

**Decision**：React 单页无路由；状态集中在 `App.tsx`，子组件纯展示 + 回调。完整 UI 行为、文案、`data-testid` 见 `contracts/ui-contract.md`。

- **组件树**：`App` → `TitleBar` + `<main class="app-body">`（`DialPane`/`TimerDial` + `SidePane`〔`Composer`, `UpcomingList`, `footer`〕）+ 条件渲染 `AlarmOverlay`。
- **Hooks**：
  - `useReminders()`：订阅 `onChanged`、初次 `getSnapshot`（如先收到推送则忽略过期 get 响应）、暴露 `snapshot`, `create`, `cancel`, `complete`, `snooze`, `busyActionId`, `actionError`。操作成功立即用返回快照更新，失败按错误码处理（`store_error` 显示 toast；`already_ringing`/`not_ringing`/`not_found` 以最新快照为准；创建错误保持输入并展示错误文案）。
  - `useNow(intervalMs = 250)`：以对齐到 250ms 的 `Date.now()` 状态驱动倒计时/圆弧；文本仅在秒数跨秒时实际变化，但组件重渲染 ≤4Hz（React 19 足够轻；圆弧用 CSS 过渡 260ms linear 平滑）。测试/文档可接受。
  - `useVoiceInput({ mode, getDraft, appendFinal, onTooLong })`：订阅 `voice.onEvent`；维护 `status: 'idle'|'starting'|'listening'`、`interim`、`hasFinal`、`error`；提供 `toggle()`、`stop()`、`clearError()`；按 B6 时序映射。若 `mode === 'none'`，点击立即设置对应错误文案，不调用 start。
  - `useChime(hasRinging)`：当 `hasRinging` 从 false→true 播放并循环，true→false 停止；`ChimePlayer`（`src/renderer/src/lib/chime.ts`）负责 Web Audio 三连铃音与 4 秒循环；`AudioContext` 失败时静默吞掉，不影响 UI。
- **计时盘**：SVG `viewBox="0 0 440 440"`；60 个刻度（每 5 个略长）；轨道圆 `r=166` 线宽 14（`#E6DECD`）；进度圆同半径，`strokeDasharray=C`、`strokeDashoffset=C*(1-f)`、`transform=rotate(-90 220 220)`、`transition: stroke-dashoffset 260ms linear`（`f = clamp((dueAt-now)/(dueAt-timerStartedAt),0,1)`，守卫分母 ≤0）；旋钮位置 `x=220+166*cos(θ), y=220+166*sin(θ)`，`θ=-90° + f*360°`，`transition: transform 260ms linear`；空闲态隐藏进度圆/旋钮并降低刻度对比度，中心显示「现在」+ `HH:mm` + 日期。倒计时读数：`remainingSec = Math.ceil(max(0,dueAt-now)/1000)`；`>=3600` → `H:MM:SS`，否则 `MM:SS`；到期钟点与标题在下。`role="img"` + `aria-label` 摘要。
- **输入区（Composer）**：输入框（单行 `<input type="text">`；无 `maxlength`，超长由预览报错）；麦克风按钮；发送按钮；快捷胶囊；状态/预览行。优先级与文案见 `contracts/ui-contract.md`。中文输入法组合期间（`compositionstart/end` + `nativeEvent.isComposing`）按 Enter 不提交。聆听期间输入框 `readOnly`，显示 `draft + interim`（按 B6 追加规则）；发送可用条件为「当前基于最终草稿 `draft` 的解析有效」且（非聆听中或已有 `hasFinal`）；聆听中提交时先 `voice.stop()` 再调用 `create(draft)`。输入框首次挂载 autoFocus，创建成功后重新聚焦并清空。
- **响铃覆盖层**：`ringing = reminders.filter(r => r.status === 'ringing')` 已按 B4 排序；`active = ringing[0]`。遮罩覆盖 `.app-shell`（圆角继承），背景内容 `inert` + `aria-hidden`；卡片 `role="alertdialog" aria-modal="true"`；挂载/切换 active 时 focus 到「完成了」按钮，保存并恢复之前焦点；Tab 陷阱在两个按钮之间循环；Enter 在默认焦点触发完成，焦点在推迟按钮时触发推迟；Esc 与遮罩点击不处理；重复动作期间 `busyActionId` 防止双击，按钮 disabled。`completed/snooze` 后 active 自动切到 `ringing[1]` 或卸载。
- **视觉实现**：CSS 变量（`--paper:#F3EEE3`, `--paper-deep:#E9E1D1`, `--card:#FBF8F1`, `--ink:#201E1A`, `--ink-soft:#686155`, `--ink-faint:#9A9182`, `--line:rgba(32,30,26,.10)`, `--accent:#EB5737`, `--accent-deep:#C84122`, `--accent-soft:#FBE3DA`, `--moss:#49664F`）；字体 `'Fraunces Variable'`（品牌/读数/钟点）与 `'Noto Sans SC Variable'`（正文/标题/按钮）；无 Noto Serif SC。纸感用内联 SVG `feTurbulence` data URI + 两个径向渐变；`prefers-reduced-motion: reduce` 下关闭摇摆、脉冲、位移动画与 `transition`（读数与颜色仍更新）；`:focus-visible` 2px 橙色 outline + offset；`::selection` 暖橙。最小尺寸 940×640 通过 `clamp()` 字号/间距与 `min-width:0` 保证不重叠。
- **输入法/键盘**：Tab 顺序 = 输入框 → 麦克风 → 发送 → 4 个胶囊 → 列表取消按钮 → 页脚无焦点项；响铃时只有卡片内两个按钮可聚焦。不使用 `outline:none` 无替代。

**Rationale**：无路由、无状态库、无图标库、无 CSS 框架；组件与纯函数边界清晰，E2E 可用语义角色与少量 `data-testid` 稳定定位；圆弧每 250ms 由 CSS 线性过渡，视觉流畅且渲染频率可控。

**Alternatives considered**：Canvas 计时盘（无障碍与测试差）；SVG + 每帧 requestAnimationFrame（超 4Hz 预算）；Noto Serif SC + lucide-react（体积/依赖成本）；使用内联 `style` 以外的动画库（无必要）。

---

## B9. 测试策略、夹具与测量（D-T9）

**Decision**：

- **Vitest（node 环境，无 jsdom）**：`tests/unit/`
  - `parser.test.ts`：≥ 60 条表驱动样例（见 B3 测试要求）；断言 `ok/code/dueAt/title/timeKind/timeSource`。
  - `time.test.ts`：`formatClock/formatDayTag/formatRelative/formatCountdown/formatDateLabel/codePointLength` 边界（59s、60s、3599s、3600s、86399s、零/负值、跨日）。
  - `reminders.test.ts`：纯迁移函数（创建字段、applyDue 仅 scheduled→ringing、取消/完成/推迟、幂等完成、not_ringing/not_found、排序与 tie-break、progressFraction 边界、sanitize 丢弃非法）。
  - `store.test.ts`：临时目录（`fs.mkdtempSync(os.tmpdir()+...)`）测空文件、读写、原子写失败（不可写目录/只读文件或 mock fs 抛错）、损坏 JSON 备份与空启动、部分非法条目备份与清洗、备份文件名时间戳、无标题日志。
  - `reminder-service.test.ts`：注入 `clock` 假时钟与临时 store；测 init 恢复（过期 scheduled → ringing 且 flushStartupRinging 通知一次、已 ringing 也通知、未到期保持）、tick 到点（≤1s 内、不重复通知）、完成删除（文件同步删除、幂等）、取消与到点竞态（tick 后 cancel 返回 already_ringing 并已通知）、推迟 300000ms/重置 timerStartedAt/周期满环/生产常量锁定、多提醒排队顺序、时钟前跳/回拨、resume 调 tick、保存失败对 create/cancel/complete/snooze 的回滚、到期保存失败仍响铃且下次 tick 重试、外部 start 后响铃队列快照排序。
  - `notifier.test.ts`（Analyze AMB-1 修复新增）：注入 Notification 工厂/showMainWindow/flash/dock 钩子；验证每次到点恰好构造一次通知（标题 `DayCue · 到时间了`、正文 `标题 · HH:mm`）、点击只调用 showMainWindow、`DAYCUE_DISABLE_NATIVE_NOTIFY=1` 不构造、不支持通知时不抛错且 focus/flash 钩子仍执行一次。
  - `voice` 相关单元（可放 `tests/unit/voice-bridge.test.ts` 或 `voice-text.test.ts`）：`appendTranscript`（中文直连、英文空格、空值、超 120 码点不修改）、错误映射、VoiceBridge 时序（用 vitest fake timers + 假 spawn/夹具：ready→result→1.5s 自动 end；hypothesis 重置 1.5s；15s 无最终结果→error 且不发 end；手动 stop→end；重复 stop/迟到事件只忽略；子进程异常退出→unavailable 且唯一终止事件）。`VoiceBridge` 的进程启动通过可注入 `spawnFn` 或测试夹具解耦，便于无 PowerShell 的 macOS CI 也跑同一套单测。
- **Playwright Electron E2E**：`tests/e2e/`，`playwright.config.ts` 中 `testDir: './tests/e2e'`、`workers: 1`、`timeout: 60_000`、`reporter: [['list']]`。测试前先 `npm run build`（用 `out/main/index.js` 启动）。`helpers.ts` 用 `fs.mkdtempSync(path.join(os.tmpdir(),'daycue-e2e-'))` 创建用户数据目录，`_electron.launch({ args:['out/main/index.js'], env:{...process.env, DAYCUE_E2E:'1', DAYCUE_USER_DATA: tmp, DAYCUE_DISABLE_NATIVE_NOTIFY:'1', DAYCUE_DISABLE_TRAY:'1', ...extraEnv } })`；捕获 `page.on('console')`/`pageerror` 断言无错误；结束时 `await app.close()`（如 close 未退出，则 `app.evaluate(({app})=>app.quit())`，测试助手封装）。`app.spec.ts` 用例见 `quickstart.md` §4；`screenshots.spec.ts` 生成 `docs/screenshots/` 的稳定截图（等待 `document.fonts.ready`）。 
  - E2E 对时间依赖：到点类用 3–6 秒短提醒真实等待；推迟类用 `DAYCUE_E2E_SNOOZE_MS=2500` 验证两次响铃；重启恢复类彻底关闭应用后等待到期再启动；睡眠/时钟前跳/回拨等纯服务层用假时钟测试覆盖，E2E 不依赖修改系统时间。
  - E2E 存储降级（Analyze COV-1 修复新增）：E2E-18 启动前写入损坏 `reminders.json` → 空启动且生成 `reminders.corrupt-<epochMs>.json`；E2E-19 启动前把 `reminders.json.tmp` 建为目录使原子写失败 → 内联 `store_error`、保留草稿、不显示未保存提醒；移除目录后重试成功。不引入产品 failpoint。
  - E2E 平台差异（Analyze INC-1 修复）：E2E-09 关闭窗口通过 `helpers.closeMainWindow(app, page)`：Windows 点击 `window-close`，macOS 调用 `electronApp.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].close())`（macOS 不渲染自定义关闭按钮）。
  - 语音 E2E 用 `DAYCUE_VOICE_FIXTURE='十分钟后关火'`（正常）与 `DAYCUE_VOICE_FIXTURE='!no-audio|没有检测到可用的麦克风，请检查设备后重试。'`（错误恢复）。
  - 关闭到托盘：点击关闭按钮后，用 `app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].isVisible())` 断言 false，并等待提醒到点后 true 且卡片出现；退出用 `app.evaluate(({app}) => app.quit())` 或 `app.close()`。
  - macOS E2E：`macos` CI runner 上执行同一套测试（如 runner 的 WindowServer 环境不允许 Electron GUI，则标记为条件步骤并保留单元/构建/打包验证，交付说明记录）；macOS 真实权限/听写/通知/红绿灯外观用人工验收清单。
- **视觉评审**：`docs/screenshots/` 包含 idle、active-list（3 条）、default-preview、explicit-preview、error-preview、listening、alarm、queue-alarm、macOS（如环境允许）截图；实现阶段每日截图自检，不达标继续迭代再进入最终验证。
- **测量方法（SC-008）**：
  - 冷启动：测试脚本记录 `electron.launch` 开始到输入框可输入（`page.locator('[data-testid=composer-input]').isEnabled()` + 输入焦点可用）的时间，重复 5 次取中位数；也可在 main 记录 `performance.now()`/启动时间戳辅助，但以外部 scripts 为准并写入 `docs/verification.md`。
  - 空闲 CPU/工作集：应用空闲（无响铃）稳定后采集 60 秒；Windows 用 `Get-Counter '\Process(DayCue*)\% Processor Time'` / 任务管理器或 `app.getAppMetrics()`；以 `app.getAppMetrics()` 汇总主进程+渲染进程 CPU/内存作为可复现的近似，并在说明中写明方法；电力/CPU 百分比换算以系统计数器为准。脚本 `scripts/measure.mjs` 可尝试 Playwright 启动 + `app.getAppMetrics()` + Node `process.cpuUsage()`，结果写入 `docs/verification.md`（实现阶段确定，若系统计数器不可用则记录方法与局限）。
  - 安装包体积：`Get-Item dist/*.exe` / macOS `du -h dist/*.dmg dist/*.zip`；字体资源体积在构建日志/`out/renderer/assets` 统计。
  - 所有实测值（含未达标项）写入 `docs/verification.md`，不得只写「达标」。
- **不做的测试**：不引入 jsdom/React Testing Library（组件行为由 E2E 覆盖）；不为纯样式写快照测试（用视觉评审）；不模拟真实硬件麦克风（用夹具 + Windows 人工探测）。

**Rationale**：高风险逻辑全部下沉到纯函数/可注入服务，无 GUI 也能在 Windows 与 macOS CI 上验证；E2E 只覆盖关键旅程与集成风险，运行时间可控。

**Alternatives considered**：RTL + jsdom（对托盘/焦点/路径无覆盖，增加依赖）；Cypress（对 Electron 支持弱）；仅人工测试（无法证明可靠性与 24h 边界）。

---

## B10. 打包、图标与 CI（D-T10）

**Decision**：

- **electron-builder.yml**（配置集中在根目录；不写 JS 配置文件）：
  ```yaml
  appId: com.daycue.app
  productName: DayCue
  copyright: Copyright © 2026 DayCue
  directories: { output: dist, buildResources: build }
  files: [ "out/**/*", "package.json" ]
  extraResources:
    - { from: resources/voice, to: voice, filter: ["**/*"] }
    - { from: resources/tray.png, to: tray.png }
    - { from: resources/trayTemplate.png, to: trayTemplate.png }
    - { from: resources/trayTemplate@2x.png, to: trayTemplate@2x.png }
  win:
    target: [{ target: nsis, arch: [x64] }]
    icon: resources/icon.ico
    artifactName: DayCue-${version}-Setup.${ext}
  nsis:
    oneClick: false
    perMachine: false
    allowToChangeInstallationDirectory: true
    createDesktopShortcut: true
    createStartMenuShortcut: true
    shortcutName: DayCue
    uninstallDisplayName: DayCue
    installerLanguages: [zh_CN]
    language: "2052"
  mac:
    target: [{ target: dmg, arch: [x64, arm64] }, { target: zip, arch: [x64, arm64] }]
    category: public.app-category.productivity
    icon: resources/icon.icns
    artifactName: DayCue-${version}-${arch}.${ext}
    identity: null            # 默认不签名；发布时通过 CSC_LINK/CSC_KEY_PASSWORD/APPLE_ID 等 env 开启
    hardenedRuntime: false    # 签名发布时切换为 true 并提供 entitlements
    extendInfo:
      NSMicrophoneUsageDescription: DayCue 使用麦克风把你说的提醒转成文字；录音不会被保存。
      NSSpeechRecognitionUsageDescription: DayCue 使用系统语音识别把语音转成提醒文字，优先在本机完成。
  dmg:
    title: DayCue ${version}
  ```
  实际配置在实现阶段按 electron-builder 26 schema 校验（字段如 `mac.target` 对象数组、artifactName 等以其文档为准；不支持的字段移除并在 verification 记录）。签名/公证不阻塞未签名产物构建：macOS CI 设置 `CSC_IDENTITY_AUTO_DISCOVERY=false`；签名发布路径写入 `quickstart.md`/README 而不在无凭据时执行。
- **图标与资源**：
  - `scripts/generate-icons.py`（Python 3.13 + Pillow 13，本机已确认可用）绘制 DayCue 图标：朱橙圆底 + 暖纸色计时弧/旋钮/中心点；输出 `resources/icon.png`（1024×1024）、`resources/icon.ico`（16/24/32/48/64/128/256 多尺寸）、`resources/tray.png`（32×32 彩色，Windows）、`resources/trayTemplate.png` 与 `trayTemplate@2x.png`（16/32 黑 alpha，macOS 菜单栏模板）。`icon.icns` 由 `scripts/make-icns.sh` 在 macOS 上用 `iconutil` 从 iconset 生成（CI 中执行；源 PNG 提交到仓库；macOS 打包前必须存在 `resources/icon.icns`，否则 mac 构建失败并给出说明）。图标 PNG/ICO/ICNS 为生成产物但提交到仓库以便无 Python/macOS 环境也能打包。
  - `electron-builder` 资源路径：开发 `path.join(app.getAppPath(), 'resources')`，打包 `process.resourcesPath`（`extraResources` 已复制到 `resources/voice`、`resources/tray.png` 等；用 `resources.ts` 的 `resourcePath(...parts)` 统一解析）。
- **脚本（package.json）**：
  - `dev`: `electron-vite dev`
  - `build`: `electron-vite build`
  - `start`: `electron out/main/index.js`（用生产构建启动，不经开发服务器）
  - `preview`: `electron-vite preview`
  - `typecheck`: `tsc --noEmit -p tsconfig.node.json && tsc --noEmit -p tsconfig.web.json`
  - `test`: `vitest run`
  - `test:watch`: `vitest`
  - `test:e2e`: `npm run build && playwright test tests/e2e/app.spec.ts`
  - `screenshots`: `npm run build && playwright test tests/e2e/screenshots.spec.ts`
  - `icons`: `python scripts/generate-icons.py`
  - `voice:mac`: `bash scripts/build-voice-macos.sh`
  - `package:win`: `npm run build && electron-builder --win nsis --x64`
  - `package:mac`: `npm run build && bash scripts/build-voice-macos.sh && bash scripts/make-icns.sh && electron-builder --mac dmg zip --x64 --arm64`
  - `package:dir`: `npm run build && electron-builder --dir`（本机快速冒烟）
  - `verify`: `npm run typecheck && npm run test && npm run build && npm run test:e2e`（Windows 本地主要验证入口；macOS CI 按环境执行）
- **CI（`.github/workflows/ci.yml`）**：
  - 触发：`push`、`pull_request`、`workflow_dispatch`。
  - `windows` job（`windows-latest`，Node 24）：`npm ci` → `npm run typecheck` → `npm run test` → `npm run build` → `npx playwright test tests/e2e/app.spec.ts` → `npm run package:win` → 上传 `dist/*.exe` 与 `docs/screenshots/`（或仅 Windows 截图）。
  - `macos` job（`macos-latest`，Node 24）：`npm ci` → `npm run typecheck` → `npm run test` → `bash scripts/build-voice-macos.sh`（若 `swiftc` 不可用则失败暴露）→ `npm run build` → `bash scripts/make-icns.sh` → E2E（条件执行：若 GUI 会话不可用则跳过并记录 warning，不伪装通过）→ `npx electron-builder --mac dmg zip --x64 --arm64`（`CSC_IDENTITY_AUTO_DISCOVERY=false`）→ 上传 `dist/*.dmg`、`dist/*.zip`、截图（若有）。失败时上传日志/截图。
  - 缓存 npm 与 Electron/electron-builder 缓存；不缓存 `node_modules` 产物以外的大目录；需要时给 Electron 下载设置镜像 env 的口子（不硬编码）。
  - 说明：当前环境无法直接运行 macOS job；workflow 文件与脚本需在 PR 首次运行时由有 GitHub 权限的人查看结果；交付说明如实标注「macOS CI 待运行/已运行结果」。
- **macOS 语音辅助程序构建**：`scripts/build-voice-macos.sh`：检查 `swiftc`，`swiftc -O -framework Speech -framework AVFoundation resources/voice/macos-dictation.swift -o resources/voice/daycue-dictation-macos`；不覆盖源码文件；打包前必须存在可执行权限（`chmod +x`）。开发模式若二进制不存在，`voiceMode` 仍为 `macos`（因为平台是 darwin）但启动失败会返回 `unavailable` 文案；因此本地开发前先运行 `npm run voice:mac`。
- **README/验证记录**：`README.md`（中文：产品介绍、截图、运行/测试/打包、平台差异、设计取舍、已知限制）；`docs/verification.md`（由实现阶段生成：测试结果、截图路径、实测体积/启动/CPU/内存、macOS CI/未验证项、签名状态、每个 SC 的证据）。这些是 Markdown、随仓库版本控制。

**Rationale**：`extraResources` 保证 `resources/voice` 与托盘图标在 asar 外可直接 spawn/读取；NSIS 与 DMG/ZIP 配置在同一 YAML 便于审阅；CI 把 Windows 全量与 macOS 可执行验证固化，避免「只在 Windows 上测过」的盲区被遗忘。

**Alternatives considered**：electron-forge（与 Vite/TS 组合的模板不如 electron-vite 直接，且 electron-builder 的 NSIS/mac 配置更熟悉）；提交打包产物到仓库（不必要，CI 上传 artifact）；打包 macOS universal 单包（体积大、构建慢；先分别出 x64/arm64 包）。

---

## B11. 性能、体积与隐私的落地措施（D-T11）

**Decision**：

- **启动**：主进程只做必要同步工作（读 JSON、建窗口、注册 IPC）；不加载重型模块；renderer bundle 通过 Vite tree-shaking 与无图标库/无日期库保持小体积；字体使用 `font-display: swap`（Fontsource CSS 默认）并对 `@fontsource-variable/noto-sans-sc` 只导入 `index.css` 中所需字重/切片（若 Fontsource 的可变包默认加载全部 unicode-range 切片，Vite 会为每个切片生成独立文件并只在需时请求，保持运行期按需加载；构建期体积记录并视需要进一步子集化）。`out/renderer/assets` 体积与 Windows 安装包体积在 `verification.md` 记录。
- **空闲资源**：main 每 250ms 仅做一次数组到期比较（≤100 条，微秒级）；renderer `useNow(250)` 4Hz 重渲染；CSS 过渡在合成线程完成；无 CSS 常驻动画（仅聆听脉冲/响铃摇摆，且尊重 reduced-motion）；无 `setInterval` 轮询网络/磁盘；语音辅助程序空闲不启动；托盘/菜单栏无动画。
- **无网络**：无 `fetch`/XHR/WebSocket（开发 HMR 除外）、无远程字体/图片、无自动更新/崩溃上报；CSP `connect-src` 仅本地 dev；交付前可在 DevTools/Playwright 里断言生产构建无网络请求（`page.on('request')` 仅 file/dev 资源）。Electron 自身的网络能力无法完全移除，但应用代码不发起请求。
- **隐私日志**：main 的日志只记录事件类型/数量（如 "store corrupted; backup created"），不记录提醒标题/输入文本/语音文字；渲染进程无 `console.log` 泄露草稿。
- **预算跟踪**：`docs/verification.md` 表格记录 SC-008 各项实测；若 Windows 安装包或资源占用超目标，记录原因（如 Electron 运行时基线）与已尝试的优化，不隐瞒。

**Rationale**：「小巧高效」既是交互目标也是资源目标；通过无重型依赖、无图标库、字体按需、4Hz 更新、按需语音进程把 Electron 的固定成本之外的可控成本压到最低；对超出目标的情况保持诚实记录，符合 Clarify Q5 口径。

**Alternatives considered**：为了更小包体改用 Tauri（已由评估否决，且需重写语音/托盘方案）；把字体全部删掉用系统字体（跨平台视觉不一致，标题/数字设计感丢失）；把 250ms 轮询降到 1s（延迟余量不足，且 CPU 收益微乎其微）。

---

## B12. 开放风险与实现阶段验证清单（D-T12）

| 风险 | 触发点 | 缓解 / 验证 | 验证阶段 |
|------|--------|-------------|----------|
| Electron 33.4.11 与 electron-vite 5/Vite 7 实际安装/构建兼容 | 首次 `npm ci`/`npm run build` | 版本均为 npm 实际存在的稳定组合；如 electron-vite 5 与 Electron 33 有兼容问题，降级/升级前先记录并复跑测试 | Setup |
| electron-builder 26 配置 schema 字段差异（如 mac.target 数组写法、extraResources filter） | 首次 `electron-builder` | 以本地 YAML schema 报错为准修正配置；不改变产物目标 | Polish/Package |
| `sandbox: true` 下 preload 产物为 ESM 的问题 | 首次启动 | electron-vite 默认输出 CJS preload；若沙箱要求 `.cjs` 或打包后路径变化，按 electron-vite 文档调整 preload 格式并保留 contextIsolation/sandbox | Setup/US1 |
| CSP 与 Vite 开发 HMR 冲突 | `npm run dev` | 生产严格 CSP；开发模式通过 HTML transform 放宽连接源/仅本地；`npm run build` 产物做 CSP 与无网络断言 | Setup/US1 |
| Windows 透明窗口 + 无边框拖拽/点击区域/hover 命中 | 首轮 UI 截图与 E2E | 透明 10px 外圈仅装饰；所有控件 `-webkit-app-region: no-drag`；E2E 验证按钮可点击 | US1 |
| 字体加载闪烁/截图时未就绪 | 截图偏字形 | E2E 截图前 `await document.fonts.ready`；必要时 `font-display:block` 仅用于本地字体 | US1 |
| 系统通知在开发模式/CI 不显示 | 打包前人工验证 | E2E 关闭原生通知；打包后在本机 NSIS 安装版手工验证 Windows Toast；若开发模式不显示，属已知平台行为并在 verification 记录 | Polish |
| 语音 1.5s/15s 时序在真实 Windows 听写/慢语速下不合适 | 真实麦克风试用 | 时序集中在常量，单元测试锁定、E2E 用夹具；若真实试用发现需调整，回 spec Clarify 后改常量与测试 | US2/Polish |
| 原生 PowerShell 听写初始化慢、无设备/无语言包错误 | 真实 Windows 无/有麦克风 | 出错结构化映射为 `no-audio`/`unavailable`/`no-permission`（若可判定）；保留文字输入与直接重试；记录首字延迟 | US2 |
| macOS Swift 辅助程序未在本机编译/运行 | Plan 后实现与 CI | 按 `contracts/voice-protocol.md` 最小实现，macOS CI 编译；TCC/设备端识别真实行为以人工验收清单在 macOS 上确认；交付说明如实标注 | Implement/Verification |
| macOS 窗口红绿灯位置与透明圆角冲突 | macOS 视觉验收 | `trafficLightPosition`/内边距作为常量便于调整；无 macOS 环境时在 verification 标注未验证 | macOS 验收 |
| E2E 在 macOS runner 无 GUI 会话失败 | CI job | 条件跳过并记录，不伪装通过；核心单元/构建/打包仍执行 | CI |
| 安装包 > 120MB 或空闲内存 > 300MB | 打包/测量 | 按 B11 精简（无图标库、无 Noto Serif SC、无额外依赖）；若仍超出，按 Clarify Q5 记录差距与优化项，不修改口径 | Polish |

**实现阶段验证清单（供 tasks/implement 引用）**：
1. `npm ci` 成功；`npm run typecheck` 0 error。
2. `npm run test` 所有单元/服务/VoiceBridge 假时钟测试通过（≥ 60 解析样例）。
3. `npm run build` 成功；`npm run test:e2e` 在 Windows 全绿；生成 `docs/screenshots/*.png`。
4. `npm run package:win` 产出 NSIS 安装包；安装/启动冒烟并记录体积；如可行手动验证 Windows Toast。
5. 运行 `scripts/measure.mjs`（或等效）记录冷启动 5 次中位数、空闲 CPU/工作集 60 秒、安装包/资源体积到 `docs/verification.md`。
6. macOS：`scripts/build-voice-macos.sh`、`scripts/make-icns.sh`、`npm run package:mac` 的 CI job 配置完成；若 GitHub Actions 不可用，交付说明记录「未运行」并给出本地 macOS 运行命令；不伪造 macOS 通过。
7. 对照 `spec.md` 的 SC-001–SC-011 在 `docs/verification.md` 逐项给出证据/差距。

---

> **Part B 结论**：技术选型已收敛为 Electron 33.4.11 + electron-vite 5 + Vite 7 + React 19 + TypeScript 5.9.3 + Vitest 4 + Playwright 1.66.1 + electron-builder 26 的保守组合；核心复杂度集中在共享解析器/状态机、主进程权威服务、统一语音桥接与双平台窗口/托盘适配，全部有可执行的测试策略与验证边界。等待人工确认 Plan 后进入 Tasks。
