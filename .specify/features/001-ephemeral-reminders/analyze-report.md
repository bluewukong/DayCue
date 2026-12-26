# Analyze & Remediation Report — 001-ephemeral-reminders

> **Feature**：DayCue 日刻 — 24 小时内的桌面轻提醒
> **日期**：2026-12-26
> **Run 1（`/speckit.analyze`，只读）**：发现 7 项——CRITICAL 0 · HIGH 3（AMB-1、COV-1、INC-1）· MEDIUM 1（INC-2）· LOW 3（UND-1、INC-3、UND-2）。
> **人工决定**：用户回复「修复上述问题」，授权按「先修 spec → 同步 contracts/quickstart/tasks → 重跑分析」执行修复。
> **Run 2（复审）**：**0 项未关闭问题**；Analyze 门控通过，等待人工确认后进入 `/speckit.implement`。
> **规范来源**：`spec.md`、`plan.md`、`research.md`、`data-model.md`、`contracts/`、`quickstart.md`、`tasks.md`、`.specify/memory/constitution.md`。

---

## 1. Run 1 发现（修复前）

| ID | 类别 | 严重度 | 位置 | 摘要 | 处理结果 |
|----|------|--------|------|------|----------|
| AMB-1 | Ambiguity | HIGH | `spec.md` SC-004、SC-007；`quickstart.md`；`contracts/ipc-contract.md` §8；`tasks.md` T023/T027/T031/T034/T053/T061/T065（旧编号） | SC-004 宣称自动化验证中触发「提示音与系统通知」，但 E2E 明确禁用原生通知且无通知调用断言；SC-007 宣称 macOS 辅助程序通过「协议级测试」，但任务只编译/静态核验，未执行编译后二进制协议测试 | ✅ 已关闭（见 §2.1） |
| COV-1 | Coverage | HIGH | `spec.md` SC-010；`quickstart.md` §4；`tasks.md` T017/T018/T020/T021/T068（旧编号） | SC-010 要求「读取/写入异常降级」通过自动化端到端验证，但 17 个 E2E 用例与任务中无存储异常 E2E，仅单元/服务层覆盖 | ✅ 已关闭（见 §2.2） |
| INC-1 | Inconsistency | HIGH | `quickstart.md` E2E-09；`contracts/ui-contract.md` §2/§11；`tasks.md` T027/T058/T061/T062（旧编号） | E2E-09 要求点击 `window-close`，但 macOS 不渲染自绘关闭按钮；共享 E2E 套件在 macOS 上会因找不到选择器而失败 | ✅ 已关闭（见 §2.3） |
| INC-2 | Inconsistency | MEDIUM | `tasks.md` T055/T056/T058/T059/T062 等（旧编号）及 Dependencies/Parallel 章节 | US3/US4 的 E2E 与共享界面任务未正式依赖 US2/US3 前序完成，`[P]` 任务可能并发修改 `tests/e2e/app.spec.ts`、`screenshots.spec.ts`、`App.tsx`、`styles.css`；依赖图与共用文件约束不一致 | ✅ 已关闭（见 §2.4） |
| UND-1 | Underspecification | LOW | `tasks.md` T001；`research.md` B10；`quickstart.md` §6 | T001 未写明 `package.json` 的 `name`/`version: 1.0.0`/`private`/`main`，而 T063/研究/快速指南依赖 `DayCue-1.0.0-Setup.exe` 与 `electron out/main/index.js` 启动方式 | ✅ 已关闭（见 §2.5） |
| INC-3 | Inconsistency | LOW | `spec.md` FR-025；`contracts/ui-contract.md` §6；`tasks.md` T043/T056（旧编号） | 响铃卡片提示固定为「按 Enter 完成」，但焦点经 Tab 移到「5 分钟后再提醒」后 Enter 实际触发推迟，提示与行为不一致 | ✅ 已关闭（见 §2.6） |
| UND-2 | Underspecification | LOW | `tasks.md` T020；`data-model.md` §2.3/§3.2 | T020 写「validate every Reminder.* constraint in §2.1」，但 §2.3 明确加载时不重新检查创建期 24 小时上限与 `dueAt > now`（时钟回拨兼容）；措辞可能被误解 | ✅ 已关闭（见 §2.7） |

**Run 1 统计**：CRITICAL 0 · HIGH 3 · MEDIUM 1 · LOW 3 · 合计 7。

---

## 2. 修复内容（按「spec 先行」顺序）

### 2.1 AMB-1：区分自动化验证与打包/人工验收（先修 `spec.md`）

- **`spec.md` SC-004** 改为：四类场景的自动化验证断言到期 ≤1 秒进入响铃状态 + 应用内响铃卡片 + 每次到点恰好一次到点回调与一次系统通知构造（由调度层/通知单元测试验证）；**明确自动化不要求实际显示 OS 通知或采集扬声器声音**；打包后实际通知展示与可听提示音由打包冒烟/人工验收清单确认并记录，不视为自动化通过的替代品。
- **`spec.md` SC-007** 改为：macOS 辅助程序在 macOS CI **编译通过**；其与主进程共用的 VoiceBridge 事件/时序协议由**跨平台单元测试**（T023）覆盖；真实 TCC 权限、设备端听写与运行时冒烟由人工验收清单在 macOS 上记录，环境不具备时如实标注未验证。
- **`tasks.md`**（重编号后）：
  - 新增 **T030 [US1]** `tests/unit/notifier.test.ts`：注入 Notification 工厂/`showMainWindow`/flash/dock 钩子，断言每次到点构造一次通知（标题 `DayCue · 到时间了`、正文 `${title} · HH:mm`）、点击只调用 `showMainWindow`、`DAYCUE_DISABLE_NATIVE_NOTIFY=1` 不构造、不支持通知时不抛错且焦点钩子仍执行。
  - **T032**（原 T031）`src/main/notifier.ts` 改为可注入依赖的实现并使 T030 通过。
  - **T046** P1 检查点现在运行 `npm run typecheck && npm run test && npm run build`，明确包含 `tests/unit/notifier.test.ts`。
  - `research.md` B9 增补 `notifier.test.ts` 条目；`plan.md` 单元测试目录加入该文件。
- **未选择**：新增 macOS Swift 二进制协议自检或 E2E 实际显示通知（需要麦克风/系统通知权限，不适合当前自动化环境）；按 D-03/Clarify Q5 口径以「编译 + 共享协议单测 + 人工验收」为准。

### 2.2 COV-1：补齐存储读取/写入异常降级 E2E（对齐 SC-010）

- **`quickstart.md` §4** 新增 2 个 E2E 用例（总数 17 → **19**）：
  - **E2E-18**：启动前向临时 `DAYCUE_USER_DATA` 写入损坏的 `reminders.json`（`{ not-json`）→ 应用不崩溃、空态启动、生成 `reminders.corrupt-<epochMs>.json`（含原始损坏文本）、之后可正常创建提醒。
  - **E2E-19**：启动前把 `reminders.json.tmp` 创建为**目录**注入确定性写入失败（不引入产品 failpoint）→ 显示内联 `store_error` 文案 `无法保存到本机，请检查磁盘空间或权限后重试。`、草稿保留、列表仍空且不显示未保存提醒、`reminders.json` 不写入该条；移除目录后再次 Enter 创建成功。
- **`data-model.md` §3.4** 增补失败注入测试说明：只读/损坏隔离逻辑不删除目录或用户数据；`save()` 失败向上抛出由服务层处理。
- **`tasks.md`**（重编号后）：
  - **T027** helpers 暴露临时 `userData` 路径以支持预置损坏文件/故障目录。
  - **T059**（原 T058）纳入 E2E-18/E2E-19 编写；**T063**（原 T062）检查点运行 E2E-09/10/11/17/18/19 并修复存储降级/UI 问题；**T020** 明确 `reminders.json.tmp` 为目录或其他写失败必须干净抛错、不删除目录/用户数据。
- **`plan.md`** 更新 E2E 计数（19）与 US4 检查点/E2E 清单；`research.md` B9 增补 E2E-18/19 说明。

### 2.3 INC-1：E2E-09 关闭窗口步骤平台感知

- **`quickstart.md` E2E-09**：Windows 点击 `window-close`；macOS 使用 `tests/e2e/helpers.ts` 的 `closeMainWindow(app, page)`（内部 `electronApp.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].close())` 触发原生红绿灯关闭），并继续断言 `BrowserWindow.isVisible() === false` 与到点恢复。
- **`contracts/ui-contract.md` §11**：标题栏行注明 `window-close` 仅 Windows 渲染及 macOS E2E 关闭方式。
- **`tasks.md`**：**T027** 新增 `closeMainWindow` 平台感知 helper；**T059**（原 T058）E2E-09 改用该 helper；双平台执行说明与 Notes 注明 macOS 不得点击不存在的 `window-close`；**T063** 在 Windows 本机验证，macOS CI 复用同一 helper。
- **`plan.md`** US4 检查点与结构注释同步。

### 2.4 INC-2：跨故事共享文件任务正式串行化

- **`tasks.md`** 依赖修正（重编号后）：
  - **T048**（US2 E2E/截图）依赖 **T046、T047**（US1 检查点与截图评审完成）。
  - **T056**（US3 E2E）依赖 **T029、T046、T055**（US2 完成）；**T057**（US3 实现）依赖 **T039、T044、T045、T052、T055、T056**；**T058** 依赖 T057。
  - **T059**（US4 E2E）、**T060**（US4 主进程生命周期）均依赖 **T058**（US3 完成）；**T063** 依赖 T059/T060；其余 US4 依赖保持/顺延。
  - Wave 文本重写：US2 依赖 US1 全部完成；US3 依赖 US2 完成（T055）；US4 依赖 US3 完成（T058）；US2→US3→US4 **不并行交付**，仅同波次不同文件的 `[P]` 任务可并行。原「US3 可与 US2 并行」表述已删除。
  - US1 波次重排：Wave A `[P]` = T027、T030；Wave B `[P]` = T028、T029、T031–T034、T036、T037、T039；Wave C `[P]` = T035、T038、T040–T044；Wave D T045；Wave E T046；Wave F T047。Parallel Example 同步更新。
- **为何选择串行而非拆文件**：`quickstart.md` 将 E2E 全部定义在 `tests/e2e/app.spec.ts`；拆分文件会扩大契约变更面。串行化依赖更小且保留每故事独立测试；如后续需要并行开发，可按故事拆分 E2E 文件并同步更新 `quickstart.md`。

### 2.5 UND-1：补全 package 元数据

- **`tasks.md` T001** 增加明确元数据：`"name": "daycue"`、`"version": "1.0.0"`、`"private": true`、`"description": "DayCue 日刻 — 24 小时内的桌面轻提醒"`、`"main": "out/main/index.js"`；与 `DayCue-1.0.0-Setup.exe` 产物名及 `start`/`build` 脚本一致。

### 2.6 INC-3：响铃提示随焦点联动

- **`contracts/ui-contract.md` §6**：`alarm-hint` 改为焦点感知——默认/焦点在「完成了」显示 `按 Enter 完成`；焦点在「5 分钟后再提醒」显示 `按 Enter 推迟`；`active.id` 切换时重置为默认焦点（完成）；新增 `data-testid="alarm-hint"`。
- **`tasks.md`**（重编号后）：**T044** AlarmOverlay 实现焦点感知提示与 `alarm-hint`；**T057** 验证/加固焦点切换同步提示；**T056** E2E-15 断言默认提示 `按 Enter 完成`、Tab 到推迟按钮后变 `按 Enter 推迟`、再次响铃焦点/提示复位。
- **`quickstart.md` E2E-15** 同步步骤与预期；`spec.md` FR-025 的行为定义未变（提示是 UI 契约层实现细节，不引入范围变更）。

### 2.7 UND-2：明确加载期校验口径

- **`tasks.md` T020** 改为：按 `data-model.md` §2.3 执行加载期校验，适用于 `Reminder.*` 字段合法性，**不重新检查创建期 24 小时上限或 `dueAt > now`**（时钟回拨兼容）；同时明确目录型 `reminders.json.tmp` 写失败须干净抛错且不删除目录/用户数据。
- 未更改 `data-model.md` 既有 canonical 规则（§2.3 原本已如此），仅消除任务措辞歧义。

### 2.8 任务重编号说明

- 新增 US1 的 T030（notifier 单测）后，原 T030–T073 整体顺延为 **T031–T074**，全文任务引用、依赖、波次、检查点、示例与执行说明均已同步更新；任务总数 **73 → 74**（Setup 9 · Foundational 17 · US1 21 · US2 8 · US3 3 · US4 8 · Polish 8），`[P]` 任务 **52 → 53**（Setup 7、Foundational 14、US1 18、US2 6、US3 1、US4 3、Polish 4）。
- 校验结果：T001–T074 无缺号/重号/未知引用；全部为严格 checklist 格式；所有依赖均为更早任务（无前向依赖）；`[P]` 任务仅依赖更早波次；19/19 受约束字段仍显式引用；无坏链（除特别说明的 `.specify` 内相对链接全部有效）。

---

## 3. Run 2 复审结果（修复后）

### 3.1 Findings 状态

| ID | 修复前 | 修复后状态 | 复审证据 |
|----|--------|------------|----------|
| AMB-1 | HIGH | **Closed** | `spec.md` SC-004/SC-007 已改为自动化 vs 打包/人工验收口径；T030 通知单测任务、T032 可注入实现、T046 执行单测；macOS 协议由 T023 跨平台单测 + T066 人工清单覆盖，不再宣称未落实的自动化 |
| COV-1 | HIGH | **Closed** | `quickstart.md` E2E-18/19 + `tasks.md` T059/T063 + `data-model.md` §3.4 失败注入说明 + T020 存储健壮性要求；SC-010 全部旅程有 E2E 映射 |
| INC-1 | HIGH | **Closed** | `quickstart.md` E2E-09 + `ui-contract.md` §11 + T027 `closeMainWindow` + T059/Notes 平台感知；macOS 不再依赖不存在的 `window-close` |
| INC-2 | MEDIUM | **Closed** | T048/T056/T057/T059/T060 依赖补齐；Wave/User Story Dependencies 重写；US2→US3→US4 串行；`[P]` 任务无跨故事同文件冲突 |
| UND-1 | LOW | **Closed** | T001 已补 `name`/`version`/`private`/`description`/`main` |
| INC-3 | LOW | **Closed** | `ui-contract.md` §6 焦点感知 `alarm-hint` + `data-testid`；T044/T057/T056 + `quickstart.md` E2E-15 断言一致 |
| UND-2 | LOW | **Closed** | T020 明确按 `data-model.md` §2.3 加载校验，不重查创建期 24h 上限 |

**Run 2 统计**：CRITICAL 0 · HIGH 0 · MEDIUM 0 · LOW 0 · **未关闭 0 / 7**。

### 3.2 Coverage 复审

- **FR 覆盖**：42/42 至少一个任务；SC 覆盖：11/11 至少一个任务。
  - SC-004：T018（到点回调一次）+ T030/T032（通知构造一次/禁用/不支持）+ T038/T045（铃音由响铃状态驱动）+ T059/T063/T065（四类场景 E2E 与打包后人工验收）→ 自动化与人工边界清晰，无缺口。
  - SC-007：T023/T025（协议时序 fake timers 单测）+ T049/T050/T051（脚本/源码/构建）+ T062（CI 编译）+ T055/T066（Windows 真实冒烟、macOS 人工清单/未验证项登记）→ 与修订后的 SC 一致。
  - SC-010：E2E-01…19（含 E2E-18 损坏文件、E2E-19 写失败重试）+ T065/T066 打包/CI 记录 → 读写异常降级 E2E 缺口关闭。
- **受约束字段覆盖**：19/19（`data-model.md` 每个 `Entity.field` 在至少一个实现任务中显式引用）——0 缺失。

### 3.3 Constitution Alignment

- PASS。未发现违反宪法 MUST 原则的问题；Analyze 质量门要求已满足（发现项先修 spec/契约/任务，再复审）。
- 注：macOS 运行时 TCC/听写/通知/红绿灯/签名仍属 D-03 验证边界，非本次发现项；T062/T066 与交付说明必须如实记录，不得伪造通过。

### 3.4 Run 2 Metrics

- Total Requirements：42 FR + 11 SC = **53**
- Total Tasks：**74**（T001–T074）
- Coverage %（requirements with ≥1 task）：**100%**（42/42 FR；11/11 SC）
- Constrained-field coverage：**19/19（100%）**
- Ambiguity Count：**0**（原 1 项已关闭）
- Duplication Count：**0**
- Critical / High / Medium / Low open：**0 / 0 / 0 / 0**
- `[P]` tasks：53；前向依赖：0；未知任务引用：0

---

## 4. 门控结论与下一步

- **Analyze 门控：通过（Run 2）。** 所有 7 项发现均已关闭，无未关闭的 CRITICAL/HIGH/MEDIUM/LOW 问题。
- 修复后的规范与任务：`spec.md`（Status: Analyzed & Remediated）、`data-model.md` §3.4、`contracts/ui-contract.md` §6/§11、`quickstart.md`（E2E 19 例，E2E-09/15/18/19 更新）、`plan.md`、`research.md` B9、`tasks.md`（74 任务，重编号）与 `gate-status.md` 均已同步。
- **等待人工确认 Analyze 结果**。确认后回复：

> **确认 Analyze，进入 Implement**

随后才执行 `/speckit.implement`，从 Phase 1 Setup（T001）开始按波次推进、逐项勾选 `tasks.md`、在检查点停下验证；不跳过测试先行与 macOS 未验证项如实记录的要求。
