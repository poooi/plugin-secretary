# Secretary (`poi-plugin-secretary`)

[![npm package][npm-badge]][npm]

Use your secretary ship's KanColle voice lines as notification sounds in [poi](https://github.com/poooi/poi).

Created by [Dazzy Ding](https://github.com/yukixz).

## Features

- Modern Blueprint v6 + styled-components v6 panel matching poi's dark, light, and vibrant themes.
- Virtualized ship picker popover powered by TanStack Virtual with category filtering and search by localized name, Japanese name, hiragana/katakana, romaji (via `wanakana`), ship sort number, or `/regex/flags`.
- Remodel chain quick-switching including convertible/circular remodel forms.
- Hourly voice notifications with proper `api_voicef` bitmask detection (`api_voicef & 2`), sleep-safe leak-free scheduling, and manual audition support.
- Uses HTTPS `kancolle-server.com` content server URLs with `AbortController` deduplication and automatic cleanup on plugin unload.
- Five locales: `en-US`, `ja-JP`, `ko-KR`, `zh-CN`, and `zh-TW`.

## Installation in poi

Open **Settings → Plugins** in poi, find **Secretary**, and click **Install**.
For manual installation, use **Install directly from npm** with `poi-plugin-secretary`.

## Development

Use the Node.js version in `.node-version` and the pnpm version pinned in `package.json`:

```sh
pnpm install --frozen-lockfile
pnpm run check
pnpm run lint
pnpm test
pnpm run pack
pnpm run verify:package
pnpm run storybook        # interactive preview at http://localhost:6006
pnpm run build-storybook
pnpm run test:browser     # Playwright Chromium story suite
```

See [docs/browser-testing.md](docs/browser-testing.md) and [docs/releases.md](docs/releases.md) for testing and release details.

## Releases

Releases use pnpm 11.20's native versioning and lanes (`main` and `beta`). Record changes with `pnpm change`, run **Prepare release**, merge the validated Release PR, and let **Publish release** publish via npm trusted publishing (OIDC).

See [GitHub Releases](https://github.com/poooi/plugin-secretary/releases) for version history prior to 4.0.0.

[npm-badge]: https://img.shields.io/npm/v/poi-plugin-secretary.svg?style=flat-square
[npm]: https://www.npmjs.org/package/poi-plugin-secretary
