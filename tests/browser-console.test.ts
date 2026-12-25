import { describe, expect, it } from 'vitest'

import { captureConsole, validateConsole } from './browser-console'

describe('browser console contract', () => {
  it('passes when no warnings or errors are logged', () => {
    const cap = captureConsole()
    try {
      expect(() => validateConsole(cap.calls)).not.toThrow()
    } finally {
      cap.restore()
    }
  })

  it('rejects unexpected console.error output', () => {
    const cap = captureConsole()
    try {
      console.error('boom')
      expect(() => validateConsole(cap.calls)).toThrow(/unexpected console output/)
    } finally {
      cap.restore()
    }
  })

  it('accepts exact declared expectedConsole entries', () => {
    const cap = captureConsole()
    try {
      console.warn('expected notice')
      expect(() =>
        validateConsole(cap.calls, [
          { method: 'warn', message: 'expected notice', count: 1, args: 1 },
        ]),
      ).not.toThrow()
    } finally {
      cap.restore()
    }
  })
})
