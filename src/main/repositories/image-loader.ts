/**
 * Reads the images of the naming rules as data URLs, so the page (whose CSP only allows `data:`
 * images) can show them. A local file's result is cached until the file changes; a remote image is
 * downloaded once, until reloaded (`./remote-images.ts`).
 *
 * @example
 * const loader = new ImageLoader('/home/me')
 * loader.load('~/Pictures/icon.png') // 'data:image/png;base64,…'
 */
import { readFileSync, statSync } from 'node:fs'
import { extname } from 'node:path'

import { expandPath } from '../../shared/app-settings'
import type { RepoRules } from '../../shared/repo-rules'
import type { RemoteImages } from './remote-images'

/** The largest image shown (bytes). */
export const MAX_IMAGE_BYTES = 1_000_000

const MIME_TYPES: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
}

export class ImageLoader {
  private readonly cache = new Map<string, { mtimeMs: number; url: string | null }>()

  /**
   * @param home - the user's home folder, for `~` and `${HOME}`.
   * @param remote - what downloads the remote images; without it, none shows.
   */
  constructor(
    private readonly home: string,
    private readonly remote?: Pick<RemoteImages, 'load' | 'cached' | 'reload'>
  ) {}

  /**
   * Gives a remote image, downloading it if it never was.
   *
   * @param url - its address (untrusted).
   */
  async fetch(url: string): Promise<string | null> {
    return (await this.remote?.load(url)) ?? null
  }

  /**
   * Downloads a remote image again.
   *
   * @param url - its address (untrusted).
   * @returns the new image, `null` when it fails (the one downloaded before is kept).
   */
  async reload(url: string): Promise<string | null> {
    return (await this.remote?.reload(url)) ?? null
  }

  /**
   * Downloads the remote images of the rules not yet downloaded, so that `load` has them.
   *
   * @param rules - the naming and branch rules.
   */
  async prefetch(rules: Pick<RepoRules, 'namingRules' | 'branchRules'>): Promise<void> {
    await Promise.all(
      [...rules.namingRules, ...rules.branchRules]
        .filter((rule) => rule.type === 'remote-image')
        .map((rule) => this.fetch(rule.value))
    )
  }

  /**
   * Reads an image.
   *
   * @param path - the image's path, `~` and `${HOME}` allowed; or its address when `remote`.
   * @param remote - whether it is a remote image, read from the downloaded ones only.
   * @returns the data URL, `null` when the file is missing, too big or not an image type, or the
   * remote image isn't downloaded.
   */
  load(path: string, remote = false): string | null {
    if (remote) return this.remote?.cached(path) ?? null
    const file = expandPath(path, this.home)
    const mime = MIME_TYPES[extname(file).toLowerCase()]
    if (!mime) return null
    try {
      const stats = statSync(file)
      const cached = this.cache.get(file)
      if (cached?.mtimeMs === stats.mtimeMs) return cached.url
      const url =
        stats.isFile() && stats.size <= MAX_IMAGE_BYTES
          ? `data:${mime};base64,${readFileSync(file).toString('base64')}`
          : null
      this.cache.set(file, { mtimeMs: stats.mtimeMs, url })
      return url
    } catch {
      return null
    }
  }
}
