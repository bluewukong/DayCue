# Measurements — DayCue 日刻

> 生成时间：2026-12-26T06:16:21.098Z ｜ 环境：win32 x64 ｜ Node v24.5.0
> 被测目标：dist/win-unpacked/DayCue.exe (packaged)
> 说明：测量使用临时 `DAYCUE_USER_DATA`（`DAYCUE_E2E=1` 仅用于隔离数据目录），未读写真实提醒数据；不伪造数据，失败项如实记录。

## 1. 测量口径

- **冷启动**：从调用 Electron 启动到「`empty-state` 已渲染（初始快照已加载）且 `composer-input` 获得焦点」的墙钟时间；重复 5 次，记录每次与中位数。包含托盘创建与 Chromium/渲染进程初始化。
- **空闲 CPU / 内存**：全新实例进入空闲态后稳定 1 秒，采集 60 次（每秒一次）`app.getAppMetrics()`；CPU 为各进程 `cpu.percentCPUUsage` 之和的 60 秒平均值（Electron/Chromium 口径，可能超过 100% 表示多核累加）。内存主指标为各进程 `memory.privateBytes` 之和（active private working set，与 Windows 任务管理器「内存」列口径一致）；同时记录各进程 `workingSetSize` 直接求和作为参考（会把跨进程共享页重复计入，必然高于任务管理器口径）。
- **体积**：`dist/` 中安装包文件大小、`out/renderer/assets` 目录总大小、`dist/win-unpacked/resources/app.asar` 大小。
- **网络 / 语音进程**：采集期间页面外部 HTTP(S) 请求数；空闲稳定后统计命令行含 `windows-dictation.ps1`（Windows）或 `daycue-dictation-macos`（macOS）的辅助进程数（排除执行查询的 PowerShell 本身）。
- **渲染策略**：应用在 ready 前调用 `app.disableHardwareAcceleration()`（4Hz 轻量界面，避免虚拟化/远程桌面环境下 GPU 进程占用异常膨胀）；CPU 与内存数据均在该配置下测得。

## 2. 结果与目标（SC-008 / FR-042）

| 指标 | 实测 | 目标 | 结论 |
|------|------|------|------|
| 冷启动（5 次中位数） | 0.78 秒（各次：1.06 / 0.78 / 0.76 / 0.73 / 0.82 秒） | ≤ 2.00 秒 | 达标 |
| 空闲 60 秒平均 CPU | 0.09%（峰值 0.30%） | ≤ 2% | 达标 |
| 空闲内存（active private working set，60 秒平均 / 峰值） | 145.0 MB / 146.7 MB | 平均 ≤ 300 MB | 达标 |
| 参考：workingSetSize 直接求和（含重复共享页） | 平均 378.4 MB / 峰值 379.8 MB | 仅记录 | 口径差异见 §1 |
| Windows 安装包 | 92.43 MB（DayCue-1.0.0-Setup.exe） | 目标 ≤ 120 MB | 达标 |
| macOS 产物（DMG/ZIP） | 当前未生成（非 macOS 环境，由 macOS 环境/CI 生成后补记） | 记录体积 | 未验证 |
| 渲染层资源（out/renderer/assets） | 9.68 MB | 记录并保持精简 | 已记录 |
| app.asar（win-unpacked） | 9.77 MB | — | 已记录 |
| 外部网络请求（采集期间） | 0 条 | 0 | 达标 |
| 空闲语音辅助进程 | 0 | 0 | 达标 |

## 3. 全部产物文件

- `dist/DayCue-1.0.0-Setup.exe`：92.43 MB（96916410 bytes）

## 4. 差距、原因与后续优化（若不达标）

- 本次测量未发现超出目标或违背 0 网络 / 0 语音进程要求的差距。（macOS 产物与运行时指标仍需在 macOS 环境按相同口径补记。）

## 5. 复现

```bash
npm run package:win      # 生成 dist/DayCue-1.0.0-Setup.exe 与 dist/win-unpacked
node scripts/measure.mjs # 重新生成本文件
```

> 测量脚本使用 Playwright 驱动真实 Electron 窗口（打包后的 `DayCue.exe`，缺失时回退到 `out/main/index.js`）；CPU/内存来自 Electron `app.getAppMetrics()`，与任务管理器/活动监视器口径可能不同，已在 §1 说明。
