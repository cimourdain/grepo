import { describe, expect, it } from 'vitest'

import { buildYml, manifests } from './update-yml.mjs'

describe('the update manifests of the Linux and Windows packages', () => {
  it('describes the package, its hash and size, and the release date', () => {
    expect(
      buildYml({
        version: '1.0.0',
        file: 'Grepo-1.0.0.AppImage',
        sha512: 'abc==',
        size: 42,
        date: '2026-12-11T16:24:22Z'
      })
    ).toBe(
      [
        'version: 1.0.0',
        'files:',
        '  - url: Grepo-1.0.0.AppImage',
        '    sha512: abc==',
        '    size: 42',
        'path: Grepo-1.0.0.AppImage',
        'sha512: abc==',
        "releaseDate: '2026-12-11T16:24:22.000Z'",
        ''
      ].join('\n')
    )
  })

  it('writes latest-linux.yml for the AppImage and latest.yml for the installer', () => {
    expect(manifests).toEqual([
      { manifest: 'latest-linux.yml', file: 'Grepo-%.AppImage' },
      { manifest: 'latest.yml', file: 'Grepo-Setup-%.exe' }
    ])
  })
})
