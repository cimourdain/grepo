import { describe, expect, it } from 'vitest'

import { buildManifest } from './update-manifest.mjs'

const release = {
  version: '1.2.0',
  tag: 'grepo-v1.2.0',
  repository: 'owner/repo',
  notes: 'Notes',
  date: '2026-01-01T00:00:00.000Z'
}

describe('the updater manifest', () => {
  it('points each system at its signed package, the signature trimmed', () => {
    const manifest = buildManifest({
      ...release,
      signatures: {
        'Grepo-1.2.0.AppImage.sig': 'sig-linux\n',
        'Grepo-Setup-1.2.0.exe.sig': 'sig-win',
        'Grepo-1.2.0-arm64.app.tar.gz.sig': 'sig-arm',
        'Grepo-1.2.0-x64.app.tar.gz.sig': 'sig-x64'
      }
    })
    expect(manifest.version).toBe('1.2.0')
    expect(manifest.pub_date).toBe(release.date)
    expect(Object.keys(manifest.platforms).sort()).toEqual([
      'darwin-aarch64',
      'darwin-x86_64',
      'linux-x86_64',
      'windows-x86_64'
    ])
    expect(manifest.platforms['linux-x86_64']).toEqual({
      signature: 'sig-linux',
      url: 'https://github.com/owner/repo/releases/download/grepo-v1.2.0/Grepo-1.2.0.AppImage'
    })
    expect(manifest.platforms['darwin-aarch64']!.url).toMatch(/Grepo-1\.2\.0-arm64\.app\.tar\.gz$/)
  })

  it('leaves out a system without a signed package, and refuses a release with none', () => {
    const manifest = buildManifest({
      ...release,
      signatures: { 'Grepo-1.2.0.AppImage.sig': 'x', 'Grepo-1.2.0-portable.exe.sig': 'y' }
    })
    expect(Object.keys(manifest.platforms)).toEqual(['linux-x86_64'])
    expect(() => buildManifest({ ...release, signatures: {} })).toThrow('UPDATER=true')
  })
})
