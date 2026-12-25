interface IConfig {
  get: <T = any>(path: string, defaultValue?: T) => T
  set: (path: string, value?: any) => void
}

declare var config: IConfig

interface NotifyCallOptions {
  type?: string
  audio?: string
  volume?: number
  silent?: boolean
  title?: string
  message?: string
}

interface Window {
  ROOT: string
  APPDATA_PATH: string
  config: IConfig
  language: string
  getStore: (path?: string) => any
  isMain: boolean
  _serverIp?: string | null
  notify?: (msg: string | null, options?: NotifyCallOptions) => void
}
