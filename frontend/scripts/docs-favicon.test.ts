// @vitest-environment node
import { readdirSync, readFileSync } from 'fs'
import { resolve } from 'path'
import type { ConfigEnv } from 'vite'
import { afterEach, describe, expect, it, vi } from 'vitest'
import config from '../../docs/.vitepress/config.mts'

/** The favicon's media type and content, in one environment. */
function favicon(env: ConfigEnv): string[] {
  const icon = config(env).head?.find(([tag, attrs]) => tag === 'link' && attrs.rel === 'icon')
  const [type, data] = (icon?.[1].href ?? '').split(',')
  return [type, decodeURIComponent(data)]
}

const iconFile = (name: string): string =>
  readFileSync(resolve(__dirname, '../../resources', name), 'utf8')

describe('documentation favicon and name', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('is the application icon in a build and its preview', () => {
    vi.stubEnv('GREPO_BUILD', '')
    expect(config({ command: 'build', mode: 'production' }).title).toBe('Grepo')
    const expected = ['data:image/svg+xml', iconFile('app-icon.svg')]
    expect(favicon({ command: 'build', mode: 'production' })).toEqual(expected)
    expect(favicon({ command: 'serve', mode: 'production' })).toEqual(expected)
  })

  it('is the development icon and name when served for development', () => {
    expect(config({ command: 'serve', mode: 'development' }).title).toBe('Grepo - DEV')
    expect(favicon({ command: 'serve', mode: 'development' })).toEqual([
      'data:image/svg+xml',
      iconFile('app-icon-dev.svg')
    ])
  })

  it('is the local build icon and name when built locally', () => {
    vi.stubEnv('GREPO_BUILD', 'local')
    const env: ConfigEnv = { command: 'build', mode: 'production' }
    expect(favicon(env)).toEqual(['data:image/svg+xml', iconFile('app-icon-local.svg')])
    expect(config(env).title).toBe('Grepo - Local Build')
  })

  it.each([
    ['app-icon-dev.svg', '#EA580C'],
    ['app-icon-local.svg', '#38BDF8']
  ])('has %s differ from the application icon by its color only', (file, color) => {
    const shapes = (svg: string): string => svg.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ')
    expect(shapes(iconFile(file))).toBe(shapes(iconFile('app-icon.svg')).replace('#7C3AED', color))
  })
})

describe('documentation top menu', () => {
  it('links to the GitHub repository with its icon', () => {
    const site = config({ command: 'build', mode: 'production' })
    expect(site.themeConfig).toMatchObject({
      socialLinks: [{ icon: 'github', link: 'https://github.com/cimourdain/grepo' }]
    })
  })
})

describe('CI', () => {
  const workflows = readdirSync(resolve(__dirname, '../../.github/workflows')).map((name) => ({
    name,
    text: readFileSync(resolve(__dirname, '../../.github/workflows', name), 'utf8')
  }))

  it('builds releases: no workflow asks for a local build', () => {
    for (const { name, text } of workflows) {
      expect(text, name).not.toMatch(/GREPO_BUILD|BUILD_FLAVOR=local|tauri\.local/)
    }
  })

  it('builds the docs through the root task, the only one that takes BUILD_FLAVOR', () => {
    for (const { name, text } of workflows) expect(text, name).not.toMatch(/task docs:build/)
  })

  it('asks for a release wherever it builds the app or the docs', () => {
    for (const { name, text } of workflows) {
      const builds = text.match(/run: task (?:docs:)?(?:run-)?build.*/g) ?? []
      for (const build of builds) expect(build, name).toContain('BUILD_FLAVOR=release')
    }
  })
})
