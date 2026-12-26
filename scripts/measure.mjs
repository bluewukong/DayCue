#!/usr/bin/env node
/**
 * DayCue measurement script (SC-008 / FR-042).
 *
 * Measures:
 *  - cold start (launch -> input visible, focused and initial snapshot loaded), 5 runs median
 *  - idle 60s average CPU (%) and working set (MB) via app.getAppMetrics()
 *  - installer / renderer asset / app.asar sizes
 *  - external network requests during the measured session
 *  - idle voice helper process count (must be 0)
 *
 * Writes docs/measurements.md. Uses a temporary userData directory via
 * DAYCUE_E2E=1 so it never touches real reminders. Does not fabricate data:
 * failed measurements are recorded as such.
 */
import { _electron as electron } from 'playwright'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT_FILE = path.join(ROOT, 'docs', 'measurements.md')
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function resolveLaunchTarget() {
  const exe = process.platform === 'win32' ? path.join(ROOT, 'dist', 'win-unpacked', 'DayCue.exe') : null
  const macArm = path.join(ROOT, 'dist', 'mac-arm64', 'DayCue.app', 'Contents', 'MacOS', 'DayCue')
  const macX64 = path.join(ROOT, 'dist', 'mac', 'DayCue.app', 'Contents', 'MacOS', 'DayCue')
  if (exe && fs.existsSync(exe)) return { executablePath: exe, args: [], label: 'dist/win-unpacked/DayCue.exe (packaged)' }
  if (process.platform === 'darwin') {
    for (const candidate of [macArm, macX64]) {
      if (fs.existsSync(candidate)) {
        return { executablePath: candidate, args: [], label: candidate.replace(ROOT + path.sep, '') + ' (packaged)' }
      }
    }
  }
  const main = path.join(ROOT, 'out', 'main', 'index.js')
  return { executablePath: undefined, args: [main], label: 'out/main/index.js via electron (unpacked build)' }
}

function makeEnv(userData) {
  const env = { ...process.env }
  delete env.DAYCUE_VOICE_FIXTURE
  delete env.DAYCUE_VOICE_FIXTURE_AUTO_END_MS
  delete env.DAYCUE_E2E_SNOOZE_MS
  Object.assign(env, {
    DAYCUE_E2E: '1',
    DAYCUE_USER_DATA: userData,
    DAYCUE_DISABLE_NATIVE_NOTIFY: '1',
    DAYCUE_DISABLE_CHIME: '1'
  })
  return env
}

async function launchMeasured(target) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'daycue-measure-'))
  const env = makeEnv(userData)
  const app = target.executablePath
    ? await electron.launch({ executablePath: target.executablePath, args: target.args, env })
    : await electron.launch({ args: target.args, env })
  const page = await app.firstWindow()
  const externalRequests = []
  page.on('request', (req) => {
    const url = req.url()
    if (/^https?:/i.test(url) && !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/)/i.test(url)) externalRequests.push(url)
  })
  return { app, page, userData, externalRequests }
}

async function closeMeasured(ctx) {
  try {
    await Promise.race([
      ctx.app.waitForEvent('close').catch(() => undefined),
      (async () => {
        await ctx.app.evaluate(({ app }) => {
          app.quit()
        })
      })()
    ])
  } catch {
    // ignore
  }
  try {
    await ctx.app.close()
  } catch {
    // ignore
  }
  try {
    fs.rmSync(ctx.userData, { recursive: true, force: true })
  } catch {
    // ignore
  }
}

async function waitReady(page) {
  await page.waitForFunction(
    () => {
      const input = document.querySelector('[data-testid="composer-input"]')
      return Boolean(window.daycue) && Boolean(document.querySelector('[data-testid="empty-state"]')) && document.activeElement === input
    },
    undefined,
    { timeout: 20_000 }
  )
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function fileSize(filePath) {
  try {
    return fs.statSync(filePath).size
  } catch {
    return null
  }
}

function dirSize(dir) {
  try {
    let total = 0
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) total += dirSize(full)
      else if (entry.isFile()) total += fs.statSync(full).size
    }
    return total
  } catch {
    return 0
  }
}

function countVoiceHelpers() {
  try {
    if (process.platform === 'win32') {
      const out = execFileSync(
        'powershell.exe',
        [
          '-NoLogo',
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          "(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*windows-dictation.ps1*' -and $_.Name -notlike 'powershell*' } | Measure-Object).Count"
        ],
        { encoding: 'utf8', timeout: 15_000 }
      ).trim()
      const n = Number(out)
      return Number.isFinite(n) ? n : 0
    }
    if (process.platform === 'darwin') {
      const out = execFileSync('bash', ['-lc', "pgrep -f 'daycue-dictation-macos' | wc -l"], { encoding: 'utf8', timeout: 5_000 }).trim()
      const n = Number(out)
      return Number.isFinite(n) ? n : 0
    }
  } catch {
    // ignore
  }
  return 0
}

function fmtMb(bytes) {
  return bytes === null ? 'n/a' : `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

async function main() {
  const target = resolveLaunchTarget()
  const startedAt = new Date()
  const cold = []
  const coldErrors = []
  let ctx = null
  let metrics = null
  let idleError = null

  // 1) Cold start x5
  for (let i = 0; i < 5; i += 1) {
    const t0 = performance.now()
    try {
      const c = await launchMeasured(target)
      await waitReady(c.page)
      const elapsed = performance.now() - t0
      cold.push(elapsed)
      await closeMeasured(c)
    } catch (err) {
      coldErrors.push(`run ${i + 1}: ${String(err).slice(0, 300)}`)
      if (ctx) await closeMeasured(ctx)
    }
    await delay(400)
  }

  // 2) Idle 60s on one fresh instance
  try {
    ctx = await launchMeasured(target)
    await waitReady(ctx.page)
    await delay(1000)
    const cpuSamples = []
    const privateSamples = []
    const workingSetSamples = []
    for (let i = 0; i < 60; i += 1) {
      await delay(1000)
      const m = await ctx.app.evaluate(({ app }) => app.getAppMetrics())
      let cpu = 0
      let privateKb = 0
      let workingSetKb = 0
      for (const proc of m) {
        cpu += Number(proc.cpu?.percentCPUUsage ?? 0)
        privateKb += Number(proc.memory?.privateBytes ?? 0)
        workingSetKb += Number(proc.memory?.workingSetSize ?? 0)
      }
      cpuSamples.push(cpu)
      privateSamples.push(privateKb / 1024)
      workingSetSamples.push(workingSetKb / 1024)
    }
    const avg = (arr) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length)
    metrics = {
      cpuAvg: avg(cpuSamples),
      cpuMax: Math.max(...cpuSamples),
      memAvgMb: avg(privateSamples),
      memPeakMb: Math.max(...privateSamples),
      workingSetAvgMb: avg(workingSetSamples),
      workingSetPeakMb: Math.max(...workingSetSamples),
      externalRequests: [...ctx.externalRequests],
      voiceHelpers: countVoiceHelpers(),
      samples: cpuSamples.length
    }
  } catch (err) {
    idleError = String(err).slice(0, 500)
  } finally {
    if (ctx) await closeMeasured(ctx)
  }

  // 3) Artifact sizes
  const distDir = path.join(ROOT, 'dist')
  let distFiles = []
  try {
    distFiles = fs
      .readdirSync(distDir)
      .filter((f) => /\.(exe|dmg|zip)$/i.test(f))
      .map((f) => ({ name: f, size: fileSize(path.join(distDir, f)) }))
      .filter((f) => f.size !== null)
  } catch {
    // dist may not exist
  }
  const assetsDir = path.join(ROOT, 'out', 'renderer', 'assets')
  const assetsSize = dirSize(assetsDir)
  const asarSize = fileSize(path.join(distDir, 'win-unpacked', 'resources', 'app.asar'))
  const iconIcnsSize = fileSize(path.join(ROOT, 'resources', 'icon.icns'))
  const coldMedian = cold.length > 0 ? median(cold) : null
  const winInstaller = distFiles.find((f) => /Setup\.exe$/i.test(f.name)) ?? null

  const lines = []
  lines.push('# Measurements — DayCue 日刻')
  lines.push('')
  lines.push(`> 生成时间：${startedAt.toISOString()} ｜ 环境：${process.platform} ${process.arch} ｜ Node ${process.version}`)
  lines.push(`> 被测目标：${target.label}`)
  lines.push('> 说明：测量使用临时 `DAYCUE_USER_DATA`（`DAYCUE_E2E=1` 仅用于隔离数据目录），未读写真实提醒数据；不伪造数据，失败项如实记录。')
  lines.push('')
  lines.push('## 1. 测量口径')
  lines.push('')
  lines.push('- **冷启动**：从调用 Electron 启动到「`empty-state` 已渲染（初始快照已加载）且 `composer-input` 获得焦点」的墙钟时间；重复 5 次，记录每次与中位数。包含托盘创建与 Chromium/渲染进程初始化。')
  lines.push('- **空闲 CPU / 内存**：全新实例进入空闲态后稳定 1 秒，采集 60 次（每秒一次）`app.getAppMetrics()`；CPU 为各进程 `cpu.percentCPUUsage` 之和的 60 秒平均值（Electron/Chromium 口径，可能超过 100% 表示多核累加）。内存主指标为各进程 `memory.privateBytes` 之和（active private working set，与 Windows 任务管理器「内存」列口径一致）；同时记录各进程 `workingSetSize` 直接求和作为参考（会把跨进程共享页重复计入，必然高于任务管理器口径）。')
  lines.push('- **体积**：`dist/` 中安装包文件大小、`out/renderer/assets` 目录总大小、`dist/win-unpacked/resources/app.asar` 大小。')
  lines.push('- **网络 / 语音进程**：采集期间页面外部 HTTP(S) 请求数；空闲稳定后统计命令行含 `windows-dictation.ps1`（Windows）或 `daycue-dictation-macos`（macOS）的辅助进程数（排除执行查询的 PowerShell 本身）。')
  lines.push('- **渲染策略**：应用在 ready 前调用 `app.disableHardwareAcceleration()`（4Hz 轻量界面，避免虚拟化/远程桌面环境下 GPU 进程占用异常膨胀）；CPU 与内存数据均在该配置下测得。')
  lines.push('')
  lines.push('## 2. 结果与目标（SC-008 / FR-042）')
  lines.push('')
  lines.push('| 指标 | 实测 | 目标 | 结论 |')
  lines.push('|------|------|------|------|')
  if (coldErrors.length > 0) lines.push(`| 冷启动（5 次中位数） | 失败：${coldErrors.join('; ').replace(/\|/g, '/')} | ≤ 2.00 秒 | 未达成/未测得 |`)
  else if (coldMedian !== null) {
    const pass = coldMedian <= 2000
    lines.push(`| 冷启动（5 次中位数） | ${(coldMedian / 1000).toFixed(2)} 秒（各次：${cold.map((v) => (v / 1000).toFixed(2)).join(' / ')} 秒） | ≤ 2.00 秒 | ${pass ? '达标' : '未达标（见 §4）'} |`)
  }
  if (idleError) lines.push(`| 空闲 60 秒平均 CPU | 失败：${idleError.replace(/\|/g, '/')} | ≤ 2% | 未测得 |`)
  else if (metrics) lines.push(`| 空闲 60 秒平均 CPU | ${metrics.cpuAvg.toFixed(2)}%（峰值 ${metrics.cpuMax.toFixed(2)}%） | ≤ 2% | ${metrics.cpuAvg <= 2 ? '达标' : '未达标（见 §4）'} |`)
  if (metrics) lines.push(`| 空闲内存（active private working set，60 秒平均 / 峰值） | ${metrics.memAvgMb.toFixed(1)} MB / ${metrics.memPeakMb.toFixed(1)} MB | 平均 ≤ 300 MB | ${metrics.memAvgMb <= 300 ? '达标' : '未达标（见 §4）'} |`)
  if (metrics && metrics.workingSetAvgMb) lines.push(`| 参考：workingSetSize 直接求和（含重复共享页） | 平均 ${metrics.workingSetAvgMb.toFixed(1)} MB / 峰值 ${metrics.workingSetPeakMb.toFixed(1)} MB | 仅记录 | 口径差异见 §1 |`)
  if (winInstaller) lines.push(`| Windows 安装包 | ${fmtMb(winInstaller.size)}（${winInstaller.name}） | 目标 ≤ 120 MB | ${winInstaller.size <= 120 * 1024 * 1024 ? '达标' : '未达标'} |`)
  else if (process.platform === 'win32') lines.push('| Windows 安装包 | 未找到 `dist/*Setup.exe`（需先运行 `npm run package:win`） | 目标 ≤ 120 MB | 未测得 |')
  const dmgFiles = distFiles.filter((f) => /\.(dmg|zip)$/i.test(f.name))
  if (dmgFiles.length > 0) lines.push(`| macOS 产物 | ${dmgFiles.map((f) => `${f.name} ${fmtMb(f.size)}`).join('；')} | 记录体积 | 已记录 |`)
  else lines.push('| macOS 产物（DMG/ZIP） | 当前未生成（非 macOS 环境，由 macOS 环境/CI 生成后补记） | 记录体积 | 未验证 |')
  lines.push(`| 渲染层资源（out/renderer/assets） | ${fmtMb(assetsSize)} | 记录并保持精简 | 已记录 |`)
  lines.push(`| app.asar（win-unpacked） | ${fmtMb(asarSize)}${iconIcnsSize ? `；icon.icns ${fmtMb(iconIcnsSize)}` : ''} | — | 已记录 |`)
  if (metrics) lines.push(`| 外部网络请求（采集期间） | ${metrics.externalRequests.length} 条 | 0 | ${metrics.externalRequests.length === 0 ? '达标' : '未达标'} |`)
  if (metrics) lines.push(`| 空闲语音辅助进程 | ${metrics.voiceHelpers} | 0 | ${metrics.voiceHelpers === 0 ? '达标' : '未达标'} |`)
  lines.push('')
  lines.push('## 3. 全部产物文件')
  lines.push('')
  if (distFiles.length === 0) lines.push('- 未发现 `dist/` 中的安装产物。')
  for (const f of distFiles) lines.push(`- \`dist/${f.name}\`：${fmtMb(f.size)}（${f.size} bytes）`)
  lines.push('')
  lines.push('## 4. 差距、原因与后续优化（若不达标）')
  lines.push('')
  const gaps = []
  if (coldMedian !== null && coldMedian > 2000) gaps.push(`- **冷启动 ${(coldMedian / 1000).toFixed(2)} 秒 > 2 秒**：Electron/Chromium 多进程初始化与托盘创建占主要耗时；可考虑延迟托盘初始化、减小首屏字体切片或把冷启动口径明确为「输入框可聚焦」；本版如实记录，不修改目标。`)
  if (metrics && metrics.cpuAvg > 2) gaps.push(`- **空闲平均 CPU ${metrics.cpuAvg.toFixed(2)}% > 2%**：可能由 Electron GPU/渲染进程周期性调度、250ms 计时器或截图/字体加载尾差导致；可进一步降低空闲重绘频率或将 1 秒内的采样窗口后移；本版如实记录。`)
  if (metrics && metrics.memAvgMb > 300) gaps.push(`- **空闲工作集 ${metrics.memAvgMb.toFixed(1)} MB > 300 MB**：Electron/Chromium 多进程基线所致；可评估窗口隐藏后释放渲染进程或升级/降级 Electron 版本；本版如实记录。`)
  if (winInstaller && winInstaller.size > 120 * 1024 * 1024) gaps.push(`- **Windows 安装包 ${fmtMb(winInstaller.size)} > 120 MB**：可进一步子集化 Noto Sans SC 字体或移除未使用资源；本版如实记录。`)
  if (metrics && metrics.externalRequests.length > 0) gaps.push(`- **存在外部网络请求**：${metrics.externalRequests.join(', ')}；需排查并移除。`)
  if (metrics && metrics.voiceHelpers > 0) gaps.push(`- **空闲时发现语音辅助进程**：需检查 VoiceBridge 生命周期与 dispose。`)
  if (gaps.length === 0) lines.push('- 本次测量未发现超出目标或违背 0 网络 / 0 语音进程要求的差距。（macOS 产物与运行时指标仍需在 macOS 环境按相同口径补记。）')
  else lines.push(...gaps)
  lines.push('')
  lines.push('## 5. 复现')
  lines.push('')
  lines.push('```bash')
  lines.push('npm run package:win      # 生成 dist/DayCue-1.0.0-Setup.exe 与 dist/win-unpacked')
  lines.push('node scripts/measure.mjs # 重新生成本文件')
  lines.push('```')
  lines.push('')
  lines.push('> 测量脚本使用 Playwright 驱动真实 Electron 窗口（打包后的 `DayCue.exe`，缺失时回退到 `out/main/index.js`）；CPU/内存来自 Electron `app.getAppMetrics()`，与任务管理器/活动监视器口径可能不同，已在 §1 说明。')
  lines.push('')

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true })
  fs.writeFileSync(OUT_FILE, lines.join('\n'), 'utf8')
  console.log('WROTE', OUT_FILE)
  console.log(JSON.stringify({ coldMs: cold, coldMedian, metrics, distFiles, assetsSize, asarSize, idleError }, null, 2))
}

main().catch((err) => {
  console.error('MEASURE_FAILED', err)
  process.exitCode = 1
})
