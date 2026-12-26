# Contract — 界面、交互、文案与视觉令牌

> **Feature**：`001-ephemeral-reminders` · **阶段**：Plan Phase 1 · **状态**：等待人工确认 Plan
> **规范来源**：`spec.md` FR-001…FR-042、`concept.md`、`research.md` Part B §B8；`contracts/ipc-contract.md`、`contracts/voice-protocol.md`
> **实现位置**：`src/renderer/src/App.tsx`、`components/{TitleBar,TimerDial,Composer,UpcomingList,AlarmOverlay,icons}.tsx`、`hooks/*`、`lib/*`、`styles.css`。
> 本文中的 `data-testid` 是 E2E 的稳定契约，实现时不得随意改名。

---

## 1. 单屏结构（不可增加页面/导航/设置）

```text
<div class="window-frame">                     ← 透明外层，padding 10px（macOS 标题栏区域除外）
  <div class="app-shell" data-testid="app-shell" [inert when alarm]>
    <TitleBar />
    <main class="app-body">
      <section class="dial-pane" aria-label="厨房计时盘">
        <TimerDial />
      </section>
      <section class="side-pane" aria-label="提醒输入与列表">
        <Composer />
        <UpcomingList />
        <footer class="microcopy">…</footer>
      </section>
    </main>
    <div class="toast-host" role="status" aria-live="polite">…</div>
  </div>
  {activeAlarm && <AlarmOverlay />}             ← 模态覆盖层，位于 .app-shell 之上
  <div class="sr-only" aria-live="polite">…</div>
</div>
```

- **不存在**：路由、侧边栏、设置/历史/日历页、日期/时间选择器、引导页/遮罩教程、确认对话框、搜索/筛选/标签/优先级。
- 主界面元素计数：1 个文本输入、1 个麦克风按钮、1 个发送按钮、4 个快捷计时胶囊、1 个计时盘、1 个列表、1 个置顶按钮（+ Windows 自绘最小化/关闭；macOS 使用系统红绿灯）。响铃时：1 个卡片 + 2 个按钮。
- 默认窗口 1120×740；最小 940×640；主体两列 `grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr)`；`min-width: 0` 允许列收缩；间距在 `max-width: 1020px` 时略收紧。窗口更小时不得出现横向滚动或控件重叠。

---

## 2. 标题栏（`TitleBar`）

| 平台 | 内容与布局 |
|------|------------|
| 公共 | 左侧品牌：自绘圆环橙点 SVG 标记 + `DayCue`（Fraunces 600）+ 小号 `日刻`；中间日期 `12 月 26 日 · 周六`（`formatDateLabel(now)`，13px、`--ink-soft`）；右侧置顶按钮（`aria-label="置顶窗口"` / `aria-pressed`，`title="置顶"` / `"取消置顶"`；激活时橙色高亮）。 |
| Windows（`platform==='win32'` 或 `'other'`） | `frame:false` 自绘窗口按钮：置顶、最小化（`aria-label="最小化"`）、关闭（`aria-label="关闭窗口"`，`title="隐藏到托盘，提醒继续"`）。整个标题栏可拖拽，按钮 `-webkit-app-region: no-drag`。 |
| macOS（`platform==='darwin'`） | 左侧为系统红绿灯留白（约 78px），品牌从留白后开始；**不渲染**自绘最小化/关闭按钮（使用原生红绿灯）；置顶按钮保留在右侧。关闭按钮（红绿灯）由主进程 `close` 事件转为隐藏到菜单栏。 |

- `data-testid`：`titlebar`、`pin-button`、`window-minimize`、`window-close`（仅 Windows 渲染）、`titlebar-date`。
- 品牌标记纯装饰 `aria-hidden="true"`；日期 `aria-live="off"`（每 250ms 不重报；按日更新即可）。
- 置顶点击：`window.daycue.window.togglePin()` → 以返回值更新本地 `pinned`；失败静默保持原值。不做 loading 文案。
- 关闭点击：`window.daycue.window.hide()`（不等待）；最小化：`window.daycue.window.minimize()`。
- 拖拽区域不覆盖按钮；不使用系统菜单栏。

---

## 3. 厨房计时盘（`TimerDial`）

### 3.1 数据结构与选择

- 输入：`nextScheduled = getNextScheduled(snapshot.reminders)`（**仅 scheduled**）、`now`；若存在任何 ringing，底层计时盘仍显示 `nextScheduled` 或空闲（被覆盖层遮挡，不参与交互）。
- 空闲：`nextScheduled === null`。活动：`Reminder`。

### 3.2 视觉规格（SVG `viewBox="0 0 440 440"`，直径 CSS `min(430px, 100%, 54vh)`）

| 元素 | 规格 |
|------|------|
| 刻度 | 60 条，从 -90° 起每 6°；每 5 条（整点/5 分刻度）略长略深；r 从 190→197（主刻度 190→203）；stroke `--ink` 透明度 0.16 / 主刻度 0.30；空闲时统一降至 0.10/0.18 |
| 轨道圆 | `r=166`，stroke `#E6DECD`（深纸色），stroke-width 14，fill none；空闲时 `opacity .55` |
| 进度圆 | 同 r/线宽，stroke `--accent`，round linecap，`transform="rotate(-90 220 220)"`，`strokeDasharray = 2πr`，`strokeDashoffset = C × (1 − f)`；`f = progressFraction(reminder, now)`；`transition: stroke-dashoffset 260ms linear`；`data-testid="dial-progress"` |
| 旋钮 | `circle r=10`，fill `--accent`，stroke `--paper` 宽 4，带轻微 drop-shadow；位置 = 极坐标(r=166, θ = -90° + f×360°)；`transition: transform 260ms linear`；`data-testid="dial-knob"` |
| 中心内容（绝对定位居中，宽约 250px） | 活动：眉题「下一个提醒」（小字 + 橙点）→ 倒计时（`H:MM:SS` 时 font-size ≈ 52px；`MM:SS` 时 ≈ 72px；Fraunces 600；tabular-nums；`data-testid="dial-countdown"`）→ 标题（Noto Sans SC 600，18–20px，最多 2 行省略，`data-testid="dial-title"`）→ 到期行 `HH:mm 提醒`（13px `--ink-soft`）。空闲：眉题「现在」→ 当前 `HH:mm`（≈ 64px Fraunces）→ 日期 `12 月 26 日 · 周六`。 |
| 动画 | 进度/旋钮 260ms linear；无旋转/呼吸常驻动画；`prefers-reduced-motion: reduce` 时移除过渡。到期前 60 秒内不新增闪动（保持克制）。 |

- 读秒规则：`remainingSec = Math.ceil(max(0, dueAt - now) / 1000)`；`>= 3600` → `${h}:${MM}:${SS}`；否则 `${MM}:${SS}`。到点后主进程 ≤250ms 转 ringing，覆盖层出现。
- **无障碍**：`role="img"`，`aria-label` 动态摘要：
  - 空闲：`现在 14:32，12 月 26 日 周六，没有待提醒事项。`
  - 活动：`下一个提醒：关火，14:20 到期，还剩 18 分 42 秒。`（剩余 <1 分钟时「还剩 N 秒」；标题含引号时原样包含）。
- `data-testid`：`timer-dial`、`dial-countdown`、`dial-title`、`dial-due`。

---

## 4. 输入区（`Composer`）

### 4.1 结构

```text
┌─ 卡片 .composer ───────────────────────────────────────────┐
│ [ input 单行 ]                              [ mic ] [ send ]│
│ 快速计时   (5 分钟) (15 分钟) (30 分钟) (1 小时)             │
│ ● 状态/预览行（或错误提示 / 聆听状态）                         │
└────────────────────────────────────────────────────────────┘
```

- 输入框：`<input type="text" data-testid="composer-input" aria-label="提醒内容" autocomplete="off" spellcheck="false" placeholder="…">`；**不设** `maxlength`（长度由解析器判断并提示，不截断用户输入）。空状态自动聚焦；创建成功后清空并重新聚焦；取消/响铃后不抢焦点（响铃覆盖层除外）。
- 麦克风按钮：`<button type="button" data-testid="mic-button" aria-label="开始语音输入" / "停止语音输入" aria-pressed={listening}>`；图标自绘 Mic；视觉：
  - idle：纸白底、1px `--line`、墨色图标；
  - starting：禁用（opacity .6），无动画加载圈可简化为静态；
  - listening：朱橙底、白/纸色图标、`aria-label="停止语音输入"`，脉冲光环动画（`@keyframes mic-pulse`，reduced-motion 关闭动画仅保留橙底）。
- 发送按钮：`<button type="button" data-testid="send-button" aria-label="创建提醒">`，自绘 ArrowUp；可用时墨色底纸色图标（hover 变橙），禁用时浅纸底/低对比（`disabled`）；点击调用提交流程。
- 快捷计时胶囊（仅 4 个，`data-testid="quick-chip-5|15|30|60"`；`aria-label="填入 5 分钟后提醒"` 等）：文本 `5 分钟`、`15 分钟`、`30 分钟`、`1 小时`；点击后设 `draft` 为 `5/15/30 分钟后提醒我` 或 `1 小时后提醒我`，清空 `voiceError`/`submitError`，聚焦输入框并将光标置于末尾（`setSelectionRange(len, len)`）；**不创建**、不自动提交；聆听/启动/提交中禁用（`disabled`）。前缀「快速计时」为普通文本，不可交互。
- 页脚微文案（`UpcomingList` 之外底部）：`到点叫你，完成就走`（只描述结果，不罗列规则）；13px `--ink-faint`；`aria-hidden="false"` 普通文本。

### 4.2 输入值、预览与状态行优先级

设 `liveText = phase==='listening' ? appendTranscript(draft, interim) : draft`（仅用于显示/预览）；`preview = parseReminderInput(liveText, nowSec)`（`nowSec = Math.floor(now/1000)*1000`，使预览在同一秒内稳定；显示相对时间随秒刷新）。状态行 `data-testid="composer-status"` 按以下**从高到低**优先级只显示一条：

| 优先级 | 条件 | 状态行内容 | 样式 |
|--------|------|------------|------|
| 1 | `voiceError` 非空 | `voiceError` 文案（canonical） | 错误：`--accent-deep` + CircleAlert 图标；`data-testid="composer-error"` |
| 2 | `submitError` 非空（创建失败） | `submitError` 文案（主进程 `message`） | 错误样式 |
| 3 | `phase==='starting'` | `正在启动语音识别…` | 中性 `--ink-soft` |
| 4 | `phase==='listening' && !hasFinal && interim===''` | `正在听… 说出提醒，例如「十分钟后关火」` | 中性，前缀波形/呼吸点（静态点可） |
| 5 | `draft`/`liveText` 为「空」（空串、仅空白/标点） | `不写时间，{formatDurationMinutes(durationMinutes)}后提醒`（默认 `不写时间，10 分钟后提醒`；只描述结果，不解释规则） | 提示样式 `--ink-faint`（`data-testid="composer-hint"`） |
| 6 | `!preview.ok`（非 empty） | `preview.message` | 错误样式；`data-testid="composer-error"` |
| 7 | `preview.ok` | 橙点 + 预览文案（见 §4.3） | `data-testid="composer-preview"` |

- 清空时机：`draft` 改变或开始/结束语音时清空 `submitError`；开始语音/编辑草稿时清空 `voiceError`（`result` 超长错误在下次编辑或点击麦克风时清除）。`voiceError` 与 `edit` 的关系：用户继续输入时清除。
- 预览片段：当 `phase==='listening'` 且显示的是预览（优先级 7）时，可在预览前加 `聆听中 · ` 前缀（非必须；若加，不改变后续文本与 `data-testid`）。`too-long` 错误由 §5 处理。

### 4.3 预览文案（精确）

- 显式时间（`timeSource==='explicit'`）：
  `{HH:mm} · {relative}提醒「{title}」`
  - 例：`14:20 · 20 分钟后提醒「关火」`、`08:30 · 9 小时后提醒「交周报」`。**不**加「明天」前缀；只显示 `HH:mm · {relativePhrase}提醒「title」`，其中 `relativePhrase = formatRelativeShort(dueAt - now)`（§5 定义：`6 秒后`、`18 分钟后`、`2 小时 18 分钟后`），预览为 `${HH:mm} · ${relativePhrase}提醒「${title}」`。
- 默认时间（`timeSource==='default'`）：
  `默认 10 分钟后 · {HH:mm} 提醒「{title}」`
  - 例：`默认 10 分钟后 · 14:32 提醒「交周报」`（**必须**出现「默认 10 分钟后」；不含相对分钟数）。
- 标题用 `「」` 包裹并加粗（`<strong>`/`<b>`），其余常规字重；整行 `white-space: nowrap; overflow: hidden; text-overflow: ellipsis` 保证单行，`title` 属性提供完整文本（便于长标题）。
- 预览数据使用 `liveText` 的解析结果（含临时识别文字）；提交时使用 `draft` 重新解析（见 4.5）。

### 4.4 提交路径（统一 `submit()`）

1. 若响铃覆盖层打开、`isSubmitting` 为真、或非聆听且草稿为空/预览无效 → 直接返回（不调用 IPC）。
2. 若 `phase==='listening'`：
   - 若 `!hasFinal` 或 `parseReminderInput(draft, now)` 不 ok → 返回（不结束聆听、不创建）。
   - 否则调用 `voice.stop()`，设 `phase='idle'`、`interim=''`、`hasFinal=false`；随后以 `draft` 调用 `reminders.create(draft)`。
3. 非聆听：`parseReminderInput(draft, now)` 必须 ok；调用 `reminders.create(draft)`。
4. 提交中 `isSubmittingRef.current = true`（同步门闩，防双击/连续 Enter）；发送按钮禁用、输入框可继续编辑但 Enter 被门闩忽略。
5. 成功：`setDraft('')`、清空 `voiceError`/`submitError`、应用返回快照、`inputRef.current?.focus()`；`isSubmitting` 复位。
6. 失败：`setSubmitError(result.error.message)`、保留 `draft` 与焦点；`isSubmitting` 复位。若错误码为 `empty` 不显示错误。
7. Enter 键：`onKeyDown` 中若 `e.nativeEvent.isComposing || composingRef.current || e.keyCode === 229` 直接返回（输入法组合）；若 `e.key === 'Enter'` 且无 Shift/Ctrl/Alt/Meta → `e.preventDefault(); submit()`。Shift+Enter 不换行（单行输入，不处理）。
8. 发送按钮点击走同一 `submit()`；禁用逻辑：`!canSubmit` 时 `disabled`，`canSubmit` 定义：
   - 非聆听：`!isSubmitting && previewForDraft.ok`（对 `draft` + 当前秒解析）。
   - 聆听中：`!isSubmitting && phase==='listening' && hasFinal && parseReminderInput(draft, now).ok`。
   - `starting` / 覆盖层存在：`false`。
9. 创建成功后的焦点：输入框 `focus()`；不清除已选中的快捷方式行为。

### 4.5 快捷计时与示例

- 胶囊点击只做 `setDraft(prefix)` + 清错 + 聚焦+光标末尾。若用户先输入了标题再点胶囊，会覆盖当前草稿（按 FR-012「填入」语义）；这是快捷入口的预期行为（不弹确认）。
- 占位文案（空闲/空草稿）：`说一件事，比如「20 分钟后关火」`（在 940×640 最小窗口下完整显示不截断）；聆听中空：`正在听…`；`aria-label` 始终为「提醒内容」。

### 4.6 `data-testid` 汇总（Composer）

`composer`、`composer-input`、`mic-button`、`send-button`、`quick-chip-5`、`quick-chip-15`、`quick-chip-30`、`quick-chip-60`、`composer-status`、`composer-preview`、`composer-error`、`composer-hint`。

---

## 5. 「接下来」列表（`UpcomingList`）

- 数据：`getScheduled(reminders)`（仅 scheduled，规范排序）。
- 标题行：左侧 `已记下`（Noto Sans SC 600，20px）；列表只是回执，**不显示待办数量**（无 `list-count`），不提供排序/分类/优先级/批量操作。
- 列表容器 `data-testid="upcoming-list"`：`overflow-y: auto`；`role="list"`（或 `<ul>`）；无分页/虚拟滚动（≤100 条预期；DOM 足够轻）。
- 行（`data-testid="reminder-row"`，`data-reminder-id="{id}"`，`role="listitem"`）：
  - 左列（约 64px）：钟点 `HH:mm`（Fraunces 600，23px，统一 `--ink`，无最近行高亮）；下方日期小标签 `今天`/`明天`（11px `--ink-faint`；`data-testid="row-day"`）。
  - 中列（flex 1，min-width 0）：标题（Noto Sans SC 550/600，16px，单行省略，`title` 属性完整）；下方相对时间 `data-testid="row-relative"`（12.5px，统一 `--ink-soft`，无最近行强调）。
  - 右列：取消按钮（自绘 X，30px 圆形，`data-testid="cancel-button"`，`aria-label="取消提醒：{title}"`）；默认 `opacity:0`（鼠标可点区域仍占位），行 `:hover`、`:focus-within` 或按钮 `:focus-visible` 时 `opacity:1`；触摸/键盘始终可聚焦。点击调用 `cancel(id)`（无确认）；处理中禁用该按钮（`busyActionId === id`）。
  - 行间 1px `--line` 分隔；整行 hover 使用 `--card`/纸白浅底（圆角 12px，左右负 margin 8px + padding 8px）。
- 空状态（`data-testid="empty-state"`）：居中的极简插画（自绘 48px 空环/小橙点）+ 主句 `还没有记下什么` + 副句 `说一件 24 小时内的事，到点后再见。`；`--ink-soft`/`--ink-faint`；不显示按钮。
- 头图/说明：无其他列（不显示优先级/标签/日期完整格式）。
- 相对时间格式：`formatRelativeShort(ms)`（`ms > 0` 时按**向上取整**，与倒计时/预览一致，避免创建后立刻从 20 变成 19）：`totalSec = Math.ceil(ms / 1000)`；`totalMin = Math.ceil(ms / 60_000)`；
  - `ms <= 0` → `已到时间`；
  - `totalMin < 1`（即 `< 60s`）→ `${totalSec} 秒后`（`1 秒后` … `59 秒后`；不使用「不到 1 分钟」）；
  - `totalMin < 60` → `${totalMin} 分钟后`（`1 分钟后` … `59 分钟后`）；
  - `totalMin >= 60` → `hours = Math.floor(totalMin / 60)`、`mins = totalMin % 60`；`mins === 0` → `${hours} 小时后`，否则 `${hours} 小时 ${mins} 分钟后`。
  - 预览里的 `6 秒后提醒`、`18 分钟后提醒` 复用同一函数；创建「20 分钟后」在首分钟内稳定显示 `20 分钟后`（E2E-02 可稳定断言）。
- 列表滚动条：细、墨色 20% 透明、轨道透明；滚动不改变布局宽度。

---

## 6. 响铃覆盖层（`AlarmOverlay`）

- 条件：`ringing = getRingingQueue(reminders)` 非空；`active = ringing[0]`；`remainingCount = ringing.length - 1`。
- 结构：

```text
<div class="alarm-backdrop" data-testid="alarm-overlay">   ← position:absolute; inset:0; 圆角继承；墨色 scrim + blur
  <div class="alarm-card" role="alertdialog" aria-modal="true"
       aria-labelledby="alarm-title" aria-describedby="alarm-due" data-testid="alarm-card">
    <div class="alarm-bell" aria-hidden="true">…自绘摇铃图标/橙底圆…</div>
    <p class="alarm-eyebrow">到时间了</p>
    <h2 id="alarm-title" data-testid="alarm-title">{title}</h2>
    <p id="alarm-due" data-testid="alarm-due">原定 {HH:mm} 提醒</p>
    {remainingCount > 0 && <p class="alarm-queue" data-testid="alarm-queue">之后还有 {remainingCount} 个，会一个个来</p>}
    <button data-testid="alarm-complete" class="alarm-primary">✓ 完成了</button>
    <button data-testid="alarm-snooze" class="alarm-secondary">↻ 5 分钟后再提醒</button>
    <p class="alarm-hint" data-testid="alarm-hint" aria-hidden="true">{hintText}</p>
  </div>
</div>
```

- 文案精确：`到时间了`、`原定 {HH:mm} 提醒`、`之后还有 {N} 个，会一个个来`（仅 N>0 时显示，不把响铃说成待确认队列）、`完成了`、`5 分钟后再提醒`；`{hintText}` 为**焦点感知提示**：焦点在「完成了」或尚未进入按钮时显示 `按 Enter 完成`，焦点在「5 分钟后再提醒」时显示 `按 Enter 推迟`。按钮内图标为装饰（自绘 Check / TimerReset），`textContent` 仍以中文文案为主（E2E 用 `getByRole('button', {name:/完成了/})`）。
- **交互**：
  - 出现或 `active.id` 变化时：记录当前 `document.activeElement`，把焦点移到 `alarm-complete`；卡片挂载期间 `.app-shell` 设 `inert` 与 `aria-hidden="true"`；`Tab`/`Shift+Tab` 在 `[alarm-snooze, alarm-complete]` 两个按钮间循环（焦点陷阱）。
  - Enter：默认焦点在 `alarm-complete` → 触发完成；若焦点在 `alarm-snooze` → 触发推迟。不要额外注册会与按钮默认激活冲突的全局 Enter 处理器（使用原生 button 的 Enter 行为即可；E2E 验证默认焦点与 Tab 切换）。
  - 提示联动：`AlarmOverlay` 根据当前焦点（`focusin`/`focusout` 或按钮 `onFocus`）更新 `hintText`，确保提示与 Enter 当前将触发的动作一致；默认状态与焦点在 `alarm-complete` 时为 `按 Enter 完成`，焦点在 `alarm-snooze` 时为 `按 Enter 推迟`；`active.id` 切换时重置为默认焦点（完成）。
  - Esc、点击遮罩：不关闭、不删除、不推迟（无处理函数；遮罩 `onMouseDown` 不触发动作）。
  - 按钮点击期间 `busyActionId === active.id` → 两按钮 `disabled`；完成/推迟返回后更新；若返回 `store_error`，toast 显示 message、`busyActionId` 清空、按钮恢复可点、卡片保持。
  - 卡片卸载（无 ringing）后：恢复之前焦点（若元素仍可聚焦）；`.app-shell` 移除 `inert`/`aria-hidden`；铃声停止（由 `useChime` 根据 `hasRinging` 控制）。
- **视觉**：遮罩 `rgba(24, 22, 18, 0.48)` + `backdrop-filter: blur(9px)`；卡片 `width: min(440px, calc(100% - 72px))`，`background: var(--card)`，圆角 28px，padding `34px 34px 26px`，阴影 `0 30px 80px rgba(0,0,0,.28)`；摇铃图标圆 64px 橙底 `--accent`；标题 `clamp(26px, 3vw, 34px)` Noto Sans SC 700，`overflow-wrap:anywhere`，最多 3 行；到期行 14px `--ink-soft`；排队胶囊 `--accent-soft` 底/`--accent-deep` 字、圆角全、12.5px；主按钮全宽 54px 高、橙底纸白字 17px 600、圆角 18px、hover 深橙、active 收敛；次按钮全宽 46px 透明底、墨色字、hover 纸白、圆角 16px；hint 12px `--ink-faint` 居中。入场动画 180ms 淡入 + 卡片微上移（reduced-motion 关闭）；摇铃摇摆动画（reduced-motion 关闭）。焦点可见：主按钮/次按钮 `:focus-visible` 外圈 3px 墨/橙对比。
- `data-testid`：`alarm-overlay`、`alarm-card`、`alarm-title`、`alarm-due`、`alarm-queue`、`alarm-complete`、`alarm-snooze`、`alarm-hint`。

---

## 7. 声音（`useChime` / `lib/chime.ts`）

- 铃音：Web Audio；三连钟声（3 次 strike，间隔 0.26s）+ 4.0s 后循环；建议声学参数（可微调但保持温和）：基频组合 1318.5Hz / 1975.5Hz / 2637Hz 的 sine 泛音，主音指数衰减至 1.4s，峰值增益 ≤ 0.12（master）；strike 包络 `gain.setValueAtTime(0, t)` → `linearRampToValueAtTime(peak, t+0.008)` → `exponentialRampToValueAtTime(0.0001, t+1.3)`；每次循环调度 3 strike，单次调度提前量 ≤ 10ms。
- **触发**：`App` 计算 `hasRinging = reminders.some(r => r.status === 'ringing')`；`useChime(hasRinging, chimeEnabled)`（`chimeEnabled` 来自 `window.daycue.app.getInfo()`，即 `DAYCUE_DISABLE_CHIME !== '1'`）在 false→true 时 `player.start()`，true→false 时 `player.stop()`；组件卸载时 `stop()`。启动时快照已有 ringing → 立即开始（若 `chimeEnabled` 为 true）。`isE2E` 本身不自动静音。
- **停止**：清除调度计时器；master gain 30ms 内降到 0；不关闭 AudioContext（便于再次响铃复用）；再次 `start()` 可重新从三连开始。停止后不得再有排定音符发声。
- **失败容错**：`window.AudioContext` 不存在、构造抛错、`resume()` 拒绝均被捕获并静默；不阻塞响铃卡片/状态/日志噪声。提示音不依赖用户手势（主进程 `autoplay-policy` 开关）。
- 无外部音频文件；源码中不包含 base64 音频。

---

## 8. 视觉令牌与字体

```css
:root {
  --paper: #F3EEE3; --paper-deep: #E9E1D1; --card: #FBF8F1;
  --ink: #201E1A; --ink-soft: #686155; --ink-faint: #9A9182;
  --line: rgba(32, 30, 26, 0.10);
  --accent: #EB5737; --accent-deep: #C84122; --accent-soft: #FBE3DA;
  --moss: #49664F;
  --radius-shell: 28px; --radius-card: 24px;
  --font-display: 'Fraunces Variable', 'Noto Sans SC Variable', Georgia, serif;
  --font-sans: 'Noto Sans SC Variable', 'PingFang SC', 'Microsoft YaHei UI', sans-serif;
  --shadow-shell: 0 24px 70px rgba(64, 48, 25, 0.16), 0 2px 8px rgba(64, 48, 25, 0.06);
}
```

- **字体导入**（`src/renderer/src/main.tsx`）：`import '@fontsource-variable/fraunces'; import '@fontsource-variable/noto-sans-sc';`（若 Fontsource 包入口导入全部字重/切片导致构建或体积问题，则改为只导入 `wght.css`/必要 css 与切片，记录在 verification；不引入 Noto Serif SC）。CSS `font-display` 使用 Fontsource 默认；截图等待 `document.fonts.ready`。
- **外壳**：`html, body, #root { height:100%; margin:0; background:transparent; overflow:hidden; }`；`.window-frame { height:100vh; padding:10px; box-sizing:border-box; }`（macOS 可减小顶部；红绿灯与标题栏留白见 §2）；`.app-shell { position:relative; height:100%; border-radius:var(--radius-shell); overflow:hidden; background: radial-gradient(120% 90% at 20% 10%, #F8F4EA 0%, var(--paper) 55%, #EDE6D8 100%); box-shadow: var(--shadow-shell); display:flex; flex-direction:column; }`；纸感噪点：`.app-shell::before { content:''; position:absolute; inset:0; pointer-events:none; opacity:.035; background-image:url("data:image/svg+xml,…feTurbulence baseFrequency='.8' numOctaves='2'…"); mix-blend-mode:multiply; }`（CSP 允许 `img-src data:`）。
- **布局**：`TitleBar` 高 54px，padding `0 18px 0 24px`（macOS 左侧由 JS/CSS 增加 78px 留白）；`.app-body { flex:1; min-height:0; display:grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr); gap: 26px; padding: 6px 32px 24px 20px; }`；`.dial-pane { display:flex; align-items:center; justify-content:center; min-width:0; min-height:0; }`；`.side-pane { display:flex; flex-direction:column; gap:18px; min-width:0; min-height:0; padding: 10px 0 2px; }`；`.upcoming-list { flex:1; min-height:0; overflow-y:auto; }`。
- **输入卡片**：背景 `var(--card)`，border `1px solid rgba(32,30,26,.08)`，圆角 24px，阴影 `0 12px 32px rgba(70,52,25,.07)`，padding `14px 14px 12px 18px`；`:focus-within` 边框 `rgba(235,87,55,.55)` + 外圈 `0 0 0 4px rgba(235,87,55,.10)`。
- **排版**：中文 body 15–16px；标题/列表标题 16.5px；计数/日期/辅助 12.5–13.5px；微型标签 11px，letter-spacing `.08em`（眉题用 11.5px 大写字距）。数字统一 `font-variant-numeric: tabular-nums; font-feature-settings:'tnum' 1;`。
- **颜色对比**：`--ink-soft`/`--paper` 对比 ≥ 4.5:1 用于正文；`--ink-faint` 仅用于非关键提示（仍需 ≥ 3:1，必要时调深至 `#877E6F`）；`--accent-deep`/`--card` 用于强调文字；白字在 `--accent` 上仅用于大号/粗体按钮（若对比不足，按钮文字用 `#FFF9F2` 并保持 4.5:1，实现时用对比工具核验）。
- **焦点/选择**：`:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }`，在橙色/深色底上改 `outline-color: var(--ink)` 或 `#FFF9F2` 以保证可见；`::selection { background: var(--accent-soft); }`；按钮 `cursor:pointer`，禁用 `cursor:default`。
- **减少动态效果**：`@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; transition-duration: .001ms !important; scroll-behavior: auto !important; } }`；聆听/响铃的静态状态（橙底、图标、文字）仍保持区分；铃声（音频）不受 reduced-motion 影响（音频不属于动态视觉效果）。
- **无外部图片**：所有图标为内联 SVG（`components/icons.tsx`），`aria-hidden="true"` + `focusable="false"`；纸纹 data URI；无 emoji 作为功能图标（按钮文本可省略 emoji；本契约中的 ✓/↻ 仅为说明，实际用 SVG 图标并保留中文文案）。
- **窗口尺寸适配**：`@media (max-width: 1020px)` 减少 `app-body` 左右 padding 与 gap；`@media (max-height: 700px)` 减小标题栏/底部 padding；计时盘尺寸用 `min()`；列表保持最小高度 160px 并滚动；最小 940×640 下输入卡片 + 预览 + 列表首行 + 页脚均可见（E2E 可设窗口尺寸检查无重叠/无横向滚动）。

---

## 9. 页面级状态与 Toast

- `App` 顶部状态：`snapshot`（或 `reminders` + `now`）、`draft`、`voice`（来自 `useVoiceInput`）、`submitError`、`isSubmitting`、`now`（来自 `useNow`）、`toast`、`pinned`、`platform`、`actionBusyId`。
- **Toast**（`data-testid="toast"`，`role="status"`、`aria-live="polite"`）：用于 `store_error`（取消/完成/推迟/创建失败时输入区已有错误则用行内错误，不再重复 toast）；出现在 `.app-shell` 底部居中（距底 18px），墨色底纸色字，圆角 12px，3.5 秒自动消失（新 toast 覆盖旧的）；可手动关闭（X），不抢焦点。文案为主进程 `message`（如「无法保存到本机，请检查磁盘空间或权限后重试。」）。
- **启动初始化**：`window.daycue` 未就绪/`getInfo` 未返回前，渲染空壳（计时盘空闲占位 + 输入禁用），不显示错误；`platform` 由 preload 的 `window.daycue.platform` 同步提供，首帧即可正确渲染标题栏。若 `window.daycue` 缺失（不应发生），显示只读错误文本「DayCue 无法初始化」。
- **`app:info` 失败**：`voiceMode='none'` 兜底；麦克风点击显示「这台设备暂时无法使用语音输入，请直接输入。」，其余功能正常。
- **无网络/离线**：应用不发起网络；界面无「离线」横幅。
- **声音/通知测试隔离**：`DAYCUE_DISABLE_CHIME`、`DAYCUE_DISABLE_NATIVE_NOTIFY`、`DAYCUE_DISABLE_TRAY` 仅影响非 UI 状态的行为；UI 状态机与 `data-testid` 不受影响。

---

## 10. 可访问性与键盘（验收清单）

- [ ] 首次启动输入框自动聚焦；创建成功后焦点回到输入框；Tab 顺序按视觉顺序（置顶/窗口按钮 → 输入框 → 麦克风 → 发送 → 胶囊 → 列表行取消 → 响铃时仅卡片内两按钮）。
- [ ] 麦克风按钮的 `aria-label` 在「开始语音输入」/「停止语音输入」间切换，`aria-pressed` 与聆听状态一致；聆听中 `starting` 时按钮 `disabled`。
- [ ] 所有图标按钮有 `aria-label` 或可见文本；装饰图标 `aria-hidden`；timer dial 有 `role="img"` 与动态 `aria-label`。
- [ ] 响铃覆盖层使用 `role="alertdialog"`、`aria-modal="true"`、`aria-labelledby` 指向标题；`inert` 背景；焦点陷阱；默认焦点「完成了」；Tab 到「5 分钟后再提醒」后 Enter 触发推迟；Esc/遮罩无效；关闭后恢复原焦点。
- [ ] 所有可交互元素支持键盘操作；可见 `:focus-visible`；无 `outline:none` 无替代；按钮禁用状态用 `disabled` 属性。
- [ ] 对比度：正文 ≥ 4.5:1、大号文字 ≥ 3:1、非文本 UI 边界 ≥ 3:1（重点核验 `--ink-faint`、橙底白字小文本、hover/focus 状态）。
- [ ] `prefers-reduced-motion` 下无位移动画/脉冲/摇摆（样式存在但时长归零或禁用）；倒计时读数仍每秒更新。
- [ ] 中文输入法组合输入期间 Enter 不提交（E2E 可用 `compositionstart`/`compositionend` 事件模拟或组件级手动验证）。
- [ ] 窗口 940×640 下无横向滚动条、无控件重叠/截断关键按钮；输入框、麦克风、发送、胶囊、列表首行、页脚均可见可点。
- [ ] 屏幕阅读器朗读顺序合理（标题栏—计时盘摘要—输入区—列表）；toast `aria-live="polite"`；错误提示紧邻输入框。

---

## 11. UI 契约测试清单（E2E 选择器速查）

| 元素 | 角色 / 选择器 | 断言 |
|------|----------------|------|
| 输入框 | `getByTestId('composer-input')` / `getByLabel('提醒内容')` | 空态可输入并自动聚焦；创建后清空并聚焦 |
| 麦克风 | `getByTestId('mic-button')` | `aria-label` 随状态切换；聆听时 `aria-pressed="true"` |
| 发送 | `getByTestId('send-button')` | 无效/空时 disabled；有效时可用 |
| 预览 | `getByTestId('composer-preview')` | 显式/默认文案精确匹配；默认含「默认 10 分钟后」 |
| 错误 | `getByTestId('composer-error')` | 精确中文文案（见 `data-model.md` §4.3） |
| 计时盘 | `getByTestId('timer-dial')`、`dial-countdown`、`dial-title` | 空闲显示现在；活动显示倒计时/标题/到期；完成后切换/回空闲 |
| 列表 | `getByTestId('reminder-row')`、`getByTestId('cancel-button')` | 排序正确；取消立即移除；悬停/聚焦可见取消 |
| 空状态 | `getByTestId('empty-state')` | 初始与清空后出现；文案精确 |
| 响铃 | `getByTestId('alarm-card')`、`alarm-title`、`alarm-queue`、`alarm-complete`、`alarm-snooze` | 出现时三通道；Enter 完成；Tab 到推迟按钮 + Enter 推迟；队列计数正确 |
| Toast | `getByTestId('toast')` | 仅在 `store_error` 等必要场景出现；自动消失 |
| 标题栏 | `getByTestId('titlebar')`、`pin-button`、`window-close`（仅 Windows 渲染） | 置顶切换；关闭隐藏窗口不退出（由主进程状态断言）。跨平台 E2E 关闭步骤：Windows 点击 `window-close`；macOS 通过 `electronApp.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].close())` 触发原生关闭→隐藏（见 `quickstart.md` E2E-09）。 |
