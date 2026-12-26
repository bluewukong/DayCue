# Data Model — DayCue 日刻

> **阶段**：Plan Phase 1 · **日期**：2026-12-26 · **状态**：等待人工确认 Plan
> **规范来源**：[spec.md](./spec.md)（Clarified，5/5）
> **关联**：[plan.md](./plan.md) · [research.md](./research.md) Part B · [contracts/ipc-contract.md](./contracts/ipc-contract.md) · [contracts/voice-protocol.md](./contracts/voice-protocol.md) · [contracts/ui-contract.md](./contracts/ui-contract.md)
>
> 本文是字段约束的**唯一规范来源**；`tasks.md` 中的实现任务将以 `Entity.field` 形式引用此处的约束。所有时间为本地时区的 Unix epoch 毫秒（`number`，整数）。

---

## 1. 实体总览

| 实体 | 生命周期 | 持久化 | 说明 |
|------|----------|--------|------|
| `Reminder` | 创建 → 待提醒 → 响铃中 → 物理删除 | 是（`reminders.json`） | 一次性提醒；只有两种状态；无已完成/归档 |
| `ReminderStore` | 应用运行期 | 是（版本化 JSON 文件） | 本机唯一数据源；`schemaVersion: 1` |
| `ReminderSnapshot` | 每次变更生成 | 否 | 主进程推送给渲染进程的只读视图（提醒集合 + `now`） |
| `ParsedSchedule` / `ParseError` | 每次输入/提交瞬时生成 | 否 | 解析器纯函数结果，驱动预览与创建 |
| `VoiceSession` | 一次聆听会话 | 否（不保存音频/文字） | 主进程语音桥与渲染进程共同遵循的瞬时会话 |
| `WindowState` | 应用运行期 | 否 | 窗口可见/最小化/置顶、托盘状态；不持久化 |

**不存在**：`completed` 状态、历史/归档表、删除标记（tombstone）、回收站、重复规则、用户/账户、附件/音频记录、遥测事件。

---

## 2. `Reminder`（提醒）

### 2.1 字段约束（canonical）

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `Reminder.id` | `string` | 必填；非空；长度 1–64；小写 UUID v4（`crypto.randomUUID()`） | 唯一标识；排序的最终 tie-break |
| `Reminder.title` | `string` | 必填；首尾无空白；Unicode 码点数 1–60；不含时间短语与已剥离的填充短语 | 展示标题；解析器产生默认标题「计时结束」/「提醒」 |
| `Reminder.dueAt` | `number`（epoch ms） | 必填；有限整数；> 0；创建时必须满足 `0 < dueAt − now ≤ 86_400_000`；`timerStartedAt ≤ dueAt` | 绝对到期时间 |
| `Reminder.createdAt` | `number`（epoch ms） | 必填；有限整数；> 0；等于创建时的权威 `now` | 创建时间；排序 tie-break；不用于过期 |
| `Reminder.timerStartedAt` | `number`（epoch ms） | 必填；有限整数；> 0；`≤ dueAt`；创建时 = `createdAt`；每次推迟时重置为当次 `now` | 本次倒计时周期开始；圆弧比例分母 |
| `Reminder.status` | `'scheduled' \| 'ringing'` | 必填；枚举仅此两值 | `scheduled` = 待提醒；`ringing` = 响铃中 |
| `Reminder.snoozeCount` | `number` | 必填；整数；≥ 0；创建时 0；每次成功推迟 +1；不设上限 | 推迟次数；仅诊断/测试用，不展示为历史 |
| `Reminder.timeSource` | `'explicit' \| 'default'` | 必填；枚举仅此两值；创建时写入后不再改变（推迟不改变） | 记录创建时的时间来源；预览标注与诊断用 |

> **时间来源 `timeSource` 说明**：默认 10 分钟创建的提醒为 `'default'`，其他合法时间（时长/钟点）为 `'explicit'`。响铃后推迟不会把 `timeSource` 改成别的值；推迟后的周期由 `timerStartedAt = now`、`dueAt = now + 300000` 表示。

### 2.2 不变量

1. `status` 只可能是 `'scheduled'` 或 `'ringing'`。
2. 任一时刻，待提醒提醒的 `dueAt > createdAt`；到期提醒在 `status === 'scheduled'` 时可在任意时刻 `dueAt ≤ now`（等待下一个 250ms tick 转为 `ringing`，时间窗口 ≤ 250ms）。
3. `timerStartedAt ≤ dueAt` 恒成立；`dueAt − timerStartedAt > 0`（创建时 `dueAt > createdAt = timerStartedAt`；推迟时 `dueAt = now + 300000 > now = timerStartedAt`）。
4. 同一 `id` 在集合中最多出现一次；重复 `id` 的后续条目在加载清洗时丢弃。
5. 集合按 §5 的顺序规范排序；写入存储与广播时均为规范顺序。
6. 24 小时限制仅在创建时校验；已存在的 `scheduled` 即使 `dueAt − now > 24h`（时钟回拨）也不得删除或修改，只按绝对时间工作；`snooze` 产生的 `dueAt = now + 300000` 不受「创建后 24 小时」限制。

### 2.3 `sanitizeReminder(raw)`（加载/校验用）

按以下顺序检查，任一项失败返回 `null`（丢弃该条）：

1. `raw` 为普通对象（非 null、非数组）。
2. `id`：`typeof === 'string'`，`trim()` 后非空且长度 ≤ 64；重复 id 的后续条目丢弃。
3. `title`：`typeof === 'string'`；`trim()` 后码点数 1–60；存储为 trim 后的值。
4. `dueAt`、`createdAt`、`timerStartedAt`：`Number.isFinite`、`Number.isInteger`、`> 0`。
5. `status` 为 `'scheduled'` 或 `'ringing'`。
6. `snoozeCount`：`Number.isInteger` 且 `≥ 0`。
7. `timeSource` 为 `'explicit'` 或 `'default'`。
8. `timerStartedAt ≤ dueAt`。
9. 不检查 `dueAt − createdAt ≤ 24h`（时钟回拨/历史兼容）；不检查 `dueAt > now`（由 `applyDue` 处理）。

**加载降级策略**：
- 根文件缺失 → 空集合。
- 根 JSON 解析失败 / 非对象 / `schemaVersion !== 1` / `reminders` 非数组 → 备份原文件 → 写入空 store → 空集合。
- 根有效但存在任一条目未通过 `sanitizeReminder` → 备份原文件 → 仅保留有效条目（去重、排序）→ 立即写回清洗后的 store。
- 备份文件名：`reminders.corrupt-<epochMs>.json`（同一目录；若已存在则追加 `-1`, `-2`…）。日志**不得**包含提醒标题或输入文本。

---

## 3. `ReminderStore`（持久化）

### 3.1 文件位置与格式

- 路径：`path.join(app.getPath('userData'), 'reminders.json')`。
  - Windows：`%APPDATA%\DayCue\reminders.json`
  - macOS：`~/Library/Application Support/DayCue/reminders.json`
  - 测试：`DAYCUE_E2E=1` 时允许 `DAYCUE_USER_DATA` 覆盖 `app.getPath('userData')`（启动最早阶段调用 `app.setPath('userData', ...)`）。
- 文件内容为 UTF-8 JSON（末尾换行，2 空格缩进，键顺序稳定）：

```json
{
  "schemaVersion": 1,
  "reminders": [
    {
      "id": "8f1c2d3e-4b5a-4c6d-8e7f-9012345678ab",
      "title": "关火",
      "dueAt": 1798269600000,
      "createdAt": 1798268400000,
      "timerStartedAt": 1798268400000,
      "status": "scheduled",
      "snoozeCount": 0,
      "timeSource": "explicit"
    }
  ]
}
```

### 3.2 字段约束（canonical）

| 字段 | 类型 | 约束 |
|------|------|------|
| `ReminderStore.schemaVersion` | `number` | 必填；固定为 `1`；不匹配视为损坏并走备份降级 |
| `ReminderStore.reminders` | `Reminder[]` | 必填；数组；元素须全部通过 `sanitizeReminder`；规范排序；不包含历史/删除项 |

### 3.3 写入不变量

- **原子写**：写同目录临时文件 `reminders.json.tmp` → `fs.renameSync(tmp, target)`；Windows 上 rename 抛 `EPERM`/`EEXIST` 时重试一次；仍失败则清理临时文件并抛出错误。目录不存在时先 `mkdirSync(dir, { recursive: true })`。
- 写入内容仅为 `{ schemaVersion: 1, reminders: [ ...规范排序... ] }`；不写入 UI 状态、窗口位置、设置。
- 成功返回后，磁盘内容必须等于调用方传入的列表（逐字节由同一序列化函数产生）。
- 读取后从不自动删除未到期/到期未确认的提醒；删除只发生在 `cancel` 与 `complete` 操作成功持久化时（以及创建时越界校验拒绝，根本不写入）。

### 3.4 错误语义

- `load()` 遇到 I/O 错误（除「文件不存在」）时按损坏处理（尝试备份；备份失败仍返回空集合并记录无标题日志），不阻止启动；若无法写回空 store，在下次成功保存前保持空内存态。
- `save()` 失败向上抛出；由 `ReminderService` 决定回滚/重试（见 §7）。
- **失败注入（测试）**：不得为测试在产品代码中加入环境变量 failpoint。E2E 通过文件系统制造确定性失败：① 启动前写入损坏的 `reminders.json` 验证读取降级与备份（quickstart E2E-18）；② 启动前把 `reminders.json.tmp` 创建为**目录**，使 `writeFileSync(tmp, …)` 必然失败，验证 `store_error` 的界面/草稿保留/不显示未保存提醒，并在移除该目录后重试成功（quickstart E2E-19）。清理临时路径失败时只忽略错误，不得递归删除目录或真实用户数据。

---

## 4. 解析结果（瞬时，不持久化）

`parseReminderInput(text, now)` 返回判别联合：

```ts
type TimeKind = 'duration' | 'clock' | 'default';
type TimeSource = 'explicit' | 'default';

type ParsedSchedule = {
  dueAt: number;        // epoch ms 整数；now < dueAt <= now + 86_400_000
  title: string;        // 1–60 码点，已清洗/默认
  timeKind: TimeKind;   // duration=相对时长（含天）；clock=钟点；default=无时间套默认
  timeSource: TimeSource; // explicit | default
  matchedText: string;  // 被识别的时间片段（默认时为空字符串）；用于调试/测试
};

type ParserErrorCode =
  | 'empty'
  | 'incomplete_time'
  | 'unsupported_time'
  | 'too_far'
  | 'past'
  | 'invalid_time'
  | 'input_too_long'
  | 'title_too_long';

type ParseResult =
  | ({ ok: true } & ParsedSchedule)
  | { ok: false; code: ParserErrorCode; message: string };
```

### 4.1 字段约束（canonical）

| 字段 | 约束 |
|------|------|
| `ParsedSchedule.dueAt` | 有限整数；`now < dueAt ≤ now + 86_400_000`（恰好 24h 允许）；`duration` 类 = `now + round(时长 ms)`；`clock` 类 = 本地时区计算的目标时刻（秒、毫秒为 0）；`default` 类 = `now + 600_000` |
| `ParsedSchedule.title` | 1–60 码点；trim；不含被移除时间片段与首尾填充短语；默认标题规则：`duration`/`default` 空标题 → `计时结束`；`clock` 空标题 → `提醒` |
| `ParsedSchedule.timeKind` | `'duration'`（含 `半天后`/`一天后` 等 ≤24h 天单位）、`'clock'`、`'default'` |
| `ParsedSchedule.timeSource` | `timeKind === 'default'` 时为 `'default'`；否则 `'explicit'` |
| `ParsedSchedule.matchedText` | 命中的规范化时间表达式子串（保留原文中的写法）；`default` 时为空串 |
| `ParseError.code` | 仅上述 8 个枚举值之一 |
| `ParseError.message` | 精确等于 §6 对应中文 canonical 文案（不随 UI 位置变化） |

### 4.2 解析结果到提醒的映射（`createReminder`）

输入：`ParsedSchedule`（已校验 `ok: true`）、`now`（权威当前时间）、`id`（UUID）：

```text
Reminder.id            = id
Reminder.title         = schedule.title
Reminder.dueAt         = schedule.dueAt
Reminder.createdAt     = now
Reminder.timerStartedAt= now
Reminder.status        = 'scheduled'
Reminder.snoozeCount   = 0
Reminder.timeSource    = schedule.timeSource
```

**预览与提交的时间差**：预览以渲染进程每秒更新的 `now` 计算；提交时主进程用自身 `now` 重新解析。因此同一条输入在预览与保存之间 `dueAt` 允许相差不超过 1 秒（SC-003），到期钟点（`HH:mm`）、标题与 `timeSource` 必须一致。若提交时解析失败（如恰好跨过「今天」的边界或超过 24h），主进程返回对应错误，不保存。

### 4.3 解析器错误码与消息（canonical）

| `code` | 触发条件（摘要） | `message`（精确文本） |
|--------|------------------|------------------------|
| `empty` | trim 后为空，或仅空白/标点 | `请输入提醒内容。`（UI 对空/纯标点不显示错误，仅禁用提交） |
| `incomplete_time` | 只有日期/时段词而无具体钟点（如「明早」「今天下午」「今晚」「傍晚」） | `要写明几点，比如「明早 8 点」。` |
| `unsupported_time` | 周/星期/礼拜/月/年/月底/月末/周末等长期表达（含「下周一 9 点」这类仅由长期词修饰的钟点） | `只支持 24 小时内的具体时间，比如「明天 9 点」或「20 分钟后」。` |
| `too_far` | 可解析但 `dueAt − now > 86_400_000`（如「25 小时后」「一天半后」「后天」「大后天」、超出 24h 的具体日期） | `DayCue 只记 24 小时内的事，这个提醒太远了。` |
| `past` | 明确日期/时间的到期 ≤ 当前时间（如「今晚 8 点」在 21:00、时长为 0/负数） | `这个时间已经过去了，换一个 24 小时内的未来时间吧。` |
| `invalid_time` | 非法日期/时刻（如 2 月 30 日、非闰年 2 月 29 日、4 月 31 日、25:00、10:75） | `这个时间看起来不太对，换一个具体时间试试。` |
| `input_too_long` | 输入（trim 后）Unicode 码点数 > 120 | `提醒内容最多 120 个字符，请缩短一些。` |
| `title_too_long` | 清洗后标题 Unicode 码点数 > 60 | `提醒标题最多 60 个字符，请缩短一些。` |

> UI 可对错误前缀添加图标/颜色，但**不得改写**上述 `message` 文案（测试与 E2E 依赖精确文本）。`empty` 之外的所有错误都保留用户输入原文，不截断、不清空。

---

## 5. 排序、派生选择器与计时盘字段

### 5.1 规范排序 `sortReminders(reminders)`

比较器（返回新数组，不修改入参）：

1. `Reminder.dueAt` 升序（数值差）。
2. `Reminder.createdAt` 升序。
3. `Reminder.id` 字典序（`<`/`>` 比较，作为确定性 tie-break）。

所有存储写入、快照、响铃队列、列表、计时盘选择都必须使用该顺序。

### 5.2 派生选择器

| 选择器 | 定义 | 用途 |
|--------|------|------|
| `getRingingQueue(reminders)` | `sortReminders(reminders.filter(r => r.status === 'ringing'))` | 响铃覆盖层当前项 = `[0]`；等待数 = `length - 1` |
| `getNextScheduled(reminders)` | `sortReminders(reminders.filter(r => r.status === 'scheduled'))[0] ?? null` | 厨房计时盘展示对象（**不含** ringing；响铃时由覆盖层接管） |
| `getScheduled(reminders)` | `sortReminders(reminders.filter(r => r.status === 'scheduled'))` | 「接下来」列表数据源 |
| `progressFraction(reminder, now)` | `clamp((reminder.dueAt − now) / (reminder.dueAt − reminder.timerStartedAt), 0, 1)`；若 `dueAt <= timerStartedAt` 返回 0 | 计时盘圆弧/旋钮比例（仅对 `scheduled` 有意义；`ringing` 时为 0） |
| `remainingMs(reminder, now)` | `max(0, reminder.dueAt − now)` | 倒计时读数与相对时间 |

**计时盘中心读数**：`totalSec = Math.ceil(remainingMs / 1000)`；`totalSec ≥ 3600` → `H:MM:SS`（小时不补零，如 `2:18:42`）；否则 `MM:SS`（如 `18:42`、`00:06`）。空闲时显示当前钟点 `HH:mm` 与日期。

**列表行展示**：
- 钟点：`formatClock(dueAt)`（`HH:mm`，24 小时制）。
- 日期标签：`formatDayTag(dueAt, now)`，只可能是 `今天` 或 `明天`（因创建时 ≤24h；时钟回拨导致更远日期时可显示 `明天` 以外？规则：按本地日历日差 ≤0→`今天`，1→`明天`，其他→`M 月 D 日` 作为防御性显示）。
- 相对剩余时间：`formatRelativeShort(dueAt − now)`（按秒/分钟向上取整，与倒计时一致；规则见 `contracts/ui-contract.md` §5），如 `6 秒后`、`18 分钟后`、`2 小时 18 分钟后`；到期后（ringing 且快照尚未切换）显示 `已到时间` 或 `响铃中`。
- 标题 + 取消按钮（仅 `scheduled` 行显示）。

---

## 6. 状态机与纯迁移函数

### 6.1 状态迁移表

| 当前状态 | 事件 | 条件 | 新状态 | 数据变化 | 副作用（由服务层触发） |
|----------|------|------|--------|----------|------------------------|
| （不存在） | `create(ok schedule)` | 解析有效；`now < dueAt ≤ now+24h` | `scheduled` | 新 `Reminder`（§4.2） | 保存 → 广播 → 更新托盘提示 |
| `scheduled` | `tick(now)` / 启动/唤醒核对 | `dueAt ≤ now` | `ringing` | 无字段变化（仅 `status`） | 保存（失败不阻止）→ 广播 → `onDue` 通知/置前/闪烁 → 更新托盘 |
| `scheduled` | `cancel(id)` | `dueAt > now` | （删除） | 从集合移除 | 保存 → 广播 → 更新托盘 |
| `ringing` | `complete(id)` | 存在且为 `ringing` | （删除） | 从集合移除 | 保存 → 广播 → 更新托盘；若有下一条响铃由界面继续展示，铃声不断 |
| `ringing` | `snooze(id, now)` | 存在且为 `ringing` | `scheduled` | `dueAt = now + snoozeMs`；`timerStartedAt = now`；`snoozeCount += 1`；`timeSource` 不变 | 保存 → 按新 `dueAt` 重新排序 → 广播 → 更新托盘 |
| `scheduled` | `cancel(id)` | `dueAt ≤ now`（竞态） | 先经 `tick` 转 `ringing` | 不删除 | 触发到点（若尚未触发）；返回 `already_ringing` |
| `scheduled` | `complete(id)` | 任意 | 不变 | 无 | 返回 `not_ringing` |
| `ringing` | `snooze(id, now)`（重复/非响铃） | 已不是 `ringing` | 不变 | 无 | 返回 `not_ringing` |
| 不存在 | `complete(id)` | — | 不变 | 无 | 幂等成功（返回当前快照） |
| 不存在 | `snooze(id)` / `cancel(id)` | — | 不变 | 无 | 返回 `not_found` |

### 6.2 纯函数签名（`src/shared/reminders.ts`）

```ts
createReminderFromSchedule(schedule: ParsedSchedule, now: number, id: string): Reminder
applyDue(reminders: Reminder[], now: number): { reminders: Reminder[]; newlyRinging: Reminder[] }
cancelReminder(reminders: Reminder[], id: string, now: number):
  | { ok: true; reminders: Reminder[] }
  | { ok: false; code: 'not_found' | 'already_ringing'; reminders: Reminder[] }
completeReminder(reminders: Reminder[], id: string):
  | { ok: true; reminders: Reminder[]; removed: boolean }
  | { ok: false; code: 'not_ringing'; reminders: Reminder[] }
snoozeReminder(reminders: Reminder[], id: string, now: number, snoozeMs: number):
  | { ok: true; reminder: Reminder; reminders: Reminder[] }
  | { ok: false; code: 'not_found' | 'not_ringing'; reminders: Reminder[] }
sortReminders(reminders: Reminder[]): Reminder[]
sanitizeReminder(raw: unknown): Reminder | null
```

**约定**：
- 所有函数返回新数组/新对象，不修改入参（structural sharing 可选）。
- `applyDue` 把所有 `scheduled && dueAt <= now` 的条目改为 `ringing`，按排序返回 `newlyRinging`；已 `ringing` 的不重复进入 `newlyRinging`。
- `completeReminder` 对不存在 id 返回 `{ok:true, removed:false, reminders}`；对 `scheduled` 返回 `not_ringing`；对 `ringing` 删除并 `removed:true`。
- `cancelReminder` 纯函数要求调用方先 `tick`；纯函数本身仍校验 `dueAt <= now` 返回 `already_ringing`（双保险）。
- `snoozeReminder` 不校验 24 小时创建上限；`snoozeMs` 由调用方传入（服务层生产固定 `SNOOZE_MS`，测试可注入 2500 加速值或其它值）。
- `snoozeReminder` 后 `reminders` 按规范排序返回。
- 无 `archiveReminder`/`markCompleted`/`restore` 等函数；不存在可恢复删除的 API。

### 6.3 服务层（`ReminderService`）不变量

1. 主进程只有一份 `ReminderService` 实例，持有唯一内存集合 `this.reminders`。
2. 任何**用户主动变更**（create/cancel/complete/snooze）必须 `save` 成功后才更新 `this.reminders` 并 `onChange`；`save` 抛错时 `this.reminders` 不变，返回 `{ok:false, error:{code:'store_error', message}}`（文案见 §8）。
3. `tick()` 的到期迁移：若 `applyDue` 产生新响铃，先更新 `this.reminders`、触发 `onChange` 与 `onDue`，再尝试 `save`；`save` 失败时保留内存状态并标记 `dirty`，后续 `tick`/变更时重试 `save`；不重复触发 `onDue`（因为状态已是 `ringing`）。
4. `tick()` 使用 `now()` 单次采样；迁移判定 `dueAt <= now`（等于即到期）。
5. 每 250ms 调用一次 `tick`（可配置注入用于测试）；`init`、`flushStartupRinging`、`powerMonitor.resume`、`unlock-screen`、窗口恢复显示时主动调用。
6. `init()` 不触发 `onDue`；`flushStartupRinging()` 对当前所有 `ringing`（含 init 新转的与上次遗留的）按规范顺序各调用一次 `onDue` 并置为已通知；只调用一次（多次调用无效果）。
7. 单条 `onDue` 回调抛错不得中断其他提醒的通知或队列；异常被捕获并记录无标题日志。
8. 关闭/`dispose` 时清除定时器并终止语音；不再发出变更。

---

## 7. `ReminderSnapshot`（运行时只读视图）

```ts
type ReminderSnapshot = {
  reminders: Reminder[]; // 规范排序；仅 scheduled/ringing；深拷贝/结构化克隆后传给渲染进程
  now: number;           // 主进程生成快照时的 epoch ms
};
```

- 初次 `reminders:get` 返回当前快照；每次成功变更（含 `tick` 新响铃、到期保存重试成功）后通过 `reminders:changed` 推送新快照。
- 渲染进程以快照中的 `reminders` 为数据源，用本地 `useNow(250)` 的 `Date.now()` 计算倒计时显示；若渲染进程时钟与主进程相差较大，倒计时视觉可能偏移，但到期/响铃状态始终由主进程快照驱动（不会提前/延后响铃的判定）。
- 快照不包含历史、已完成、设置或窗口状态。

---

## 8. 错误码与结果类型（IPC 层）

### 8.1 `CreateReminderResult`

```ts
type CreateErrorCode = ParserErrorCode | 'store_error' | 'invalid_request';

type CreateReminderResult =
  | { ok: true; reminder: Reminder; snapshot: ReminderSnapshot }
  | { ok: false; error: { code: CreateErrorCode; message: string } };
```

- `empty` 通常由 UI 在调用前拦截（空输入不调用）；若直接调用仍返回 `empty`。
- `store_error` 文案：`无法保存到本机，请检查磁盘空间或权限后重试。`
- `invalid_request` 文案：`请求格式不正确，请重试。`

### 8.2 `ActionResponse`

```ts
type ActionErrorCode = 'not_found' | 'already_ringing' | 'not_ringing' | 'store_error' | 'invalid_request';

type ActionResponse =
  | { ok: true; snapshot: ReminderSnapshot; reminder?: Reminder }
  | { ok: false; error: { code: ActionErrorCode; message: string } };
```

- `complete`：id 不存在时返回 `ok: true`（幂等）；`store_error` 时保留 ringing 状态并返回错误，UI 显示 toast 并允许重试。
- `cancel`：`already_ringing` 时客户端不需要 toast（即将出现响铃卡片），但必须刷新/等待快照；`store_error` 显示 toast。
- `snooze`：成功时 `reminder` 为更新后的对象；`not_ringing`/`not_found` 通常来自双击/竞态，UI 静默忽略并采用最新快照；`store_error` 显示 toast 并保留响铃卡片。
- 错误文案：
  - `not_found`：`这条提醒已经不存在了。`
  - `already_ringing`：`这条提醒已经到点了，请先处理响铃。`
  - `not_ringing`：`这条提醒当前不在响铃状态。`
  - `store_error`：`无法保存到本机，请检查磁盘空间或权限后重试。`
  - `invalid_request`：`请求格式不正确，请重试。`

### 8.3 失败语义速查

| 场景 | 主进程行为 | 界面行为 |
|------|------------|----------|
| 创建时保存失败 | 不提交内存、不广播、返回 `store_error` | 保留输入、显示错误文案、不清空、不显示新提醒 |
| 取消时保存失败 | 保留提醒、不广播、返回 `store_error` | 行保留，toast 提示重试 |
| 完成时保存失败 | 保留 ringing、不广播、返回 `store_error` | 响铃卡片保持，toast 提示重试，按钮恢复可点 |
| 推迟时保存失败 | 保留 ringing、不广播、返回 `store_error` | 响铃卡片保持，toast 提示重试，按钮恢复可点 |
| 到点迁移保存失败 | 内存转 ringing 并广播/响铃；标记 dirty 后续重试 | 正常显示响铃卡片；下次成功保存后恢复一致 |
| 读取到损坏文件 | 备份、空/清洗后启动 | 正常展示空/有效列表；无阻塞弹窗 |

---

## 9. 语音会话（瞬时，不持久化）

```ts
type VoicePhase = 'idle' | 'starting' | 'listening'; // 渲染进程本地状态；出错时回到 idle 并展示 error
type VoiceErrorCode = 'no-audio' | 'no-permission' | 'unavailable' | 'no-result' | 'network' | 'too-long' | 'unknown';

type VoiceEvent =
  | { type: 'ready'; mode: 'windows' | 'macos' }
  | { type: 'hypothesis'; text: string }
  | { type: 'result'; text: string; confidence?: number }
  | { type: 'error'; code: VoiceErrorCode; message: string } // 终止事件
  | { type: 'end' };                                          // 终止事件（正常结束/手动停止）
```

- 主进程 `VoiceBridge` 的权威会话状态：`sessionId`、子进程/夹具句柄、`autoEndTimer`（收到首个 `result` 后 1.5s）、`noFinalTimer`（start 后 15s）、`hasFinal`、`terminalEmitted`。每个会话恰好发出一个终止事件（`error` 或 `end`）。
- 渲染进程瞬时值：`draft`（已确认最终文字的草稿，来自 `App`）、`interim`（最近一次未确认临时文字，空串表示无）、`hasFinal`（本会话是否已收到至少一个 `result`）。显示值为 `appendTranscript(draft, interim)`（聆听中）或 `draft`（非聆听）；提交只使用 `draft`（不含 `interim`）。
- `appendTranscript(existing, addition)` 规则：`addition` 为空返回 `existing`；`existing` 为空返回 `addition`；若 `existing` 末字符与 `addition` 首字符均为 ASCII 字母/数字则中间加一个空格，否则直接拼接；不清空/不 trim 现有内容（由解析器 trim/清洗）。
- 不保存音频；`VoiceEvent` 文本不写日志；`result` 合并进草稿后若总码点数 > 120，不修改草稿，主进程/渲染进程发出 `too-long` 错误并结束本次会话（具体由渲染进程检测并停止语音，详见 `contracts/voice-protocol.md`）。
- 无历史语音记录；应用重启不恢复语音会话。

---

## 10. 窗口与托盘状态（运行时）

| 状态 | 类型 | 说明 |
|------|------|------|
| `windowVisible` | `boolean` | 由主进程 `win.isVisible()` 派生；关闭按钮触发 `hide` 而非销毁 |
| `windowPinned` | `boolean` | 初始 `false`；`togglePin` 切换内存值并返回；不持久化 |
| `platform` | `'win32' \| 'darwin' \| 其他` | 来自 `process.platform`；驱动标题栏与托盘行为 |
| `voiceMode` | `'windows' \| 'macos' \| 'none'` | 启动时由平台与辅助程序路径检测决定；不变更 |
| `trayTooltip` | `string` | 由快照派生：`DayCue` / `DayCue · N 个提醒` / `DayCue · 到时间了` |
| `isQuitting` | `boolean` | `before-quit` 置 true，允许窗口真正关闭 |

---

## 11. 典型时间线（数据视角）

1. **14:00:00 创建「20 分钟后关火」**：`dueAt=14:20:00.000`, `createdAt=timerStartedAt=14:00:00.0xx`, `status='scheduled'`, `snoozeCount=0`, `timeSource='explicit'`；保存成功 → 快照广播；计时盘 `f=1` 满环。
2. **14:00:00 创建「交周报」**：`dueAt=14:10:00.0xx`, `timeSource='default'`；标题「交周报」；预览标注「默认 10 分钟后」。
3. **14:09:59.8 tick**：`dueAt > now`，状态不变；14:10:00.0 tick（实际发生 14:10:00.0–14:10:00.25 之间）→ `status='ringing'`，`newlyRinging=[该条]`；广播快照（`now` 更新）；`onDue` 触发通知/置前/闪烁。
4. **14:10:03 点击「5 分钟后再提醒」**：`dueAt=14:15:03.xxx`, `timerStartedAt=14:15:03.xxx`（等于 now）, `status='scheduled'`, `snoozeCount=1`；保存 → 排序 → 广播；计时盘满环 5 分钟。
5. **14:15:03+ tick**：再次 `ringing` → 再次 `onDue`（仅一次）。
6. **14:15:10 点击「完成了」**：从集合删除并保存 → 广播；存储文件中不再有该条；无历史文件。
7. **应用被彻底退出后在 14:15:03+ 重新启动**：`load` 读到 `scheduled` 且 `dueAt ≤ now` → `init` 中 `applyDue` 转 `ringing` 并保存 → 窗口就绪后 `flushStartupRinging` 触发一次 `onDue` → 响铃卡片显示。

---

## 12. 数据生命周期与隐私

- 提醒只在本机 `userData` 目录；没有服务端、数据库、缓存副本或导出文件。
- 删除（完成/取消）立即物理移除；损坏备份 `reminders.corrupt-<ts>.json` 可能短时保留旧数据，但仅在损坏恢复时产生，不构成常规历史/归档；下次损坏时继续独立命名，不自动恢复。
- 无遥测、无分析事件、无崩溃上报；日志不包含标题/输入/语音文本。
- 卸载应用时由安装器/用户删除用户数据目录；本版无内置清理向导（范围外）。
