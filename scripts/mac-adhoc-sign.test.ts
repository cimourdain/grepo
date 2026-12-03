// @vitest-environment node
import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'

const { signAdHoc } = createRequire(import.meta.url)('./mac-adhoc-sign.cjs')

const context = (electronPlatformName: string): object => ({
  electronPlatformName,
  appOutDir: '/dist/mac-arm64',
  packager: { appInfo: { productFilename: 'Grepo' } }
})

describe('signAdHoc', () => {
  it('signs the macOS app ad hoc', () => {
    const run = vi.fn()
    signAdHoc(context('darwin'), run)
    expect(run).toHaveBeenCalledWith(
      'codesign',
      ['--force', '--deep', '--sign', '-', '/dist/mac-arm64/Grepo.app'],
      { stdio: 'inherit' }
    )
  })

  it.each(['linux', 'win32'])('does nothing on %s', (platform) => {
    const run = vi.fn()
    signAdHoc(context(platform), run)
    expect(run).not.toHaveBeenCalled()
  })
})
