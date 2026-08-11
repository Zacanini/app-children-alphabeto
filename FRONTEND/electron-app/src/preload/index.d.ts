import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface AppUpdateState {
    status: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error' | 'unavailable'
    message: string
    version?: string
    percent?: number
  }

  interface Window {
    electron: ElectronAPI
    api: {
      getVersion: () => Promise<string>
      appUpdate: {
        getStatus: () => Promise<AppUpdateState>
        check: () => Promise<AppUpdateState>
        onStatus: (callback: (status: AppUpdateState) => void) => () => void
      }
    }
  }
}
