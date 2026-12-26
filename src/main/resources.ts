import { app } from 'electron'
import path from 'node:path'

/**
 * Resolve a bundled resource:
 *  - dev:     <appPath>/resources/<parts...>
 *  - packaged: <process.resourcesPath>/<parts...>
 *
 * electron-builder copies resources/voice, tray.png, trayTemplate*.png through
 * extraResources so packaged paths are flat under process.resourcesPath.
 */
export function resourcePath(...parts: string[]): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, ...parts)
  }
  return path.join(app.getAppPath(), 'resources', ...parts)
}
