# Security & Privacy Audit — DayCue 日刻

> **日期**：2026-12-26 · **范围**：Electron 主进程 / preload / 渲染层 / 平台语音辅助程序 / 打包产物（Windows 构建与 NSIS 安装包）；macOS 平台适配做静态核对，运行时未在 macOS 验证。
> **结论**：未发现阻断交付的高危问题；应用为纯本地、离线、最小攻击面设计。残留风险与待改进项见 §5。

## 1. Electron 安全基线

| 控制 | 状态 | 位置 / 证据 |
|------|------|-------------|
| `contextIsolation: true` | 启用 | `src/main/window.ts` `webPreferences` |
| `sandbox: true` | 启用 | 同上；preload 仅使用 `contextBridge` 与 `ipcRenderer`，不引入 Node 模块 |
| `nodeIntegration: false` | 启用 | 同上；源码 grep 仅出现该配置本身 |
| `webSecurity: true` | 启用 | 同上 |
| 导航与新窗口阻止 | 启用 | `setWindowOpenHandler(() => ({ action: 'deny' }))`；`will-navigate` 一律 `preventDefault()` |
| preload 白名单 | 仅暴露契约方法 | `src/preload/index.ts` 暴露 `reminders.{getSnapshot,create,cancel,complete,snooze,onChanged}`、`voice.{start,stop,onEvent}`、`window.{minimize,hide,togglePin}`、`app.getInfo`；不暴露 `ipcRenderer`、`require`、`process` 或任意通道调用；事件回调只收到数据载荷 |
| 生产 CSP | 已注入构建产物 | `electron.vite.config.ts` 的 `daycueCspPlugin` 在 build 时把 CSP 写入 `out/renderer/index.html`（已核对）：`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; media-src 'none'; object-src 'none'; base-uri 'none'; frame-src 'none'` |
| CSP 说明 | 已知取舍 | `style-src 'unsafe-inline'` 用于 React 内联 `style`（计时盘旋钮 transform、进度等）；`script-src` 不含 `unsafe-inline`/`unsafe-eval`，无远程源；`img-src data:` 用于纸感噪点 data URI；`font-src data:` 兼容字体加载。开发模式（`electron-vite dev`，仅加载本机 localhost）不注入 CSP meta 以保留 HMR；不属于分发产物 |

## 2. IPC 输入校验与错误边界

- `reminders:create`：非字符串 → `invalid_request`；字符串由主进程 `parseReminderInput(text, now)` 重新解析并校验长度/24 小时边界；不信任渲染进程传入的时间、标题或到期值。
- `reminders:cancel/complete/snooze`：`id` 必须为 1–64 字符的非空字符串；否则 `invalid_request`；未知/竞态 id 返回规范错误码，不崩溃。
- 所有业务状态与文件 I/O 仅在主进程；渲染层无 Node 能力。IPC handler 捕获意外异常返回 `store_error`，不让 rejection 穿透。
- 渲染层 `window.daycue` 缺失时显示只读错误页；`app:info` 失败时静默回退（`chimeEnabled` 默认 true；语音按钮点击由主进程返回 `unavailable`）。
- 通知内容仅来自已解析的提醒标题/时间；点击通知只恢复窗口，不执行确认/删除。

## 3. 数据与隐私

| 项目 | 实现 | 证据 |
|------|------|------|
| 数据位置 | 仅 `app.getPath('userData')/reminders.json`；测试/E2E 的 `DAYCUE_USER_DATA` 覆盖仅在 `DAYCUE_E2E=1` 生效 | `src/main/platform.ts`、`src/main/index.ts`、`contracts/ipc-contract.md` §8 |
| 状态最小化 | 仅 `scheduled` / `ringing`；无已完成、历史、归档、回收站或删除标记；完成即物理删除 | `src/shared/reminders.ts`、`data-model.md` |
| 原子写 | 同目录 `.tmp` → rename；失败清理仅删除临时**文件**，不删除目录或用户数据 | `src/main/store.ts` |
| 损坏恢复 | 原文件备份为 `reminders.corrupt-<epochMs>.json`（同名追加 `-1`…），再写入空/清洗后的 store；不崩溃 | `src/main/store.ts`、E2E-18 |
| 写入失败 | 返回 `store_error`，保留草稿、不显示未保存提醒、可重试；`reminders.json.tmp` 为目录时不删除目录 | E2E-19、`tests/unit/store.test.ts` |
| 网络请求 | 应用代码无 `fetch`/`XMLHttpRequest`/`WebSocket`/`sendBeacon`；无遥测/更新/分析 SDK；测量与 E2E-01 采集期间外部 HTTP(S) 请求数为 0 | 源码 grep、`docs/measurements.md`、E2E-01 |
| 录音 | 不录音、不落盘、不上传；语音辅助程序只输出文字 JSON 行；辅助程序仅在 `voice:start` 后启动并在结束/超时/失败/退出时被终止 | `src/main/voice-bridge.ts`、`contracts/voice-protocol.md`、单元测试、空闲语音进程测量 0 |
| 在线语音 | 不使用第三方在线语音；macOS 辅助程序要求设备端识别，不支持则返回 `unavailable`；Windows 使用系统本地 `System.Speech` | `resources/voice/*`、`voice-protocol.md` |
| 日志 | 日志不包含提醒标题、草稿或识别文本；store/service/notifier/voice-bridge 只记录通用事件；`console.warn` 仅用于错误类别 | 源码 grep（仅 `src/main/index.ts` 的 logger 使用 `console.warn`）；单元测试断言警告不含标题；voice-bridge 忽略 stderr |
| 辅助程序输入 | Windows PowerShell 辅助程序每次会话启动、无用户输入拼接（不把提醒文本/语音文本写入脚本）；macOS Swift 辅助程序直接调用系统框架 | `resources/voice/`、`src/main/voice-bridge.ts` |
| 开发依赖 | 所有 npm 包均在 `devDependencies`，打包仅含 `out/**` 与 `package.json`；`app.asar` 约 9.77 MB、`node_modules` 不进入安装包 | 打包日志、`docs/measurements.md` |

## 4. 验证命令与结果

| 检查 | 命令 / 方法 | 结果 |
|------|-------------|------|
| 生产 CSP 存在 | `Select-String out\renderer\index.html -Pattern 'Content-Security-Policy'` | 存在且与配置一致 |
| 渲染层网络 API | 源码 grep `fetch(|XMLHttpRequest|WebSocket|sendBeacon` | 0 处 |
| `nodeIntegration` | 源码 grep | 仅 `window.ts` 中 `nodeIntegration: false` |
| 运行时依赖审计 | `npm audit --omit=dev --json` | 0 个漏洞（无 production dependencies） |
| 外部请求 | `docs/measurements.md`（打包应用启动 + 60 秒空闲） | 0 条 |
| 空闲语音辅助进程 | `docs/measurements.md` | 0 |
| 存储降级 | E2E-18（损坏 JSON → 备份 + 空启动）、E2E-19（写失败 → 错误 + 草稿保留 + 重试成功） | 通过 |
| 提醒日志脱敏 | `tests/unit/store.test.ts`（损坏备份/清洗日志不含标题） | 通过 |
| 打包资源 | `dist/win-unpacked/resources`：`app.asar`、`voice/`、托盘图标；无源码/测试/开发依赖 | 已核对 |

## 5. 残留风险与后续改进

1. **Electron 33.4.11 版本较旧**：为复用本机缓存、降低首版构建风险而固定；Chromium 130 后续安全补丁不再包含。应用不加载任何远程内容、有严格 CSP、`sandbox` 开启，攻击面很小；仍建议在后续维护窗口升级到受支持的 Electron 版本并复跑 `npm run verify` 与打包冒烟（升级步骤：修改 `package.json` 精确版本 → `npm install` → 全量测试 → 重跑测量与安装包冒烟）。
2. **未签名产物**：Windows 安装包未做 Authenticode 签名（SmartScreen 可能提示）；macOS 使用 `identity: null` 未签名/未公证（Gatekeeper 需右键打开）。正式分发前应配置代码签名与 Apple 公证（`docs/verification.md` 记录状态）。
3. **开发模式无 CSP meta**：仅 `electron-vite dev` 的本机 localhost 页面；生产构建已注入。不要把开发服务器暴露到非回环地址。
4. **`style-src 'unsafe-inline'`**：为 React 内联样式保留；不存在 `script-src` 放宽。若未来移除内联样式可进一步收紧。
5. **系统语音辅助程序**：Windows `System.Speech` 依赖系统听写组件与本地音频设备；macOS 设备端识别/TCC 权限未在本机验证。语音数据仅在本地处理；辅助程序 stderr 不进入日志/UI。
6. **强制颜色/高对比度模式**未专项适配（与无障碍审计一致）。
7. **Electron 内置网络栈**无法从二进制层面移除（Chromium/DevTools）；应用代码不发起请求，CSP `connect-src 'self'` 与 E2E 收集器构成约束。
8. **测试/E2E 环境开关**：`DAYCUE_E2E=1` 才允许 `DAYCUE_USER_DATA`、语音夹具与加速推迟覆盖；生产分发未设置该变量，`docs/verification.md`/源码可核对。`DAYCUE_DISABLE_NATIVE_NOTIFY`/`DAYCUE_DISABLE_TRAY`/`DAYCUE_DISABLE_CHIME` 只影响诊断行为，不影响数据安全。
