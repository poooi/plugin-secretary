import { afterEach } from 'vitest'

const emptyStore = {}

const poiWindow = {
  APPDATA_PATH: '/tmp/secretary-test',
  ROOT: '/tmp/secretary-test',
  _serverIp: 'w01y.kancolle-server.com',
  config: {
    get: <T = any>(_path: string, defaultValue?: T): T => defaultValue as T,
    set: () => undefined,
  },
  getStore: () => emptyStore,
  isMain: false,
  language: 'en-US',
  notify: () => undefined,
}

if (typeof window !== 'undefined' && typeof window.document !== 'undefined') {
  Object.assign(window, poiWindow)
} else {
  ;(globalThis as any).window = poiWindow
}

afterEach(() => {
  if (typeof window !== 'undefined') {
    window.config = poiWindow.config
    window.notify = poiWindow.notify
    window._serverIp = poiWindow._serverIp
    window.getStore = poiWindow.getStore
  }
})
