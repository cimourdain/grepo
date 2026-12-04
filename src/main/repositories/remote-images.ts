/**
 * The images of the rules' "Remote Image" replacements: downloaded once from their `https:`
 * address, resized, as data URLs, and kept on disk, so that using them again, even after a restart,
 * asks nothing to the network until a reload is asked. A failed download is not kept: it is tried
 * again after a few minutes.
 *
 * @example
 * const images = new RemoteImages('/home/me/.config/grepo/remote-images', fetch)
 * await images.load('https://example.com/logo.png') // 'data:image/png;base64,…'
 * images.cached('https://example.com/logo.png') // the same, at once
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { isRemoteImageUrl } from '../../shared/repo-rules'
import { MAX_IMAGE_BYTES } from './image-loader'

/** The image types shown. */
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml']

/** How long a download may take (ms). */
const TIMEOUT_MS = 5_000

/** How long after a failure an address isn't asked again (ms). */
export const RETRY_AFTER_MS = 5 * 60_000

export class RemoteImages {
  private readonly images = new Map<string, string>()
  private readonly failures = new Map<string, number>()
  private readonly downloads = new Map<string, Promise<string | null>>()

  /**
   * @param folder - where the downloaded images are kept.
   * @param fetcher - what asks the network.
   * @param resize - what shrinks a downloaded image before it is kept.
   * @param now - the current time (ms).
   */
  constructor(
    private readonly folder: string,
    private readonly fetcher: typeof fetch,
    private readonly resize: (bytes: Buffer, type: string) => Buffer = (bytes) => bytes,
    private readonly now: () => number = Date.now
  ) {}

  /**
   * The file keeping an address's image.
   *
   * @param url - the address.
   */
  private file(url: string): string {
    return join(this.folder, createHash('sha256').update(url).digest('hex'))
  }

  /**
   * Reads an image already downloaded.
   *
   * @param url - its address.
   * @returns the data URL, `null` when it was never downloaded.
   */
  cached(url: string): string | null {
    const known = this.images.get(url)
    if (known) return known
    if (!isRemoteImageUrl(url)) return null
    try {
      const saved = readFileSync(this.file(url), 'utf8')
      if (!saved.startsWith('data:image/')) return null
      this.images.set(url, saved)
      return saved
    } catch {
      return null
    }
  }

  /**
   * Gives an image, downloading it only if it never was.
   *
   * @param url - its address (untrusted).
   * @returns the data URL, `null` when it isn't an `https:` address of an image of at most 1 MB
   * that answers.
   */
  load(url: string): Promise<string | null> {
    const known = this.cached(url)
    const failed = this.failures.get(url)
    if (known || !isRemoteImageUrl(url)) return Promise.resolve(known)
    if (failed !== undefined && this.now() - failed < RETRY_AFTER_MS) return Promise.resolve(null)
    return this.shared(url)
  }

  /**
   * Downloads an image again, whether it already was or failed.
   *
   * @param url - its address (untrusted).
   * @returns the new data URL, `null` when it fails: the image downloaded before is then kept.
   */
  reload(url: string): Promise<string | null> {
    return isRemoteImageUrl(url) ? this.shared(url) : Promise.resolve(null)
  }

  /**
   * Downloads an image, once for all who ask at the same time.
   *
   * @param url - its `https:` address.
   */
  private shared(url: string): Promise<string | null> {
    let download = this.downloads.get(url)
    if (!download) {
      download = this.download(url).finally(() => this.downloads.delete(url))
      this.downloads.set(url, download)
    }
    return download
  }

  /**
   * Downloads an image and keeps it.
   *
   * @param url - its `https:` address.
   */
  private async download(url: string): Promise<string | null> {
    try {
      const image = await this.read(url)
      this.images.set(url, image)
      this.failures.delete(url)
      this.save(url, image)
      return image
    } catch {
      this.failures.set(url, this.now())
      return null
    }
  }

  /**
   * Asks the network for an image.
   *
   * @param url - its address.
   * @throws when it doesn't answer with an image shown, small enough, over `https:`.
   */
  private async read(url: string): Promise<string> {
    const response = await this.fetcher(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    const type = response.headers.get('content-type')?.split(';')[0]!.trim().toLowerCase() ?? ''
    // A redirection must not leave https.
    const insecure = response.url !== '' && !isRemoteImageUrl(response.url)
    if (!response.ok || insecure || !IMAGE_TYPES.includes(type) || !response.body) {
      await response.body?.cancel()
      throw new Error('Not an image.')
    }
    const chunks: Uint8Array[] = []
    let size = 0
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length
      // Leaving the loop stops the download.
      if (size > MAX_IMAGE_BYTES) throw new Error('Too big.')
      chunks.push(chunk)
    }
    return `data:${type};base64,${this.resize(Buffer.concat(chunks), type).toString('base64')}`
  }

  /**
   * Keeps an image on disk. A failure only costs a new download at the next start.
   *
   * @param url - its address.
   * @param image - its data URL.
   */
  private save(url: string, image: string): void {
    try {
      mkdirSync(this.folder, { recursive: true })
      const file = this.file(url)
      writeFileSync(`${file}.part`, image)
      renameSync(`${file}.part`, file)
    } catch {
      // Kept in memory only.
    }
  }
}
