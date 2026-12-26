# DayCue 日刻

> **想到一件事，输入一句话，剩下的交给 DayCue。**
> Think it. Type it. Forget it. — **Quick Reminder Launcher · 用完即忘 · Quick Capture · 24 小时**

一句话或一段语音记下——句子里有时间就直接用；没写时间时用输入框下方的连续滑杆设定多久后提醒（1 分钟为单位，最长 24 小时，默认 10 分钟）；顶部状态条为最近一条提醒显示倒计时与进度；到点响铃，点「完成了」后提醒从内存与磁盘彻底删除，只有「5 分钟后再提醒」会重置计时。

支持 **Windows 10/11（x64）** 与 **macOS 12+（Apple Silicon / Intel）**；纯本地、离线、无账号、无遥测、不保存录音。界面只有输入、语音、设定提醒时间的滑杆、顶部倒计时状态条与一份会清空的短列表，没有设置页、日历、历史或重复规则。

| 空闲 | 计时中 |
|------|--------|
| ![空闲状态](docs/screenshots/01-idle.png) | ![计时中](docs/screenshots/02-active.png) |

| 默认 10 分钟预览 | 响铃确认（多提醒排队） |
|------------------|------------------------|
| ![默认预览](docs/screenshots/03-default-preview.png) | ![响铃卡片](docs/screenshots/07-alarm-queue.png) |

更多状态截图见 [`docs/screenshots/`](docs/screenshots/)（错误提示、语音聆听、单条响铃、最小尺寸 940×640）。

---

## 产品原则：用完即忘 · Quick Capture · 24 小时

DayCue 不制造「管理提醒」的负担：不计数、不排序、不分类、不催你回顾，列表只是「已记下」的回执，到点叫你，完成就走。

- **产品哲学：用完即忘**——记下一件 24 小时内的事，然后就可以忘掉它；到点提醒，确认完成即消失。
- **交互入口：Quick Capture**——一句话（打字或语音）就是全部入口，不设表单、分类、优先级或设置页。
- **产品边界：24 小时**——只记从现在起 24 小时内的一次性提醒；周期任务、长期日程、历史统计永久不在范围内。

**新功能五问门控**（每次增加功能前逐条回答，详见 [`docs/product-principles.md`](docs/product-principles.md)）：

1. 是否让创建提醒更简单？
2. 是否让提醒更可靠？
3. 是否减少用户需要记住的事情？
4. 是否保持本地优先和隐私保护？
5. 是否会让 DayCue 变得像一个传统任务管理软件？

不能改善前四项、反而损害第五项的功能谨慎增加或不加；与「用完即忘」或 24 小时边界冲突的想法（历史、统计、周期、分类、协作、云账户）一票否决。

---

## 产品规则（已固化在规格与测试中）

- **24 小时边界**：只接受 `0 < 到期 − 现在 ≤ 24 小时`；越界输入在预览与主进程均被拒绝，绝不保存。
- **有时间直接用**：`20 分钟后关火`、`明早 8 点半交周报`、`下午三点开会`、`12 月 27 日 9 点…` 等中文自然语言时间直接解析，无需任何时间设置步骤。
- **没时间默认 10 分钟**：输入不含任何时间表达时自动按 10 分钟后安排，并在预览明确标注「默认 10 分钟后」；不追问、不弹窗、不多一次点击。
- **越界/不完整时间不套默认**：`下周一 9 点开会`、`后天 9 点`、`明早`、`12 月 27 日交周报` 等会报错并保留原文，不会被静默当成「没写时间」而变成 10 分钟后。
- **确认即物理删除**：响铃卡片只有「完成了」与「5 分钟后再提醒」；完成即从 `reminders.json` 删除，没有历史、归档、统计或回收站。
- **5 分钟后再提醒**：重置为完整 5 分钟周期，可重复；不受创建后 24 小时限制（它是本次提醒的延后处理，不是新日程）。
- **到点三通道**：应用内响铃卡片 + 可听见的合成提示音 + 系统通知；窗口隐藏/最小化时自动恢复并聚焦。
- **关掉窗口也在**：关闭只隐藏到托盘（Windows）/菜单栏（macOS）；真正退出只通过托盘/菜单栏菜单或系统退出；单实例；启动时恢复未到期提醒，并把已到期/退出前响铃中的提醒立即以响铃状态呈现。
- **语音**：点一次麦克风开始，最终结果后 1.5 秒无新活动自动结束（继续说话保持聆听），15 秒无最终结果超时提示；文字追加到草稿、**不自动提交**，按 Enter 或发送才创建；聆听中已有最终结果且预览有效时按 Enter 直接结束聆听并创建。
- **减少交互**：文字 = 输入 + Enter；语音 = 点击一次麦克风 + 说话 + 自动结束 + Enter；取消未到点提醒无需确认；响铃默认聚焦「完成了」，Tab 到「5 分钟后再提醒」时提示与 Enter 行为随之切换。

### 时间解析边界

| 支持 | 规则 / 示例 |
|------|-------------|
| 相对时长 | `20 分钟后`、`十分钟后`、`半小时后`、`一个半小时后`、`两小时半后`、`1 小时 30 分钟后`、`30 秒后`、`一刻钟后`、`24 小时后`、`半天后`、`一天后`、`30 分钟内` |
| 钟点 | `下午 3 点半`、`明早 8 点半`、`今晚 8 点`、`晚上 1 点`（次日 01:00）、`今晚 12 点`（次日 00:00）、`明天凌晨 1 点`、`中午 1 点`、`3 点`（最近的未来 15:00/03:00 等）、`12 点`（13:00 时取次日 00:00）、`15:30`、`3 点 15 分`、`三点一刻`、`二十点` |
| 日期 | `12 月 27 日 9 点`、`27 号 9 点`、`1 月 1 日 9 点`（12 月 31 日输入落在次年，23 小时，接受） |
| 标题清洗 | 仅剥离首尾填充短语（请/麻烦/提醒我/记得/别忘了/我要/我得…），**不剥离**单字「去」「在」或单独「我」「要」；如 `20 分钟后在家拿快递` → 标题「在家拿快递」；`下午三点我要去开会` → 「去开会」 |
| 默认标题 | 仅时间/填充词：时长与默认类「计时结束」，钟点类「提醒」 |
| 长度 | 输入 ≤ 120 Unicode 码点，标题 ≤ 60 码点；超限提示且不截断原文 |
| 明确报错、不套默认 | 长期/周月表达（`下周一 9 点`、`周三 9 点`、`下个月 3 号`、`明年…`、`月底`、`周末`、`3 周后`）；`后天`/`大后天`；`25 小时后`、`一天半后`；不完整时间（`明早`、`今天下午`、`12 月 27 日`、`27 号`）；过去时间（`今晚 8 点` 在 21:00）；非法时刻/日期（`25:00`、`10:75`、`2 月 30 日`） |
| 输入只含「快一点」等副词 | 「快一点完成」中的「一点」不当作 01:00，整句按无时间处理 → 默认 10 分钟后，标题保留 |

> 完整规则与示例见 [`.specify/features/001-ephemeral-reminders/spec.md`](.specify/features/001-ephemeral-reminders/spec.md) 与 [`.specify/features/001-ephemeral-reminders/data-model.md`](.specify/features/001-ephemeral-reminders/data-model.md)。

---

## 运行与测试

**环境**：Node.js ≥ 22.12（本机实测 24.5）、npm；Windows 10/11 x64；macOS 构建需 macOS 12+ 与 Xcode Command Line Tools（`swiftc`、`iconutil`、`sips`）。图标脚本（可选）需 Python 3 + Pillow。

```bash
npm install            # 首次安装（提交 package-lock.json 后 CI 用 npm ci）
npm run dev            # electron-vite 开发模式
npm run typecheck      # tsc --noEmit（node + web 两套配置）
npm run test           # Vitest 单元/服务层/VoiceBridge/通知测试（208 个）
npm run test:e2e       # 构建后用 Playwright 驱动真实 Electron 跑 19 个 E2E
npm run screenshots    # 重新生成 docs/screenshots/ 状态截图
npm run verify         # typecheck + test + build + E2E
npm run package:win    # Windows NSIS 安装包 → dist/DayCue-1.0.0-Setup.exe
npm run package:dir    # 仅产出 dist/win-unpacked（快速冒烟）
npm run voice:mac      # macOS：编译 resources/voice/daycue-dictation-macos
bash scripts/make-icns.sh   # macOS：由 resources/icon.png 生成 resources/icon.icns
npm run package:mac    # macOS：构建 + 编语音助手 + icns + dmg/zip（x64/arm64）
node scripts/measure.mjs    # 冷启动 / 空闲 CPU / 内存 / 体积 / 网络 / 语音进程测量，写入 docs/measurements.md
npm run icons          # 重新生成 resources/icon.{png,ico} 与托盘图标（Pillow）
```

**测试用环境变量**（仅测试/诊断；生产不设置 `DAYCUE_E2E`；详见 [`contracts/ipc-contract.md`](.specify/features/001-ephemeral-reminders/contracts/ipc-contract.md) §8）：

| 变量 | 作用 |
|------|------|
| `DAYCUE_E2E=1` | 开启隔离数据目录、语音夹具、加速推迟等测试能力 |
| `DAYCUE_USER_DATA=<dir>` | 仅 `DAYCUE_E2E=1` 时覆盖用户数据目录 |
| `DAYCUE_DISABLE_NATIVE_NOTIFY=1` / `DAYCUE_DISABLE_TRAY=1` / `DAYCUE_DISABLE_CHIME=1` | 诊断/测试时分别关闭原生通知、托盘、Web Audio 铃声 |
| `DAYCUE_VOICE_FIXTURE=<text>` 或 `!<code>` | 仅测试：模拟语音事件（如 `十分钟后关火`、`!no-audio`） |
| `DAYCUE_VOICE_FIXTURE_AUTO_END_MS=<ms>` | 仅测试：夹具在 `result` 后自动 `end` 的延迟（默认 80） |
| `DAYCUE_E2E_SNOOZE_MS=<ms>` | 仅 `DAYCUE_E2E=1` 且 500–60000 时覆盖推迟时长（E2E 用 2500 验证再次响铃；生产恒为 300000） |

### 自动化测试概览

- **单元/服务层（Vitest，208 个测试，全部通过）**：`tests/unit/`
  - `parser.test.ts`：表驱动 ≥ 100 条解析样例（显式/默认/时长/钟点/跨年/闰年/越界/不完整/`一点` 副词/标题清洗/长度/规范化错误文案）。
  - `time.test.ts`、`reminders.test.ts`：格式化、倒计时/相对时间向上取整、纯状态迁移、排序、`sanitizeReminder` 约束。
  - `store.test.ts`：临时目录读写、原子写、损坏备份/部分清洗、去重、写失败（含临时路径为目录）、重命名重试、无标题日志。
  - `reminder-service.test.ts`：假时钟 — 启动恢复/`flushStartupRinging`、到点仅通知一次、取消与到点竞态、完成幂等/物理删除、推迟 300000ms 与周期重置、多提醒排队、时钟前跳/回拨、保存失败回滚、到期保存失败 dirty 重试、E2E 推迟覆盖门控。
  - `voice-text.test.ts`、`voice-bridge.test.ts`：错误映射、草稿追加/长度、1.5 秒静默自动结束（新活动重置）、15 秒无最终结果超时、唯一终止事件、手动停止、子进程异常/关闭、fixture、平台模式检测。
  - `notifier.test.ts`：通知构造恰好一次、标题/正文、点击只恢复窗口、禁用/不支持/异常不抛出。
- **端到端（Playwright Electron，19/19 通过）**：`tests/e2e/app.spec.ts` 覆盖 E2E-01…E2E-19：
  - 空闲单屏/无导航；显式时间创建；默认 10 分钟；越界/不完整/过去错误不套默认；滑杆设置无时间提醒的时长、1 分钟精度与 24 小时边界、显式时间锁定滑杆；IME 组合回车不提交；到点 Enter 完成删除；点击完成+重启不复活；关闭到后台到点自动恢复；未到期退出重启保留；已到期退出重启立即响铃；取消与空态；语音夹具自动结束不自动创建；语音混合草稿/聆听中 Enter/错误恢复；Tab 到推迟按钮+加速夹具再次响铃；多提醒排队；置顶/最小尺寸；损坏存储备份空启动；写入失败保留草稿并可重试。
  - 截图脚本 `tests/e2e/screenshots.spec.ts` 生成 8 张 Windows 状态截图；macOS 两张条件截图仅在 macOS 上生成（当前未生成）。
- **原生语音脚本**：Windows `resources/voice/windows-dictation.ps1` 已用合成中文 WAV 通过 `-WavePath` 验证协议（`ready → hypothesis → result → end`）；macOS `resources/voice/macos-dictation.swift` 与 `scripts/build-voice-macos.sh` 通过 `bash -n` 语法检查，需 macOS 编译/实测（见下）。

> 真实麦克风识别质量说明：本机 Windows 仅安装旧版桌面听写引擎 `MS-2052-80-DESK`，对合成 WAV 的识别结果准确度较低（协议正确、文本质量有限）。实际使用依赖用户系统听写语言包/麦克风环境；语音不自动提交、结果可编辑的设定正是为了兜底识别误差。详见 [`docs/verification.md`](docs/verification.md)。

---

## 平台支持与验证边界

| 项目 | Windows 10/11 x64 | macOS 12+（arm64/x64） |
|------|-------------------|------------------------|
| 核心闭环 / 单屏界面 / 计时盘 / 确认删除 / 推迟排队 | ✅ 已在本机完整验证（单测 + 19 E2E + 截图 + 打包 + 冒烟） | 代码同源；CI 配置与脚本已就绪；**运行时未在本机验证（无 macOS 环境）** |
| 后台常驻 | 系统托盘（彩色图标 + 菜单打开/退出；左键打开）；打包版已核对托盘资源与关闭隐藏 | 菜单栏模板图标（左键打开/右键弹菜单）、Dock 恢复/弹跳、原生红绿灯（`hiddenInset`）；需 macOS 实测 |
| 语音 | 系统 `System.Speech` 本地听写（PowerShell 辅助程序，按需启动/终止）；协议已用 WAV 验证 | `SFSpeechRecognizer` Swift 辅助程序，仅设备端识别（不支持则 `unavailable` 并保留文字输入）；需 macOS 编译 + TCC 实测 |
| 系统通知 | Windows Toast（AppUserModelId + NSIS 快捷方式）；实际展示需在已安装环境人工确认 | 通知中心 + 权限；未签名产物行为需 macOS 实测 |
| 安装包 | `dist/DayCue-1.0.0-Setup.exe`（约 92.4 MB，≤120 MB 目标）已产出；静默安装/卸载冒烟通过；未签名 | `npm run package:mac` 输出 dmg/zip（x64/arm64，未签名）；由 macOS 环境/CI 生成；`icon.icns` 需 `scripts/make-icns.sh` |

> 验证边界（D-03，已获批准）：当前环境为 Windows，macOS 的窗口外观、TCC 权限、设备端听写、通知中心与签名/公证需在 macOS 上验收；交付说明如实记录，不伪造通过。macOS 人工验收清单见 [`.specify/features/001-ephemeral-reminders/quickstart.md`](.specify/features/001-ephemeral-reminders/quickstart.md) §7.2。

### 小巧高效实测（打包后的 `dist/win-unpacked/DayCue.exe`，2026-12-26）

| 指标 | 实测 | 目标 |
|------|------|------|
| 冷启动（5 次中位数） | **0.78 秒**（各次 1.06 / 0.78 / 0.76 / 0.73 / 0.82 秒） | ≤ 2 秒 |
| 空闲 60 秒平均 CPU | **0.09%**（峰值 0.30%） | ≤ 2% |
| 空闲内存（active private working set 60 秒平均 / 峰值，任务管理器口径） | **145.0 MB / 146.7 MB** | ≤ 300 MB |
| Windows 安装包 | **92.43 MB（96,916,410 bytes）** | ≤ 120 MB |
| 运行期外部网络请求 / 空闲语音辅助进程 | **0 / 0** | 0 / 0 |

> 应用在启动前关闭硬件加速（`app.disableHardwareAcceleration()`）：4Hz 的轻量静态界面在软件渲染下依旧流畅，并避免虚拟化/远程桌面环境 GPU 进程内存异常膨胀（对比：启用硬件加速时本机 GPU 进程 alone 约 250 MB）。完整口径、每项数据、参考口径（`workingSetSize` 直接求和会把共享页重复计入）与复现命令见 [`docs/measurements.md`](docs/measurements.md)。

---

## 架构速览

```text
src/
├── shared/            纯 TypeScript 领域层（无 Electron/Node/DOM 依赖，主/渲染共用）
│   ├── constants.ts / types.ts / ipc.ts / voice.ts
│   ├── time.ts        时间格式化（倒计时、相对时间向上取整、日期）
│   ├── parser.ts      中文自然语言时间解析 + 默认 10 分钟 + 标题清洗 + 规范错误
│   └── reminders.ts   纯状态迁移、排序、selectors、sanitize（无历史/恢复 API）
├── main/              Electron 主进程（权威）
│   ├── index.ts       生命周期、IPC 校验与映射、单实例、电源事件、启动恢复
│   ├── window.ts      BrowserWindow（Windows 无边框 / macOS hiddenInset）、关闭隐藏、置顶
│   ├── reminder-service.ts  权威集合、250ms 核对、保存成功才提交、dirty 重试、广播
│   ├── store.ts       reminders.json 原子读写、损坏备份、清洗、无标题日志
│   ├── voice-bridge.ts 语音会话权威（1.5s 自动结束 / 15s 无最终结果超时 / 唯一终止事件）
│   ├── notifier.ts / tray.ts / platform.ts / resources.ts
├── preload/index.ts   contextBridge 白名单 window.daycue
└── renderer/          React 19 单屏界面（无路由、无 UI 框架、无图标库）
    └── src/{App.tsx, styles.css, components/, hooks/, lib/}

resources/voice/       windows-dictation.ps1 / macos-dictation.swift / daycue-dictation-macos（macOS 构建生成）
resources/             icon.{png,ico,icns} / tray*.png（由 scripts/generate-icons.py 生成）
tests/unit/            208 个 Vitest 测试
tests/e2e/             helpers.ts / app.spec.ts（19 场景）/ screenshots.spec.ts
scripts/               generate-icons.py / build-voice-macos.sh / make-icns.sh / measure.mjs
.github/workflows/ci.yml   Windows + macOS 矩阵（构建、测试、打包、产物上传）
docs/                  product-principles.md / screenshots/ / measurements.md / accessibility-audit.md / security-audit.md / verification.md
```

**关键设计**：

- 主进程 `ReminderService` 是唯一权威：用户主动变更「保存成功后才提交内存/广播」；到期迁移「响铃优先、保存失败 dirty 重试」；启动恢复 + `flushStartupRinging` 通知一次。
- 19 个受约束数据字段与状态机见 [`data-model.md`](.specify/features/001-ephemeral-reminders/data-model.md)；API/错误文案见 [`contracts/ipc-contract.md`](.specify/features/001-ephemeral-reminders/contracts/ipc-contract.md)；语音协议见 [`contracts/voice-protocol.md`](.specify/features/001-ephemeral-reminders/contracts/voice-protocol.md)；界面/文案/`data-testid`/视觉令牌见 [`contracts/ui-contract.md`](.specify/features/001-ephemeral-reminders/contracts/ui-contract.md)。
- 安全：`contextIsolation` + `sandbox` + 无 `nodeIntegration` + preload 白名单 + 生产 CSP（`script-src 'self'`、`connect-src 'self'`）+ 导航/新窗口拒绝；纯本地无网络；不保存录音；`docs/security-audit.md`。
- 字体：Fraunces Variable（数字/品牌）+ Noto Sans SC Variable（中文）；离线打包，无运行时字体请求；为包体目标未打包 Noto Serif SC、未引入图标库（自绘 SVG）。

### 键盘与交互速查

| 操作 | 行为 |
|------|------|
| 输入后 `Enter` / 点击滑杆右侧「创建提醒」 | 预览有效即创建（与滑杆时长绑定）；IME 组合输入期间只确认候选词 |
| 点击麦克风一次 | 开始聆听；最终结果后 1.5 秒静默自动结束；再次点击立即停止 |
| 聆听中（已有最终结果且预览有效）按 `Enter` | 立即结束聆听并创建（只用已确认的最终文字，不用临时文字） |
| 拖动输入框下方的「多久后提醒」滑杆 | 为当前草稿设定多久后提醒（1 分钟到 24 小时）；输入里写了时间时以输入为准并锁定滑杆 |
| 滑杆聚焦时 `←` / `→`（或 `Home` / `End`） | 以 1 分钟步进微调；`Home` 到 1 分钟，`End` 到 24 小时 |
| `Tab` | 按视觉顺序移动；响铃卡片内焦点在「完成了」与「5 分钟后再提醒」间循环 |
| 响铃时 `Enter` | 默认焦点在「完成了」→ 完成并删除；焦点在「5 分钟后再提醒」→ 推迟并重置 5 分钟周期 |
| `Esc` / 点击遮罩 | 不关闭、不删除、不推迟响铃卡片 |
| 窗口关闭按钮（Windows 自绘 / macOS 红绿灯） | 隐藏到托盘/菜单栏，提醒继续；真正退出用托盘菜单「退出 DayCue」或系统退出（⌘Q） |

---

## 规格与过程制品（全部在 `.specify/`）

所有规格、计划、任务、分析与验证记录都在 `.specify/` 下并以 Markdown 版本控制：

- 项目宪法：[`.specify/memory/constitution.md`](.specify/memory/constitution.md)（v2.0.0：用完即忘、Quick Capture（输入即产品）、确认即消失、可靠时间、可验证的简洁、五问门控，以及小巧高效、双平台对等）
- 产品原则：[`docs/product-principles.md`](docs/product-principles.md)（三个支柱、零管理负担清单、五问门控与示例判定）
- 功能制品：[`.specify/features/001-ephemeral-reminders/`](.specify/features/001-ephemeral-reminders/)
  - 评估：`intake.md`、`research.md`（Part A 评估 + Part B 技术研究）、`problem.md`、`concept.md`、`decision.md`
  - 规格：`spec.md`（4 个用户故事、42 条 FR、11 条 SC、5 条 Clarifications）、`checklists/requirements.md`
  - 计划：`plan.md`、`data-model.md`、`contracts/{ipc-contract,voice-protocol,ui-contract}.md`、`quickstart.md`
  - 任务：`tasks.md`（74 个任务，含 `[P]` 与依赖）
  - 质量门：`analyze-report.md`（Analyze Run 1 7 项发现 → 修复 → Run 2 7/7 关闭）、`gate-status.md`

---

## 已知限制

1. **macOS 运行时未在本机验证**：当前环境仅 Windows；macOS 平台适配/脚本/CI 配置已完成并通过静态检查，真实 TCC 权限、设备端听写、通知中心、红绿灯外观、Dock 行为与 DMG/ZIP 产物需在 macOS 上按 `quickstart.md` §7.2 验收并补记 `docs/verification.md`。
2. **真实语音识别质量**：Windows 使用系统自带桌面听写引擎，本机合成语音测试显示识别准确度有限；真实麦克风/语言包效果需人工试用。语音结果可编辑且不自动提交；不可用/失败时有明确中文提示并保留文字输入。
3. **未签名打包**：Windows NSIS 未做 Authenticode 签名（SmartScreen 可能提示）；macOS 产物未签名/未公证（Gatekeeper 需右键打开或移除隔离属性）。正式发布需配置凭据与签名/公证流程。
4. **Electron 版本**：固定在 33.4.11（复用环境缓存、降低首版风险）；后续应规划升级到受支持版本并重跑验证（见 `docs/security-audit.md` §5）。
5. **系统通知实际展示**：自动化 E2E 按设计关闭原生通知，仅断言响铃状态/卡片与通知构造；真实 Windows Toast 展示需在已安装环境人工确认（`quickstart.md` §7.1）。
6. **未进行真实用户可用性测试**：本版无遥测，问题验证计划见 `.specify/features/001-ephemeral-reminders/problem.md` §10。
7. **`npm ci` 干净重装**：本环境首次 `npm install` 耗时较长（约 11 分钟）；已通过 `npm ci --dry-run` 校验 lockfile 与文档命令（见 `docs/verification.md`）。

---

## License

MIT（见 `package.json`）。DayCue 日刻为本地桌面应用，不收集、不上传任何提醒内容或语音。
