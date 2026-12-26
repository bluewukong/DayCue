# Contract — Preload / IPC 接口

> **Feature**：`001-ephemeral-reminders` · **阶段**：Plan Phase 1 · **状态**：等待人工确认 Plan
> **规范来源**：`spec.md` FR-001…FR-042、`data-model.md`、`research.md` Part B §B5
> **实现位置**：通道与类型在 `src/shared/ipc.ts`；主进程 handler 在 `src/main/index.ts`（或 `ipc.ts`）；preload 在 `src/preload/index.ts`；渲染进程全局声明在 `src/preload/index.d.ts`。

---

## 1. 安全边界（不可协商）

- `BrowserWindow.webPreferences`：`contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`、`spellcheck: false`。
- preload **仅**通过 `contextBridge.exposeInMainWorld('daycue', api)` 暴露下表方法；不暴露 `ipcRenderer`、`ipcMain`、`require`、`process`、`fs`、`shell` 或任意字符串通道调用。
- 渲染进程无 Node 能力；所有文件、托盘、通知、子进程、时钟调度、语音均在主进程。
- 主进程每个 `ipcMain.handle` 必须校验参数类型与长度；非法参数返回 `invalid_request` 错误（不抛未捕获异常、不崩溃）。
- `webContents.setWindowOpenHandler(() => ({ action: 'deny' }))`；`will-navigate` 阻止导航离开应用页面；无远程内容。

---

## 2. 通道清单

| 通道 | 方向 / 模式 | 参数 | 返回 / 载荷 |
|------|-------------|------|-------------|
| `reminders:get` | renderer → main / invoke | 无 | `ReminderSnapshot` |
| `reminders:create` | invoke | `text: string` | `CreateReminderResult` |
| `reminders:cancel` | invoke | `id: string` | `ActionResponse` |
| `reminders:complete` | invoke | `id: string` | `ActionResponse` |
| `reminders:snooze` | invoke | `id: string` | `ActionResponse` |
| `reminders:changed` | main → renderer / send | — | `ReminderSnapshot` |
| `voice:start` | invoke | 无 | `VoiceStartResult` |
| `voice:stop` | invoke | 无 | `{ ok: true }` |
| `voice:event` | main → renderer / send | — | `VoiceEvent` |
| `window:minimize` | send | 无 | 无 |
| `window:hide` | send | 无 | 无（关闭按钮；隐藏到托盘/菜单栏） |
| `window:toggle-pin` | invoke | 无 | `boolean`（切换后的置顶状态） |
| `app:info` | invoke | 无 | `AppInfo` |

> 不使用 `ipcRenderer.sendSync`；不提供通用 `invoke` 透传。`window:minimize`/`window:hide` 为单向消息，preload 返回 `void`。

---

## 3. `window.daycue` API 类型

```ts
// src/shared/ipc.ts（main / preload / renderer 共用）
import type {
  ActionResponse, AppInfo, CreateReminderResult, ReminderSnapshot,
  VoiceEvent, VoiceStartResult
} from './types';

export const IPC = {
  remindersGet: 'reminders:get',
  remindersCreate: 'reminders:create',
  remindersCancel: 'reminders:cancel',
  remindersComplete: 'reminders:complete',
  remindersSnooze: 'reminders:snooze',
  remindersChanged: 'reminders:changed',
  voiceStart: 'voice:start',
  voiceStop: 'voice:stop',
  voiceEvent: 'voice:event',
  windowMinimize: 'window:minimize',
  windowHide: 'window:hide',
  windowTogglePin: 'window:toggle-pin',
  appInfo: 'app:info',
} as const;

export interface DayCueApi {
  readonly platform: 'win32' | 'darwin' | 'other'; // preload 由 process.platform 映射，供首帧布局使用
  reminders: {
    getSnapshot(): Promise<ReminderSnapshot>;
    create(text: string): Promise<CreateReminderResult>;
    cancel(id: string): Promise<ActionResponse>;
    complete(id: string): Promise<ActionResponse>;
    snooze(id: string): Promise<ActionResponse>;
    onChanged(listener: (snapshot: ReminderSnapshot) => void): () => void;
  };
  voice: {
    start(): Promise<VoiceStartResult>;
    stop(): Promise<{ ok: true }>;
    onEvent(listener: (event: VoiceEvent) => void): () => void;
  };
  window: {
    minimize(): void;
    hide(): void;
    togglePin(): Promise<boolean>;
  };
  app: {
    getInfo(): Promise<AppInfo>;
  };
}

// 渲染进程全局声明（src/preload/index.d.ts）
declare global {
  interface Window { daycue: DayCueApi; }
}
```

**Preload 实现约定**：
- `onChanged(listener)`：内部 `ipcRenderer.on(IPC.remindersChanged, (_e, snapshot) => listener(snapshot))`，返回 `() => ipcRenderer.removeListener(...)`；回调只收到 `snapshot`，不暴露 `event`。`voice.onEvent` 同理。
- `platform` 映射：`process.platform === 'win32' ? 'win32' : process.platform === 'darwin' ? 'darwin' : 'other'`。
- 所有 `invoke` 直接把 `ipcRenderer.invoke(channel, ...args)` 的 Promise 返回；不吞异常（preload 不做业务判断）。

---

## 4. 类型定义（与 `src/shared/types.ts` 一致）

```ts
type ReminderStatus = 'scheduled' | 'ringing';
type TimeSource = 'explicit' | 'default';

interface Reminder {
  id: string;
  title: string;
  dueAt: number;
  createdAt: number;
  timerStartedAt: number;
  status: ReminderStatus;
  snoozeCount: number;
  timeSource: TimeSource;
}

interface ReminderSnapshot {
  reminders: Reminder[];
  now: number;
}

type ParserErrorCode =
  | 'empty' | 'incomplete_time' | 'unsupported_time' | 'too_far'
  | 'past' | 'invalid_time' | 'input_too_long' | 'title_too_long';
type CreateErrorCode = ParserErrorCode | 'store_error' | 'invalid_request';

type CreateReminderResult =
  | { ok: true; reminder: Reminder; snapshot: ReminderSnapshot }
  | { ok: false; error: { code: CreateErrorCode; message: string } };

type ActionErrorCode = 'not_found' | 'already_ringing' | 'not_ringing' | 'store_error' | 'invalid_request';

type ActionResponse =
  | { ok: true; snapshot: ReminderSnapshot; reminder?: Reminder }
  | { ok: false; error: { code: ActionErrorCode; message: string } };

type VoiceErrorCode =
  | 'no-audio' | 'no-permission' | 'unavailable' | 'no-result'
  | 'network' | 'too-long' | 'unknown';

type VoiceEvent =
  | { type: 'ready'; mode: 'windows' | 'macos' }
  | { type: 'hypothesis'; text: string }
  | { type: 'result'; text: string; confidence?: number }
  | { type: 'error'; code: VoiceErrorCode; message: string }
  | { type: 'end' };

type VoiceStartResult =
  | { ok: true; mode: 'windows' | 'macos' }
  | { ok: false; error: { code: VoiceErrorCode; message: string } };

interface AppInfo {
  platform: 'win32' | 'darwin' | 'other';
  version: string;               // app.getVersion()
  voiceMode: 'windows' | 'macos' | 'none';
  isPackaged: boolean;
  isE2E: boolean;                // 仅测试环境为 true；生产恒为 false
  chimeEnabled: boolean;         // DAYCUE_DISABLE_CHIME !== '1'（测试/诊断可静音，默认 true）
  frame?: 'custom' | 'mac';      // 可选：渲染标题栏布局提示（win=custom, darwin=mac）
}
```

> 注：`CreateReminderResult.ok === false` 的 `code: 'empty'` 仅在直接调用 IPC 时出现；界面层不会为空白/纯标点输入调用 `create`。

---

## 5. 方法语义与不变量

### 5.1 `reminders.getSnapshot()`
- 返回当前规范快照（深拷贝/结构化克隆）；任何时刻可调用。
- 渲染进程启动顺序建议：先注册 `onChanged`，再调用 `getSnapshot()`；若 `getSnapshot` 尚未返回时已收到 `reminders:changed`，忽略该次 `getSnapshot` 结果，避免旧快照覆盖新推送。主进程在每次**成功变更**后发送 `reminders:changed`（含 `init` 后无需单独推送；首次由 getSnapshot 拉取）。
- `now` 为生成快照时的 `Date.now()`。

### 5.2 `reminders.create(text)`
- 主进程校验：`typeof text === 'string'` 且（按原样）长度上限保护（例如 > 2000 码点直接 `input_too_long`；最终以解析器 120 码点规则为准）；非字符串 → `invalid_request`。
- 主进程以**自身 `now()`** 重新执行 `parseReminderInput(text, now)`，不信任渲染进程传入的任何时间或标题。
- 解析失败：返回 `{ok:false, error:{code,message}}`，不写入存储、不广播；文案精确按 `data-model.md` §4.3。
- 解析成功：按 `data-model.md` §4.2 生成 `Reminder`；在内存集合中加入并**保存成功后**再提交内存、广播 `reminders:changed`、更新托盘提示；返回 `{ok:true, reminder, snapshot}`。
- 保存失败：回滚内存、不广播、返回 `store_error`。
- 幂等/重复提交由渲染进程 `isSubmitting` 门闩保证；主进程不按文本去重（同文本可分别创建在不同时刻，符合用户意图）。
- 并发调用按 IPC 到达顺序串行处理（Node 单线程；保存同步），不会产生交错状态。

### 5.3 `reminders.cancel(id)`
- 校验 `id` 非空字符串（≤64），否则 `invalid_request`。
- 处理前先 `tick(now)`（把刚到期者转 ringing 并触发响铃）；若 `id` 已为 ringing 或不存在：
  - 不存在 → `{ok:false, error:{code:'not_found', ...}}`（不改变状态）。
  - 已 ringing → `{ok:false, error:{code:'already_ringing', ...}}`，快照已通过 tick 广播（若刚转 ringing）。
- 仅当 `status === 'scheduled'` 且 `dueAt > now` 才可删除；保存成功后更新内存、广播、返回 `{ok:true, snapshot}`；保存失败返回 `store_error`。

### 5.4 `reminders.complete(id)`
- 校验 `id` 同上。
- 先 `tick(now)`；若不存在 → 幂等成功 `{ok:true, snapshot}`（不创建任何东西）。
- 若存在且 `status === 'scheduled'` → `{ok:false, error:{code:'not_ringing', ...}}`（UI 只在响铃卡片调用 complete；异常调用不删除）。
- 若 `status === 'ringing'` → 从集合删除并保存；成功后广播、返回 `{ok:true, snapshot}`；保存失败 → 保留 ringing、不广播、返回 `store_error`（不幂等视为成功）。
- 重复调用（已删除后再次调用）→ 幂等成功，无副作用；不影响其他提醒。

### 5.5 `reminders.snooze(id)`
- 校验 `id` 同上；先 `tick(now)`。
- 仅当 `status === 'ringing'` 时：`snoozeMs = isE2E ? sanitizeSnoozeOverride() : SNOOZE_MS`（生产 `300000`；`DAYCUE_E2E_SNOOZE_MS` 仅当 `DAYCUE_E2E === '1'` 且为 500–60000 的整数时生效，否则回退 300000）；应用 `snoozeReminder` 得到新 `dueAt = now + snoozeMs`、`timerStartedAt = now`、`status='scheduled'`、`snoozeCount+1`；保存成功后按新 `dueAt` 重排、广播、返回 `{ok:true, snapshot, reminder}`；保存失败 → 保留 ringing、返回 `store_error`。
- 不存在 → `not_found`；已是 `scheduled` → `not_ringing`（双击第二次走此分支，UI 静默忽略并采用快照）。
- 不受创建时 24 小时限制；不设最大次数；不修改 `timeSource`。

### 5.6 `reminders:changed` 事件
- 载荷 `ReminderSnapshot`；触发时机：成功的 create/cancel/complete/snooze、tick 新响铃、以及 `tick` 重试保存成功（如有需要）。初始化不广播（由 `getSnapshot` 拉取）。
- 渲染进程应用快照时总是整体替换本地 `reminders`，不合并旧数组。

### 5.7 `voice.start()` / `voice.stop()` / `voice:event`
详见 [voice-protocol.md](./voice-protocol.md)。要点：
- `voice.start()` 立即返回 `{ok:true, mode}`（已开始启动）或 `{ok:false, error}`（模式不可用/已有无法启动的错误）；后续生命周期通过 `voice:event` 传递（`ready`、`hypothesis`、`result`、终止 `error`/`end`）。
- `voice.stop()` 总是返回 `{ok:true}`；若存在会话，主进程会确保发出终止事件（若尚未发出）；无会话时 no-op。
- 同一时刻只允许一个会话；在旧会话终止前再次 `start()` 会先终止旧会话（发出 `end`）再开启新会话。
- 所有事件只发给当前主窗口的 `webContents`；窗口销毁/重载时自动终止会话。

### 5.8 窗口控制
- `window.minimize()`：主进程 `win.minimize()`；窗口不存在时忽略。
- `window.hide()`：`win.hide()`（不销毁、不退出、不停止 service）；等价于点击关闭按钮。
- `window.toggle-pin()`：`const next = !win.isAlwaysOnTop(); win.setAlwaysOnTop(next, process.platform === 'darwin' ? 'floating' : 'normal'); return next;`；不持久化；窗口不存在时返回 `false`。
- 主进程 `win.on('close')`、`before-quit`、`window-all-closed`、`activate` 行为见 Plan §B7；与 `window.hide()` 配合保证关闭不退出。

### 5.9 `app.getInfo()`
- 返回 `{platform, version, voiceMode, isPackaged, isE2E, chimeEnabled, frame}`；启动时调用一次；`chimeEnabled = process.env.DAYCUE_DISABLE_CHIME !== '1'`；`voiceMode` 判定：
  - Windows 且存在 `resources/voice/windows-dictation.ps1` → `'windows'`；文件缺失 → `'none'`。
  - macOS（darwin）→ 恒为 `'macos'`（不因辅助程序二进制是否已编译而改变）；若 `resources/voice/daycue-dictation-macos` 缺失或不可执行，`voice.start()` 返回 `{ok:false, error:{code:'unavailable', message:'这台设备暂时无法使用语音输入，请直接输入。'}}`（或经事件发送同一错误），由渲染层统一展示；这样渲染层不必区分辅助程序是否存在。
  - 其它平台 → `'none'`。
- 测试夹具模式（`DAYCUE_E2E=1` 且 `DAYCUE_VOICE_FIXTURE` 非空）：`voiceMode` 返回 `'windows'`（即使非 Windows 测试机），使渲染层走真实语音 UI 状态机；`isE2E: true`。

---

## 6. 错误码与文案（canonical / 精确）

| 范围 | `code` | `message` |
|------|--------|-----------|
| 创建 | `empty` | `请输入提醒内容。`（UI 不展示） |
| 创建 | `incomplete_time` | `要写明几点，比如「明早 8 点」。` |
| 创建 | `unsupported_time` | `只支持 24 小时内的具体时间，比如「明天 9 点」或「20 分钟后」。` |
| 创建 | `too_far` | `DayCue 只记 24 小时内的事，这个提醒太远了。` |
| 创建 | `past` | `这个时间已经过去了，换一个 24 小时内的未来时间吧。` |
| 创建 | `invalid_time` | `这个时间看起来不太对，换一个具体时间试试。` |
| 创建 | `input_too_long` | `提醒内容最多 120 个字符，请缩短一些。` |
| 创建 | `title_too_long` | `提醒标题最多 60 个字符，请缩短一些。` |
| 创建/动作 | `store_error` | `无法保存到本机，请检查磁盘空间或权限后重试。` |
| 通用 | `invalid_request` | `请求格式不正确，请重试。` |
| 动作 | `not_found` | `这条提醒已经不存在了。` |
| 动作 | `already_ringing` | `这条提醒已经到点了，请先处理响铃。` |
| 动作 | `not_ringing` | `这条提醒当前不在响铃状态。` |

> 以上文案由主进程生成并随错误返回；渲染进程不得自行改写主进程错误文案（UI 可另加不改变文本的图标/颜色/前缀如「无法添加：」——最终展示需与 E2E 断言匹配；推荐直接展示 `message`）。

---

## 7. 渲染进程对错误码的消费约定

| 调用 | 成功 | `store_error` | 其他错误 |
|------|------|---------------|----------|
| `create` | 清空草稿、保持焦点、应用返回快照 | 保留草稿，状态行/提示显示 `message` | 保留草稿，显示 `message`（通常因预览与提交间边界变化） |
| `cancel` | 应用快照 | toast 显示 `message` | `not_found`/`already_ringing` 不 toast；采用快照（到点会由事件驱动） |
| `complete` | 应用快照（叠加层切下一条/关闭） | toast + 保持响铃卡片可重试 | `not_ringing`/`not_found` 采用快照（通常不会出现） |
| `snooze` | 应用快照 | toast + 保持响铃卡片可重试 | `not_found`/`not_ringing` 静默采用快照（双击竞态） |
| `voice.start` | 进入 `starting`，等待 `voice:event` | — | 进入 `idle`，显示 `error.message`（不丢草稿） |

---

## 8. 环境变量（仅测试/运维使用）

| 变量 | 生效条件 | 作用 |
|------|----------|------|
| `DAYCUE_E2E` | 始终可读 | `'1'` 表示 E2E 测试模式（开启测试夹具与隔离覆盖） |
| `DAYCUE_USER_DATA` | `DAYCUE_E2E === '1'` | 覆盖 `app.getPath('userData')`（必须在加载 store 前 `app.setPath`） |
| `DAYCUE_DISABLE_NATIVE_NOTIFY` | 任意（测试/诊断） | `'1'` 时跳过原生 `Notification`，其余逻辑不变 |
| `DAYCUE_DISABLE_TRAY` | 任意（测试/诊断） | `'1'` 时跳过托盘/菜单栏创建，其余逻辑不变 |
| `DAYCUE_VOICE_FIXTURE` | `DAYCUE_E2E === '1'` | 正常文本或 `!code\|message`；替代真实语音辅助程序（见 voice-protocol） |
| `DAYCUE_VOICE_FIXTURE_AUTO_END_MS` | `DAYCUE_E2E === '1'` | 夹具发完 `result` 后自动发 `end` 的延迟（默认 `80`，上限 `5000`） |
| `DAYCUE_E2E_SNOOZE_MS` | `DAYCUE_E2E === '1'` | 覆盖响铃后的推迟时长（500–60000 整数，默认回退 `300000`） |
| `DAYCUE_DISABLE_CHIME` | 任意（测试/诊断） | `'1'` 时不播放 Web Audio 铃声（不影响 UI 状态） |

> 生产环境（`DAYCUE_E2E !== '1'`）忽略 `DAYCUE_USER_DATA`、`DAYCUE_VOICE_FIXTURE`、`DAYCUE_VOICE_FIXTURE_AUTO_END_MS`、`DAYCUE_E2E_SNOOZE_MS`；`DAYCUE_E2E` 本身不在生产启动脚本设置。E2E 启动时通过 `_electron.launch({ env })` 注入。

---

## 9. 契约测试清单（供 tasks / E2E 引用）

- [ ] `window.daycue` 仅包含 §3 列出的键与函数；`window.require`/`window.process` 不存在。
- [ ] `reminders.create` 非字符串参数返回 `invalid_request`；超 120 码点返回 `input_too_long`；「25 小时后」返回 `too_far`；「下周一 9 点开会」返回 `unsupported_time`；「明早提醒我交周报」返回 `incomplete_time`；「今晚 8 点」在 20:30 返回 `past`；「交周报」成功且 `timeSource==='default'`、`dueAt-createdAt===600000`；「20 分钟后关火」成功且 `title==='关火'`、`timeSource==='explicit'`。
- [ ] `cancel` 对刚到期提醒返回 `already_ringing` 且不删除；`complete` 对不存在 id 返回 `ok:true`；`complete` 对 scheduled 返回 `not_ringing`；`snooze` 对 scheduled 返回 `not_ringing`；成功推迟后 `dueAt - timerStartedAt === 300000`（非 E2E）且 `snoozeCount` 递增。
- [ ] 成功 create/cancel/complete/snooze 后触发一次 `reminders:changed`；失败操作不触发。
- [ ] `reminders:changed` 快照按 `dueAt → createdAt → id` 排序。
