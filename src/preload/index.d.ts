import type { DayCueApi } from '../shared/types'

declare global {
  interface Window {
    daycue: DayCueApi
  }
}

export {}
