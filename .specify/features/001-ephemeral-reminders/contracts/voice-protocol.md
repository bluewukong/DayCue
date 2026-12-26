# Contract — Voice Bridge 与平台听写协议

> **Feature**：`001-ephemeral-reminders` · **阶段**：Plan Phase 1 · **状态**：等待人工确认 Plan
> **规范来源**：`spec.md` FR-013…FR-017、FR-042；`research.md` Part B §B6；`data-model.md` §9
> **实现位置**：主进程 `src/main/voice-bridge.ts`；平台辅助程序 `resources/voice/windows-dictation.ps1`、`resources/voice/macos-dictation.swift`；渲染进程 `src/renderer/src/hooks/useVoiceInput.ts`、`src/renderer/src/lib/voiceText.ts`；共享类型/文案 `src/shared/voice.ts`。

---

## 1. 角色与不可协商约束

- **主进程 `VoiceBridge`** 是语音会话的权威：启动/终止辅助程序（或测试夹具）、计时（1.5 秒自动结束 / 15 秒无最终结果超时）、规范化错误、保证每个会话**恰好一个终止事件**。
- **渲染进程** 只通过 `voice:event` 更新 UI 状态；不直接访问麦克风、不调用 `getUserMedia`、不调用 Web Speech API，也不加载远程语音服务。
- 不保存录音；辅助程序仅在会话期间运行（空闲时无语音进程）；任何失败都不丢失草稿且不崩溃。
- **不使用** Electron/Chromium 内置 Web Speech API（可能依赖在线服务与密钥）作为降级；平台无可用辅助程序时返回 `unavailable` 并保留文字输入。
- 同一时刻最多一个活动会话。新 `start()` 会先终止旧会话（发出其 `end`，若尚未终止），再创建新会话。

---

## 2. `voice:start` / `voice:stop` 与 `voice:event`

### 2.1 启动结果

```ts
type VoiceStartResult =
  | { ok: true; mode: 'windows' | 'macos' }
  | { ok: false; error: { code: VoiceErrorCode; message: string } };
```

- `ok: true` 表示会话已受理（辅助程序可能尚未就绪；随后必有 `ready` 或终止事件）。
- 立即失败（返回 `ok:false`，不产生事件）的情形：
  - 平台无可用语音模式（`voiceMode === 'none'` 且非夹具）→ `unavailable`。
  - 辅助程序文件缺失但平台为 `windows`/`macos`？**约定**：Windows 缺少 `resources/voice/windows-dictation.ps1` 时 `voiceMode='none'`；macOS 平台即使二进制缺失也 `voiceMode='macos'`，此时 `start()` 返回 `{ok:false, error:{code:'unavailable', ...}}`。其它未知原因启动失败 → `unavailable`。
- 测试夹具模式（`DAYCUE_E2E=1` 且 `DAYCUE_VOICE_FIXTURE` 非空）：`voiceMode` 在 `app:info` 中视为 `'windows'`；`start()` 返回 `{ok:true, mode:'windows'}` 并按 §4 注入事件（即使测试机是 darwin/linux）。

### 2.2 事件（主进程 → 渲染进程）

```ts
type VoiceEvent =
  | { type: 'ready'; mode: 'windows' | 'macos' }         // 辅助程序已就绪，可开始聆听
  | { type: 'hypothesis'; text: string }                 // 临时识别文字（不写入草稿）
  | { type: 'result'; text: string; confidence?: number }// 最终识别结果（追加到草稿）
  | { type: 'error'; code: VoiceErrorCode; message: string } // 终止事件
  | { type: 'end' };                                     // 终止事件（正常/手动结束）
```

- 每个会话的事件顺序契约：`[ready, (hypothesis|result)*, (error|end)]`；`ready` 之后才可能有 `hypothesis`/`result`；**恰好一个终止事件**（`error` 或 `end`），终止事件之后不得再为该会话发送任何事件（主进程忽略迟到数据）。
- `result.text` 与 `hypothesis.text` 均经 `String(...)` 且去除首尾空白；空字符串事件被丢弃（不重置/启动计时）；不做语言翻译或标点改写（仅由辅助程序/系统输出）。
- 手动 `voice:stop`：主进程立即终止辅助程序（如存在），若尚未发终止事件则发送 `{type:'end'}`。`stop` 永远返回 `{ok:true}`；无会话时为 no-op，不发送事件。
- 窗口销毁/重载/应用退出：主进程终止会话并清理计时器，不向已销毁的 webContents 发送事件。

### 2.3 时序规则（主进程，使用真实计时器；测试可注入 fake timers）

定义：`T_NO_FINAL = 15_000 ms`，`T_SILENCE = 1_500 ms`。

| 时刻/事件 | 行为 |
|-----------|------|
| `start()` | 创建会话 `sid`；启动 `noFinalTimer = setTimeout(15s)`；记录 `hasFinal=false`；启动辅助程序/夹具。 |
| 收到 `ready` | 转发 `ready`（不改变两个计时器）。 |
| 收到 `hypothesis`（尚无 `hasFinal`） | 转发；**不重置** `noFinalTimer`。 |
| 收到 `hypothesis`（`hasFinal=true`） | 转发；重置 `autoEndTimer = setTimeout(1.5s)`（清除旧计时器）。 |
| 收到 `result` | `hasFinal=true`；清除 `noFinalTimer`；转发 `result`；重置 `autoEndTimer = setTimeout(1.5s)`。 |
| `noFinalTimer` 到期（15s 内无任何 `result`） | 终止辅助程序；发 `error{code:'no-result', message:canonical}`；标记终止；清理。即使已有 `hypothesis` 也按此处理。 |
| `autoEndTimer` 到期（首个 `result` 后 1.5s 内无新活动） | 正常结束：终止辅助程序；发 `{type:'end'}`；标记终止；清理。 |
| 辅助程序输出 `error` 行 | 终止辅助程序（若仍在）；映射为 canonical `VoiceErrorCode` + `message`；发终止 `error`。 |
| 辅助程序在无终止事件的情况下退出（`close` 事件、stdout 已排空） | 发终止 `error{code:'unavailable', message:canonical}`。 |
| `spawn` 失败（ENOENT/EACCES 等） | 发终止 `error{code:'unavailable', message:canonical}`（`start()` 可先返回 `ok:true`，错误通过事件异步到达；若启动前已知不可用则 `start()` 直接返回 `ok:false`）。 |
| 手动 `stop()` 或新 `start()` 替换旧会话 | 立即终止旧辅助程序/夹具计时器；若旧会话无终止事件 → 发 `{type:'end'}`。 |

**边界约定**：
- 计时器回调与子进程 `close` 事件的竞态：所有终止路径统一经 `finishSession(sid, terminalEvent)`；若 `sid !== currentSessionId` 或已终止则直接忽略；保证唯一终止事件。
- `result` 之后 1.5 秒内到达的 `hypothesis` **或** `result` 都算「新的语音活动」并重置 `autoEndTimer`（依据 FR-013；E2E/单测覆盖）。
- 15 秒上限只从 `start()` 起算，不因 `hypothesis` 延长；首个 `result` 后由 1.5 秒规则接管。
- `confidence` 可缺省；透传辅助程序数值（0–1），渲染层不依赖。

---

## 3. 平台辅助程序协议（stdout JSON Lines）

### 3.1 通用约定

- 辅助程序以 **UTF-8 无 BOM** 向 stdout 按行输出单个 JSON 对象（每行一个，行尾 `\n`，不允许多行/额外日志）；所有日志/诊断写 stderr（主进程默认丢弃或仅保留不含用户文本的简短诊断）。
- 首行必须是 `ready` 或 `error`；只有 stdout 行会被解析，stderr 不参与协议。单行上限 64KB；非法 JSON 行忽略并记录无文本日志。
- 辅助程序不自行实现 1.5s 自动结束或 15s 超时（由主进程统一计时并终止子进程）；辅助程序只需持续输出事件直到被终止或发生错误。
- 辅助程序在 stdin 关闭或收到终止信号时退出；主进程通过 `child.kill()` 终止，并在退出后清理引用。

**stdout 事件格式（辅助程序 → 主进程）**：

```json
{"type":"ready","locale":"zh-CN"}
{"type":"hypothesis","text":"十分钟后关火"}
{"type":"result","text":"十分钟后关火","confidence":0.86}
{"type":"error","code":"no-audio"}
```

- 允许的 `error.code`（辅助程序原始码）：`no-audio`、`no-permission`、`unavailable`、`network`、`unknown`（`no-result` 由主进程定时器产生，不由辅助程序发送；辅助程序若发送 `no-result` 也映射为 `no-result`）。
- 主进程将 `code` 规范化为 canonical 文案（§5）；未知 code → `unknown`。辅助程序可附带 `message`，但**不直接展示给用户**（避免平台差异文案；测试夹具同）。

### 3.2 Windows 辅助程序（`resources/voice/windows-dictation.ps1`）

- 启动命令：`powershell.exe -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File <script>`；`windowsHide: true`；不要求管理员权限。
- 关键实现约束：
  - 设置 `$ErrorActionPreference='Stop'`、`$ProgressPreference='SilentlyContinue'`；`[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)`；仅用 `[Console]::Out.WriteLine($json)` + `Flush()` 输出 JSON；禁止 `Write-Host`/`Write-Output` 到 stdout。
  - `Add-Type -AssemblyName System.Speech`；`[SpeechRecognitionEngine]::InstalledRecognizers()`：优先 `Culture.Name -like 'zh-*'`，否则当前 UI 文化匹配，否则第一个；无识别器 → `{"type":"error","code":"unavailable"}` 并退出。
  - `New-Object SpeechRecognitionEngine($recognizer)`；`LoadGrammar(New-Object DictationGrammar)`；`SetInputToDefaultAudioDevice()` 包 `try/catch`：失败 → `{"type":"error","code":"no-audio"}` 并退出；若异常信息明显指示权限/禁用 → `no-permission`（否则 `no-audio`）。
  - 使用 `Register-ObjectEvent` 订阅 `SpeechHypothesized`、`SpeechRecognized`、`RecognizeCompleted`，主线程循环 `Wait-Event -Timeout 0.1` 消费事件并输出 JSON（避免脚本块跨线程直接调用 runspace）。`SpeechRecognized` → `result`（含 `$e.Result.Text`、`[double]$e.Result.Confidence`）；`SpeechHypothesized` → `hypothesis`；`RecognizeCompleted` 若 `$e.Error` 非空 → 输出 `error{code:'unknown'}` 后退出，否则结束。
  - `RecognizeAsync([RecognizeMode]::Multiple)` 后输出 `{"type":"ready","locale":"..."}`；事件循环直到进程被主进程终止。
  - 可选参数 `-WavePath <wav>`（仅诊断/验证）：改用 `SetInputToWaveFile($path)`，用于在无麦克风或自动化中验证协议（不用于生产启动命令 `voice-bridge` 默认不带该参数）。
- 本机已探测：Windows PowerShell 5.1 可用、`System.Speech` 已安装 `MS-2052-80-DESK`（zh-CN）且 `SetInputToDefaultAudioDevice()` 成功；实现阶段以合成中文 WAV 跑通 `ready → result → …` 事件循环。

### 3.3 macOS 辅助程序（`resources/voice/macos-dictation.swift` → `daycue-dictation-macos`）

- 构建：仅在 macOS 执行 `scripts/build-voice-macos.sh`：`swiftc -O -framework Speech -framework AVFoundation resources/voice/macos-dictation.swift -o resources/voice/daycue-dictation-macos`；`chmod +x`。开发与打包都使用同一二进制路径；CI 的 macOS job 编译之。未编译的 Windows 环境不产出该二进制。
- 运行时行为（Swift，命令行工具，无 UI）：
  - 输出 UTF-8 JSON 行（`FileHandle.standardOutput.write` + 换行 + 立即 flush）；诊断写 stderr；`setvbuf`/不缓冲或确保 flush。
  - **授权**：`SFSpeechRecognizer.requestAuthorization` 异步返回；`.authorized` 继续，`.denied/.restricted` → `error{code:'no-permission'}` 退出；`.notDetermined` 用户拒绝同 `no-permission`。`AVCaptureDevice.requestAccess(for: .audio)` 拒绝 → `error{code:'no-permission'}` 退出；无输入设备/启动音频引擎失败 → `error{code:'no-audio'}`。
  - **识别器**：优先 `Locale(identifier: "zh-CN")`，若 `SFSpeechRecognizer(locale:)` 不可用则使用 `SFSpeechRecognizer(locale: Locale.current)`；无可用识别器 → `error{code:'unavailable'}`。
  - **设备端优先**：若 `recognizer.supportsOnDeviceRecognition == true`，设置 `request.requiresOnDeviceRecognition = true`；若其为 `false`：按 D-04 不使用在线服务，输出 `error{code:'unavailable'}`（提示改文字输入/系统听写）并退出。`shouldReportPartialResults = true`、`taskType = .dictation`、`addsPunctuation = false`（由系统默认即可，不强制）。
  - **音频**：`AVAudioEngine` 输入节点 bus 0 tap（格式 `inputNode.outputFormat(forBus: 0)`）→ `SFSpeechAudioBufferRecognitionRequest.append`；`engine.prepare(); try engine.start()`；失败 → `error{code:'no-audio'}`。
  - **结果回调**：`recognitionTask(with: request)` 回调中：`result.isFinal == true` → 输出 `result`（取 `bestTranscription.formattedString`、`confidence` 若可用）；否则输出 `hypothesis`（仅当文本变化或首次）；错误：若 `NSError` 域 `kAFAssistantErrorDomain` 且 code 1110（无语音）不立刻退出（由主进程 15 秒超时统一处理）；其它错误 → 输出 `error{code:'network'|'unavailable'|'unknown'}` 并退出。输出前检查文本非空/与上次去重。
  - **就绪**：音频引擎启动后输出 `{"type":"ready","locale":"<locale>"}`；随后 `RunLoop.main.run()` 保活直到被父进程终止（SIGTERM 默认退出即可）。
  - 不在辅助程序内做 1.5s 自动结束/15s 超时/权限弹窗文案展示；由主进程统一处理。
- 打包权限说明：`mac.extendInfo` 写入 `NSMicrophoneUsageDescription`、`NSSpeechRecognitionUsageDescription`（文案见 `plan.md` §B10）；`electron-builder` 将 `resources/voice` 复制到 `process.resourcesPath/voice`；`resourcePath('voice','daycue-dictation-macos')` 解析。未签名/临时签名产物下 TCC 权限与辅助程序授权归属需在 macOS 上实测（D-03），不作为 Windows 可验证项。

---

## 4. 测试夹具（仅 `DAYCUE_E2E=1` 且 `DAYCUE_VOICE_FIXTURE` 非空）

- 夹具替代真实辅助程序，完全走主进程的会话计时/事件转发路径（用于 E2E 与无麦克风 CI）。
- 环境变量：
  - `DAYCUE_VOICE_FIXTURE`：
    - 普通文本（不以 `!` 开头）：按下列时序发送 `ready → hypothesis → result → end`。
    - `!code` 或 `!code|任意说明`：`start()` 成功后先发 `ready`，约 120ms 后发终止 `error`（`code` 经 canonical 映射；无法识别 code → `unknown`）。
  - `DAYCUE_VOICE_FIXTURE_AUTO_END_MS`：夹具发完 `result` 后自动发 `end` 的延迟毫秒数；默认 `80`，有效范围 `0–5000`，非法值按 `80`。
- 正常时序（默认）：`ready` @ 约 50ms → `hypothesis{text: fixture}` @ 约 120ms → `result{text: fixture, confidence: 1}` @ 约 250ms → `end` @ 约 250ms + autoEndMs。
- 因为夹具在 `result` 后很快 `end`，**不**替代主进程 1.5s/15s 规则的单元测试（`tests/unit/voice-bridge.test.ts` 用 fake timers + 假假设/结果事件验证精确时序）。
- 夹具值会经过真实草稿追加与解析，例如 `DAYCUE_VOICE_FIXTURE='十分钟后关火'` → 输入框出现「十分钟后关火」，预览约 10 分钟后提醒「关火」。
- 生产环境（`DAYCUE_E2E !== '1'`）完全忽略夹具变量。

---

## 5. 规范化错误文案（`src/shared/voice.ts`）

```ts
const VOICE_ERROR_MESSAGES: Record<VoiceErrorCode, string> = {
  'no-audio':      '没有检测到可用的麦克风，请检查设备后重试。',
  'no-permission': '无法使用麦克风或语音识别，请在系统设置中允许 DayCue 访问。',
  'unavailable':   '这台设备暂时无法使用语音输入，请直接输入。',
  'no-result':     '没有听到声音，再试一次，或直接输入。',
  'network':       '语音服务暂时不可用，请直接输入。',
  'too-long':      '提醒内容最多 120 个字符，请缩短后再试。',
  'unknown':       '语音输入出了点问题，请再试一次或直接输入。',
};
function normalizeVoiceError(code: unknown): { code: VoiceErrorCode; message: string } // 未知/非法 → unknown
```

- 文案可带句号；界面直接展示 `message`（可配 `CircleAlert` 图标），不改写、不截断（除非容器宽度需要折行）。
- `too-long` 额外规则：`useVoiceInput` 收到 `result` 时调用 `appendTranscript(draft, text)`；若结果超过 120 个 Unicode 码点 → **不修改草稿**，立即调用 `voice.stop()`、清空 `interim`、回到 `idle`，设置错误为 `normalizeVoiceError('too-long')`。
- 现有草稿在 `error`/`end` 时永远保留；`hypothesis` 丢弃。

---

## 6. 渲染进程 `useVoiceInput` 状态与规则

状态：`phase: 'idle' | 'starting' | 'listening'`、`interim: string`、`hasFinal: boolean`、`error: string | null`。

| 触发 | 前置 | 行为 |
|------|------|------|
| 点击麦克风 | `phase === 'idle'` | 清空 `error`、`interim=''`、`hasFinal=false`；`phase='starting'`；`await voice.start()`；`ok:false` → `phase='idle'`、`error=message`；`ok:true` → 等待 `ready` 事件（超时/失败由主进程事件兜底） |
| 点击麦克风 | `phase === 'listening'` | 立即 `voice.stop()`（不等待）；`phase='idle'`、`interim=''`、`hasFinal=false`（保持 `error` 为空，草稿不变） |
| 点击麦克风 | `phase === 'starting'` | 忽略（按钮禁用） |
| `ready` | `phase === 'starting'` | `phase='listening'` |
| `hypothesis` | `phase === 'listening'` | `interim = text`（仅预览/输入显示，不写草稿）；若 `text` 空忽略 |
| `result` | `phase === 'listening'` 且当前会话 | 若 `appendTranscript(draft, text)` 超过 120 码点 → 按 §5 `too-long` 处理；否则 `draft = appended`，`interim=''`，`hasFinal=true`，`error=null`；若此时 `phase` 已是 `idle`（手动停止后迟到结果）则忽略 |
| `error` | 任意进行中 | `phase='idle'`、`interim=''`、`hasFinal=false`、`error = canonical message`；草稿不变 |
| `end` | 任意进行中 | `phase='idle'`、`interim=''`、`hasFinal=false`（`error` 保持现状，通常为 null）；草稿不变 |
| 卸载/应用关闭 | — | 解绑事件；若仍在会话则调用 `voice.stop()` |

**聆听中按回车/发送（FR-015）**：
- 提交条件：`phase==='listening' && hasFinal` 且 `parseReminderInput(draft, now).ok === true`（**只解析最终草稿 `draft`，不含 `interim`**）。
- 满足时：调用 `voice.stop()`，将 `phase='idle'`、`interim=''`、`hasFinal=false`，随后走普通提交流程（`reminders.create(draft)`；成功清空草稿/保持焦点；失败保留草稿与错误）。
- 不满足（无最终结果或 `draft` 预览无效）：不创建、不结束聆听、不做任何状态改变。
- 聆听中发送按钮可用性 = 上述提交条件；非聆听时可用性 = `phase==='idle' && !submitting && parse(draft, now).ok`。

**输入显示**：
- 聆听中：输入框 `value = appendTranscript(draft, interim)`（`readOnly`），占位符仅在两者皆空时为「正在听…」。
- 非聆听：输入框 `value = draft`，可编辑。
- 预览/状态行的解析输入：聆听中为 `appendTranscript(draft, interim)`（用于实时反馈）；提交时始终用 `draft` 重新判断。

---

## 7. 配置与平台检测（`app:info.voiceMode`）

| 平台 | 条件 | `voiceMode` | `voice.start()` 行为 |
|------|------|-------------|----------------------|
| win32 | 存在 `resources/voice/windows-dictation.ps1` | `'windows'` | 启动 `powershell.exe` 辅助程序 |
| win32 | 文件缺失 | `'none'` | 返回 `{ok:false, error: unavailable}`，无事件 |
| darwin | 任意（含二进制缺失） | `'macos'` | 若二进制存在且可执行则启动；缺失/失败 → `{ok:false, error: unavailable}`（spawn 失败也可走事件） |
| 其它 | 任意 | `'none'` | 返回 `{ok:false, error: unavailable}` |
| 任意（E2E 夹具） | `DAYCUE_E2E==='1'` 且 `DAYCUE_VOICE_FIXTURE` 非空 | `'windows'` | 走 §4 夹具，不启动真实进程 |

资源路径解析：`resources.ts` 提供 `resourcePath(...parts)`：开发（`!app.isPackaged`）→ `path.join(app.getAppPath(), 'resources', ...parts)`；打包 → `path.join(process.resourcesPath, ...parts)`（`extraResources` 复制 `resources/voice` → `voice`；脚本/二进制名不变）。

---

## 8. 契约测试清单

- [ ] `normalizeVoiceError` 对 7 个 canonical code 返回精确文案；未知 code → `unknown` 文案。
- [ ] `appendTranscript`：空值、中文直连、英文/数字空格、连续追加、结果长度恰好 120/121 的判定。
- [ ] `VoiceBridge`（fake timers + 可注入 `spawnImpl`/夹具）：`ready→result→1.5s→end`；`result→hypothesis@1.0s→result@2.2s→autoEnd@3.7s`；`start→15s 无 result→error no-result`（即使有 hypothesis）；`hypothesis@14.9s→15.0s error`；手动 stop → 唯一 `end`；辅助程序 error 行 → 唯一 terminus 且规范化；`close` 无终止 → `unavailable`；重复 stop/迟到事件/旧会话事件被忽略；新 start 终止旧会话。
- [ ] 渲染层状态转换（由 E2E 覆盖）：`ready`、`hypothesis` 不写草稿、`result` 追加、自动 `end` 后保留文字、`error` 保留草稿并显示原因、再次点击停止、聆听中回车条件、超长不修改草稿。
- [ ] E2E 夹具：正常文本 → 输入框文本/预览/不自动创建/回车创建；`!no-audio` → 显示 canonical 文案、按钮恢复、可继续文字输入；`!no-permission` 同理。
- [ ] 空闲时 Playwright/脚本检查无 PowerShell 语音辅助进程（`Get-Process powershell` 不含 `windows-dictation.ps1` 的额外进程，或通过 bridge 内部状态 `activeSession===null` 断言）；进程在 `end`/`error` 后不再存活。
