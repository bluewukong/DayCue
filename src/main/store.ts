import fs from 'node:fs'
import path from 'node:path'
import { SCHEMA_VERSION } from '../shared/constants'
import { sanitizeReminder, sortReminders } from '../shared/reminders'
import type { Reminder, ReminderStore as ReminderStoreData } from '../shared/types'

export const STORE_FILENAME = 'reminders.json'

type FsLike = Pick<
  typeof fs,
  | 'existsSync'
  | 'readFileSync'
  | 'writeFileSync'
  | 'renameSync'
  | 'mkdirSync'
  | 'copyFileSync'
  | 'lstatSync'
  | 'unlinkSync'
  | 'readdirSync'
  | 'statSync'
>

export interface StoreLogger {
  warn(message: string): void
}

function isErrnoWithCode(err: unknown, code: string): boolean {
  return typeof err === 'object' && err !== null && (err as NodeJS.ErrnoException).code === code
}

/**
 * Local JSON store for reminders (schemaVersion 1).
 * Only scheduled/ringing reminders live here; there is no history or archive.
 */
export class ReminderStore {
  readonly filePath: string
  readonly tempPath: string
  private readonly fsImpl: FsLike
  private readonly logger: StoreLogger
  private readonly now: () => number

  constructor(
    filePath: string,
    options: { fs?: FsLike; logger?: StoreLogger; now?: () => number } = {}
  ) {
    this.filePath = filePath
    this.tempPath = `${filePath}.tmp`
    this.fsImpl = options.fs ?? fs
    this.logger = options.logger ?? console
    this.now = options.now ?? (() => Date.now())
  }

  load(): Reminder[] {
    let rawText: string
    try {
      if (!this.fsImpl.existsSync(this.filePath)) return []
      rawText = this.fsImpl.readFileSync(this.filePath, 'utf8')
    } catch (err) {
      if (isErrnoWithCode(err, 'ENOENT')) return []
      this.logger.warn('[store] Unable to read reminders.json; starting with an empty list.')
      this.backupCorruptMaybeCopy()
      this.trySaveEmpty()
      return []
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(rawText)
    } catch {
      return this.handleCorrupt(rawText, 'invalid JSON')
    }

    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return this.handleCorrupt(rawText, 'invalid root')
    }
    const root = parsed as Partial<ReminderStoreData> & Record<string, unknown>
    if (root.schemaVersion !== SCHEMA_VERSION || !Array.isArray(root.reminders)) {
      return this.handleCorrupt(rawText, 'unsupported schema')
    }

    const seen = new Set<string>()
    const cleaned: Reminder[] = []
    let dropped = 0
    for (const raw of root.reminders) {
      const r = sanitizeReminder(raw)
      if (!r) {
        dropped += 1
        continue
      }
      if (seen.has(r.id)) {
        dropped += 1
        continue
      }
      seen.add(r.id)
      cleaned.push(r)
    }

    const sorted = sortReminders(cleaned)
    if (dropped > 0) {
      this.backupCorrupt(rawText)
      this.logger.warn(`[store] Dropped ${dropped} invalid reminder entr${dropped === 1 ? 'y' : 'ies'} during load.`)
      try {
        this.save(sorted)
      } catch {
        this.logger.warn('[store] Unable to persist cleaned reminders after recovery.')
      }
    }
    return sorted
  }

  save(reminders: readonly Reminder[]): void {
    const payload: ReminderStoreData = {
      schemaVersion: SCHEMA_VERSION,
      reminders: sortReminders(reminders)
    }
    const text = `${JSON.stringify(payload, null, 2)}\n`
    this.fsImpl.mkdirSync(path.dirname(this.filePath), { recursive: true })
    try {
      this.fsImpl.writeFileSync(this.tempPath, text, 'utf8')
      try {
        this.fsImpl.renameSync(this.tempPath, this.filePath)
      } catch (err) {
        if (isErrnoWithCode(err, 'EPERM') || isErrnoWithCode(err, 'EEXIST')) {
          // Windows can report a transient EPERM when another process just closed the file.
          this.fsImpl.renameSync(this.tempPath, this.filePath)
        } else {
          throw err
        }
      }
    } catch (err) {
      this.cleanupTempFile()
      throw err
    }
  }

  private handleCorrupt(rawText: string, reason: string): Reminder[] {
    this.backupCorrupt(rawText)
    this.logger.warn(`[store] reminders.json was corrupt (${reason}); backup created and empty list restored.`)
    this.trySaveEmpty()
    return []
  }

  private trySaveEmpty(): void {
    try {
      this.save([])
    } catch {
      this.logger.warn('[store] Unable to write a clean empty reminders.json after recovery.')
    }
  }

  /** Copy original bytes to reminders.corrupt-<epochMs>.json (unique suffix if needed). */
  private backupCorrupt(rawText: string): string | null {
    const dir = path.dirname(this.filePath)
    const base = `reminders.corrupt-${this.now()}`
    let target = path.join(dir, `${base}.json`)
    try {
      this.fsImpl.mkdirSync(dir, { recursive: true })
      let suffix = 1
      while (this.fsImpl.existsSync(target)) {
        target = path.join(dir, `${base}-${suffix}.json`)
        suffix += 1
      }
      this.fsImpl.writeFileSync(target, rawText, 'utf8')
      return target
    } catch {
      this.logger.warn('[store] Unable to create corrupt-store backup file.')
      return null
    }
  }

  private backupCorruptMaybeCopy(): void {
    try {
      if (!this.fsImpl.existsSync(this.filePath)) return
      const target = path.join(path.dirname(this.filePath), `reminders.corrupt-${this.now()}.json`)
      this.fsImpl.copyFileSync(this.filePath, target)
    } catch {
      this.logger.warn('[store] Unable to back up unreadable reminders.json.')
    }
  }

  /** Remove only the temporary *file*; never recursively delete directories or user data. */
  private cleanupTempFile(): void {
    try {
      const stat = this.fsImpl.lstatSync(this.tempPath)
      if (stat.isFile() || stat.isSymbolicLink()) this.fsImpl.unlinkSync(this.tempPath)
    } catch {
      // ignore cleanup failures
    }
  }
}
