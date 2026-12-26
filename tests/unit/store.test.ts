import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ReminderStore, STORE_FILENAME } from '../../src/main/store'
import type { Reminder } from '../../src/shared/types'

const NOW = 1_800_000_000_000

function make(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: 'id-1',
    title: '关火',
    dueAt: NOW + 600_000,
    createdAt: NOW,
    timerStartedAt: NOW,
    status: 'scheduled',
    snoozeCount: 0,
    timeSource: 'explicit',
    ...overrides
  }
}

interface Logs {
  messages: string[]
  warn: (message: string) => void
}

function makeLogger(): Logs {
  const messages: string[] = []
  return {
    messages,
    warn(message: string) {
      messages.push(message)
    }
  }
}

describe('ReminderStore', () => {
  let dir: string
  let filePath: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daycue-store-'))
    filePath = path.join(dir, STORE_FILENAME)
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('returns [] when the store file is missing', () => {
    const store = new ReminderStore(filePath)
    expect(store.load()).toEqual([])
  })

  it('saves canonical pretty JSON and loads it back sorted', () => {
    const logger = makeLogger()
    const store = new ReminderStore(filePath, { logger })
    const a = make({ id: 'b', dueAt: NOW + 20_000, createdAt: NOW + 10 })
    const b = make({ id: 'a', dueAt: NOW + 10_000, createdAt: NOW + 20 })
    store.save([a, b])

    const text = fs.readFileSync(filePath, 'utf8')
    expect(text.endsWith('\n')).toBe(true)
    const parsed = JSON.parse(text)
    expect(parsed.schemaVersion).toBe(1)
    expect(parsed.reminders.map((r: Reminder) => r.id)).toEqual(['a', 'b'])
    expect(parsed.reminders[0]).toEqual(b)
    expect(fs.existsSync(`${filePath}.tmp`)).toBe(false)

    const loaded = store.load()
    expect(loaded.map((r) => r.id)).toEqual(['a', 'b'])
    expect(loaded[0]).toEqual(b)
  })

  it('sorts unsorted valid reminders on load without rewriting when nothing is invalid', () => {
    const a = make({ id: 'later', dueAt: NOW + 20_000 })
    const b = make({ id: 'earlier', dueAt: NOW + 10_000 })
    const raw = JSON.stringify({ schemaVersion: 1, reminders: [a, b] })
    fs.writeFileSync(filePath, raw, 'utf8')
    const store = new ReminderStore(filePath, { logger: makeLogger(), now: () => 123 })
    expect(store.load().map((r) => r.id)).toEqual(['earlier', 'later'])
    expect(fs.existsSync(path.join(dir, 'reminders.corrupt-123.json'))).toBe(false)
  })

  it('backs up corrupt JSON, restores an empty store, and does not log the title', () => {
    const raw = '{"schemaVersion":1,"reminders":[{"title":"秘密任务"'
    fs.writeFileSync(filePath, raw, 'utf8')
    const logger = makeLogger()
    const store = new ReminderStore(filePath, { logger, now: () => 12345 })
    expect(store.load()).toEqual([])
    const backup = path.join(dir, 'reminders.corrupt-12345.json')
    expect(fs.existsSync(backup)).toBe(true)
    expect(fs.readFileSync(backup, 'utf8')).toBe(raw)
    expect(JSON.parse(fs.readFileSync(filePath, 'utf8'))).toEqual({ schemaVersion: 1, reminders: [] })
    expect(logger.messages.length).toBeGreaterThan(0)
    expect(logger.messages.join('\n')).not.toContain('秘密任务')
  })

  it('backs up unsupported schema and restores empty', () => {
    const raw = JSON.stringify({ schemaVersion: 2, reminders: [make()] })
    fs.writeFileSync(filePath, raw, 'utf8')
    const store = new ReminderStore(filePath, { logger: makeLogger(), now: () => 777 })
    expect(store.load()).toEqual([])
    expect(fs.readFileSync(path.join(dir, 'reminders.corrupt-777.json'), 'utf8')).toBe(raw)
    expect(JSON.parse(fs.readFileSync(filePath, 'utf8')).schemaVersion).toBe(1)
  })

  it('backs up partial invalid entries, drops them and duplicates, persists cleaned list, no title logs', () => {
    const goodA = make({ id: 'a', title: '关火', dueAt: NOW + 20_000 })
    const goodB = make({ id: 'b', title: '交周报', dueAt: NOW + 10_000 })
    const duplicate = make({ id: 'a', title: '重复标题', dueAt: NOW + 5_000 })
    const bad = { id: 'bad', title: '泄露标题', dueAt: NOW + 1, createdAt: NOW, timerStartedAt: NOW, status: 'completed', snoozeCount: 0, timeSource: 'explicit' }
    const raw = JSON.stringify({ schemaVersion: 1, reminders: [goodA, bad, duplicate, goodB] })
    fs.writeFileSync(filePath, raw, 'utf8')
    const logger = makeLogger()
    const store = new ReminderStore(filePath, { logger, now: () => 99 })
    const loaded = store.load()
    expect(loaded.map((r) => r.id)).toEqual(['b', 'a'])
    expect(loaded.map((r) => r.title)).toEqual(['交周报', '关火'])
    expect(fs.readFileSync(path.join(dir, 'reminders.corrupt-99.json'), 'utf8')).toBe(raw)
    const persisted = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    expect(persisted.reminders.map((r: Reminder) => r.id)).toEqual(['b', 'a'])
    expect(logger.messages.join('\n')).not.toContain('泄露标题')
    expect(logger.messages.join('\n')).not.toContain('重复标题')
  })

  it('creates unique backup names when the same timestamp is reused', () => {
    const raw = '{bad'
    fs.writeFileSync(filePath, raw, 'utf8')
    const logger = makeLogger()
    const store = new ReminderStore(filePath, { logger, now: () => 5 })
    store.load()
    fs.writeFileSync(filePath, raw, 'utf8')
    store.load()
    expect(fs.existsSync(path.join(dir, 'reminders.corrupt-5.json'))).toBe(true)
    expect(fs.existsSync(path.join(dir, 'reminders.corrupt-5-1.json'))).toBe(true)
  })

  it('throws on write failure without deleting a blocking tmp directory or corrupting the existing file', () => {
    const store = new ReminderStore(filePath, { logger: makeLogger() })
    const first = make({ id: 'first', dueAt: NOW + 10_000 })
    store.save([first])

    const tmpDir = `${filePath}.tmp`
    fs.mkdirSync(tmpDir)
    const second = make({ id: 'second', dueAt: NOW + 20_000 })
    expect(() => store.save([second])).toThrow()
    expect(fs.statSync(tmpDir).isDirectory()).toBe(true)
    expect(JSON.parse(fs.readFileSync(filePath, 'utf8')).reminders).toEqual([first])
    // Missing store + blocking tmp dir: load returns [] (not an error).
    const other = new ReminderStore(path.join(dir, 'fresh', STORE_FILENAME), { logger: makeLogger() })
    fs.mkdirSync(`${path.join(dir, 'fresh')}`, { recursive: true })
    fs.mkdirSync(`${other.filePath}.tmp`)
    expect(() => other.save([first])).toThrow()
    expect(fs.statSync(`${other.filePath}.tmp`).isDirectory()).toBe(true)
    expect(other.load()).toEqual([])
  })

  it('cleans up the temp file when rename fails with a non-retryable error', () => {
    const eio = Object.assign(new Error('rename failed'), { code: 'EIO' })
    const failingFs = {
      ...fs,
      renameSync: () => {
        throw eio
      }
    }
    const store = new ReminderStore(filePath, {
      logger: makeLogger(),
      fs: failingFs as unknown as typeof fs
    })
    expect(() => store.save([make()])).toThrow('rename failed')
    expect(fs.existsSync(`${filePath}.tmp`)).toBe(false)
    expect(fs.existsSync(filePath)).toBe(false)
  })

  it('retries once when rename hits EPERM', () => {
    let calls = 0
    const failOnceFs = {
      ...fs,
      renameSync: (oldPath: fs.PathLike, newPath: fs.PathLike) => {
        calls += 1
        if (calls === 1) {
          const e = Object.assign(new Error('locked'), { code: 'EPERM' })
          throw e
        }
        return fs.renameSync(oldPath, newPath)
      }
    }
    const store = new ReminderStore(filePath, {
      logger: makeLogger(),
      fs: failOnceFs as unknown as typeof fs
    })
    const r = make()
    store.save([r])
    expect(calls).toBe(2)
    expect(JSON.parse(fs.readFileSync(filePath, 'utf8')).reminders).toEqual([r])
  })

  it('treats non-ENOENT read errors as corrupt and still starts empty', () => {
    const eacces = Object.assign(new Error('denied'), { code: 'EACCES' })
    const failingFs = {
      ...fs,
      existsSync: () => true,
      readFileSync: () => {
        throw eacces
      }
    }
    const logger = makeLogger()
    const store = new ReminderStore(filePath, {
      logger,
      now: () => 42,
      fs: failingFs as unknown as typeof fs
    })
    expect(store.load()).toEqual([])
    expect(logger.messages.length).toBeGreaterThan(0)
  })
})
