# Implementation Plan: DayCue 日刻 — 24 小时内的桌面轻提醒

**Feature Branch**: `001-ephemeral-reminders` | **Date**: 2026-12-26 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `.specify/features/001-ephemeral-reminders/spec.md`（Clarified，5/5 已确认）

**Status**: Plan Phase 1 完成，等待人工确认后进入 `/speckit.tasks`

---

## Summary

DayCue 是一款 **Windows 10/11 x64 与 macOS 12+** 对等的本地桌面提醒工具：用一句话（键盘或语音）记下一件 **24 小时内**的事——句子里有时间就直接采用，没写时间就自动 **默认 10 分钟后**（预览明确标注）；中央厨房计时盘为最近一条提醒倒计时；到点后同时触发应用内响铃卡片、提示音与系统通知；用户确认「完成了」后提醒从内存与磁盘彻底删除，唯一例外是「5 分钟后再提醒」会重置计时盘为完整 5 分钟周期。没有周期提醒、日历、历史、编辑、账号、设置页或网络请求。

技术方案：**Electron 33.4.11 + electron-vite 5 + Vite 7 + React 19 + TypeScript 5.9.3**；共享纯 TypeScript 领域层（解析器、时间格式化、状态迁移）同时被主进程与渲染进程使用；主进程 `ReminderService` 是提醒集合与 250ms 到期核对的唯一权威；本机 `reminders.json` 原子持久化；统一 `VoiceBridge`（Windows：PowerShell + `System.Speech`；macOS：Swift + `SFSpeechRecognizer`，优先设备端）+ 仅测试环境启用的语音/推迟夹具；Web Audio 合成三连铃音；Vitest 4 + Playwright 1.66 Electron 端到端与截图；electron-builder 26 输出 Windows NSIS 与 macOS DMG/ZIP。

**关键已确认决策（Clarify 5/5）**：默认 10 分钟；「半天后/一天后」接受、「一天半后」及以上拒绝，所有周/月/周末表达报错，只写日期/时段无钟点提示补全，合法显式时间并存时标题中的时间词保留；语音最终结果后 1.5 秒静默自动结束、15 秒内无最终结果超时（临时结果不延长），聆听中已有最终结果且预览有效时回车/发送立即结束并创建；响铃默认聚焦「完成了」、焦点移到推迟按钮后 Enter 触发推迟；轻量预算（冷启动 ≤ 2 秒、Windows 安装包目标 ≤ 120MB、空闲 60 秒平均 CPU ≤ 2%、工作集目标 ≤ 300MB、0 网络、空闲 0 语音进程，超出目标须记录差距与原因）。

---

## Technical Context

**Language/Version**: TypeScript 5.9.3（`strict`）、Node.js 24.5（本机；engines ≥ 22.12）、Electron 33.4.11（Chromium 130 / Node 20.18）、PowerShell 5.1（Windows 辅助程序）、Swift（macOS 辅助程序，Xcode CLT 提供 `swiftc`）

**Primary Dependencies**（精确版本，无 `^`/`~`；详见 [research.md](./research.md) Part B §B1）:
- 运行/界面：`electron@33.4.11`、`react@19.3.1`、`react-dom@19.3.1`、`@fontsource-variable/fraunces@6.0.0`、`@fontsource-variable/noto-sans-sc@6.0.0`；自绘 SVG 图标（不引入 `lucide-react`）；不引入 Noto Serif SC（体积理由）。
- 构建/配置：`electron-vite@5.0.0`、`vite@7.3.8`、`@vitejs/plugin-react@5.2.0`、`electron-builder@26.18.0`、`typescript@5.9.3`、`@types/node@24.x`、`@types/react@19.3.x`、`@types/react-dom@19.3.x`。
- 测试：`vitest@4.1.12`、`@playwright/test@1.66.1`。
- 平台辅助程序：Windows 使用系统自带 `System.Speech`（PowerShell 5.1，无第三方包）；macOS 使用系统 `Speech` + `AVFoundation`（Swift，无第三方包）。不使用 Web Speech API / 在线语音服务。
- 明确不引入：UI 组件库、CSS 框架、状态管理库、路由、日期库、音频库、遥测/更新 SDK、原生 Node addon、concurrently/wait-on。

**Storage**: 本机 `app.getPath('userData')/reminders.json`（`schemaVersion: 1`，`{schemaVersion, reminders}`），同目录临时文件 + rename 原子写入；损坏/含非法条目时先备份 `reminders.corrupt-<epochMs>.json` 再降级；没有数据库、缓存副本或历史文件。

**Testing**: Vitest 4（node 环境；解析器表驱动 ≥60 例、时间格式化、状态迁移、存储临时目录、服务层假时钟、VoiceBridge fake timers + 可注入 spawn/夹具）；Playwright 1.66 `_electron` 真实窗口 E2E（`tests/e2e/app.spec.ts`，`workers:1`）与截图（`screenshots.spec.ts` → `docs/screenshots/`）；`tsc --noEmit` 双配置类型检查；Windows 本机全量验证 + 人工真实语音/通知冒烟；macOS CI 编译/单测/构建/打包并如实记录未完成的运行时项。

**Target Platform**: **Windows 10/11（x64）** 与 **macOS 12+（Apple Silicon 与 Intel）**（首发对等）；CI `windows-latest` + `macos-latest`。其它平台不在验收范围（`voiceMode: 'none'`，文字输入可用）。

**Project Type**: desktop-app（单包：Electron main + preload + React renderer + shared 纯领域层 + 平台语音辅助程序 + tests + scripts + CI）

**Performance Goals**: 冷启动到可交互 ≤ 2.0 秒（5 次中位数）；到期迁移与界面呈现 ≤ 250ms 级（规格上限 1 秒）；输入预览同步更新（解析为无 I/O 纯函数）；计时盘/倒计时刷新 4Hz 上限（CSS 过渡 260ms linear 平滑）；空闲 60 秒平均 CPU ≤ 2%（目标）、工作集 ≤ 300MB（目标）；Windows 安装包 ≤ 120MB（目标，超出按 Q5 记录差距与原因）；0 网络请求/遥测；语音辅助进程仅会话期间存活。

**Constraints**:
- 功能：24h 创建上限、默认 10 分钟（仅无任何时间表达时）、越界/长期/不完整时间词报错不套默认、确认即物理删除、无历史/编辑/设置/周期、5 分钟推迟可无限重复且不受创建 24h 限制、未确认不自动丢弃、单实例、关闭仅隐藏到托盘/菜单栏。
- 交互：文本 = 输入 + Enter；语音 = 点击一次麦克风 + 说话 + 1.5 秒静默自动结束 + Enter（聆听中可提前停止/满足条件时直接 Enter）；取消无需确认；响铃只 2 个动作；无日期选择器/弹窗/引导页。
- 平台：`contextIsolation` + `sandbox` + 严格 CSP + IPC 白名单；Windows `frame:false` 自绘标题栏；macOS `titleBarStyle:'hiddenInset'` 保留红绿灯；托盘/菜单栏、通知、语音辅助程序、Dock 行为平台适配；未签名 macOS 产物 + 签名/公证占位；Windows NSIS + AppUserModelId。
- 验证边界（D-03）：Windows 本机全量；macOS 运行时的 TCC 权限/设备端听写/通知中心/红绿灯外观/签名公证未在本机验证，由 macOS CI（可执行部分）与人工验收清单覆盖并如实记录。

**Scale/Scope**: 单用户、单机；4 个用户故事（P1–P4）、42 条 FR、11 条 SC；预期同时 ≤ 100 条提醒（列表滚动，无虚拟化/分页/搜索）；1 个主窗口 + 1 个应用内响铃覆盖层 + 1 个托盘/菜单栏图标；仅两种状态，无历史增长。

**已确认的环境事实**（2026-12-26）：
- Node `v24.5.0`、npm `11.9.0`、Python `3.13.6` + Pillow `13.0.0`、PowerShell 5.1 可用；本机缓存 Electron `33.4.11` win32-x64 完整 zip（约 115MB）与 electron-builder 的 NSIS 3.0.4.1、nsis-resources 3.4.1、winCodeSign 缓存。
- Windows `System.Speech` 安装有 `MS-2052-80-DESK`（zh-CN）识别器，`SetInputToDefaultAudioDevice()` 成功（评估阶段探测）。
- **无 macOS 环境、无 `swiftc`/`iconutil`/`xcodebuild`**（`where` 未找到）；macOS 相关构建与运行时验证必须在 macOS/CI 完成。
- npm registry 版本已核实（见 [research.md](./research.md) Part B §B1）；TypeScript 最新 7.1.2 不采用，固定 5.9.3。

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**Pre-Phase 0（技术研究前）**

| 原则 | 门禁问题 | 计划证据 | 结论 |
|------|----------|----------|------|
| I. 24 小时专注 | 是否出现周期/日历/历史/编辑/账号/设置页等范围外功能？越界时间是否在主进程也被拒绝？ | 无新增页面/实体；`data-model.md` 仅两种状态、无历史/恢复 API；FR-005/006 由解析器 + 主进程 `reminders:create` 二次执行；`research.md` B3/B4 | PASS |
| II. 输入即产品 | 创建入口是否仍只有文字、麦克风、发送与 4 个只填充的胶囊？默认时间是否零额外步骤？ | `contracts/ui-contract.md` §4：单输入 + 麦克风 + 发送 + 4 胶囊；默认 10 分钟由解析器直接给出、预览标注、无弹窗；`research.md` B3/B8 | PASS |
| III. 确认即消失 | 完成是否物理删除且不留副本？推迟是否 +5 分钟并重置周期？数据是否仅本机？ | `data-model.md` §6/§7/§12：`completeReminder` 删除、无 tombstone/历史；`snooze` 重置 `timerStartedAt=now`、`dueAt=now+snoozeMs`；无网络/遥测；`research.md` B4/B11 | PASS |
| IV. 可靠的时间 | 是否基于绝对时间戳、主进程权威、在启动/唤醒/时钟变化核对？三通道提醒是否都在？关闭窗口是否仍后台？ | `research.md` B4/B6/B7：250ms tick + resume/unlock/init 核对；`flushStartupRinging`；通知 + 覆盖层 + Web Audio；托盘/菜单栏常驻；`data-model.md` §6.3 | PASS |
| V. 可验证的简洁 | 是否测试先行、纯领域层可测、E2E 覆盖关键旅程、视觉经截图评审？新增依赖是否有理由？ | `research.md` B1 每项依赖有理据（并砍掉图标库/Noto Serif SC）；B9 单测 ≥60 解析样例 + 假时钟服务 + VoiceBridge 时序 + Playwright E2E + 截图；B12 验证清单 | PASS |

**Post-Phase 1（设计完成后）**

| 原则 | 复核证据 | 结论 |
|------|----------|------|
| I. 24 小时专注 | `spec.md` 范围外清单；`data-model.md` 无历史/完成态；`contracts/ipc-contract.md` 无编辑/历史接口；`contracts/ui-contract.md` 无设置/导航/日期选择器 | PASS |
| II. 输入即产品 | `contracts/ui-contract.md` §4 单一入口；默认 10 分钟预览、快捷胶囊只填前缀；`data-model.md` §4.1 默认 10 分钟仅在无任何时间表达时触发 | PASS |
| III. 确认即消失 | `contracts/ipc-contract.md` §5.4 完成删除且幂等、无历史 API；§5.5 推迟仅 +5 分钟/重置周期；所有数据在本机 `userData` | PASS |
| IV. 可靠的时间 | `data-model.md` §6.3 服务层不变量（保存成功才提交用户变更、到期响铃优先、dirty 重试）；`research.md` B7 聚焦/托盘/通知平台适配；`quickstart.md` §4 覆盖重启/后台场景 | PASS |
| V. 可验证的简洁 | `quickstart.md` §4 19 个 E2E 场景、§5 截图清单、§6 打包冒烟、§7 人工验收、§8 测量；`contracts/voice-protocol.md` §8 与 `contracts/ipc-contract.md` §9 测试清单；Analyze 修复后新增 notifier 单元测试与存储异常 E2E（T030、E2E-18/19） | PASS |

**Complexity Tracking**：无宪法违规项，无需豁免。实现中若需偏离（如新增运行时依赖、增加页面、改变 24h/删除语义），必须先在 `plan.md` 记录并回到规格流程，不得静默加入。

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| （无） | — | — |

**相对 Assess 阶段基线的已记录调整（非宪法违规，均已说明理由）**：
1. 不引入 `lucide-react`（自绘约 10 个 SVG 图标）——减小依赖与体积；见 research B1/B8。
2. 不打包 Noto Serif SC（仅 Fraunces + Noto Sans SC）——减少约 16MB 字体以保住 120MB 安装包目标；中文标题用 Noto Sans SC 700/800 + 字距，如视觉评审不达标再评估加回并记录体积影响；见 research B1/B8。
3. 取消 Web Speech API 降级——避免在线服务/密钥依赖与隐私冲突；不可用时统一 `unavailable` 错误并保留文字输入；见 research B6。
4. 语音新增「聆听中已有最终结果且预览有效时按回车/发送立即结束并创建」——Clarify Q3 确认，属于已写入 `spec.md` 的行为，不是额外范围。

---

## Project Structure

### Documentation (this feature — `.specify/features/001-ephemeral-reminders/`)

```text
.specify/
├── memory/constitution.md           # v1.2.0（已批准）
├── feature.json                     # 指向本功能目录
└── features/001-ephemeral-reminders/
    ├── intake.md                    # Assess（已批准）
    ├── problem.md                   # Assess（已批准）
    ├── concept.md                   # Assess（已批准）
    ├── decision.md                  # Assess 决策与人工批准记录
    ├── research.md                  # Part A（Assess）+ Part B（Plan Phase 0 技术研究）
    ├── spec.md                      # Clarified（5/5）
    ├── plan.md                      # 本文件（/speckit.plan 产出）
    ├── data-model.md                # Phase 1：字段约束、状态机、失败语义
    ├── quickstart.md                # Phase 1：运行/测试/打包/验收指南
    ├── contracts/
    │   ├── ipc-contract.md          # Phase 1：window.daycue API、错误码、环境变量、测试清单
    │   ├── voice-protocol.md        # Phase 1：VoiceBridge 时序、辅助程序 JSON 行协议、夹具、文案
    │   └── ui-contract.md           # Phase 1：单屏结构、文案、交互、视觉令牌、data-testid、无障碍
    ├── checklists/requirements.md   # Specify 质量检查（16/16；Clarify 后未变）
    ├── gate-status.md               # 阶段门控状态（Plan 完成后更新）
    └── tasks.md                     # /speckit.tasks 产出（本阶段不创建）
```

所有制品为 UTF-8 Markdown，可版本控制；机器本地 `feature.json` 由 Spec Kit 管理（`.specify/.gitignore` 忽略）。

### Source Code (repository root — 实现阶段创建)

```text
daycue/
├── package.json                     # 精确版本依赖；scripts：dev/build/start/typecheck/test/test:e2e/screenshots/verify/icons/voice:mac/package:dir/package:win/package:mac
├── package-lock.json                # npm lockfile（提交）
├── electron.vite.config.ts          # main/preload/renderer 三段构建
├── electron-builder.yml             # NSIS + macOS DMG/ZIP + extraResources + Info.plist 权限文案
├── tsconfig.json / tsconfig.node.json / tsconfig.web.json
├── vitest.config.ts                 # environment: node；include tests/unit/**/*.test.ts
├── playwright.config.ts             # testDir tests/e2e；workers 1；timeout 60s
├── .gitignore                       # node_modules/ out/ dist/ docs/screenshots 中的临时文件（截图成品提交）/ *.log / .env*
├── README.md                        # 产品说明、截图、运行/测试/打包、限制
├── .github/workflows/ci.yml         # windows-latest + macos-latest 矩阵
├── resources/
│   ├── icon.png / icon.ico / icon.icns（由脚本生成并提交；icns 在 macOS 生成）
│   ├── tray.png / trayTemplate.png / trayTemplate@2x.png
│   └── voice/
│       ├── windows-dictation.ps1
│       ├── macos-dictation.swift
│       └── daycue-dictation-macos（仅在 macOS 由 build-voice-macos.sh 生成，构建产物不提交）
├── scripts/
│   ├── generate-icons.py
│   ├── build-voice-macos.sh
│   ├── make-icns.sh
│   └── measure.mjs                  # 冷启动/空闲 CPU/内存测量辅助（输出可粘贴到 verification.md 的数据）
├── src/
│   ├── shared/                      # 禁止 electron/node/DOM 导入
│   │   ├── constants.ts
│   │   ├── types.ts
│   │   ├── time.ts
│   │   ├── parser.ts
│   │   ├── reminders.ts
│   │   ├── ipc.ts
│   │   └── voice.ts
│   ├── main/
│   │   ├── index.ts                 # app 生命周期、IPC 注册、单实例、电源事件、before-quit
│   │   ├── platform.ts              # isMac/isWindows/isE2E/环境变量覆盖（仅测试生效）
│   │   ├── resources.ts             # resourcePath(...)
│   │   ├── store.ts                 # ReminderStore：load/save/备份/清洗
│   │   ├── reminder-service.ts      # ReminderService：权威集合、tick、flushStartupRinging、操作、广播
│   │   ├── voice-bridge.ts          # VoiceBridge：辅助程序 spawn、计时器、唯一终止事件、夹具
│   │   ├── window.ts                # BrowserWindow 创建/平台装饰/隐藏/显示/置顶/焦点
│   │   ├── tray.ts                  # Windows 托盘 / macOS 菜单栏
│   │   └── notifier.ts              # Notification 与置前/闪烁/Dock 弹跳
│   ├── preload/
│   │   ├── index.ts                 # contextBridge 暴露 window.daycue
│   │   └── index.d.ts               # 全局 Window 类型
│   └── renderer/
│       ├── index.html               # CSP meta（生产严格；开发按需）、根节点
│       └── src/
│           ├── main.tsx             # 字体导入 + createRoot
│           ├── App.tsx              # 状态编排、useChime、AlarmOverlay 条件渲染、键盘
│           ├── styles.css           # 设计令牌、布局、动效、reduced-motion、响应式
│           ├── env.d.ts
│           ├── hooks/
│           │   ├── useReminders.ts
│           │   ├── useNow.ts
│           │   ├── useVoiceInput.ts
│           │   └── useChime.ts
│           ├── lib/
│           │   ├── chime.ts
│           │   └── voiceText.ts     # appendTranscript 等（shared/voice.ts 的纯函数包装/导出）
│           └── components/
│               ├── TitleBar.tsx
│               ├── TimerDial.tsx
│               ├── Composer.tsx
│               ├── UpcomingList.tsx
│               ├── AlarmOverlay.tsx
│               └── icons.tsx        # 自绘线性 SVG 图标集
├── tests/
│   ├── unit/
│   │   ├── time.test.ts
│   │   ├── parser.test.ts           # ≥ 60 条表驱动样例
│   │   ├── reminders.test.ts
│   │   ├── store.test.ts
│   │   ├── reminder-service.test.ts
│   │   ├── notifier.test.ts         # 通知构造/点击/禁用/不支持场景（注入 Notification 工厂与回调）
│   │   ├── voice-text.test.ts       # normalizeVoiceError / appendTranscript
│   │   └── voice-bridge.test.ts     # fake timers + 可注入 spawn/夹具
│   ├── e2e/
│   │   ├── helpers.ts
│   │   ├── app.spec.ts              # E2E-01…E2E-19（含存储降级 E2E-18/19；关闭步骤平台感知）
│   │   └── screenshots.spec.ts      # 09 张状态截图（macOS 可选）
│   └── fixtures/                    # 可选测试夹具/说明（如 macOS TTS WAV 诊断不由仓库提交）
├── docs/
│   ├── screenshots/                 # 01-idle.png … 08-min-size.png（实现阶段生成并评审）
│   └── verification.md              # 最终验证记录（测试/截图/SC 对照/测量/打包/macOS 未验证项）
└── dist/                            # electron-builder 输出（gitignore；交付时可提供产物）
```

**Structure Decision**：单包 Electron（非 monorepo），按运行时边界 `shared → main → preload → renderer` 划分；`shared` 不依赖 Electron/Node/DOM，由 Vitest 直接测试并同时服务预览与权威保存；`main` 拥有数据/时间/平台能力；`renderer` 只经 `window.daycue` 交互。平台差异集中在 `resources/voice/*`、`src/main/{window,tray,notifier,voice-bridge}.ts` 与 `electron-builder.yml`，核心代码不分叉。测试放 `tests/`，E2E 启动构建产物 `out/main/index.js`。

**Phase 1 契约与数据模型引用**：
- 字段约束与状态机 → [data-model.md](./data-model.md)（`Reminder.*`、`ReminderStore.*`、`ParsedSchedule.*`、`ParseError.*`、`ReminderSnapshot.*`、`VoiceSession` 等）
- 主/渲染接口 → [contracts/ipc-contract.md](./contracts/ipc-contract.md)
- 语音时序与平台辅助程序 → [contracts/voice-protocol.md](./contracts/voice-protocol.md)
- 界面/文案/选择器/无障碍 → [contracts/ui-contract.md](./contracts/ui-contract.md)
- 验证与测量步骤 → [quickstart.md](./quickstart.md)

---

## Implementation Phases & Checkpoints（供 `/speckit.tasks` 展开；本阶段不创建任务）

1. **Setup（Phase 1）**：初始化 npm 工程与精确版本依赖、electron-vite/Vite TS/tsconfig/Vitest/Playwright 配置、`.gitignore`、图标生成脚本（`resources/icon.*`、`tray*`）、`.github/workflows/ci.yml` 骨架；验证 `npm ci`、`npm run typecheck` 可运行（空实现或最小入口即可，不写业务逻辑）。
2. **Foundational（Phase 2，阻塞所有用户故事）**：
   - 先写 `tests/unit/time.test.ts`、`parser.test.ts`（≥60 例，覆盖 `spec.md` 全部 Edge Cases 与 Clarify 决策）→ 实现 `shared/constants.ts`、`types.ts`、`time.ts`、`parser.ts`，测试全绿。
   - 先写 `tests/unit/reminders.test.ts` → 实现 `shared/reminders.ts`（状态迁移、排序、sanitize、progress）。
   - 先写 `tests/unit/store.test.ts`、`reminder-service.test.ts`（假时钟 + 临时目录）→ 实现 `main/platform.ts`、`resources.ts`、`store.ts`、`reminder-service.ts`。
   - 先写 `tests/unit/voice-bridge.test.ts`（fake timers/可注入 spawn）→ 实现 `shared/voice.ts`、`shared/ipc.ts`、`main/voice-bridge.ts`（可先覆盖夹具路径与真实 spawn 包装）。
3. **US1（P1：文字创建 → 计时盘 → 响铃 → 确认删除）**：
   - 主进程基建：`window.ts`、`tray.ts`（可被 env 关闭）、`notifier.ts`、`index.ts`（单实例、IPC handlers、启动顺序、before-quit、powerMonitor）、`preload/index.ts` + `index.d.ts`、renderer `index.html`。
   - `useReminders`、`useNow`、`TitleBar`、`TimerDial`、`Composer`（不含语音逻辑的占位/由后续接入）、`UpcomingList`、`AlarmOverlay`、`App` 基础版、`styles.css` 全量视觉令牌与响应式、基础 `icons.tsx`、`lib/chime.ts` + `useChime`。
   - 编写 `tests/e2e/helpers.ts`、`app.spec.ts` E2E-01…E2E-12（除语音/推迟加速/置顶队列外的 P1 用例，按实际归属分批）与 `screenshots.spec.ts`（idle/active/default-preview/error-preview/alarm/min-size）；首轮截图评审与修正。
   - Checkpoint：文字显式/默认创建、错误拦截、到点三通道、Enter/点击完成删除、取消、重启恢复的 E2E 通过；`npm run test` 全绿。
4. **US2（P2：语音，一次点击自动结束，不自动提交）**：
   - `resources/voice/windows-dictation.ps1`（含 `-WavePath` 诊断实现与合成 WAV 冒烟）、`resources/voice/macos-dictation.swift`、`scripts/build-voice-macos.sh`；`VoiceBridge` 真实进程路径与夹具路径、`useVoiceInput`、`useVoiceInput` 与 `Composer`/`App` 集成、`voiceText.ts` 错误展示、聆听中回车提交；自绘麦克风/波形状态。
   - E2E-13、E2E-14（夹具正常/错误）、`05-listening.png` 截图；VoiceBridge 假时钟单测全绿；Windows 真实语音人工冒烟并记录。
5. **US3（P3：5 分钟后再提醒与多提醒排队）**：
   - `AlarmOverlay` 队列提示、推迟按钮/加速夹具衔接、`snooze` 的完整服务/UI 流程与键盘焦点（Tab + Enter）；`useChime` 在多条响铃时持续、清空时停止。
   - E2E-15、E2E-16、`07-alarm-queue.png`；服务层假时钟测试锁定 300000ms 生产常量与队列顺序。
6. **US4（P4：后台常驻、恢复、双平台与打包）**：
   - 托盘/菜单栏完整实现（Windows 图标+菜单；macOS template 图标+左键/右键）；通知点击；单实例；powerMonitor；启动恢复与 `flushStartupRinging`；关闭隐藏/退出清理；置顶；macOS 窗口 `hiddenInset` 适配与标题栏留白；`electron-builder.yml`、`scripts/make-icns.sh`、CI workflow、Windows NSIS 打包与安装/启动/通知冒烟。
   - E2E-09、E2E-10、E2E-11、E2E-17、E2E-18、E2E-19 完成（E2E-09 关闭步骤平台感知：Windows 点击 `window-close`，macOS 原生 `BrowserWindow.close()`）；macOS 侧能本地/CI 验证的脚本与配置完成；`docs/verification.md` 记录 macOS 未验证项。
   - Checkpoint：US1–US4 全部 E2E 通过；NSIS 安装包产出并冒烟；所有截图重拍定稿。
7. **Polish & Verification**：
   - 无障碍（焦点顺序/aria/对比度/reduced-motion）、最小尺寸与文本溢出、长标题/错误提示折行、API 错误 toast、性能（移除多余依赖/日志）、`README.md`、`docs/verification.md`（SC-001–SC-011 逐项证据、测量数据、macOS CI/未验证项）。
   - 运行 `npm run verify`、`npm run package:win`、测量脚本；在 `docs/verification.md` 记录所有实测值（含未达标差距）；`/speckit.analyze` 门禁（后续阶段）在实现前完成；本阶段不含 analyze/implement。

**并行机会（`[P]` 将在 `tasks.md` 标注）**：Setup 配置/图标脚本/CI 骨架可并行；Foundational 的 `time.ts` 与 `reminders.ts`（在 types/constants 之后）可并行；store 与 voice-bridge 测试/实现（在 types 后）可并行；renderer 静态组件（TitleBar/TimerDial/EmptyState）可在 hooks 完成前并行；E2E 用例文件与截图脚本在 helpers 完成后并行编写；macOS 脚本/CI 与 Windows 主路径可并行。所有 `[P]` 仅跨文件且无未完成依赖时标注。

---

## Dependencies & Ordering Summary

```text
Setup（package/config/assets/CI）
   └─▶ Foundational A：shared/{constants,types} ─▶ time.ts / parser.ts（测试先行）
                                                └─▶ reminders.ts（测试先行）
   └─▶ Foundational B：main/{platform,resources,store,reminder-service}（依赖 shared；测试先行）
   └─▶ Foundational C：shared/{voice,ipc} + main/voice-bridge（测试先行）
              │
              ├─▶ US1：main window/tray/notifier/index + preload + renderer 壳/计时盘/输入/列表/响铃 + E2E-01…12 + 首轮截图
              ├─▶ US2：语音辅助程序 + useVoiceInput/Composer 集成 + E2E-13/14 + 截图 05（依赖 US1 的 Composer/主进程）
              ├─▶ US3：AlarmOverlay 队列/推迟流程 + E2E-15/16 + 截图 07（依赖 US1 的响铃；US2 无关，可并行后期）
              └─▶ US4：托盘/菜单栏/通知/恢复/打包/CI/macOS 适配 + E2E-09…11/17（依赖 US1 主进程；US2/US3 部分独立）
                        └─▶ Polish & Verification（全部故事 + 截图定稿 + README/verification + 测量 + 安装包冒烟）
```

- **关键路径**：Setup → shared 领域层（测试先行）→ store/service → US1 主进程 + UI → E2E/截图 → US2/US3 → US4/打包 → Polish。
- **可独立测试的最小增量**：US1 交付后即具备完整文字提醒闭环；US2 仅叠加语音输入；US3 仅叠加推迟/队列细节；US4 仅叠加后台/恢复/双平台打包；每个故事完成时都停下来对照验收标准。
- **无外部服务/数据迁移依赖**；唯一外部环境依赖是 macOS 构建/验收（D-03 边界，CI 配置与人工清单并行）。

---

## Risks & Mitigations（Plan 级）

| 风险 | 缓解 | 验证 |
|------|------|------|
| 版本/构建工具链组合问题（electron-vite 5 / Vite 7 / Electron 33 / sandbox preload） | 按 `research.md` B1 精确固定；Setup 阶段先跑通最小构建与启动；若 preload 需 `.cjs` 或路径不同，按 electron-vite 文档调整但不放宽安全设置 | Setup + US1 E2E |
| Windows 透明无边框窗口拖拽/命中/置顶 | 按钮 `no-drag`；外圈透明留白不拦截；ephemeral 测试点击 | E2E-17 + 截图 |
| 系统通知在开发模式/未安装环境不显示 | 测试关闭原生通知；打包 NSIS 后人工冒烟 Toast；应用内卡片为可靠主通道 | US4/Polish 人工验收 |
| 真实 Windows 听写初始化慢/无设备/语言包 | 结构化错误映射 + 文字兜底；`ready` 前由主进程计时覆盖；人工真实麦克风测试并记录 | US2 人工 |
| macOS Swift 辅助程序/TCC/设备端不可用无法本机验证 | 严格按 voice-protocol 实现；CI 编译；人工验收清单；交付说明如实标注；不启用在线服务 | macOS CI + 人工 |
| macOS 托盘左键/右键、红绿灯位置、Dock 行为 | 平台适配分离；菜单栏用 template 图标 + 手写右键弹菜单；位置常量化便于 macOS 调整；macOS 人工清单 | macOS 人工 |
| 安装包/内存超目标 | 字体精简（无 Noto Serif SC）、无图标库、无额外依赖、按需语音进程；测量后若不达标记录差距与优化项（不修改口径） | 测量脚本 + verification |
| 解析器边界遗漏或标题误伤 | 表驱动 ≥60 例覆盖全部 Edge Cases；候选/标记分阶段扫描；标题只剥离首尾填充短语 | 单测 + E2E-04 |
| 真实语音时序与 1.5s/15s 体验偏差 | 常量集中；真实试用若需调整先回 Clarify 修订 spec 再改代码/测试 | US2 人工 + 单测 |
| E2E 稳定性（计时/焦点/关闭） | 短提醒 3–6s；E2E 助手用 `app.quit()` 兜底；禁用托盘/通知；固定真实等待；首个窗口等待输入框可见；E2E 用例默认串行 | E2E 多次运行 |
| 未签名 macOS 产物 Gatekeeper 拦截 | README/verification 写明右键打开或 `xattr -dr`；CI 产出未签名包；签名/公证配置与凭据步骤留待发布 | macOS 人工/CI |
| Scope creep（历史/设置/编辑/周期） | 宪法 I + 契约固定 API/界面；analyze 门禁与任务清单逐项对照；任何偏离回 spec | Analyze/评审 |

---

## 下一步（仅人工确认 Plan 后）

1. 人工确认本计划、`data-model.md`、三份 `contracts/`、`quickstart.md` 与 `research.md` Part B。
2. 回复「确认 Plan，进入 Tasks」后执行 `/speckit.tasks`：产出 `tasks.md`（`[P]` 并行标记、依赖图、文件路径、每个约束字段显式引用 `data-model.md` 的 `Entity.field`），然后停下等待人工确认；之后才进入 `/speckit.analyze` 门控（只读分析；如有冲突先修 spec 再请求通过），通过后才进入 `/speckit.implement`。
