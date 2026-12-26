import { expect, test } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import {
  closeApp,
  createByEnter,
  delay,
  fillDraft,
  input,
  launchApp,
  setWindowSize,
  waitForAlarm
} from './helpers'

const OUT = path.resolve(process.cwd(), 'docs/screenshots')

async function settle(page: import('@playwright/test').Page, ms = 350): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  await delay(ms)
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(() => {
  fs.mkdirSync(OUT, { recursive: true })
})

test('screenshot 01-idle', async () => {
  const session = await launchApp()
  try {
    await settle(session.page)
    await session.page.screenshot({ path: path.join(OUT, '01-idle.png'), omitBackground: true })
  } finally {
    await closeApp(session)
  }
})

test('screenshot 02-active', async () => {
  const session = await launchApp()
  try {
    const page = session.page
    await createByEnter(page, '15 分钟后吃药')
    await createByEnter(page, '20 分钟后关火')
    await createByEnter(page, '8 小时后交周报')
    await expect(page.getByTestId('reminder-row')).toHaveCount(3)
    await expect(page.getByTestId('next-title')).toHaveText('吃药')
    await settle(page)
    await page.screenshot({ path: path.join(OUT, '02-active.png'), omitBackground: true })
  } finally {
    await closeApp(session)
  }
})

test('screenshot 03-default-preview', async () => {
  const session = await launchApp()
  try {
    const page = session.page
    await fillDraft(page, '交周报')
    await expect(page.getByTestId('composer-preview')).toContainText('10 分钟后')
    await settle(page)
    await page.screenshot({ path: path.join(OUT, '03-default-preview.png'), omitBackground: true })
  } finally {
    await closeApp(session)
  }
})

test('screenshot 04-error-preview', async () => {
  const session = await launchApp()
  try {
    const page = session.page
    await fillDraft(page, '下周一 9 点开会')
    await expect(page.getByTestId('composer-error')).toContainText('只支持 24 小时内的具体时间')
    await settle(page)
    await page.screenshot({ path: path.join(OUT, '04-error-preview.png'), omitBackground: true })
  } finally {
    await closeApp(session)
  }
})

test('screenshot 05-listening', async () => {
  const session = await launchApp({
    env: { DAYCUE_VOICE_FIXTURE: '十分钟后关火', DAYCUE_VOICE_FIXTURE_AUTO_END_MS: '5000' }
  })
  try {
    const page = session.page
    await page.getByTestId('mic-button').click()
    await expect(page.getByTestId('mic-button')).toHaveAttribute('aria-label', '停止语音输入', { timeout: 3000 })
    await expect(input(page)).toHaveValue('十分钟后关火', { timeout: 3000 })
    await delay(420)
    await page.evaluate(async () => {
      await document.fonts.ready
    })
    await page.screenshot({ path: path.join(OUT, '05-listening.png'), omitBackground: true })
  } finally {
    await closeApp(session)
  }
})

test('screenshot 06-alarm', async () => {
  const session = await launchApp()
  try {
    const page = session.page
    await createByEnter(page, '4 秒后测试响铃')
    await waitForAlarm(page, 12_000)
    await expect(page.getByTestId('alarm-title')).toHaveText('测试响铃')
    await settle(page, 280)
    await page.screenshot({ path: path.join(OUT, '06-alarm.png'), omitBackground: true })
    await page.getByTestId('alarm-complete').click()
    await expect(page.getByTestId('alarm-overlay')).toHaveCount(0)
  } finally {
    await closeApp(session)
  }
})

test('screenshot 07-alarm-queue', async () => {
  const session = await launchApp()
  try {
    const page = session.page
    await createByEnter(page, '3 秒后 队列 A')
    await createByEnter(page, '4 秒后 队列 B')
    await waitForAlarm(page, 12_000)
    await expect(page.getByTestId('alarm-title')).toHaveText('队列 A')
    await expect(page.getByTestId('alarm-queue')).toHaveText('之后还有 1 个，会一个个来', { timeout: 4000 })
    await settle(page, 260)
    await page.screenshot({ path: path.join(OUT, '07-alarm-queue.png'), omitBackground: true })
    await page.getByTestId('alarm-complete').click()
    await expect(page.getByTestId('alarm-title')).toHaveText('队列 B')
    await page.getByTestId('alarm-complete').click()
  } finally {
    await closeApp(session)
  }
})

test('screenshot 08-min-size', async () => {
  const session = await launchApp()
  try {
    const page = session.page
    await createByEnter(page, '交周报')
    await createByEnter(page, '15 分钟后喝水')
    await expect(page.getByTestId('reminder-row')).toHaveCount(2)
    await setWindowSize(session.app, 940, 640)
    await settle(page)
    await session.page.screenshot({ path: path.join(OUT, '08-min-size.png'), omitBackground: true })
  } finally {
    await closeApp(session)
  }
})

test('screenshot macos (conditional)', async () => {
  test.skip(process.platform !== 'darwin', 'macOS screenshots are generated on macOS environments only')
  const session = await launchApp()
  try {
    const page = session.page
    await settle(page)
    await page.screenshot({ path: path.join(OUT, '09-macos-idle.png'), omitBackground: true })
    await createByEnter(page, '15 分钟后吃药')
    await createByEnter(page, '20 分钟后关火')
    await createByEnter(page, '8 小时后交周报')
    await settle(page)
    await page.screenshot({ path: path.join(OUT, '09-macos-active.png'), omitBackground: true })
  } finally {
    await closeApp(session)
  }
})
