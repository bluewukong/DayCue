---
description: "Task list for DayCue 日刻 — 24 小时内的桌面轻提醒"
---

# Tasks: DayCue 日刻 — 24 小时内的桌面轻提醒

**Input**: Design documents from `.specify/features/001-ephemeral-reminders/`（`spec.md`、`plan.md`、`research.md` Part B、`data-model.md`、`contracts/`、`quickstart.md`）

**Prerequisites**: `plan.md`（已确认）、`spec.md`（Clarified 5/5）、`research.md`、`data-model.md`、`contracts/`、`quickstart.md`

**Tests**: **必需**（宪法原则 V 与规格 SC-002/SC-006/SC-010 要求测试先行；测试文件先写并确认失败，再实现到通过）。

**Organization**: Phase 1 Setup → Phase 2 Foundational（阻塞所有用户故事）→ Phase 3 US1（P1，MVP）→ Phase 4 US2（P2）→ Phase 5 US3（P3）→ Phase 6 US4（P4）→ Phase 7 Polish。每个用户故事都可在其阶段独立验证。

**Task Count**: **74** 个任务（Setup 9 · Foundational 17 · US1 21 · US2 8 · US3 3 · US4 8 · Polish 8）。

**Implementation Status（2026-12-26）**：**74 / 74 已勾选 `[X]`**。Windows 构建/测试/打包/冒烟完成，结果与证据见 [`docs/verification.md`](../../../docs/verification.md)；macOS 运行时与人工验收项按 D-03 边界待 macOS 环境执行（未伪造通过），清单见 `docs/verification.md` §7。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 可并行执行（**不同文件**，且其依赖任务均已完成；描述末尾用 `(depends on Txxx...)` 标注依赖）。
- **[Story]**: 所属用户故事（`US1`–`US4`）；Setup / Foundational / Polish 阶段**不带** Story 标签。
- 每个任务都包含**精确目标文件路径**与验收要点；`[P]` 分组见各阶段说明与文末「Parallel Opportunities」。
- **约束字段引用**：`data-model.md` 的每个受约束字段在实现任务中以 `Entity.field` 显式引用——`ParsedSchedule.dueAt`、`ParsedSchedule.title`、`ParsedSchedule.timeKind`、`ParsedSchedule.timeSource`、`ParsedSchedule.matchedText`、`ParseError.code`、`ParseError.message`（T015）；`Reminder.id`、`Reminder.title`、`Reminder.dueAt`、`Reminder.createdAt`、`Reminder.timerStartedAt`、`Reminder.status`、`Reminder.snoozeCount`、`Reminder.timeSource`（T016/T020/T021）；`ReminderStore.schemaVersion`、`ReminderStore.reminders`（T020）；`ReminderSnapshot.reminders`、`ReminderSnapshot.now`（T021）。

## Path Conventions

- 单包 Electron 项目：源码 `src/{shared,main,preload,renderer}/`；测试 `tests/{unit,e2e}/`；脚本 `scripts/`；资源 `resources/`；文档 `docs/`；规格制品 `.specify/features/001-ephemeral-reminders/`；构建产物 `out/`、打包产物 `dist/`（见 `plan.md` §Project Structure）。
- 所有命令在仓库根目录执行；Windows 本机用 PowerShell/Git Bash 均可（bash 脚本仅在 macOS/CI 执行）。
- **测试夹具变量**（仅 `DAYCUE_E2E=1` 生效，见 `contracts/ipc-contract.md` §8）：`DAYCUE_USER_DATA`、`DAYCUE_DISABLE_NATIVE_NOTIFY`、`DAYCUE_DISABLE_TRAY`、`DAYCUE_VOICE_FIXTURE`、`DAYCUE_VOICE_FIXTURE_AUTO_END_MS`、`DAYCUE_E2E_SNOOZE_MS`。

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: 初始化工程、精确版本依赖、构建/测试/打包配置、图标资源与可启动的最小工具链骨架；不实现业务逻辑。

- [X] T001 Initialize the npm project: create `package.json` with metadata (`"name": "daycue"`, `"version": "1.0.0"`, `"private": true`, `"description": "DayCue 日刻 — 24 小时内的桌面轻提醒"`, `"main": "out/main/index.js"`), exact pinned dependencies and scripts (`dev`, `build`, `start`, `typecheck`, `test`, `test:watch`, `test:e2e`, `screenshots`, `verify`, `icons`, `voice:mac`, `package:dir`, `package:win`, `package:mac`) per `plan.md` §Technical Context / `research.md` B1 (Electron 33.4.11, electron-vite 5.0.0, Vite 7.3.8, @vitejs/plugin-react 5.2.0, React/ReactDOM 19.3.1, TypeScript 5.9.3, Vitest 4.1.12, @playwright/test 1.66.1, electron-builder 26.18.0, @fontsource-variable/fraunces 6.0.0, @fontsource-variable/noto-sans-sc 6.0.0, @types/node 24.x, @types/react 19.3.x, @types/react-dom 19.3.x; no lucide-react, no Noto Serif SC, no UI/CSS/state/date/audio/telemetry libraries), then run `npm install` to produce `package-lock.json`.
- [X] T002 [P] Create `electron.vite.config.ts` with main (`src/main/index.ts`), preload (`src/preload/index.ts`), and renderer (`src/renderer/index.html`, root `src/renderer`) sections, outputting to `out/` with externalized dependencies and the React plugin, per `research.md` B2. (depends on T001)
- [X] T003 [P] Create strict TypeScript configs `tsconfig.json`, `tsconfig.node.json`, `tsconfig.web.json` covering `src/{shared,main,preload,renderer}` and `tests/unit` per `research.md` B2. (depends on T001)
- [X] T004 [P] Create `vitest.config.ts` with Node environment, `include: ['tests/unit/**/*.test.ts']`, no jsdom, per `research.md` B9. (depends on T001)
- [X] T005 [P] Create `playwright.config.ts` with `testDir: './tests/e2e'`, `workers: 1`, `timeout: 60_000`, `reporter: [['list']]`, per `quickstart.md` §4. (depends on T001)
- [X] T006 [P] Create `.gitignore` covering `node_modules/`, `out/`, `dist/`, `*.log`, `.env*`, `.DS_Store`, `Thumbs.db`, `resources/voice/daycue-dictation-macos`, while keeping `docs/screenshots/*.png` and generated `resources/icon.*` / `resources/tray*.png` tracked. (depends on T001)
- [X] T007 [P] Create `scripts/generate-icons.py` (Pillow) and run it to generate `resources/icon.png` (1024×1024), `resources/icon.ico` (multi-size), `resources/tray.png` (32×32 colored), `resources/trayTemplate.png` (16×16 black-alpha), and `resources/trayTemplate@2x.png` (32×32 black-alpha) per `plan.md` B10. (depends on T001)
- [X] T008 [P] Create `electron-builder.yml` per `plan.md` B10 / `research.md` B10: `appId: com.daycue.app`, `productName: DayCue`, `files` only `out/**/*` + `package.json`, `extraResources` for `resources/voice`, `tray.png`, `trayTemplate.png`, `trayTemplate@2x.png`; NSIS x64 with Start Menu/Desktop shortcut & `installerLanguages`; macOS `dmg`+`zip` for x64/arm64, `category`, icons, `identity: null`, `hardenedRuntime: false`, `extendInfo` with `NSMicrophoneUsageDescription` and `NSSpeechRecognitionUsageDescription`. (depends on T001)
- [X] T009 Create the minimal bootable toolchain skeleton in `src/main/index.ts`, `src/preload/index.ts`, `src/preload/index.d.ts`, `src/renderer/index.html`, `src/renderer/src/main.tsx`, `src/renderer/src/env.d.ts`, then run `npm run typecheck && npm run build` and fix config/import issues; do not implement business logic yet. (depends on T002, T003, T004, T005)

**Checkpoint Setup**: `npm run typecheck` 与 `npm run build` 通过，`out/main/index.js`、`out/preload/index.js`、`out/renderer/index.html` 产出；图标/托盘资源与打包配置就绪；无业务代码。

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: 共享纯领域层（常量/类型/时间/解析/状态迁移）、存储与服务层权威、语音桥接核心与共享 IPC/语音契约。**这些是所有用户故事的阻塞前置**。

**⚠️ CRITICAL**: No user story work can begin until T026 passes.

**测试先行分组**：Wave A 写测试/独立辅助文件（T011–T013、T017–T019、T022–T023）；Wave B 按各自测试实现纯领域层（T014–T016、T024）；Wave C 实现 store 与 VoiceBridge（T020、T025）；Wave D 实现 ReminderService（T021）；最后 T026 总检查。持久化与语音路径的测试在实现前预期失败。

- [X] T010 Create `src/shared/constants.ts` (HORIZON_MS, DEFAULT_DURATION_MS = 600000, SNOOZE_MS = 300000, MAX_INPUT_CODE_POINTS = 120, MAX_TITLE_CODE_POINTS = 60, VOICE timing, TICK_MS = 250, schema version) and `src/shared/types.ts` (all types from `data-model.md` §2–§4/§7/§9 and `contracts/ipc-contract.md` §4: `Reminder`, `ReminderSnapshot`, `ParsedSchedule`, `ParseResult`, `VoiceEvent`, `VoiceErrorCode`, result/error types, `AppInfo` incl. `chimeEnabled`); no Electron/Node/DOM imports in `src/shared/`. (depends on T001, T003)

### Tests (write first; expected to FAIL until corresponding implementation)

- [X] T011 [P] Write `tests/unit/time.test.ts` covering `formatClock`, `formatDayTag` (今天/明天 + defensive M 月 D 日), `formatRelativeShort` (ceil rule for 1s/59s/60s/3599s/3600s/86399s and <=0), `formatCountdown` thresholds, `formatDateLabel`, `codePointLength`, per `contracts/ui-contract.md` §4.3/§5 and `data-model.md` §5.2. (depends on T010)
- [X] T012 [P] Write `tests/unit/parser.test.ts`: table-driven ≥ 60 cases covering every `spec.md` Edge Case and Clarify decision (explicit durations including 半天后/一天后/一天半后, clock phrases/中文数字/时段/跨年/闰年/past/too_far, no-time default 10 min, unsupported week/month markers, incomplete date/period including `12 月 27 日交周报`/`27 号交周报`, invalid 25:00/10:75/2 月 30 日, `一点` adverb vs time, title cleanup preserving 去/在, title containing 下周 with explicit valid time, 120/121 & 60/61 code points, canonical messages) asserting `data-model.md` §4.1 fields `ParsedSchedule.dueAt`, `ParsedSchedule.title`, `ParsedSchedule.timeKind`, `ParsedSchedule.timeSource`, `ParsedSchedule.matchedText`, `ParseError.code`, `ParseError.message` against §4.3. (depends on T010)
- [X] T013 [P] Write `tests/unit/reminders.test.ts` covering `createReminderFromSchedule`, `applyDue`, `cancelReminder`, `completeReminder`, `snoozeReminder`, `sortReminders` (dueAt → createdAt → id), selectors, `progressFraction`, and `sanitizeReminder` accept/reject cases; assert `data-model.md` §2.1 constraints for `Reminder.id`, `Reminder.title`, `Reminder.dueAt`, `Reminder.createdAt`, `Reminder.timerStartedAt`, `Reminder.status`, `Reminder.snoozeCount`, `Reminder.timeSource` and §2.3/§6 semantics. (depends on T010)
- [X] T017 [P] Write `tests/unit/store.test.ts` using a temp directory (`fs.mkdtempSync(path.join(os.tmpdir(), 'daycue-store-'))`): empty/missing file, load/save roundtrip, atomic temp-then-rename behavior, save failure propagation, corrupt JSON backup + empty start, partial invalid entries backup + cleaned store, duplicate id handling, no-title logging, per `data-model.md` §2.3/§3.1–§3.4. (depends on T010)
- [X] T018 [P] Write `tests/unit/reminder-service.test.ts` with injected fake clock and temp/in-memory store covering init/applyDue, `flushStartupRinging` exactly once, tick triggers exactly one `onDue` per reminder, complete/cancel/snooze/idempotency/races, queue order, clock forward/back, resume/unlock tick, save failure rollback for create/cancel/complete/snooze, due-transition save failure keeping ringing + dirty retry, production `300000` snooze vs E2E override gating, snapshot and broadcast ordering; cite `data-model.md` §6.3/§7 fields `ReminderSnapshot.reminders`, `ReminderSnapshot.now`. (depends on T010)
- [X] T022 [P] Write `tests/unit/voice-text.test.ts` covering `normalizeVoiceError` for all 7 canonical codes + unknown, exact `contracts/voice-protocol.md` §5 messages, `appendTranscript` (empty/Chinese direct/ASCII space/existing unchanged/120–121 code point boundary), per `voice-protocol.md` §6 and `data-model.md` §9. (depends on T010)
- [X] T023 [P] Write `tests/unit/voice-bridge.test.ts` using fake timers and an injectable spawn/fixture implementation: ready→result→1.5s→end; new hypothesis/result resets 1.5s; start→15s with no result→`no-result` (hypothesis present); terminal `error`/`end` exactly once; manual stop; helper error line normalized; child close without terminal → `unavailable`; late/duplicate events ignored; new start terminates old session; per `contracts/voice-protocol.md` §2.3/§8 and VoiceSession invariants in `data-model.md` §9. (depends on T010)

### Implementation (write tests first; make corresponding tests pass)

- [X] T019 [P] Implement `src/main/platform.ts` and `src/main/resources.ts`: platform flags, `DAYCUE_E2E` gating for `DAYCUE_USER_DATA`/snooze override/voice fixture, `DAYCUE_DISABLE_NATIVE_NOTIFY`/`DAYCUE_DISABLE_TRAY`/`DAYCUE_DISABLE_CHIME` readers, dev vs packaged `resourcePath(...)`, per `contracts/ipc-contract.md` §8 and `research.md` B7. (depends on T010)
- [X] T014 [P] Implement `src/shared/time.ts` to satisfy T011, following `contracts/ui-contract.md` §4.3/§5 and `data-model.md` §5.2 (`formatClock`, `formatDayTag`, `formatRelativeShort` ceil semantics, `formatCountdown`, `formatDateLabel`, `codePointLength`). (depends on T010, T011)
- [X] T015 [P] Implement `src/shared/parser.ts` to satisfy T012 using the deterministic pipeline in `research.md` B3 (normalize/length → duration with day units and suffixes 后/之后/以后/内/之内/以内 → clock candidates with prefix long-term/date/period resolution, `一点` adverb rule, 24h validation → marker scan (unsupported/incomplete incl. date-only) → default 10 min → title cleanup); explicitly honor `data-model.md` §4.1 for `ParsedSchedule.dueAt`, `ParsedSchedule.title`, `ParsedSchedule.timeKind`, `ParsedSchedule.timeSource`, `ParsedSchedule.matchedText`, `ParseError.code`, `ParseError.message` and exact messages in §4.3. (depends on T010, T012)
- [X] T016 [P] Implement `src/shared/reminders.ts` pure functions to satisfy T013: `createReminderFromSchedule`, `applyDue`, `cancelReminder`, `completeReminder` (idempotent missing → ok), `snoozeReminder` (reset timerStartedAt, snoozeMs injected, no 24h check), `sortReminders`, selectors, `progressFraction`, `sanitizeReminder`; enforce `data-model.md` §2.1 for `Reminder.id`, `Reminder.title`, `Reminder.dueAt`, `Reminder.createdAt`, `Reminder.timerStartedAt`, `Reminder.status`, `Reminder.snoozeCount`, `Reminder.timeSource`; no history/restore/archive functions. (depends on T010, T013)
- [X] T024 [P] Implement `src/shared/voice.ts` and `src/shared/ipc.ts` to satisfy T022 and define the typed contract: canonical `VOICE_ERROR_MESSAGES`, `normalizeVoiceError`, `appendTranscript`, IPC channel constants, `DayCueApi`, `ReminderSnapshot`, `CreateReminderResult`, `ActionResponse`, `VoiceEvent`, `VoiceStartResult`, `AppInfo` (incl. `chimeEnabled`) per `contracts/ipc-contract.md` §3/§4 and `contracts/voice-protocol.md` §5. (depends on T010, T022)
- [X] T020 [P] Implement `src/main/store.ts` to satisfy T017: `load`/`save`/backup/sanitize per `data-model.md` §2.3/§3; enforce `ReminderStore.schemaVersion`, `ReminderStore.reminders` per §3.2, atomic temp-file-then-rename write per §3.3, backup + downgrade per §2.3/§3.4, no title logging; perform **load-time validation per `data-model.md` §2.3** on all `Reminder.*` fields from §2.1, explicitly NOT re-checking the creation-time 24h bound or `dueAt > now` on load (clock-rollback compatibility); a `reminders.json.tmp` directory or other write failure must throw cleanly without deleting directories or user data (E2E-19 fault injection relies on this). (depends on T010, T016, T017)
- [X] T025 [P] Implement `src/main/voice-bridge.ts` to satisfy T023: mode detection (`windows`/`macos`/`none`, E2E fixture override), on-demand `powershell.exe` spawn for Windows or packaged Swift binary for macOS, fixture session (`ready`/`hypothesis`/`result`/`error`/`end` with `DAYCUE_VOICE_FIXTURE` and AUTO_END_MS), authoritative timers 1.5s/15s, single terminal event via `finishSession`, canonical error mapping, clean dispose on quit/window destruction, per `contracts/voice-protocol.md` §2–§5 and `data-model.md` §9 VoiceSession invariants. (depends on T010, T019, T023, T024)
- [X] T021 Implement `src/main/reminder-service.ts` to satisfy T018: wrap pure functions from `src/shared/reminders.ts`, load store, 250ms tick injection, `flushStartupRinging`, save-before-commit for create/cancel/complete/snooze with rollback + `store_error`, due-transition save failure keeps ringing + dirty retry, snooze override gating (`DAYCUE_E2E === '1'` only for 500–60000), canonical error messages, snapshot sorted with `ReminderSnapshot.reminders` / `ReminderSnapshot.now` per `data-model.md` §6.3/§7 and `contracts/ipc-contract.md` §5; operations update only `Reminder.*` fields allowed by `data-model.md` §2.1. (depends on T010, T016, T018, T019, T020)
- [X] T026 Foundational checkpoint: run `npm run typecheck && npm run test`; ensure all suites from T011–T025 pass (≥ 60 parser cases + store/service/VoiceBridge tests); create `docs/verification.md` skeleton with the unit-test summary and date/command; fix foundational defects only. (depends on T014, T015, T016, T020, T021, T024, T025)

**Checkpoint Foundational**: 领域层/存储/服务/语音桥接/共享契约全部通过单测；尚无 UI，但所有后续故事可基于稳定 API 开始。

---

## Phase 3: User Story 1 - 一句话记下：有时间直接用，没时间默认 10 分钟，到点确认后消失 (Priority: P1) 🎯 MVP

**Goal**: 交付完整文字提醒闭环——单屏界面、文字输入/默认与显式时间、实时预览/错误、快捷胶囊、厨房计时盘、「接下来」列表与取消、到点响铃卡片 + 提示音 + 原生通知、Enter/点击「完成了」物理删除、重启不复活；含 Windows 首版窗口/托盘/通知基础与首轮截图评审。

**Independent Test**: 启动生产构建，输入「6 秒后测试响铃」并回车，等待响铃后按 Enter 完成并确认列表为空、重启不存在；再验证「20 分钟后关火」（显式）与「交周报」（默认 10 分钟）、错误输入不套默认、取消与快捷胶囊（对应 E2E-01…08、E2E-12）。

**Covers**: FR-001–FR-012、FR-018–FR-027（基础部分）、FR-030–FR-040（Windows 首版 + 标题栏平台分支）、FR-041、FR-042（首版结构），SC-001–SC-006、SC-008（首版结构）、SC-009、SC-010（P1 旅程）。

### Tests for User Story 1 (write FIRST, expected to FAIL until implementation)

- [X] T027 [P] [US1] Create `tests/e2e/helpers.ts`: temp userData per test (expose its path for pre-seeding/fault-injection), `_electron.launch({ args: ['out/main/index.js'], env: {...process.env, DAYCUE_E2E:'1', DAYCUE_USER_DATA, DAYCUE_DISABLE_NATIVE_NOTIFY:'1', DAYCUE_DISABLE_TRAY:'1', ...extraEnv} })`, first-window/ready waits, `closeApp` with `app.quit()` fallback, **platform-aware `closeMainWindow(app, page)`** (Windows clicks `window-close`; macOS runs `electronApp.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].close())` because macOS renders no custom close button), console/pageerror/network request collectors, snooze readout helpers, per `contracts/ipc-contract.md` §8 and `quickstart.md` §4. (depends on T005, T009)
- [X] T028 [P] [US1] Write P1 E2E tests E2E-01…E2E-08 and E2E-12 in `tests/e2e/app.spec.ts` per `quickstart.md` §4, using exact selectors/copy from `contracts/ui-contract.md` (§4–§6, §11) and canonical errors from `data-model.md` §4.3; include assertions for empty state, default preview label, no extra dialogs/date pickers, alarm focus/Enter completion, reminders.json deletion, restart non-resurrection, cancel. (depends on T027)
- [X] T029 [P] [US1] Write P1 screenshot tests in `tests/e2e/screenshots.spec.ts` to generate `docs/screenshots/01-idle.png`, `02-active.png` (3-row active list), `03-default-preview.png`, `04-error-preview.png`, `06-alarm.png`, `08-min-size.png` per `quickstart.md` §5 (wait `document.fonts.ready` + settle); leave voice/queue screenshot slots for later stories. (depends on T027)
- [X] T030 [P] [US1] Write `tests/unit/notifier.test.ts` with injected notification factory, `showMainWindow`, flash and dock-bounce hooks: per due `notify` constructs exactly one notification with title `DayCue · 到时间了` and body `${title} · HH:mm`; click handler calls `showMainWindow`; `DAYCUE_DISABLE_NATIVE_NOTIFY === '1'` suppresses construction; unsupported notification environment does not throw while focus/flash hooks still run once; per `research.md` B7, `contracts/ipc-contract.md` §8, SC-004 and FR-024. (depends on T010, T014)

### Implementation for User Story 1

- [X] T031 [P] [US1] Implement `src/main/window.ts`: create `BrowserWindow` (1120×740, min 940×640, show:false→ready-to-show, transparent, backgroundColor '#00000000', sandbox/contextIsolation/nodeIntegration per `contracts/ipc-contract.md` §1, preload path from `out/preload/index.js`); Windows `frame:false`, macOS `titleBarStyle:'hiddenInset'` with traffic-light position; load dev URL or `../renderer/index.html`; show/focus/hide/close-to-hide seam, `toggleAlwaysOnTop`, `setWindowOpenHandler` deny + `will-navigate` block; provide helpers for US4 lifecycle, per `research.md` B7. (depends on T019)
- [X] T032 [P] [US1] Implement `src/main/notifier.ts` to satisfy T030 with injectable dependencies (`Notification` factory, `isSupported`, `showMainWindow`, `flashFrame`, `dockBounce`): `notify(reminder)` constructs/shows one notification when supported and `DAYCUE_DISABLE_NATIVE_NOTIFY !== '1'` (`DayCue · 到时间了` / `${title} · HH:mm`, click → injected `showMainWindow`), `focusWindow` calls Windows `flashFrame` / macOS `dock.bounce('critical')` hooks, safe disposal; per `research.md` B7, `contracts/ui-contract.md` §6 and SC-004. (depends on T014, T019, T030)
- [X] T033 [P] [US1] Implement `src/main/tray.ts`: load `resources/tray.png` / (for macOS) `resources/trayTemplate.png`, create `Tray` unless `DAYCUE_DISABLE_TRAY === '1'`, context menu with 「打开 DayCue」「退出」, Windows setContextMenu + click→show; leave macOS click/right-click handling hookable for T060; tooltip updater (`DayCue`, `DayCue · N 个提醒`, `DayCue · 到时间了`), per `research.md` B7. (depends on T019)
- [X] T034 [P] [US1] Implement `src/preload/index.ts` (complete `contextBridge.exposeInMainWorld('daycue', api)` for all channels in `contracts/ipc-contract.md` §3 with listener unsubscribe wrappers and mapped `platform`; no raw ipcRenderer exposure) and finalize `src/preload/index.d.ts` global `Window.daycue` typing. (depends on T024)
- [X] T035 [P] [US1] Implement `src/main/index.ts` (US1 scope): `app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required')`, single-instance lock, E2E-gated `DAYCUE_USER_DATA` override, instantiate store+ReminderService+VoiceBridge, register all `ipcMain.handle`/`ipcMain.on` channels with argument validation + canonical error mapping (`create` authoritative parse, `cancel`, `complete`, `snooze`, `getSnapshot`, `window:*`, `app:info`, `voice:start/stop`), broadcast `reminders:changed`, create window after service init, wire notifier/tray/window, service `onDue` → notifier/focus/tray tooltip, basic `powerMonitor` hooks, close-to-hide guards; US4-specific lifecycle details may be completed in T060, per `contracts/ipc-contract.md` §5, `research.md` B4/B7. (depends on T021, T025, T031, T032, T033, T034)
- [X] T036 [P] [US1] Create `src/renderer/src/components/icons.tsx` with self-drawn `aria-hidden` inline SVG icons (Mic, ArrowUp, Pin, Minus, X, BellRing, Check, TimerReset, CircleAlert, optional waveform) per `research.md` B1/B8 and `contracts/ui-contract.md` §8; no icon dependency. (depends on T009, T010)
- [X] T037 [P] [US1] Create `src/renderer/src/styles.css` with design tokens, transparent window frame + rounded `.app-shell`, paper texture via data-URI SVG, titlebar, two-column `.app-body`, dial pane, side pane, composer card, upcoming list, empty state, alarm overlay, toast, focus-visible/selection, reduced-motion media query, and 940×640 responsive rules per `contracts/ui-contract.md` §1–§8. (depends on T009)
- [X] T038 [P] [US1] Create `src/renderer/src/hooks/useNow.ts` (250ms aligned ticker, returns epoch ms) and `src/renderer/src/hooks/useReminders.ts` (subscribe-before-get with stale-response guard, apply snapshots, expose `create/cancel/complete/snooze`, `busyActionId`, `actionError`/toast seam, error-code handling per `contracts/ipc-contract.md` §7 and `contracts/ui-contract.md` §9); use only `window.daycue` API. (depends on T024, T034)
- [X] T039 [P] [US1] Create `src/renderer/src/lib/chime.ts` (Web Audio 3-strike synthesized chime + 4s loop, idempotent start/stop, ramp-down stop, silent failure) and `src/renderer/src/hooks/useChime.ts` (`hasRinging` + `chimeEnabled` → start/stop, cleanup) per `contracts/ui-contract.md` §7; no audio assets. (depends on T009)
- [X] T040 [P] [US1] Create `src/renderer/src/components/TitleBar.tsx` per `contracts/ui-contract.md` §2: brand + 日刻, date, pin toggle (`aria-label`/`aria-pressed`, calls `window.daycue.window.togglePin()`), Windows-only minimize/close buttons, macOS traffic-light spacer & hidden custom min/close; data-testids `titlebar`, `pin-button`, `window-minimize`, `window-close`, `titlebar-date`; drag region + `no-drag` controls. (depends on T024, T034, T036)
- [X] T041 [P] [US1] Create `src/renderer/src/components/TimerDial.tsx` per `contracts/ui-contract.md` §3: SVG 60 ticks, track/progress circles with `progressFraction` dashoffset, knob polar position with 260ms linear transitions, idle/active center states, countdown formatting via shared/time, dynamic `aria-label`, `data-testid` (`timer-dial`, `dial-progress`, `dial-knob`, `dial-countdown`, `dial-title`, `dial-due`). (depends on T014, T016, T036)
- [X] T042 [P] [US1] Create `src/renderer/src/components/UpcomingList.tsx` per `contracts/ui-contract.md` §5: header/count, ordered rows with clock/day tag/relative/title, hover+focus-visible cancel button (disabled while `busyActionId === id`), empty state with illustration/copy, scrolling, `data-testid` (`upcoming-list`, `list-count`, `empty-state`, `reminder-row`, `row-day`, `row-relative`, `cancel-button`). (depends on T014, T036)
- [X] T043 [P] [US1] Create `src/renderer/src/components/Composer.tsx` per `contracts/ui-contract.md` §4: controlled single-line input, mic/send button UI driven by a `voice` prop contract (US1 passes idle stub), quick chips (fill prefix only, focus+caret at end, disabled while listening/submitting), status-line priority and exact preview/error copy, IME composition guard, submit conditions, data-testids (`composer`, `composer-input`, `mic-button`, `send-button`, `quick-chip-5|15|30|60`, `composer-status`, `composer-preview`, `composer-error`, `composer-hint`). (depends on T014, T024, T036)
- [X] T044 [P] [US1] Create `src/renderer/src/components/AlarmOverlay.tsx` per `contracts/ui-contract.md` §6: backdrop/card `role="alertdialog" aria-modal="true"`, bell icon, eyebrow/标题/原定时间/queue prop text, 完成了/5 分钟后再提醒 buttons, initial focus on complete, **focus-aware hint** (`按 Enter 完成` when default/complete focused, `按 Enter 推迟` when snooze focused; resets to default on active id change), Tab focus trap, Esc/backdrop no-op, busy disabled, focus restore on unmount, data-testids (`alarm-overlay`, `alarm-card`, `alarm-title`, `alarm-due`, `alarm-queue`, `alarm-complete`, `alarm-snooze`, `alarm-hint`). (depends on T014, T036)
- [X] T045 [US1] Implement `src/renderer/src/App.tsx` (compose `useReminders`, `useNow`, `useChime`, `getInfo`/platform, draft + submit/preview state, quick chips, US1 voice idle stub, alarm overlay + `.app-shell` inert/aria-hidden, toast, titlebar/footer; footer microcopy exact) and finalize `src/renderer/src/main.tsx` (Fraunces + Noto Sans SC imports, createRoot) and `src/renderer/index.html` (CSP meta allowing only self/necessary local dev, root) per `contracts/ui-contract.md` §1–§9. (depends on T034, T035, T037, T038, T039, T040, T041, T042, T043, T044)
- [X] T046 [US1] P1 integration checkpoint: run `npm run typecheck && npm run test && npm run build` (including `tests/unit/notifier.test.ts` from T030), then run P1 E2E cases (E2E-01…E2E-08, E2E-12) in `tests/e2e/app.spec.ts`; debug/fix source, preload, IPC, CSP or selector issues until green; record commands and pass counts in `docs/verification.md`. (depends on T028, T029, T030, T035, T045)
- [X] T047 [US1] Screenshot review round 1: run P1 screenshot spec to generate `docs/screenshots/01-idle.png`, `02-active.png`, `03-default-preview.png`, `04-error-preview.png`, `06-alarm.png`, `08-min-size.png`; inspect layout/typography/contrast/overflow/focus and refine `src/renderer/src/styles.css` and components as needed; re-shoot until acceptable and record review notes in `docs/verification.md`. (depends on T046)

**Checkpoint US1**: P1 E2E 9 个用例全绿；首轮截图评审通过；文字提醒最小可用闭环可独立演示；无语音/队列/打包依赖。

---

## Phase 4: User Story 2 - 说出提醒：只点一次麦克风，自动结束，确认后创建 (Priority: P2)

**Goal**: 在 US1 的单屏与输入卡片上叠加语音——一次点击开始、临时文字预览、最终文字追加、1.5 秒静默自动结束、15 秒无最终结果超时、聆听中满足条件时回车/发送立即结束并创建、错误清晰降级且保留草稿；接入 Windows PowerShell 本地听写与 macOS Swift 辅助程序（源码/构建脚本）；E2E 用夹具验证。

**Independent Test**: 用 `DAYCUE_VOICE_FIXTURE='十分钟后关火'` 启动，点击麦克风一次，不再次点击，等待输入框变为「十分钟后关火」且自动结束；确认列表仍为空；按 Enter 创建。用 `!no-audio` 夹具重复，确认显示 canonical 错误并保留草稿/可继续文字创建（E2E-13、E2E-14）。Windows 本机另做真实语音冒烟并记录。

**Covers**: FR-013–FR-017、FR-037–FR-039（聆听/错误状态相关）、SC-001（语音交互次数）、SC-007、SC-010（语音旅程）。

### Tests for User Story 2 (write FIRST)

- [X] T048 [P] [US2] Write E2E-13 (voice fixture normal: click mic once, aria-pressed/aria-label switch, input eventually「十分钟后关火」, preview ~10 分钟后「关火」, list still empty before Enter, auto end, Enter creates) and E2E-14 (draft「20 分钟后」+ voice「关火」 merges, Enter while listening after final creates; `!no-audio` fixture shows canonical no-audio error, mic retry available, draft preserved and text creation still works) in `tests/e2e/app.spec.ts`; add screenshot 05 `docs/screenshots/05-listening.png` capture in `tests/e2e/screenshots.spec.ts`; per `quickstart.md` §4/§5 and `contracts/voice-protocol.md` §4/§6. (depends on T046, T047)
- [X] T049 [P] [US2] Implement `resources/voice/windows-dictation.ps1` per `contracts/voice-protocol.md` §3.2: UTF-8 JSON-lines stdout only, `$ProgressPreference='SilentlyContinue'`, recognizer preference zh-* → current culture → first (error `unavailable` if none), `DictationGrammar`, `SetInputToDefaultAudioDevice()` error mapping (`no-audio`/`no-permission`), `Register-ObjectEvent` + `Wait-Event` loop emitting `hypothesis`/`result`/`ready`, completion error handling, optional `-WavePath` diagnostic; no product changes to protocol. (depends on T001)
- [X] T050 [P] [US2] Implement `resources/voice/macos-dictation.swift` per `contracts/voice-protocol.md` §3.3: Speech + mic authorization with `no-permission`, audio engine setup with `no-audio`, recognizer `zh-CN` fallback `Locale.current` (`unavailable` if none), `requiresOnDeviceRecognition = true` only when `supportsOnDeviceRecognition` else error `unavailable` (no online fallback), partial/final JSON lines with flush, error mapping, `ready` then run loop. (depends on T001)
- [X] T051 [P] [US2] Create `scripts/build-voice-macos.sh` per `research.md` B10: fail clearly when not macOS or `swiftc` missing, compile `resources/voice/macos-dictation.swift` with `swiftc -O -framework Speech -framework AVFoundation` to `resources/voice/daycue-dictation-macos`, `chmod +x`. (depends on T001)
- [X] T052 [P] [US2] Create `src/renderer/src/lib/voiceText.ts` (renderer wrappers/re-exports for `appendTranscript`, `normalizeVoiceError`, code-point length check from `src/shared/voice.ts`) and `src/renderer/src/hooks/useVoiceInput.ts` implementing the state machine, event subscription, toggle/stop, draft append via callback, too-long stop + error, error/end reset, aria phase exposure, and listening live display helpers per `contracts/voice-protocol.md` §6; use only `window.daycue` voice/app APIs. (depends on T024, T034)
- [X] T054 [P] [US2] Verify Windows helper protocol using a synthesized Chinese TTS WAV via `-WavePath` (System.Speech SpeechSynthesizer with installed zh-CN voice; no product-specific hardcoding) and fix `resources/voice/windows-dictation.ps1` until stdout yields valid `ready` + `result` JSON lines; record exact diagnostic command/result and whether a real microphone is available in `docs/verification.md`. (depends on T049)

### Implementation for User Story 2

- [X] T053 [US2] Integrate voice into `src/renderer/src/App.tsx` and `src/renderer/src/components/Composer.tsx`: replace idle stub with `useVoiceInput`, wire live input display (`appendTranscript(draft, interim)`, readOnly while starting/listening, placeholder「正在听…」), live preview parsing, submit-while-listening condition (hasFinal && parse(draft) valid → `voice.stop()` then create with draft only), clear errors on edit/start, aria-label/aria-pressed/disabled state and listening pulse class, too-long/error paths; extend `src/renderer/src/styles.css` for mic/listening states if not already complete. (depends on T048, T052)
- [X] T055 [US2] US2 checkpoint: run `npm run typecheck`, run E2E-13/E2E-14 and the listening screenshot (05-listening.png), fix issues; perform a real Windows microphone smoke if a device is available and record result (or record reason it was not executed); record all results in `docs/verification.md`. (depends on T048, T053, T054)

**Checkpoint US2**: 语音夹具 E2E 全绿、聆听截图评审通过、PowerShell 辅助程序协议经 WAV 验证、真实语音结果（执行或未执行原因）已记录；文字输入与提醒闭环无回归。

---

## Phase 5: User Story 3 - 没处理完？5 分钟后再提醒；多条到点时逐条处理 (Priority: P3)

**Goal**: 完善响铃覆盖层的队列与推迟体验——「5 分钟后再提醒」结束当前铃声与卡片、重置计时盘为完整 5 分钟周期（服务层已实现并由单测锁定 300000ms）、再次到点按同规则响铃；多条同时到点逐条展示并显示「还有 N 个提醒等待确认」，Tab 聚焦推迟按钮后 Enter 触发推迟，重复点击幂等，铃声在仍有响铃项时持续。

**Independent Test**: 用 `DAYCUE_E2E_SNOOZE_MS=2500` 启动，创建「3 秒后推迟测试」，响铃后 Tab 到「5 分钟后再提醒」按 Enter，确认计时盘重置/约 2.5 秒后再次响铃/Enter 完成；创建近乎同时到点的 A/B 两条，确认 A 卡片出现队列提示、逐条完成（E2E-15、E2E-16）。

**Covers**: FR-025–FR-029、FR-040、SC-004（多提醒）、SC-005、SC-006、SC-010（推迟/队列旅程）。

### Tests for User Story 3 (write FIRST)

- [X] T056 [P] [US3] Write E2E-15 (with `DAYCUE_E2E_SNOOZE_MS=2500`: `3 秒后推迟测试`, wait alarm; assert default focus on `alarm-complete` and `alarm-hint` text `按 Enter 完成`; press `Tab` to `alarm-snooze`, assert `alarm-hint` becomes `按 Enter 推迟`; press Enter; overlay hidden, list row reappears with relative ~2–3 秒后, dial restarts from full ring/countdown, second alarm after ~2.5s with focus reset to `alarm-complete` and hint `按 Enter 完成`, Enter completes and list empties) and E2E-16 (`3 秒后 队列 A` + `4 秒后 队列 B`; A card shows `还有 1 个提醒等待确认`, completing A immediately shows B card, completing B empties list/overlay) in `tests/e2e/app.spec.ts`; add screenshot `docs/screenshots/07-alarm-queue.png` in `tests/e2e/screenshots.spec.ts`; per `quickstart.md` §4/§5 and `contracts/ui-contract.md` §6. (depends on T029, T046, T055)

### Implementation for User Story 3

- [X] T057 [US3] Complete/harden queue and snooze behavior in `src/renderer/src/components/AlarmOverlay.tsx`, `src/renderer/src/App.tsx`, `src/renderer/src/styles.css`, and `src/renderer/src/hooks/useChime.ts`: queue count text `还有 N 个提醒等待确认`, active switching on complete/snooze, busy/idempotence against double clicks, Tab focus cycling + focused-Enter snooze while default-Enter completes, **focus-aware `alarm-hint` synchronization** (`按 Enter 完成` / `按 Enter 推迟`, reset on active change), Esc/backdrop inert, chime continues while any ringing remains and stops only at zero, store_error toast keeps alarm actionable, focus restore when no ringing; rely on service snooze production constant and cycle reset from T021 (no UI reimplementation). Sequential after US2 because it edits `App.tsx`/`styles.css` shared with T052/T053. (depends on T039, T044, T045, T052, T055, T056)

- [X] T058 [US3] US3 checkpoint: run E2E-15/E2E-16 and queue screenshot (07-alarm-queue.png) review; verify unit tests still lock `SNOOZE_MS = 300000` and timerStartedAt reset; fix any issues and record results in `docs/verification.md`. (depends on T057)

**Checkpoint US3**: 推迟 + 再次响铃、队列逐条处理、焦点键盘行为与铃声生命周期经 E2E/截图验证；无重复通知、无重复状态变化。

---

## Phase 6: User Story 4 - 关掉窗口也在；休眠、重启、双平台都不丢 (Priority: P4)

**Goal**: 完成后台常驻与恢复的平台生命周期（关闭即隐藏到托盘/菜单栏、单实例、powerMonitor 唤醒/解锁核对、启动恢复 + `flushStartupRinging`、通知/托盘/Dock 恢复、置顶）、存储读取/写入异常降级的端到端验证、Windows 打包（NSIS）与打包后冒烟、macOS 打包/辅助程序/CI 配置与未验证项登记。

**Independent Test**: 关闭窗口（隐藏）后在到点恢复显示响铃卡片；退出应用后未到期重启保留、已到期/响铃中重启立即响铃；置顶切换与 940×640 布局通过；损坏 `reminders.json` 启动时备份并空启动、写入失败时保留草稿且不显示未保存提醒并可重试；`npm run package:win` 产出安装包并完成冒烟；macOS 脚本/CI 配置经静态核验并记录未验证项（E2E-09、E2E-10、E2E-11、E2E-17、E2E-18、E2E-19）。

**Covers**: FR-030–FR-036、FR-041、FR-042（测量在 Polish）、SC-004（后台/重启/睡眠）、SC-008（打包/测量基础）、SC-010、SC-011（双平台核心测试配置）。

### Tests for User Story 4 (write FIRST)

- [X] T059 [P] [US4] Write E2E-09 (create `5 秒后后台测试`, **use helper `closeMainWindow(app, page)`** — Windows clicks `window-close`, macOS triggers native `BrowserWindow.close()` via evaluate — assert BrowserWindow hidden, wait for due, window visible again + alarm card title, Enter completes to empty), E2E-10 (create `5 分钟后保留测试`, quit app via closeApp, relaunch same userData, row present and ticking, cancel), E2E-11 (create `3 秒后过期测试`, quit immediately, wait 3.5s, relaunch, alarm overlay appears immediately with title, Enter empties list/file), E2E-17 (pin toggle aria-pressed true/false + resize to 940×640, all key controls within viewport, no overlap, no horizontal scroll), **E2E-18** (pre-seed corrupt `reminders.json` `{ not-json` → app starts empty, backup `reminders.corrupt-<epochMs>.json` contains original, later create works), and **E2E-19** (pre-create directory `reminders.json.tmp` → create attempt shows `store_error` inline, keeps draft, list remains empty and no reminder shown; remove directory and press Enter again → reminder created) in `tests/e2e/app.spec.ts` per `quickstart.md` §4. (depends on T046, T058)

### Implementation for User Story 4

- [X] T060 [P] [US4] Complete background/recovery/platform lifecycle in `src/main/window.ts`, `src/main/tray.ts`, `src/main/notifier.ts`, `src/main/index.ts`: ensure single-instance lock + `second-instance` showMainWindow; macOS `activate`/Dock restore, template tray click→show + right-click popUpContextMenu(menu), Windows tray click + context menu; `before-quit` cleanup order (voice dispose → service dispose → tray destroy, allow close); close-to-hide both platforms; `powerMonitor.resume`/`unlock-screen` → tick; startup flow: service init → window show → `flushStartupRinging()` once; `app.setAppUserModelId('com.daycue.app')`; autoplay switch before ready; notification click focus; hidden/minimized due → show/focus (+flash/dock bounce); env disables; pin state; per `research.md` B4/B7 and `contracts/ipc-contract.md` §5. Sequential after US3. (depends on T031, T032, T033, T035, T058)
- [X] T061 [P] [US4] Create `scripts/make-icns.sh` per `plan.md` B10: build an `.iconset` from `resources/icon.png` at required sizes with `sips` or Python/Pillow copies, run `iconutil -c icns` to `resources/icon.icns`; fail clearly when not macOS or `iconutil` missing; do not run on Windows (CI/macOS only). (depends on T007)
- [X] T062 [US4] Create `.github/workflows/ci.yml` per `research.md` B10 / `quickstart.md` §6: Windows job (`windows-latest`, Node 24: `npm ci`, `npm run typecheck`, `npm run test`, `npm run build`, E2E, screenshots/upload, `npm run package:win`, upload `dist/*.exe` + screenshots) and macOS job (`macos-latest`, Node 24: `npm ci`, typecheck, test, `bash scripts/build-voice-macos.sh` via `npm run voice:mac`, build, `bash scripts/make-icns.sh`, E2E conditional with explicit skip log if no GUI, `CSC_IDENTITY_AUTO_DISCOVERY=false` electron-builder dmg+zip x64+arm64, upload artifacts/logs); caches npm/electron; never fake skipped macOS GUI results. (depends on T001, T008, T051, T061)
- [X] T063 [US4] US4 E2E checkpoint: run E2E-09/E2E-10/E2E-11/E2E-17/E2E-18/E2E-19; fix background/recovery/storage-degradation/pin/layout issues in source or tests until green (ensure `store_error` inline copy/draft retention and corrupt-file backup behave per `data-model.md` §3.4); re-verify `docs/screenshots/08-min-size.png` if layout changed; record results in `docs/verification.md`. (depends on T059, T060)
- [X] T064 [US4] Validate/finalize `electron-builder.yml` against electron-builder 26 schema (fix field shapes such as mac target/extraResources/filter as needed without changing product targets), ensure `resources/icon.ico`/`icon.png`/tray icons/voice folder are present, then run `npm run package:dir` and `npm run package:win`; fix packaging/icon/config failures; confirm `dist/DayCue-1.0.0-Setup.exe` and `dist/win-unpacked/DayCue.exe` exist with bundled `resources/voice/windows-dictation.ps1` and tray icons. (depends on T008, T060)
- [X] T065 [US4] Packaged Windows smoke test: launch `dist/win-unpacked/DayCue.exe` (or installed app), verify startup, single-instance focusing, creating default/explicit reminder, close-to-tray + tray menu 「打开 DayCue」「退出 DayCue」, reminder ringing/persisting across relaunch, Settings/Windows Toast if OS allows, no missing resources; re-run packaging after fixes; record artifact sizes, commands and manual results in `docs/verification.md`. (depends on T063, T064)
- [X] T066 [US4] macOS pipeline static validation and pending-verification register: check `scripts/build-voice-macos.sh`/`scripts/make-icns.sh` syntax (e.g., `bash -n` where available), review `resources/voice/macos-dictation.swift` against `contracts/voice-protocol.md` §3.3, `mac.extendInfo` permissions, CI job alignment and manual checklist in `quickstart.md` §7.2; record in `docs/verification.md` exactly what is verified statically vs pending real macOS/CI runtime (TCC, on-device dictation, notifications, traffic lights, signing); if a macOS/GitHub Actions environment is available, run the workflow and record actual results, never fabricate. (depends on T050, T051, T061, T062, T065)

**Checkpoint US4**: E2E-09/10/11/17 全绿；Windows 安装包产出并完成冒烟；macOS 配置/脚本/CI 完整且未验证项如实记录；US1–US4 全部可演示。

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: 无障碍/安全审计、资源与性能测量、文档、最终全量验证与交付记录；不增加新功能。

- [X] T067 [P] Create `scripts/measure.mjs` and run measurements on the final packaged/build app: cold start launch→input enabled+focused (5 runs median), stable idle 60s average CPU and working set (document method, e.g., `app.getAppMetrics()` + system counters cross-check), installer/out assets sizes, zero network requests in production route, zero idle voice helper processes; write raw results, methods, targets (SC-008/FR-042) and any gap/cause/optimization to `docs/measurements.md`. (depends on T065)
- [X] T068 [P] Accessibility/reduced-motion/min-size audit: verify and fix `src/renderer/src/styles.css` and components against `contracts/ui-contract.md` §10 (focus order & visibility, aria labels, alertdialog/inert/focus trap, contrast incl. `--ink-faint`/accent white text, prefers-reduced-motion emulation in E2E, 940×640 no overflow/overlap, mic/dial summaries); record checklist evidence in `docs/accessibility-audit.md`. (depends on T047, T058, T063)
- [X] T069 [P] Security/privacy/network audit: verify CSP in `src/renderer/index.html` and main window loading, no `nodeIntegration`, preload whitelist only, IPC argument validation & error mapping in `src/main/index.ts`, no title/input/voice text in logs, no telemetry/network requests (add/confirm request assertion in `tests/e2e/app.spec.ts`), temp files/backup hygiene; fix any issues; record findings in `docs/security-audit.md`. (depends on T035, T045, T055)
- [X] T070 [P] Write `README.md` (Chinese): product one-liner, feature overview, embedded screenshots from `docs/screenshots/`, requirements, install/run/test/package commands, Windows + macOS support status & verification boundary (D-03), keyboard interactions, architecture summary, project structure, links to `.specify/features/001-ephemeral-reminders/` artifacts, known limitations and design trade-offs. (depends on T047, T055, T058, T063, T065)
- [X] T071 Polish cleanup: remove skeleton/stubs/unused files/dependencies (confirm no lucide-react, Noto Serif SC, Web Speech, unused assets), eliminate debug console logs of user text, align filenames/structure with `plan.md` §Project Structure, run `npm run typecheck && npm run test`; record cleanup summary in `docs/verification.md`. (depends on T068, T069)
- [X] T072 Final verification run: execute `npm run verify` (typecheck + all unit + build + all E2E), regenerate final screenshots with `npm run screenshots`, rebuild final installer with `npm run package:win`; fix regressions; record exact commands/exit results/pass counts in `docs/verification.md`. (depends on T067, T070, T071)
- [X] T073 Final verification consolidation: update `docs/verification.md` with an SC-001–SC-011 evidence table, full E2E case results, screenshot inventory, measurements summary (from `docs/measurements.md`), package size/smoke results, macOS CI/static verification status + unverified runtime items, any unmet budget/gaps and reasons, and deviations; ensure every linked file exists. (depends on T066, T067, T068, T069, T072)
- [X] T074 Clean-state quickstart validation: from a clean checkout state run the documented commands in `quickstart.md` §3/§4/§6 (`npm ci`, `npm run typecheck`, `npm run test`, `npm run build`, `npm run test:e2e`, `npm run package:dir`), fix any script/doc/code mismatches (update `package.json`/scripts/README as needed; do not silently diverge from `contracts/` or `quickstart.md`), and record the final confirmation in `docs/verification.md`. (depends on T073)

**Checkpoint Polish**: `docs/verification.md` 完整、截图定稿、测量与差距记录在案、README 与实现一致；实现结束（仍等待人工验收与后续 `/speckit.analyze` 门控）。

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup（Phase 1，T001–T009）**：T001 无依赖；T002–T008 仅依赖 T001，可并行；T009 依赖 T002/T003/T004/T005。
- **Foundational（Phase 2，T010–T026）**：依赖 Setup 完成；**阻塞所有用户故事**。
  - Wave A（`[P]`）：T011、T012、T013、T017、T018、T019、T022、T023（均仅依赖 T010）。
  - Wave B（`[P]`）：T014（T011）、T015（T012）、T016（T013）、T024（T022）。
  - Wave C（`[P]`）：T020（T016、T017）、T025（T019、T023、T024）。
  - Wave D：T021（T018、T019、T020、T016）。
  - 最后 T026（依赖 Wave B/C/D 全部完成）。
- **US1（Phase 3，T027–T047）**：依赖 T026。
  - Wave A（`[P]`）：T027（helpers）、T030（notifier 单测）。
  - Wave B（`[P]`）：T028（依赖 T027）、T029（T027）、T031、T032（依赖 T030）、T033、T034、T036、T037、T039。
  - Wave C（`[P]`）：T035（依赖 T031–T034）、T038（T034）、T040（T034/T035/T036）、T041–T044（T036 等）；各任务仅依赖 Wave A/B 或更早的 Foundational 任务。
  - Wave D：T045（App 集成，依赖 T034/T035/T036–T044）。
  - Wave E：T046（P1 检查点，依赖 T028/T029/T030/T035/T045）→ Wave F：T047（截图评审）。
- **US2（Phase 4，T048–T055）**：依赖 **US1 全部完成（T046、T047）** 与 Foundational（T024/T034 等）。
  - Wave A（`[P]`）：T048（依赖 T046、T047）、T049、T050、T051、T052。
  - Wave B（`[P]`）：T053（App/Composer 集成，依赖 T048、T052）、T054（PowerShell WAV 验证，依赖 T049；与 T053 不共享文件）。
  - Wave C：T055（US2 检查点，依赖 T048、T053、T054）。
- **US3（Phase 5，T056–T058）**：依赖 **US2 完成（T055）** 与 US1；按故事顺序交付，避免与 US2 争用 `tests/e2e/app.spec.ts`、`tests/e2e/screenshots.spec.ts`、`App.tsx`、`styles.css`。
  - Wave A（`[P]`）：T056（E2E-15/16 + 截图 07，依赖 T029、T046、T055）。
  - Wave B：T057（队列/推迟/焦点提示加固，依赖 T039、T044、T045、T052、T055、T056）→ Wave C：T058（US3 检查点）。
- **US4（Phase 6，T059–T066）**：依赖 **US3 完成（T058）** 与 US1 主进程基建（T031–T035）、Foundational 服务恢复逻辑。
  - Wave A（`[P]`）：T059（E2E-09/10/11/17/18/19，依赖 T046、T058）、T060（主进程生命周期，依赖 T031、T032、T033、T035、T058）、T061（make-icns.sh，依赖 T007）。
  - Wave B：T062（CI，依赖 T001、T008、T051、T061）、T063（US4 E2E 检查点，依赖 T059、T060）、T064（打包，依赖 T008、T060）——三者文件不同但未标 `[P]`，按编号顺序执行即可。
  - Wave C：T065（打包后冒烟，依赖 T063、T064）→ Wave D：T066（macOS 静态核验/未验证项登记，依赖 T050、T051、T061、T062、T065）。
- **Polish（Phase 7，T067–T074）**：依赖全部故事完成（至少 T065）。
  - Wave A（`[P]`）：T067（测量，依赖 T065）、T068（无障碍，依赖 T047、T058、T063）、T069（安全，依赖 T035、T045、T055）、T070（README，依赖 T047、T055、T058、T063、T065）——文件互不重叠。
  - 之后 T071（清理，依赖 T068、T069）→ T072（最终 verify/screenshots/package，依赖 T067、T070、T071）→ T073（验证汇总，依赖 T066、T067、T068、T069、T072）→ T074（干净状态 quickstart 验证，依赖 T073）。

### User Story Dependencies

- **US1（P1）**：可在 Foundational 后开始；不依赖 US2–US4，交付后即完整 MVP。
- **US2（P2）**：依赖 US1 全部完成（T046/T047 的 E2E 与截图、T045 的 App、T034 preload/IPC）与 Foundational 的 `VoiceBridge`；不依赖 US3/US4。
- **US3（P3）**：依赖 US2 完成（T055）与 US1 的响铃覆盖层/`App`/`useChime`/`App` 布局，以及 Foundational 服务层延期逻辑。功能上与 US2 解耦，但共享 `App.tsx`/`styles.css`/`tests/e2e/app.spec.ts`/`screenshots.spec.ts`，因此按 P2→P3 串行交付（T056/T057 的精确依赖已写入任务）。
- **US4（P4）**：依赖 US3 完成（T058）与 US1 的主进程基建/helpers（T031–T035、T046）、Foundational 服务恢复逻辑；主进程生命周期功能本身不依赖 US2/US3，但共享 E2E 与 `docs/verification.md`，按 P3→P4 串行交付（T059/T060 已依赖 T058）。
- **共享文件串行规则**：`App.tsx`、`Composer.tsx`、`styles.css`、`tests/e2e/app.spec.ts`、`tests/e2e/screenshots.spec.ts`、`docs/verification.md` 的修改遵循上述故事顺序与任务依赖；US2→US3→US4 不并行交付。仅同一波次内、不同文件的 `[P]` 任务可并行。

### Within Each User Story

- 测试任务（T011–T013、T017–T018、T022–T023、T027–T030、T048、T056、T059 等）必须先写并确认失败；再写实现使其通过。
- 先共享/基础类型与纯函数 → 存储/服务/桥接 → 主进程接线 → preload → 渲染组件 → App 集成 → 检查点与截图评审。
- 每个 Story 结束时停下对照 Independent Test 与 Success Criteria；不带着失败用例进入下一故事。

### Parallel Opportunities

- Setup 的 T002–T008 可并行（不同文件）；图标生成（T007）可与 TS/构建配置并行。
- Foundational Wave A 可并行写 8 个测试/辅助任务；Wave B 可并行实现 time/parser/reminders/voice+ipc；Wave C 的 store 与 VoiceBridge 可并行。
- US1 Wave A：T027（helpers）与 T030（notifier 单测）可并行；Wave B 可并行编写 E2E 用例/截图、窗口、通知、托盘、preload、图标、CSS、chime；Wave C 可并行实现主入口、hooks 与全部展示组件（均依赖 Wave A/B 的产物）；各组件仅依赖已完成的 shared 纯函数与图标。
- US2 Wave A 可并行编写语音 E2E/截图、PowerShell 脚本、Swift 源码、macOS 构建脚本、useVoiceInput+voiceText；PowerShell WAV 验证可与 App 集成并行。
- US4 Wave A 的 E2E 编写（含 E2E-18/19）、主进程生命周期补全、make-icns.sh 可并行；Polish Wave A 的测量、无障碍审计、安全审计、README 可并行（文件互不重叠）。
- **不可并行**：任何 `[P]` 任务不得与同一文件的修改同时进行；`App.tsx`、`Composer.tsx`、`styles.css`、`tests/e2e/app.spec.ts`、`tests/e2e/screenshots.spec.ts`、`docs/verification.md` 在多故事间共用，必须按任务依赖顺序串行修改（US2→US3→US4）。

### Parallel Example: Foundational Wave A

```text
# Start together after T010:
- T011 tests/unit/time.test.ts
- T012 tests/unit/parser.test.ts
- T013 tests/unit/reminders.test.ts
- T017 tests/unit/store.test.ts
- T018 tests/unit/reminder-service.test.ts
- T019 src/main/platform.ts + src/main/resources.ts
- T022 tests/unit/voice-text.test.ts
- T023 tests/unit/voice-bridge.test.ts
```

### Parallel Example: US1 Waves A and B

```text
# Wave A — start together after T026:
- T027 tests/e2e/helpers.ts
- T030 tests/unit/notifier.test.ts

# Wave B — start together after T027 and T030:
- T028 tests/e2e/app.spec.ts (P1 E2E cases)
- T029 tests/e2e/screenshots.spec.ts (P1 screenshots)
- T031 src/main/window.ts
- T032 src/main/notifier.ts
- T033 src/main/tray.ts
- T034 src/preload/index.ts (+index.d.ts)
- T036 src/renderer/src/components/icons.tsx
- T037 src/renderer/src/styles.css
- T039 src/renderer/src/lib/chime.ts + hooks/useChime.ts
```

### Parallel Example: Polish Wave A (after T065)

```text
- T067 scripts/measure.mjs + docs/measurements.md
- T068 docs/accessibility-audit.md + accessibility fixes
- T069 docs/security-audit.md + security fixes
- T070 README.md
```

---

## Implementation Strategy

### MVP First（仅 US1）

1. 完成 Phase 1 Setup（T001–T009）→ 工具链骨架可 typecheck/build。
2. 完成 Phase 2 Foundational（T010–T026）→ 纯领域层/存储/服务/VoiceBridge/契约单测全绿。
3. 完成 Phase 3 US1（T027–T047）→ 文字提醒最小闭环 + P1 E2E + 首轮截图。
4. **STOP and VALIDATE**：按 US1 Independent Test 与 SC-001…SC-006/SC-009 独立验证；不把 US2–US4 问题混入 MVP 验收。
5. 作为第一个可演示版本（仅完成 US1 时仍无语音/推迟队列/完整打包）。

### Incremental Delivery

1. Setup + Foundational → 基础就绪。
2. + US1 → Test（T046/T047）→ MVP 演示（文字提醒完整闭环）。
3. + US2 → Test（T055）→ 语音输入（一次点击、自动结束、夹具/真实冒烟）。
4. + US3 → Test（T058）→ 推迟与队列。
5. + US4 → Test（T063/T065/T066）→ 后台恢复、双平台配置与 Windows 安装包。
6. + Polish（T067–T074）→ 审计、测量、文档、全量验证，提交人工验收。每个增量都不破坏前一个故事的测试。

### 双平台执行说明

- **Windows 本机（当前环境）**：可执行 T001–T074 中除 macOS 专属运行外的全部步骤。其中 T050（Swift 源码）、T051（macOS 构建脚本）、T061（make-icns.sh 脚本）、T062（CI workflow 文件）与 T066（静态核验部分）可在 Windows 上编写/完成；T061 的 `iconutil` 实际执行、T062 的 macOS CI job 运行、T066 的真实 macOS 构建/权限/听写/通知验收以及签名/公证需 macOS 环境或 GitHub Actions（D-03），不能在本机伪造。
- **macOS 环境/CI**：按 `quickstart.md` §6.2 执行 `npm ci → typecheck → test → voice:mac → build → make-icns.sh → electron-builder --mac dmg zip` 与 `quickstart.md` §7.2 人工清单；把真实结果与未验证项补入 `docs/verification.md`；若 macOS GUI 不可用，E2E 跳过需记录，不得在文档中声称通过。E2E-09 在 macOS 上必须使用 `tests/e2e/helpers.ts` 的 `closeMainWindow`（原生 `BrowserWindow.close()`），不得点击不存在的 `window-close`。
- **不伪造**：任何未执行的 macOS 运行时/签名/公证项必须标为「未验证」并说明原因；安装包/资源实测值不得隐去或改写；Windows Toast 与可听提示音的实际展示由 T065 打包冒烟与人工验收记录，自动化只断言响铃状态/卡片与通知构造（T018/T030）。

---

## Notes

- `[P]` = 不同文件且依赖已完成；每个 `[P]` 任务描述末尾的 `depends on` 是精确前置。共用文件（`App.tsx`、`Composer.tsx`、`styles.css`、`tests/e2e/app.spec.ts`、`tests/e2e/screenshots.spec.ts`、`docs/verification.md`、`package.json`）上的任务不得同时标 `[P]`。
- 测试先行：T011–T013/T017–T018/T022–T023/T027–T030/T048/T056/T059 等先写并确认失败，再实现；T012 解析用例 ≥ 60 条；T018 锁定生产 `SNOOZE_MS` 300000ms 与 E2E 覆盖门控；T023 锁定 1.5s/15s 时序与唯一终止事件；T030 锁定每次到点恰好构造一次系统通知、禁用时不构造且点击只恢复窗口；T059 的 E2E-18/19 覆盖损坏存储备份空启动与保存失败保留草稿/可重试（写入失败通过把 `reminders.json.tmp` 建为目录注入，T020 必须不删除目录/用户数据）。
- 规格边界：默认 10 分钟仅在无任何时间表达时触发；越界/长期/不完整表达报错且不套默认、不截取局部时间；所有卡片文案/错误消息/`data-testid` 以 `contracts/ui-contract.md`、`data-model.md` §4.3、`contracts/voice-protocol.md` §5 为准。
- 安全/隐私：不引入网络请求、遥测、在线语音、标题/草稿日志；上下文隔离 + sandbox + IPC 白名单 + 严格 CSP；不得为了让测试通过而放宽安全设置或加入 `nodeIntegration`。
- 小巧高效：不安装 `lucide-react`/Noto Serif SC，不增加 plan 外的运行时依赖；字体导入以 `out/renderer/assets` 实测体积为准；超预算按 SC-008 口径记录，不修改目标。
- 每完成一个 Story/检查点停下验证；提交/合并前运行相关测试；发现规格歧义或契约冲突时，停止实现并回到 `/speckit.analyze`/规格修订流程，不硬编码绕过。
- 本任务清单已按 2026-12-26 Analyze 门控发现项修复（`AMB-1`、`COV-1`、`INC-1`、`INC-2`、`UND-1`、`INC-3`、`UND-2`）并复审：新增 T030 通知单测、E2E-18/19、平台感知关闭步骤、焦点感知 `alarm-hint`、package 元数据与更精确的加载校验措辞；Implement 前仍需人工确认 Analyze 门控结果。
- 实现期间不得用放宽测试/伪造通过来规避上述检查；若发现新的规格歧义，停下并回到 `/speckit.analyze`/规格修订流程。
