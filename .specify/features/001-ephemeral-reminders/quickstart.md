# Quickstart — DayCue 日刻 运行、测试与验收指南

> **阶段**：Plan Phase 1（验证指南） · **日期**：2026-12-26 · **状态**：等待人工确认 Plan
> **关联**：[spec.md](./spec.md) · [plan.md](./plan.md) · [data-model.md](./data-model.md) · [contracts/ipc-contract.md](./contracts/ipc-contract.md) · [contracts/voice-protocol.md](./contracts/voice-protocol.md) · [contracts/ui-contract.md](./contracts/ui-contract.md)
>
> 本文件是**验证与运行指南**，不包含实现代码。实际脚本在 `implement` 阶段创建（`package.json`、`scripts/`、`tests/`）；命令名与路径以 `plan.md` §Project Structure 为准。

---

## 1. 前置条件

| 用途 | 要求 |
|------|------|
| 通用开发/测试 | Node.js ≥ 22.12（本机实测 24.5.0）、npm 11.x（随 Node 24）；Git 可选（版本控制/CI） |
| Windows 本机 | Windows 10/11 x64；Windows PowerShell 5.1（系统自带，用于本地听写辅助程序）；可选中文听写语言包与麦克风（真实语音人工验收） |
| macOS 构建/验收 | macOS 12+（Monterey 或更新），Xcode Command Line Tools（`swiftc`、`iconutil`），Apple Silicon 与 Intel 目标；真实麦克风与 Speech 权限用于人工验收 |
| 图标生成（可选，已提交生成产物） | Python 3.11+ 与 Pillow（本机实测 Python 3.13.6 + Pillow 13.0.0） |
| CI | GitHub Actions（`windows-latest` + `macos-latest`）；正式签名/公证需另行提供 Apple Developer 凭据（D-05，本版不阻塞） |

**验证边界（D-03 已批准）**：当前工作环境为 Windows，可执行 Windows 的全量单测/E2E/截图/构建/NSIS 打包与本机真实语音探测；macOS 交付源码、平台适配、CI 配置、编译/测试/打包脚本及（在 macOS CI 可运行范围内的）测试，真实 macOS GUI/权限/听写/通知/签名由 macOS 环境验收并在 `docs/verification.md` 如实标注。

---

## 2. 首次安装

```bash
npm ci                 # 按 package-lock.json 安装（首次实现阶段用 npm install 生成 lockfile 后提交）
npm run icons          # 可选：重新生成 resources/icon.png / icon.ico / tray*.png（已提交时无需运行）
npm run typecheck      # tsc --noEmit（node + web 两份配置）
```

> `npm ci` 需要 `package-lock.json` 与 `package.json` 一致；Electron 33.4.11 本机可能直接命中缓存（`%LOCALAPPDATA%\electron\Cache`）。macOS 上不运行 `npm run icons` 也能打包（`resources/icon.icns` 由 `scripts/make-icns.sh` 生成）。

---

## 3. 运行与构建命令

| 命令 | 作用 | 预期 |
|------|------|------|
| `npm run dev` | electron-vite 开发模式（main/preload/renderer 热更新） | 打开 1120×740 暖纸色单屏窗口；控制台无未处理错误；输入框自动聚焦 |
| `npm run build` | 生产构建 main/preload/renderer 到 `out/` | 退出码 0；`out/main/index.js`、`out/preload/index.js`、`out/renderer/index.html` 存在 |
| `npm run start`（或 `npx electron out/main/index.js`） | 以生产构建启动（不经开发服务器） | 窗口正常显示，功能同 dev；无网络请求 |
| `npm run typecheck` | 两份 tsconfig 类型检查 | 0 error |
| `npm run test` | Vitest 全部单元/服务层/VoiceBridge 测试 | 全部通过；解析样例 ≥ 60 |
| `npm run test:watch` | Vitest watch | 开发时使用 |
| `npm run test:e2e` | 构建后用 Playwright 启动真实 Electron 跑 `tests/e2e/app.spec.ts` | 全部通过（Windows 本机；首个 E2E 用例最长约 10 秒，见 §4） |
| `npm run screenshots` | 构建后运行 `tests/e2e/screenshots.spec.ts` | 在 `docs/screenshots/` 生成固定命名 PNG（见 §5） |
| `npm run verify` | `typecheck + test + build + test:e2e` | 全部通过 |
| `npm run package:dir` | electron-builder `--dir` 输出未压缩应用（快速冒烟） | `dist/win-unpacked/DayCue.exe`（Windows）或 `dist/mac*/DayCue.app`（macOS） |
| `npm run package:win` | 构建并打出 Windows NSIS 安装包 | `dist/DayCue-1.0.0-Setup.exe`；安装/启动冒烟见 §6 |
| `npm run voice:mac` | 在 macOS 编译 Swift 听写辅助程序 | `resources/voice/daycue-dictation-macos` 可执行 |
| `npm run package:mac` | macOS 构建 + 编译语音助手 + 生成 icns + dmg/zip（x64、arm64） | `dist/DayCue-1.0.0-x64.dmg`、`DayCue-1.0.0-arm64.dmg` 与对应 zip（在 macOS 或 macOS CI 上） |
| `bash scripts/make-icns.sh` | 从 `resources/icon.png` 生成 iconset 与 `resources/icon.icns` | 仅 macOS；`iconutil` 可用 |

**测试用环境变量**（详见 `contracts/ipc-contract.md` §8；由测试助手注入，不写入用户日常启动命令）：

| 变量 | 示例 | 用途 |
|------|------|------|
| `DAYCUE_E2E=1` | `1` | 开启 E2E 测试夹具与覆盖能力 |
| `DAYCUE_USER_DATA` | `C:\Temp\daycue-e2e-xxx` | 隔离数据目录（每个测试独立临时目录） |
| `DAYCUE_DISABLE_NATIVE_NOTIFY=1` | `1` | 关闭原生系统通知，避免 CI/测试干扰 |
| `DAYCUE_DISABLE_TRAY=1` | `1` | 跳过托盘/菜单栏创建（隐藏/恢复逻辑仍生效） |
| `DAYCUE_VOICE_FIXTURE` | `十分钟后关火` 或 `!no-audio` | 语音事件夹具（正常文本 / `!code|说明` 错误） |
| `DAYCUE_VOICE_FIXTURE_AUTO_END_MS` | `80` | 夹具在 `result` 后自动 `end` 的延迟 |
| `DAYCUE_E2E_SNOOZE_MS` | `2500` | 仅 E2E 覆盖推迟时长，用于验证「推迟→再次响铃」 |
| `DAYCUE_DISABLE_CHIME=1` | `1` | 可选静音（不影响 UI 状态与倒计时） |

---

## 4. 端到端验收场景（`tests/e2e/app.spec.ts`）

> 每个用例使用独立临时 `DAYCUE_USER_DATA`；除特别说明外启动参数为 `DAYCUE_E2E=1`、`DAYCUE_DISABLE_NATIVE_NOTIFY=1`、`DAYCUE_DISABLE_TRAY=1`。时间敏感用例使用 3–6 秒短提醒真实等待；共 19 个用例，总时长预计 < 90 秒。E2E 中系统通知被禁用，因此自动化只断言响铃状态/卡片/通知构造（通知构造由单测覆盖）；打包后真实系统通知与可听声音由 `docs/verification.md` 的打包冒烟/人工验收记录（见 §7）。

| # | 场景 | 操作 | 预期结果（可断言） |
|---|------|------|--------------------|
| E2E-01 | 应用启动为空闲单屏 | 启动应用 | 标题含 `DayCue`；`composer-input` 自动聚焦；`timer-dial` 为空闲摘要；`empty-state` 可见；无设置/导航/日期选择器元素；无 pageerror/console error；无网络请求 |
| E2E-02 | 显式时间创建与预览 | 输入 `20 分钟后关火` | `composer-preview` 文本包含 `关火`、`20 分钟后提醒` 与到期 `HH:mm`；按 Enter 后输入框清空并重新聚焦；列表出现 1 行，包含 `关火` 与 `20 分钟后`；计时盘标题为 `关火`，读数为 `20:00`（允许首秒 `19:59` 内） |
| E2E-03 | 无时间默认 10 分钟 | 输入 `交周报` | 预览精确含 `默认 10 分钟后` 与 `提醒「交周报」`；无任何弹窗/额外确认；按 Enter 后创建成功；列表出现 `交周报`，`row-relative` 在 10 分钟内递减；计时盘读数为 `10:00`（首秒内 `09:59` 允许） |
| E2E-04 | 越界/不完整/过去错误且不套默认 | 依次输入 `下周一 9 点开会`（unsupported_time）、`明早提醒我交周报`（incomplete_time）、`后天 9 点开会`（too_far）、`今天 0 点吃药`（确定已过去 → past；若恰在 00:00:00.000 也满足 `dueAt ≤ now`） | 每次 `composer-error` 文案精确匹配对应 canonical 文案（见 `data-model.md` §4.3）；按 Enter 不创建；输入原文保留；`empty-state` 仍在；0 行新增；其中任何一条都不得产生「默认 10 分钟后」的提醒 |
| E2E-05 | 快捷胶囊只填充不创建 | 点击 `quick-chip-15` | 输入框值为 `15 分钟后提醒我`；预览为默认标题 `计时结束`、约 15 分钟后；列表仍为空（未创建）；再次按 Enter 才创建；随后取消 |
| E2E-06 | 中文输入法组合回车不提交 | 聚焦输入框，先输入 `30 分钟后开会`，触发 `compositionstart` 后按 Enter、再 `compositionend`（若 Playwright 无法真实驱动 IME，则在组件级用合成事件验证并记录） | 组合期间不创建；组合结束后正常 Enter 才创建 |
| E2E-07 | 到点响铃并完成删除 | 输入 `4 秒后测试响铃` 并回车；等待 `alarm-overlay` 出现（≤ 到期 + 1s） | 卡片可见：`alarm-title` 为 `测试响铃`，`alarm-due` 含 `原定` 与 `HH:mm`；默认焦点在 `alarm-complete`；按 Enter 后覆盖层消失、列表空、`empty-state` 出现；读取 `reminders.json` 确认无该提醒（或为空数组） |
| E2E-08 | 点击完成按钮与重启不复活 | 同 E2E-07 用 `4 秒后重启测试`，等待响铃后点击 `alarm-complete`；完全关闭应用，再用同一 `DAYCUE_USER_DATA` 重启 | 点击后卡片消失；重启后列表为空、无覆盖层、无 `重启测试` 字样；数据文件中无该 id |
| E2E-09 | 窗口关闭到后台在到点后恢复 | 输入 `5 秒后后台测试` 并回车；**平台感知关闭**：Windows 点击 `window-close`，macOS 调用 `tests/e2e/helpers.ts` 的 `closeMainWindow(app, page)`（内部经 `electronApp.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].close())` 触发原生红绿灯关闭，因为 macOS 不渲染 `window-close`）；断言 `BrowserWindow.isVisible() === false`；等待 5 秒 | 应用仍在运行（进程未退出）；到点后主窗口 `isVisible()` 变回 true，`alarm-card` 可见，标题为 `后台测试`；按 Enter 完成，列表空 |
| E2E-10 | 未到期退出后重启保留 | 输入 `5 分钟后保留测试` 并回车；彻底关闭应用后立即重启 | 重启后列表出现 `保留测试`，相对时间约 5 分钟且继续递减；无覆盖层；随后取消删除，文件为空 |
| E2E-11 | 已到期退出后重启立即响铃 | 输入 `3 秒后过期测试` 并回车；立即彻底退出应用；等待 3.5 秒后重启 | 启动后 `alarm-overlay` 立即出现，标题 `过期测试`；列表对应行在后台为 ringing；按 Enter 完成后为空；数据文件清空 |
| E2E-12 | 取消与空状态 | 输入 `15 分钟后取消测试` 并回车；悬停该行并点击 `cancel-button` | 行立即消失（≤ 立即）；`empty-state` 出现；计时盘回空闲；数据文件中该条消失；无确认弹窗 |
| E2E-13 | 语音夹具正常路径（不自动创建） | 用 `DAYCUE_VOICE_FIXTURE='十分钟后关火'` 启动；点击 `mic-button`；等待输入框值变为 `十分钟后关火` | 聆听中按钮 `aria-pressed="true"` 且 `aria-label="停止语音输入"`；`composer-preview` 显示约 10 分钟后提醒「关火」；夹具自动 `end` 后按钮恢复 `aria-label="开始语音输入"`；列表仍为空（未自动创建）；按 Enter 后创建成功 |
| E2E-14 | 语音混合草稿、立即回车与错误恢复 | 先输入 `20 分钟后`，再以 `DAYCUE_VOICE_FIXTURE='关火'` 启动并点击麦克风，待输入框为 `20 分钟后关火` 后按 Enter；另起一例以 `DAYCUE_VOICE_FIXTURE='!no-audio'` 启动，点击麦克风 | 第一例：输入框合并为 `20 分钟后关火`，预览有效，Enter 后成功创建「关火」；第二例：`composer-error` 显示 `没有检测到可用的麦克风，请检查设备后重试。`，按钮恢复可重试，输入框已有草稿保留，仍可打字创建 |
| E2E-15 | 响铃焦点与推迟（加速夹具） | 以 `DAYCUE_E2E_SNOOZE_MS=2500` 启动；输入 `3 秒后推迟测试` 并回车；等待响铃；先断言默认焦点在 `alarm-complete` 且 `alarm-hint` 为 `按 Enter 完成`；按 `Tab` 聚焦 `alarm-snooze`（断言 `alarm-hint` 变为 `按 Enter 推迟`），按 Enter | 覆盖层暂时消失；列表出现 `推迟测试`，相对时间约 `2 秒后`/`3 秒后`；计时盘圆弧重置为满环并重新倒计时（E2E 加速下读数约 `00:03`/`00:02`；生产环境 5 分钟 / `05:00` 由服务层单测锁定）；约 2.5 秒后再次响铃，焦点回到 `alarm-complete` 且 `alarm-hint` 为 `按 Enter 完成`；直接按 Enter 完成后为空 |
| E2E-16 | 多提醒排队 | 输入 `3 秒后 队列 A` 回车；输入 `4 秒后 队列 B` 回车；等待 A 响铃；等待 B 到期 | 首次卡片标题为 `队列 A`；队列提示出现 `之后还有 1 个，会一个个来`；点击「完成了」后立即显示 `队列 B` 卡片；再完成，列表空、无覆盖层 |
| E2E-17 | 置顶切换与窗口最小尺寸 | 点击 `pin-button`；检查无报错；用 `electronApp.evaluate(({BrowserWindow}) => { const w = BrowserWindow.getAllWindows()[0]; w.setSize(940, 640); ... })` 调整窗口尺寸 | 置顶按钮 `aria-pressed` 在 `false/true` 间切换；940×640 下输入框、麦克风、发送、4 个胶囊、列表/空状态、页脚都可见（boundingBox 在视口内且互不重叠）；无横向滚动条（`document.documentElement.scrollWidth <= clientWidth`） |
| E2E-18 | 损坏存储文件备份后空启动（读取异常降级） | 在启动前向该用例的临时 `DAYCUE_USER_DATA` 写入内容为 `{ not-json` 的 `reminders.json`，然后启动应用 | 应用正常启动不崩溃；`empty-state` 可见、无覆盖层；临时目录中出现 `reminders.corrupt-<epochMs>.json`（内容等于原始损坏文本）；`reminders.json` 不再阻塞后续操作；按 E2E-03 创建「交周报」成功且列表/计时盘正常（证明损坏已被安全隔离） |
| E2E-19 | 保存失败保留草稿与可重试（写入异常降级） | 在启动前于临时 `DAYCUE_USER_DATA` 下创建**目录** `reminders.json.tmp`（使原子写临时文件必然失败，不改产品代码、不依赖只读权限）；启动后输入 `5 分钟后保存失败测试` 并回车；断言失败提示与草稿；删除 `reminders.json.tmp` 目录后再次按 Enter | 首次提交：`composer-error` 显示 `无法保存到本机，请检查磁盘空间或权限后重试。`；输入框仍保留 `5 分钟后保存失败测试`；列表仍空、`empty-state` 仍在、无该提醒显示；`reminders.json` 未被写入该条；移除阻塞后再次按 Enter：错误消失、提醒创建成功并出现在列表（随后取消清理） |

> E2E 的写实断言（精确文案/选择器）以 `contracts/ui-contract.md` 与 `data-model.md` 为准。若某个用例因本机时间/环境（如 IME）无法可靠自动化，必须在 `docs/verification.md` 中记录替代验证方式，不能默默跳过。

---

## 5. 截图与视觉验收（`tests/e2e/screenshots.spec.ts`）

生成到 `docs/screenshots/`（固定命名，供 README 引用与人工评审）：

| 文件 | 状态 |
|------|------|
| `01-idle.png` | 启动后空闲（无提醒、无输入） |
| `02-active.png` | 列表 3 条（如 `20 分钟后关火`、`15 分钟后吃药`、`明早 8 点半交周报`）且计时盘为最近一条倒计时 |
| `03-default-preview.png` | 输入 `交周报` 后的默认 10 分钟预览（未提交） |
| `04-error-preview.png` | 输入 `下周一 9 点开会` 后的错误提示（未提交） |
| `05-listening.png` | 语音聆听中（夹具或测试钩子驱动；显示「正在听…」与按钮状态） |
| `06-alarm.png` | 响铃覆盖层（单条，默认焦点在「完成了」） |
| `07-alarm-queue.png` | 两条同时到点的排队响铃（显示「之后还有 1 个，会一个个来」） |
| `08-min-size.png` | 940×640 最小尺寸（活跃列表） |
| `09-macos-*.png`（条件） | macOS 环境/CI 可运行时生成；本机 Windows 不伪造，缺失时在 verification 记录 |

截图规范：先 `await page.evaluate(() => document.fonts.ready)`；等待 ≥ 300ms 让过渡稳定；使用整页窗口截图（`page.screenshot({ path })`，透明外圈可能呈黑色/透明，以实际为准）。视觉评审要点：文字不截断/不重叠、计时盘居中、焦点环可见、颜色对比、按钮层级、纸感不过度、无溢出滚动条；不达标继续调整样式并重拍，直至通过。

---

## 6. 打包与安装冒烟

### 6.1 Windows（本机可执行）

1. `npm run package:win` → 预期产出 `dist/DayCue-1.0.0-Setup.exe` 与 `dist/win-unpacked/DayCue.exe`。记录安装包大小（`Get-Item dist/DayCue-1.0.0-Setup.exe | Select Length`，目标 ≤ 120MB）与 `dist/win-unpacked/resources` 中字体/资源体积。
2. 快速冒烟可用 `npm run package:dir` 后直接运行 `dist/win-unpacked/DayCue.exe`。
3. 正式冒烟：在干净目录（或新用户配置）运行安装包，完成安装；确认桌面/开始菜单出现 `DayCue` 快捷方式；启动；验证单屏、创建默认/显式提醒、到点系统通知（在 Windows 通知中心允许 DayCue 通知后应显示 `DayCue · 到时间了`，正文 `标题 · HH:mm`）、提示音、点击通知回到应用、完成删除、关闭到托盘、托盘菜单打开/退出、二次启动聚焦已有窗口。
4. 若 Windows Toast 在开发/未安装环境不显示，记录为平台行为，不影响应用内卡片验收；安装版必须验证一次并写入 `docs/verification.md`。
5. 退出托盘 + 卸载干净（保留/删除用户数据由安装器/用户决定）。

### 6.2 macOS（需 macOS 环境或 CI）

```bash
npm ci
npm run typecheck && npm run test
npm run voice:mac          # swiftc 编译 resources/voice/daycue-dictation-macos
npm run build
bash scripts/make-icns.sh  # 依赖 iconutil
CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --mac dmg zip --x64 --arm64
```

预期：`dist/DayCue-1.0.0-x64.dmg`、`dist/DayCue-1.0.0-arm64.dmg` 及对应 `.zip`；未签名/未公证产物在首次打开时需右键 → 打开（或 `xattr -dr com.apple.quarantine /Applications/DayCue.app`）。人工验收清单见 §7。若在 CI 中打包成功但无法运行 GUI，须在 `docs/verification.md` 明确「产物已生成，运行时验收未完成」。

---

## 7. 人工验收清单（尤其 macOS / 真实语音 / 系统通知）

### 7.1 Windows 真实语音与托盘（本机）

- [ ] 首次点击麦克风：PowerShell 语音助手启动（约 0.5–2 秒），按钮进入聆听状态；说「十分钟后关火」→ 文字出现在输入框 → 停顿约 1.5 秒后自动结束（不报错）→ 按 Enter 创建成功。
- [ ] 说「明早八点半提醒我交周报」→ 文本与预览正确；若继续说话（在 1.5 秒内），聆听不提前结束。
- [ ] 不说话等待 15 秒 → 自动结束并显示「没有听到声音，再试一次，或直接输入。」（或机器无麦克风时显示对应 no-audio 文案）。
- [ ] 创建一条 15 秒后提醒并关闭窗口到托盘；到点：应用内卡片出现、提示音可听见、Windows 通知出现；点击通知回到应用。
- [ ] 托盘图标可见，右键/菜单含「打开 DayCue」「退出 DayCue」；退出后进程消失；重启后未到期/已到期提醒恢复正确。
- [ ] 无历史/归档：完成一条后，在 `%APPDATA%\DayCue` 中 `reminders.json` 不包含它，也没有已完成列表。

### 7.2 macOS（有 macOS 环境时逐项执行并记录）

- [ ] 安装/打开未签名或临时签名 `.app`（右键打开/去隔离属性），检查 1120×740 窗口：左上红绿灯可见且不遮挡品牌，日期居中，置顶按钮可用；透明圆角无黑边；最小 940×640 不重叠。
- [ ] 菜单栏图标为模板图标（深色/浅色菜单栏均清晰）；左键点击恢复窗口；右键出现「打开 DayCue」「退出 DayCue」；关闭红绿灯后窗口隐藏但菜单栏图标仍在、Dock 图标仍在，点击 Dock 图标恢复窗口。
- [ ] 权限弹窗：首次点击麦克风触发语音识别/麦克风系统授权（文案来自 Info.plist）；允许后说「十分钟后关火」，文字出现在输入框，停顿 1.5 秒后自动结束，Enter 创建；拒绝权限时显示 `no-permission` 文案并保留文字输入。
- [ ] 系统未提供中文设备端听写时显示 `unavailable` 文案（「这台设备暂时无法使用语音输入，请直接输入。」），不静默失败、不调用在线服务。
- [ ] 到点：应用内卡片出现并聚焦，Dock 图标弹跳，通知中心出现通知（如已授权），提示音可听见；点击通知恢复窗口。
- [ ] 睡眠/唤醒：对运行中的 Mac 睡眠超过短期提醒的到期时间后唤醒，1 秒内出现响铃卡片。
- [ ] 打包：`npm run package:mac` 生成 dmg/zip；记录产物大小、是否签名/公证、Gatekeeper 行为。
- [ ] 将以上结果与未验证项写入 `docs/verification.md`；如某项因环境无法执行，写「未验证」与原因。

### 7.3 真实用户/可用性验证（非自动化，后续）

按 `problem.md` §10 的计划执行 5 人小样本测试；本版无遥测，不收集使用数据。

---

## 8. 小巧高效测量（`docs/verification.md` 记录）

| 指标 | 方法 | 目标（Clarify Q5） |
|------|------|--------------------|
| 冷启动到可交互 | Playwright 启动计时（launch 开始 → 输入框可用且获得焦点），5 次取中位数；或等效外部计时 | ≤ 2.0 秒 |
| Windows 安装包体积 | `dist/DayCue-1.0.0-Setup.exe` 文件大小 | 目标 ≤ 120MB |
| 资源体积 | `out/renderer/assets` 字体/JS 大小；`dist/win-unpacked/resources` 大小 | 记录实测值（无硬指标） |
| 空闲 CPU | 空闲稳定 60 秒（无响铃、无语音）内应用进程 CPU 平均；可用 `app.getAppMetrics()` + 系统计数器交叉验证 | 目标 ≤ 2% |
| 空闲工作集 | 同一 60 秒窗口内主+渲染进程工作集合计 | 目标 ≤ 300MB |
| 网络/语音进程 | 生产构建期间监听网络请求数量；空闲时检查语音辅助进程 | 0 请求、0 语音进程 |
| macOS 构建产物 | CI/本地 `ls -lh dist/*.dmg dist/*.zip` | 记录（无本机实测时不声称达标） |

> 超出目标时按 SC-008 口径记录实测值、差距、原因与后续优化项；不得修改口径或隐去数据。

---

## 9. 常见问题与排查

| 现象 | 可能原因 / 处理 |
|------|-----------------|
| `npm ci` Electron 下载慢/失败 | 检查网络/镜像；本机 `%LOCALAPPDATA%\electron\Cache` 有 33.4.11 缓存；必要时设置 `ELECTRON_MIRROR` |
| `electron-vite` 启动后白屏 | 查看 main 进程 stderr / devtools console；确认 `out/renderer/index.html` 已加载；CSP 是否阻止了 dev 脚本（开发模式 CSP 放宽连接源与 inline preamble，仅本地） |
| 窗口透明区域点击异常/按钮点不到 | 确认按钮 `-webkit-app-region: no-drag`；`.window-frame` 外圈不拦截鼠标（`pointer-events:none` 或仅外壳接收）；E2E 可复现点击 |
| 麦克风按钮一直停在「正在听…」 | 主进程 15 秒无最终结果会报 `no-result`；检查 `voice-bridge` 计时器清理与唯一终止事件；查看 stderr（不含用户文本） |
| 到点没有声音 | 检查系统音量/输出设备；`autoplay-policy` 是否在 ready 前设置；Web Audio 是否创建失败（应静默失败但卡片仍出现）；`DAYCUE_DISABLE_CHIME` 是否被设置 |
| 关闭窗口后应用消失 | 确认 `close` 事件在 `isQuitting=false` 时 `preventDefault()+hide()`；`window-all-closed` 不 `app.quit()`；托盘初始化是否抛错（查看日志） |
| E2E 找不到窗口/关闭卡住 | 使用 `helpers.ts` 的 `closeApp`（`app.evaluate(({app}) => app.quit())` 兜底）；等待 `firstWindow()` 且 `loadFile` 完成（`composer-input` 可见） |
| macOS `swiftc`/`iconutil` 不存在 | 安装 Xcode Command Line Tools；无 macOS 环境时跳过，交付说明记录未验证 |
| 安装包超过 120MB | 记录实际大小与组成（Electron 运行时、字体、其他）；按 B11 精简（字体切片/进一步子集、移除未用资源）；若仍超出按 Q5 口径记录差距与优化项 |

---

## 10. 完成定义（DoD 摘要，供 `tasks.md` / `verification.md` 对照）

1. `spec.md` 的 42 条 FR 全部有实现与对应测试/证据；SC-001–SC-011 在 `docs/verification.md` 逐项列出证据或已记录的边界/差距。
2. `npm run typecheck`、`npm run test`、`npm run build`、`npm run test:e2e`（Windows 本机）全部通过；解析器样例 ≥ 60。
3. `docs/screenshots/` 截图经人工视觉评审通过（含最小尺寸；macOS 截图如环境允许或明确记录缺失）。
4. Windows NSIS 安装包产出并做安装/启动冒烟；`docs/verification.md` 记录体积与启动/空闲资源测量、Windows 通知/真实语音人工结果。
5. macOS：Swift 辅助程序、macOS 打包配置、图标脚本与 CI workflow 完整；有环境时执行并记录，无环境时如实标注未验证项，不伪造通过。
6. 无历史/归档/设置页/网络请求；`README.md` 与 `.specify/` 制品保持同步。
