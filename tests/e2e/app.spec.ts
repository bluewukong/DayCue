import { expect, test } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import {
  cleanupUserData,
  closeApp,
  closeMainWindow,
  corruptBackups,
  createByEnter,
  delay,
  fillDraft,
  input,
  isWindowVisible,
  launchApp,
  makeUserData,
  readStore,
  rowByTitle,
  setSlider,
  setWindowSize,
  waitForAlarm,
  type AppSession
} from './helpers'
import { PARSER_MESSAGES } from '../../src/shared/parser'
import { VOICE_ERROR_MESSAGES } from '../../src/shared/voice'

const DEFAULT_10_MIN = /^10 分钟后 · \d{2}:\d{2} 提醒「交周报」$/

async function pageText(page: AppSession['page']): Promise<string> {
  return page.locator('body').innerText()
}

test.describe('DayCue E2E', () => {
  test('E2E-01 应用启动为空闲单屏', async () => {
    const session = await launchApp()
    try {
      const page = session.page
      await expect(page).toHaveTitle(/DayCue/)
      await expect(input(page)).toBeFocused()
      const next = page.getByTestId('next-reminder')
      await expect(next).toBeVisible()
      await expect(next).toHaveAttribute('aria-label', /没有待提醒事项/)
      await expect(page.getByTestId('duration-slider')).toBeVisible()
      await expect(page.getByTestId('duration-value')).toHaveText('10 分钟')
      await expect(page.getByTestId('empty-state')).toBeVisible()
      await expect(
        page.locator('nav, [role="navigation"], input[type="date"], input[type="time"], [data-testid="settings"]')
      ).toHaveCount(0)
      expect(session.consoleErrors).toEqual([])
      expect(session.pageErrors).toEqual([])
      expect(session.externalRequests).toEqual([])
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-02 显式时间创建与预览', async () => {
    const session = await launchApp()
    try {
      const page = session.page
      await fillDraft(page, '20 分钟后关火')
      const preview = page.getByTestId('composer-preview')
      await expect(preview).toContainText('关火')
      await expect(preview).toContainText('20 分钟后提醒')
      await expect(preview).toContainText(/\d{2}:\d{2}/)
      // Explicit time in the text wins and locks the slider.
      await expect(page.getByTestId('duration-slider')).toBeDisabled()
      await expect(page.getByTestId('duration-due')).toContainText('以输入为准')
      await input(page).press('Enter')
      await expect(input(page)).toHaveValue('')
      await expect(input(page)).toBeFocused()
      await expect(page.getByTestId('duration-slider')).toBeEnabled()
      const row = rowByTitle(page, '关火')
      await expect(row).toBeVisible()
      await expect(row.getByTestId('row-relative')).toContainText('20 分钟后')
      // The list is a quiet receipt, not a task manager: no counts, no ranking highlight.
      await expect(page.locator('.upcoming-title')).toHaveText('已记下')
      await expect(page.locator('.upcoming-count, .is-nearest')).toHaveCount(0)
      await expect(page.getByTestId('next-title')).toHaveText('关火')
      await expect(page.getByTestId('next-countdown')).toHaveText(/^(20:00|19:59)$/)
      const store = readStore(session.userData)
      expect(store?.reminders).toHaveLength(1)
      expect(store?.reminders[0]?.title).toBe('关火')
      expect(store?.reminders[0]?.timeSource).toBe('explicit')
      const due = Number(store?.reminders[0]?.dueAt)
      const created = Number(store?.reminders[0]?.createdAt)
      expect(due - created).toBeGreaterThanOrEqual(20 * 60_000 - 1500)
      expect(due - created).toBeLessThanOrEqual(20 * 60_000 + 1500)
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-03 无时间默认 10 分钟', async () => {
    const session = await launchApp()
    try {
      const page = session.page
      await fillDraft(page, '交周报')
      await expect(page.getByTestId('composer-preview')).toHaveText(DEFAULT_10_MIN)
      await expect(page.locator('[role="dialog"], [role="alertdialog"]')).toHaveCount(0)
      await input(page).press('Enter')
      await expect(rowByTitle(page, '交周报')).toBeVisible()
      await expect(page.getByTestId('row-relative')).toHaveText(/10 分钟后/)
      await expect(page.getByTestId('next-countdown')).toHaveText(/^(10:00|09:59)$/)
      const store = readStore(session.userData)
      expect(store?.reminders).toHaveLength(1)
      expect(store?.reminders[0]?.title).toBe('交周报')
      expect(store?.reminders[0]?.timeSource).toBe('default')
      expect(Number(store?.reminders[0]?.dueAt) - Number(store?.reminders[0]?.createdAt)).toBe(600_000)
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-04 越界/不完整/过去错误且不套默认', async () => {
    const session = await launchApp()
    try {
      const page = session.page
      const cases: Array<[string, keyof typeof PARSER_MESSAGES]> = [
        ['下周一 9 点开会', 'unsupported_time'],
        ['明早提醒我交周报', 'incomplete_time'],
        ['后天 9 点开会', 'too_far'],
        ['今天 0 点吃药', 'past']
      ]
      for (const [text, code] of cases) {
        await fillDraft(page, text)
        await expect(page.getByTestId('composer-error')).toHaveText(PARSER_MESSAGES[code])
        await input(page).press('Enter')
        await expect(input(page)).toHaveValue(text)
        await expect(page.getByTestId('composer-error')).toHaveText(PARSER_MESSAGES[code])
        await expect(page.getByTestId('reminder-row')).toHaveCount(0)
        await expect(page.getByTestId('empty-state')).toBeVisible()
      }
      expect(readStore(session.userData)?.reminders ?? []).toEqual([])
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-05 滑杆设定提醒时间：预览、创建与取消', async () => {
    const session = await launchApp()
    try {
      const page = session.page
      const slider = page.getByTestId('duration-slider')
      await expect(slider).toHaveValue('10')
      await expect(page.getByTestId('duration-value')).toHaveText('10 分钟')
      await fillDraft(page, '交周报')
      await expect(page.getByTestId('composer-preview')).toHaveText(DEFAULT_10_MIN)
      await setSlider(page, 25)
      await expect(slider).toHaveValue('25')
      await expect(page.getByTestId('duration-value')).toHaveText('25 分钟')
      await expect(page.getByTestId('duration-due')).toContainText(/约 \d{2}:\d{2} 提醒/)
      await expect(page.getByTestId('composer-preview')).toHaveText(
        /^25 分钟后 · \d{2}:\d{2} 提醒「交周报」$/
      )
      await expect(page.getByTestId('reminder-row')).toHaveCount(0)
      const previewBox = await page.getByTestId('composer-preview').boundingBox()
      const controlBox = await page.getByTestId('duration-control').boundingBox()
      expect(previewBox && controlBox).toBeTruthy()
      if (previewBox && controlBox) {
        expect(controlBox.y + controlBox.height).toBeLessThanOrEqual(previewBox.y + 1)
      }
      await expect(page.getByTestId('send-button')).toBeEnabled()
      await page.getByTestId('send-button').click()
      await expect(rowByTitle(page, '交周报')).toBeVisible()
      await expect(input(page)).toHaveValue('')
      await expect(page.getByTestId('next-title')).toHaveText('交周报')
      await expect(page.getByTestId('next-countdown')).toHaveText(/^(25:00|24:59)$/)
      const store = readStore(session.userData)
      expect(store?.reminders).toHaveLength(1)
      expect(store?.reminders[0]?.title).toBe('交周报')
      expect(store?.reminders[0]?.timeSource).toBe('default')
      const due = Number(store?.reminders[0]?.dueAt)
      const created = Number(store?.reminders[0]?.createdAt)
      expect(due - created).toBeGreaterThanOrEqual(25 * 60_000 - 1500)
      expect(due - created).toBeLessThanOrEqual(25 * 60_000 + 1500)
      await page.getByTestId('reminder-row').hover()
      await page.getByTestId('cancel-button').click()
      await expect(page.getByTestId('reminder-row')).toHaveCount(0)
      await expect(page.getByTestId('empty-state')).toBeVisible()
      expect(readStore(session.userData)?.reminders).toEqual([])
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-20 滑杆 1 分钟至 24 小时边界与键盘微调', async () => {
    const session = await launchApp()
    try {
      const page = session.page
      const slider = page.getByTestId('duration-slider')
      await expect(slider).toHaveAttribute('min', '1')
      await expect(slider).toHaveAttribute('max', '1440')
      await expect(slider).toHaveAttribute('step', '1')
      await fillDraft(page, '边界测试')
      await slider.focus()
      await slider.press('ArrowRight')
      await expect(slider).toHaveValue('11')
      await expect(page.getByTestId('duration-value')).toHaveText('11 分钟')
      await expect(page.getByTestId('composer-preview')).toHaveText(
        /^11 分钟后 · \d{2}:\d{2} 提醒「边界测试」$/
      )
      await slider.press('Home')
      await expect(slider).toHaveValue('1')
      await expect(page.getByTestId('duration-value')).toHaveText('1 分钟')
      await expect(page.getByTestId('composer-preview')).toHaveText(
        /^1 分钟后 · \d{2}:\d{2} 提醒「边界测试」$/
      )
      await slider.press('End')
      await expect(slider).toHaveValue('1440')
      await expect(page.getByTestId('duration-value')).toHaveText('24 小时')
      await expect(page.getByTestId('composer-preview')).toHaveText(
        /^24 小时后 · \d{2}:\d{2} 提醒「边界测试」$/
      )
      await input(page).press('Enter')
      await expect(rowByTitle(page, '边界测试')).toBeVisible()
      await expect(page.getByTestId('next-countdown')).toHaveText(/^(24:00:00|23:59:59)$/)
      const store = readStore(session.userData)
      expect(store?.reminders).toHaveLength(1)
      expect(store?.reminders[0]?.title).toBe('边界测试')
      expect(Number(store?.reminders[0]?.dueAt) - Number(store?.reminders[0]?.createdAt)).toBe(86_400_000)
      await page.getByTestId('reminder-row').hover()
      await page.getByTestId('cancel-button').click()
      await expect(page.getByTestId('empty-state')).toBeVisible()
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-06 中文输入法组合回车不提交', async () => {
    const session = await launchApp()
    try {
      const page = session.page
      const el = input(page)
      await el.click()
      await el.fill('30 分钟后开会')
      await el.dispatchEvent('compositionstart')
      await el.press('Enter')
      await expect(page.getByTestId('reminder-row')).toHaveCount(0)
      await expect(el).toHaveValue('30 分钟后开会')
      await el.dispatchEvent('compositionend')
      await el.press('Enter')
      await expect(rowByTitle(page, '开会')).toBeVisible()
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-07 到点响铃并完成删除', async () => {
    const session = await launchApp()
    try {
      const page = session.page
      await createByEnter(page, '4 秒后测试响铃')
      await waitForAlarm(page, 12_000)
      await expect(page.getByTestId('alarm-title')).toHaveText('测试响铃')
      await expect(page.getByTestId('alarm-due')).toContainText('原定')
      await expect(page.getByTestId('alarm-due')).toContainText(/\d{2}:\d{2}/)
      await expect(page.getByTestId('alarm-complete')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('alarm-overlay')).toHaveCount(0)
      await expect(page.getByTestId('empty-state')).toBeVisible()
      expect(readStore(session.userData)?.reminders).toEqual([])
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-08 点击完成按钮与重启不复活', async () => {
    const userData = makeUserData()
    let session: AppSession | null = await launchApp({ userData })
    try {
      let page = session.page
      await createByEnter(page, '4 秒后重启测试')
      await waitForAlarm(page, 12_000)
      await page.getByTestId('alarm-complete').click()
      await expect(page.getByTestId('alarm-overlay')).toHaveCount(0)
      await expect(page.getByTestId('empty-state')).toBeVisible()
      expect(readStore(userData)?.reminders).toEqual([])
      await closeApp(session, { cleanup: false })
      session = await launchApp({ userData })
      page = session.page
      await expect(page.getByTestId('empty-state')).toBeVisible()
      await expect(page.getByTestId('reminder-row')).toHaveCount(0)
      await expect(page.getByTestId('alarm-overlay')).toHaveCount(0)
      expect(await pageText(page)).not.toContain('重启测试')
    } finally {
      if (session) await closeApp(session, { cleanup: false })
      cleanupUserData(userData)
    }
  })

  test('E2E-09 窗口关闭到后台在到点后恢复', async () => {
    const session = await launchApp()
    try {
      const page = session.page
      await createByEnter(page, '5 秒后后台测试')
      await closeMainWindow(session.app, page)
      await expect.poll(() => isWindowVisible(session.app), { timeout: 3000 }).toBe(false)
      await waitForAlarm(page, 12_000)
      await expect.poll(() => isWindowVisible(session.app), { timeout: 3000 }).toBe(true)
      await expect(page.getByTestId('alarm-title')).toHaveText('后台测试')
      await page.getByTestId('alarm-complete').click()
      await expect(page.getByTestId('alarm-overlay')).toHaveCount(0)
      await expect(page.getByTestId('empty-state')).toBeVisible()
      expect(readStore(session.userData)?.reminders).toEqual([])
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-10 未到期退出后重启保留', async () => {
    const userData = makeUserData()
    let session: AppSession | null = await launchApp({ userData })
    try {
      let page = session.page
      await createByEnter(page, '5 分钟后保留测试')
      await expect(rowByTitle(page, '保留测试')).toBeVisible()
      await closeApp(session, { cleanup: false })
      session = await launchApp({ userData })
      page = session.page
      const row = rowByTitle(page, '保留测试')
      await expect(row).toBeVisible()
      await expect(row.getByTestId('row-relative')).toHaveText(/^(5|4) 分钟后$/)
      await expect(page.getByTestId('alarm-overlay')).toHaveCount(0)
      await row.hover()
      await row.getByTestId('cancel-button').click()
      await expect(row).toHaveCount(0)
      await expect(page.getByTestId('empty-state')).toBeVisible()
      expect(readStore(userData)?.reminders).toEqual([])
    } finally {
      if (session) await closeApp(session, { cleanup: false })
      cleanupUserData(userData)
    }
  })

  test('E2E-11 已到期退出后重启立即响铃', async () => {
    const userData = makeUserData()
    let session: AppSession | null = await launchApp({ userData })
    try {
      let page = session.page
      await createByEnter(page, '3 秒后过期测试')
      await expect(rowByTitle(page, '过期测试')).toBeVisible()
      await closeApp(session, { cleanup: false })
      session = null
      await delay(3600)
      session = await launchApp({ userData })
      page = session.page
      await waitForAlarm(page, 8_000)
      await expect(page.getByTestId('alarm-title')).toHaveText('过期测试')
      await page.getByTestId('alarm-complete').click()
      await expect(page.getByTestId('alarm-overlay')).toHaveCount(0)
      await expect(page.getByTestId('empty-state')).toBeVisible()
      expect(readStore(userData)?.reminders).toEqual([])
    } finally {
      if (session) await closeApp(session, { cleanup: false })
      cleanupUserData(userData)
    }
  })

  test('E2E-12 取消与空状态', async () => {
    const session = await launchApp()
    try {
      const page = session.page
      await createByEnter(page, '15 分钟后取消测试')
      const row = rowByTitle(page, '取消测试')
      await expect(row).toBeVisible()
      await row.hover()
      await row.getByTestId('cancel-button').click()
      await expect(row).toHaveCount(0)
      await expect(page.getByTestId('empty-state')).toBeVisible()
      await expect(page.getByTestId('next-reminder')).toHaveAttribute('aria-label', /没有待提醒事项/)
      expect(readStore(session.userData)?.reminders).toEqual([])
      await expect(page.locator('[role="dialog"], .alarm-card')).toHaveCount(0)
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-13 语音夹具正常路径（不自动创建）', async () => {
    const session = await launchApp({ env: { DAYCUE_VOICE_FIXTURE: '十分钟后关火' } })
    try {
      const page = session.page
      const mic = page.getByTestId('mic-button')
      await mic.click()
      await expect(mic).toHaveAttribute('aria-pressed', 'true', { timeout: 3000 })
      await expect(mic).toHaveAttribute('aria-label', '停止语音输入')
      await expect(input(page)).toHaveValue('十分钟后关火', { timeout: 3000 })
      const preview = page.getByTestId('composer-preview')
      await expect(preview).toContainText('关火')
      await expect(preview).toContainText('10 分钟后提醒')
      await expect(page.getByTestId('reminder-row')).toHaveCount(0)
      await expect(mic).toHaveAttribute('aria-label', '开始语音输入', { timeout: 3000 })
      await expect(mic).toHaveAttribute('aria-pressed', 'false')
      await expect(input(page)).toHaveValue('十分钟后关火')
      await expect(input(page)).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(rowByTitle(page, '关火')).toBeVisible()
      const store = readStore(session.userData)
      expect(store?.reminders).toHaveLength(1)
      expect(store?.reminders[0]?.title).toBe('关火')
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-14 语音混合草稿、立即回车与错误恢复', async () => {
    const first = await launchApp({
      env: { DAYCUE_VOICE_FIXTURE: '关火', DAYCUE_VOICE_FIXTURE_AUTO_END_MS: '3000' }
    })
    try {
      const page = first.page
      await fillDraft(page, '20 分钟后')
      const mic = page.getByTestId('mic-button')
      await mic.click()
      await expect(mic).toHaveAttribute('aria-label', '停止语音输入', { timeout: 3000 })
      await expect(input(page)).toHaveValue('20 分钟后关火', { timeout: 3000 })
      // Wait past the fixture's hypothesis (120ms) and result (250ms) while still listening.
      await delay(500)
      await expect(mic).toHaveAttribute('aria-label', '停止语音输入')
      await page.keyboard.press('Enter')
      await expect(rowByTitle(first.page, '关火')).toBeVisible({ timeout: 3000 })
      await expect(page.getByTestId('alarm-overlay')).toHaveCount(0)
      await expect(input(page)).toHaveValue('')
      await expect(input(page)).toBeFocused()
      const store = readStore(first.userData)
      expect(store?.reminders).toHaveLength(1)
      expect(store?.reminders[0]?.title).toBe('关火')
    } finally {
      await closeApp(first)
    }

    const second = await launchApp({ env: { DAYCUE_VOICE_FIXTURE: '!no-audio' } })
    try {
      const page = second.page
      await fillDraft(page, '20 分钟后关火')
      await page.getByTestId('mic-button').click()
      await expect(page.getByTestId('composer-error')).toHaveText(VOICE_ERROR_MESSAGES['no-audio'], { timeout: 3000 })
      await expect(page.getByTestId('mic-button')).toHaveAttribute('aria-label', '开始语音输入')
      await expect(input(page)).toHaveValue('20 分钟后关火')
      await expect(input(page)).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(rowByTitle(page, '关火')).toBeVisible()
      expect(readStore(second.userData)?.reminders).toHaveLength(1)
    } finally {
      await closeApp(second)
    }
  })

  test('E2E-15 响铃焦点与推迟（加速夹具）', async () => {
    const session = await launchApp({ env: { DAYCUE_E2E_SNOOZE_MS: '2500' } })
    try {
      const page = session.page
      await createByEnter(page, '3 秒后推迟测试')
      await waitForAlarm(page, 10_000)
      await expect(page.getByTestId('alarm-complete')).toBeFocused()
      await expect(page.getByTestId('alarm-hint')).toHaveText('按 Enter 完成')
      await page.keyboard.press('Tab')
      await expect(page.getByTestId('alarm-snooze')).toBeFocused()
      await expect(page.getByTestId('alarm-hint')).toHaveText('按 Enter 推迟')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('alarm-overlay')).toHaveCount(0)
      const row = rowByTitle(page, '推迟测试')
      await expect(row).toBeVisible()
      await expect(row.getByTestId('row-relative')).toHaveText(/^(3|2|1) 秒后$/)
      await expect(page.getByTestId('next-countdown')).toHaveText(/^(00:03|00:02|00:01)$/)
      await waitForAlarm(page, 7000)
      await expect(page.getByTestId('alarm-complete')).toBeFocused()
      await expect(page.getByTestId('alarm-hint')).toHaveText('按 Enter 完成')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('alarm-overlay')).toHaveCount(0)
      await expect(page.getByTestId('empty-state')).toBeVisible()
      expect(readStore(session.userData)?.reminders).toEqual([])
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-16 多提醒排队', async () => {
    const session = await launchApp()
    try {
      const page = session.page
      await createByEnter(page, '3 秒后 队列 A')
      await createByEnter(page, '4 秒后 队列 B')
      await waitForAlarm(page, 10_000)
      await expect(page.getByTestId('alarm-title')).toHaveText('队列 A')
      await expect(page.getByTestId('alarm-queue')).toHaveText('之后还有 1 个，会一个个来', { timeout: 4000 })
      await page.getByTestId('alarm-complete').click()
      await expect(page.getByTestId('alarm-title')).toHaveText('队列 B')
      await expect(page.getByTestId('alarm-queue')).toHaveCount(0)
      await page.getByTestId('alarm-complete').click()
      await expect(page.getByTestId('alarm-overlay')).toHaveCount(0)
      await expect(page.getByTestId('empty-state')).toBeVisible()
      expect(readStore(session.userData)?.reminders).toEqual([])
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-17 置顶切换与窗口最小尺寸', async () => {
    const session = await launchApp()
    try {
      const page = session.page
      const pin = page.getByTestId('pin-button')
      await expect(pin).toHaveAttribute('aria-pressed', 'false')
      await pin.click()
      await expect(pin).toHaveAttribute('aria-pressed', 'true')
      await pin.click()
      await expect(pin).toHaveAttribute('aria-pressed', 'false')

      await createByEnter(page, '15 分钟后喝水')
      await expect(rowByTitle(page, '喝水')).toBeVisible()
      await setWindowSize(session.app, 940, 640)

      const size = await page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }))
      const testIds = [
        'next-reminder',
        'composer-input',
        'mic-button',
        'send-button',
        'duration-slider',
        'upcoming-list',
        'reminder-row'
      ]
      for (const testId of testIds) {
        const locator = page.getByTestId(testId).first()
        await expect(locator, testId).toBeVisible()
        const box = await locator.boundingBox()
        expect(box, testId).not.toBeNull()
        if (box) {
          expect(box.x, testId).toBeGreaterThanOrEqual(-1)
          expect(box.y, testId).toBeGreaterThanOrEqual(-1)
          expect(box.x + box.width, testId).toBeLessThanOrEqual(size.w + 1)
          expect(box.y + box.height, testId).toBeLessThanOrEqual(size.h + 1)
        }
      }
      await expect(page.locator('.microcopy')).toBeVisible()
      const nextBox = await page.getByTestId('next-reminder').boundingBox()
      const composerBox = await page.getByTestId('composer').boundingBox()
      const controlBox = await page.getByTestId('duration-control').boundingBox()
      const sendBox = await page.getByTestId('send-button').boundingBox()
      const listBox = await page.getByTestId('upcoming-list').boundingBox()
      expect(nextBox && composerBox && controlBox && sendBox && listBox).toBeTruthy()
      if (nextBox && composerBox && controlBox && sendBox && listBox) {
        expect(nextBox.y + nextBox.height).toBeLessThanOrEqual(composerBox.y + 1)
        expect(controlBox.y).toBeGreaterThanOrEqual(composerBox.y)
        expect(controlBox.y + controlBox.height).toBeLessThanOrEqual(composerBox.y + composerBox.height + 1)
        // The create button shares the slider block instead of sitting in the input row.
        expect(sendBox.x).toBeGreaterThanOrEqual(controlBox.x)
        expect(sendBox.x + sendBox.width).toBeLessThanOrEqual(controlBox.x + controlBox.width + 1)
        expect(sendBox.y).toBeGreaterThanOrEqual(controlBox.y)
        expect(sendBox.y + sendBox.height).toBeLessThanOrEqual(controlBox.y + controlBox.height + 1)
        expect(composerBox.y + composerBox.height).toBeLessThanOrEqual(listBox.y + 1)
        expect(listBox.y + listBox.height).toBeLessThanOrEqual(size.h)
      }
      const noHorizontalScroll = await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
      )
      expect(noHorizontalScroll).toBe(true)
      const clip = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="duration-value"]') as HTMLElement | null
        return el ? el.scrollWidth <= el.clientWidth + 1 : false
      })
      expect(clip).toBe(true)
    } finally {
      await closeApp(session)
    }
  })

  test('E2E-18 损坏存储文件备份后空启动（读取异常降级）', async () => {
    const userData = makeUserData()
    const bad = '{ not-json'
    fs.writeFileSync(path.join(userData, 'reminders.json'), bad, 'utf8')
    const session = await launchApp({ userData })
    try {
      const page = session.page
      await expect(page.getByTestId('empty-state')).toBeVisible()
      await expect(page.getByTestId('alarm-overlay')).toHaveCount(0)
      const backups = corruptBackups(userData)
      expect(backups).toHaveLength(1)
      expect(fs.readFileSync(path.join(userData, backups[0]!), 'utf8')).toBe(bad)
      expect(readStore(userData)).toEqual({ schemaVersion: 1, reminders: [] })
      await fillDraft(page, '交周报')
      await input(page).press('Enter')
      await expect(rowByTitle(page, '交周报')).toBeVisible()
      expect(readStore(userData)?.reminders).toHaveLength(1)
      expect(session.pageErrors).toEqual([])
    } finally {
      await closeApp(session, { cleanup: false })
      cleanupUserData(userData)
    }
  })

  test('E2E-19 保存失败保留草稿与可重试（写入异常降级）', async () => {
    const userData = makeUserData()
    const blockingTmpDir = path.join(userData, 'reminders.json.tmp')
    fs.mkdirSync(blockingTmpDir)
    const session = await launchApp({ userData })
    try {
      const page = session.page
      await fillDraft(page, '5 分钟后保存失败测试')
      await input(page).press('Enter')
      await expect(page.getByTestId('composer-error')).toHaveText('无法保存到本机，请检查磁盘空间或权限后重试。')
      await expect(input(page)).toHaveValue('5 分钟后保存失败测试')
      await expect(page.getByTestId('reminder-row')).toHaveCount(0)
      await expect(page.getByTestId('empty-state')).toBeVisible()
      expect(await pageText(page)).not.toContain('保存失败测试')
      expect(readStore(userData)?.reminders ?? []).toHaveLength(0)
      expect(fs.statSync(blockingTmpDir).isDirectory()).toBe(true)

      fs.rmdirSync(blockingTmpDir)
      await input(page).click()
      await input(page).press('Enter')
      await expect(page.getByTestId('composer-error')).toHaveCount(0)
      await expect(rowByTitle(page, '保存失败测试')).toBeVisible()
      expect(readStore(userData)?.reminders).toHaveLength(1)
    } finally {
      await closeApp(session, { cleanup: false })
      try {
        fs.rmSync(blockingTmpDir, { recursive: true, force: true })
      } catch {
        // ignore
      }
      cleanupUserData(userData)
    }
  })
})
