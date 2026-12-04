/** Tests for downloading and caching the rules' remote images (`./remote-images.ts`). */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { RepoRules } from '../../shared/repo-rules'
import { ImageLoader, MAX_IMAGE_BYTES } from './image-loader'
import { RemoteImages, RETRY_AFTER_MS } from './remote-images'

const URL = 'https://example.com/logo.png'
const DATA = 'data:image/png;base64,AQID'
const png = (bytes = new Uint8Array([1, 2, 3]), type = 'image/png'): Response =>
  new Response(bytes, { headers: { 'content-type': type } })

let folder: string

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'grepo-remote-'))
})

afterEach(() => rmSync(folder, { recursive: true, force: true }))

describe('RemoteImages', () => {
  it('downloads an image once, even asked at the same time or after a restart', async () => {
    const fetcher = vi.fn(async () => png())
    const images = new RemoteImages(folder, fetcher)
    expect(images.cached(URL)).toBeNull()
    expect(await Promise.all([images.load(URL), images.load(URL)])).toEqual([DATA, DATA])
    expect(await images.load(URL)).toBe(DATA)

    const restarted = new RemoteImages(folder, fetcher)
    expect(restarted.cached(URL)).toBe(DATA)
    expect(await restarted.load(URL)).toBe(DATA)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('refuses what is not a small https image', async () => {
    const fetcher = vi.fn(async (input: Parameters<typeof fetch>[0]) => {
      if (String(input).endsWith('/page')) return png(undefined, 'text/html')
      if (String(input).endsWith('/big')) return png(new Uint8Array(MAX_IMAGE_BYTES + 1))
      return new Response('', { status: 404 })
    })
    const images = new RemoteImages(folder, fetcher)
    for (const path of ['page', 'big', 'missing']) {
      expect(await images.load(`https://example.com/${path}`), path).toBeNull()
    }
    expect(await images.load('http://example.com/logo.png')).toBeNull()
    expect(await images.load('file:///etc/passwd')).toBeNull()
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('asks again only some minutes after a failure', async () => {
    let time = 0
    const fetcher = vi.fn(async () => png())
    fetcher.mockRejectedValueOnce(new Error('offline'))
    const images = new RemoteImages(folder, fetcher, undefined, () => time)
    expect(await images.load(URL)).toBeNull()
    expect(await images.load(URL)).toBeNull()
    expect(fetcher).toHaveBeenCalledTimes(1)
    time = RETRY_AFTER_MS
    expect(await images.load(URL)).toBe(DATA)
  })

  it('keeps the resized image, and reloads it when asked', async () => {
    let version = 1
    const fetcher = vi.fn(async () => png(new Uint8Array([version])))
    const resize = (bytes: Buffer): Buffer => Buffer.concat([bytes, bytes])
    const images = new RemoteImages(folder, fetcher, resize)
    expect(await images.load(URL)).toBe('data:image/png;base64,AQE=')

    version = 2
    expect(await images.reload(URL)).toBe('data:image/png;base64,AgI=')
    expect(new RemoteImages(folder, fetcher).cached(URL)).toBe('data:image/png;base64,AgI=')

    fetcher.mockRejectedValueOnce(new Error('offline'))
    expect(await images.reload(URL)).toBeNull()
    expect(images.cached(URL)).toBe('data:image/png;base64,AgI=')
    expect(await images.reload('file:///etc/passwd')).toBeNull()
  })

  it('serves the rules’ remote images once prefetched', async () => {
    const loader = new ImageLoader(folder, new RemoteImages(folder, async () => png()))
    const rules: RepoRules = {
      namingRules: [],
      branchRules: [{ search: 'x', type: 'remote-image', value: URL }],
      tagRules: [],
      tagStyles: {}
    }
    expect(loader.load(URL, true)).toBeNull()
    await loader.prefetch(rules)
    expect(loader.load(URL, true)).toBe(DATA)
    // A local image rule never downloads.
    expect(loader.load(URL)).toBeNull()
  })
})
