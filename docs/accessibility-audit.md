# Accessibility Audit — DayCue 日刻

> **日期**：2026-12-26 · **范围**：Windows 打包/构建版本（Chromium 130 内核），对照 `spec.md` FR-037–FR-039、`contracts/ui-contract.md` §10 与 WCAG 2.1 AA 相关条款。
> **证据来源**：Playwright E2E（`tests/e2e/app.spec.ts`，19/19 通过）、真实窗口截图（`docs/screenshots/`，8 张 Windows 状态图）、代码审查与对比度计算。未执行真实读屏软件（NVDA/VoiceOver）的人工会话；macOS 辅助技术与原生红绿灯交互未在 macOS 上实测。

## 1. 审查清单与结果

| 检查项 | 结果 | 证据 / 说明 |
|--------|------|-------------|
| 首次启动输入框自动聚焦 | 通过 | `autoFocus` + mount rAF focus；E2E-01 断言 `composer-input` `toBeFocused()` |
| 创建成功后清空并重新聚焦输入框 | 通过 | App `submit` 成功分支清空草稿、rAF 聚焦；E2E-02/E2E-03/E2E-13/E2E-14 断言 |
| 语音结束/失败后焦点回到输入框 | 通过 | App 监听 `voice.phase` 从非 idle → idle；E2E-13（自动结束）与 E2E-14（Enter 立即提交、`!no-audio` 失败）断言 |
| 麦克风按钮 `aria-label` 随状态切换 + `aria-pressed` | 通过 | idle「开始语音输入」/聆听「停止语音输入」；E2E-13 断言切换与 `aria-pressed` |
| 发送/置顶/最小化/关闭/取消按钮可访问名称 | 通过 | 均带 `aria-label` 或可见文本 + `title`；图标按钮 `aria-hidden="true"`；取消按钮 `aria-label="取消提醒：{标题}"` |
| 计时盘对辅助技术的等价摘要 | 通过 | `role="img"` + 动态 `aria-label`（空闲：「现在 HH:mm，…，没有待提醒事项。」；活动：「下一个提醒：标题，HH:mm 到期，还剩 …」）；E2E-01/E2E-12 断言空闲摘要 |
| 响铃卡片模态语义 | 通过 | `role="alertdialog"`、`aria-modal="true"`、`aria-labelledby="alarm-title"`、`aria-describedby="alarm-due"`；背景 `.app-shell` 设置 `inert` + `aria-hidden="true"`（App effect） |
| 响铃焦点管理：默认聚焦「完成了」 | 通过 | overlay 挂载/`active.id` 变化时 rAF focus 完成按钮；E2E-07/E2E-15 断言 `toBeFocused()` |
| 响铃 Tab 循环（焦点陷阱）与焦点感知提示 | 通过 | `AlarmOverlay` 捕获 Tab/Shift+Tab 在两个按钮间循环；提示随焦点在「按 Enter 完成」/「按 Enter 推迟」间切换；E2E-15 断言 Tab 后焦点在 `alarm-snooze` 且提示变化 |
| Esc 与遮罩点击不关闭/不删除/不推迟 | 通过（代码审查） | `AlarmOverlay` 未给遮罩绑定点击处理，卡片未处理 Escape；无全局 Esc 关闭逻辑；E2E 不使用 Esc 关闭，卡片只能通过两个按钮结束 |
| 响铃关闭后恢复原焦点 | 通过（代码审查） | 挂载时记录 `document.activeElement`，卸载时若仍存在则 `focus()` |
| 键盘可达性与可见焦点 | 通过 | 所有控件为原生 `button`/`input`；`:focus-visible` 2px 轮廓；橙色主按钮/深色 toast 上有专门高对比轮廓；无 `outline:none` 无替代（输入框用卡片 `:focus-within` 边框 + 外圈提示，本身无 outline，由卡片提供明显焦点态） |
| 中文输入法组合期间 Enter 不提交 | 通过 | `compositionstart/end` + `nativeEvent.isComposing` + `keyCode === 229` 三重判断；E2E-06 用合成组合事件验证 |
| 最小 940×640 布局 | 通过 | E2E-17 将窗口调整为 940×640，验证计时盘/输入框/麦克风/发送/4 胶囊/列表/页脚均在视口内、无重叠、无横向滚动；`docs/screenshots/08-min-size.png` 视觉复核；占位文案已缩短为「说一件事，比如「20 分钟后关火」」确保完整显示 |
| 长标题/长错误提示折行/省略 | 通过 | 计时盘标题 2 行截断（`title` 提示全文）；列表标题单行省略（`title` 属性）；预览行单行省略（`title` 属性）；响铃标题最多 3 行 `overflow-wrap:anywhere`；错误行可换行不溢出 |
| `prefers-reduced-motion` | 通过（样式 + 代码审查） | 全局将动画/过渡时长降至 0.001ms，并显式禁用铃铛摇摆、麦克风脉冲、聆听呼吸点与覆盖层/卡片入场动画；倒计时读数仍每秒更新（E2E 不依赖动画） |
| 文本对比度 WCAG AA | 通过（计算验证，见 §2） | 正文/次要文字 ≥ 4.5:1；大号最近钟点 ≥ 3:1；橙色主按钮白字 4.55:1（hover 4.74:1）；弱提示文字调深至 4.53:1（纸上） |
| 不依赖颜色单独传达状态 | 通过 | 错误带 ⓘ 图标 + 文案；聆听有文案「正在听…」+ `aria-pressed`；最近一条有颜色 + 排序位置；队列有文字数量；预览为点 + 文案 |

## 2. 对比度计算（WCAG 相对亮度）

| 前景 / 背景 | 对比度 | 用途与判定 |
|-------------|--------|------------|
| `#201e1a` / `#f3eee3`（墨 / 纸） | 14.38:1 | 正文、标题、读数 — 远超 AA |
| `#201e1a` / `#fbf8f1`（墨 / 卡片） | 15.69:1 | 输入、卡片标题 — 通过 |
| `#686155` / `#f3eee3`（次要墨 / 纸） | 5.29:1 | 日期、辅助文案 — 通过 |
| `#686155` / `#fbf8f1`（次要墨 / 卡片） | 5.77:1 | 预览、按钮次文本 — 通过 |
| `#746b5e` / `#f3eee3`（弱提示 / 纸） | 4.53:1 | 页脚、天数标签、提示行 — 通过（已由 `#888071` 调深） |
| `#746b5e` / `#fbf8f1`（弱提示 / 卡片） | 4.94:1 | 占位符、提示 — 通过 |
| `#b0391d` / `#fbe3da`（强调墨 / 强调浅底） | 4.96:1 | 队列胶囊、最近相对时间、hover 胶囊 — 通过 |
| `#b0391d` / `#f3eee3`（强调墨 / 纸） | 5.26:1 | 最近一条相对时间 — 通过 |
| `#c84122` / `#fbf8f1`（深朱橙 / 卡片） | 4.67:1 | 错误提示、响铃眉题 — 通过 |
| `#c84122` / `#f3eee3`（深朱橙 / 纸） | 4.29:1 | 最近一条大号钟点（23px/600，大文本阈值 3:1）— 通过 |
| `#fff9f2` / `#cc4423`（按钮白字 / 主按钮底色） | 4.55:1 | 「完成了」默认态、发送 hover、聆听麦克风 — 通过 |
| `#fff9f2` / `#c84122`（按钮白字 / hover） | 4.74:1 | 主按钮 hover — 通过 |

> 说明：禁用态按钮（灰底灰图标，如空输入时的发送按钮）按 WCAG 对非活动控件豁免；非文本图形（进度环、图标）与其相邻背景对比均 ≥ 3:1（朱橙进度环 vs 暖纸底约 3.3:1）。

## 3. E2E 中与可访问性直接相关的断言

- E2E-01：输入框初始焦点、计时盘空闲 `aria-label`。
- E2E-06：IME 组合期间 Enter 不提交。
- E2E-07 / E2E-15：响铃卡片默认焦点、Tab 到「5 分钟后再提醒」、`alarm-hint` 文案随焦点变化、关闭后焦点回输入框。
- E2E-13 / E2E-14：麦克风 `aria-label`/`aria-pressed`、语音结束或失败后输入框焦点、错误文案。
- E2E-17：`pin-button` `aria-pressed` 切换、940×640 布局与无横向滚动。

## 4. 已知限制与待人工验证项

1. 未用 NVDA / VoiceOver 进行真实读屏会话；语义/名称通过 DOM 审查与自动化断言验证，仍建议在发布前做一次人工读屏冒烟。
2. macOS 原生红绿灯、菜单栏/通知辅助技术交互未在 macOS 实测（D-03 边界；见 `quickstart.md` §7.2 人工清单）。
3. 响铃覆盖层出现时 `backdrop-filter: blur(9px)` 在低端设备（软件渲染）上可能增加瞬时 GPU/CPU，但不影响可访问性；`prefers-reduced-motion` 不影响该静态模糊。
4. 高对比度（Windows 强制颜色）模式未专门适配；基础颜色为 CSS 变量，可在后续迭代补充 `forced-colors` 媒体查询。
