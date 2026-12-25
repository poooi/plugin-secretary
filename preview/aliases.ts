import { fileURLToPath } from 'node:url'

const resolve = (relativePath: string) =>
  fileURLToPath(new URL(relativePath, import.meta.url))

export type HostAlias = { find: RegExp | string; replacement: string }

export const hostAliases: HostAlias[] = [
  {
    find: 'views/components/etc/overlay',
    replacement: resolve('./adapters/overlay.ts'),
  },
  {
    find: 'views/components/etc/window-env',
    replacement: resolve('./adapters/window-env.tsx'),
  },
  {
    find: 'views/create-store',
    replacement: resolve('./adapters/create-store.ts'),
  },
  { find: 'views/env-parts/i18next', replacement: resolve('./i18n.ts') },
  {
    find: 'views/utils/selectors',
    replacement: resolve('./adapters/host-selectors.ts'),
  },
]
