import { _electron as electron } from '@playwright/test'
import type { ElectronApplication, Locator, Page } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export interface AppSession {
  app: ElectronApplication
  page: Page
  userData: string
  consoleErrors: string[]
  pageErrors: string[]
  externalRequests: string[]
}

export interface LaunchOptions {
  userData?: string
  env?: Record<string, string>
  keepUserData?: boolean
}

export function makeUserData(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'daycue-e2e-'))
}

export function cleanupUserData(dir: string): void {
  try {
    fs.rmSync(dir, { recursive: true, force: true })
  } catch {
    // ignore cleanup failures
  }
}

export async function launchApp(options: LaunchOptions = {}): Promise<AppSession> {
  const userData = options.userData ?? makeUserData()
  const mainPath = path.resolve(process.cwd(), 'out/main/index.js')
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === 'string') env[k] = v
  }
  delete env['DAYCUE_VOICE_FIXTURE']
  delete env['DAYCUE_VOICE_FIXTURE_AUTO_END_MS']
  delete env['DAYCUE_E2E_SNOOZE_MS']
  delete env['DAYCUE_DISABLE_CHIME']
  Object.assign(env, {
    DAYCUE_E2E: '1',
    DAYCUE_USER_DATA: userData,
    DAYCUE_DISABLE_NATIVE_NOTIFY: '1',
    DAYCUE_DISABLE_TRAY: '1',
    DAYCUE_DISABLE_CHIME: '1',
    ...(options.env ?? {})
  })

  const app = await electron.launch({ args: [mainPath], env })
  const page = await app.firstWindow()
  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  const externalRequests: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => {
    pageErrors.push(String(err))
  })
  page.on('request', (req) => {
    const url = req.url()
    if (/^https?:/i.test(url) && !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/)/i.test(url)) {
      externalRequests.push(url)
    }
  })
  await page.waitForSelector('[data-testid="composer-input"]', { timeout: 20_000 })
  // Wait until the preload API + initial snapshot are ready.
  await page.waitForFunction(() => Boolean(window.daycue), undefined, { timeout: 10_000 })
  await page.waitForTimeout(250)
  return { app, page, userData, consoleErrors, pageErrors, externalRequests }
}

export async function closeApp(session: AppSession, options: { cleanup?: boolean } = {}): Promise<void> {
  let closed = false
  const closePromise = session.app
    .waitForEvent('close')
    .then(() => {
      closed = true
    })
    .catch(() => undefined)
  try {
    await session.app.evaluate(({ app }) => {
      app.quit()
    })
  } catch {
    // app may already be closing
  }
  await Promise.race([closePromise, new Promise((resolve) => setTimeout(resolve, 4000))])
  if (!closed) {
    try {
      await session.app.close()
    } catch {
      // ignore
    }
  }
  if (options.cleanup !== false) cleanupUserData(session.userData)
}

export async function isWindowVisible(app: ElectronApplication): Promise<boolean> {
  return app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    return win ? win.isVisible() : false
  })
}

/**
 * Close the main window in a platform-aware way:
 * - Windows/Linux: click the custom window-close button
 * - macOS: native traffic lights are used, so trigger BrowserWindow.close() via evaluate
 */
export async function closeMainWindow(app: ElectronApplication, page: Page): Promise<void> {
  const platform = await page.evaluate(() => window.daycue.platform)
  if (platform === 'darwin') {
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.close()
    })
  } else {
    await page.getByTestId('window-close').click()
  }
}

export function input(page: Page): Locator {
  return page.getByTestId('composer-input')
}

/** Set a controlled range input by value (React-compatible native setter + input/change events). */
export async function setSlider(page: Page, value: number): Promise<void> {
  await page.getByTestId('duration-slider').evaluate((el, next) => {
    const input = el as HTMLInputElement
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setter?.call(input, String(next))
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, value)
}

export async function fillDraft(page: Page, text: string): Promise<void> {
  const el = input(page)
  await el.click()
  await el.fill(text)
}

export async function createByEnter(page: Page, text: string): Promise<void> {
  await fillDraft(page, text)
  await input(page).press('Enter')
}

export function rowByTitle(page: Page, title: string): Locator {
  return page.locator('[data-testid="reminder-row"]').filter({ hasText: title })
}

export function readStore(userData: string): { schemaVersion: number; reminders: Array<Record<string, unknown>> } | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(userData, 'reminders.json'), 'utf8'))
  } catch {
    return null
  }
}

export function corruptBackups(userData: string): string[] {
  try {
    return fs
      .readdirSync(userData)
      .filter((name) => /^reminders\.corrupt-\d+(?:-\d+)?\.json$/.test(name))
      .sort()
  } catch {
    return []
  }
}

export async function setWindowSize(app: ElectronApplication, width: number, height: number): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      const win = BrowserWindow.getAllWindows()[0]
      win?.setSize(size.width, size.height)
    },
    { width, height }
  )
  await new Promise((resolve) => setTimeout(resolve, 350))
}

export async function waitForAlarm(page: Page, timeout = 15_000): Promise<void> {
  await page.getByTestId('alarm-overlay').waitFor({ state: 'visible', timeout })
}

export async function delay(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms))
}
