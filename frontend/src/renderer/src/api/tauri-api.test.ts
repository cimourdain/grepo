import { beforeEach, describe, expect, it, vi } from 'vitest'

const invoke = vi.hoisted(() => vi.fn())
const listen = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke }))
vi.mock('@tauri-apps/api/event', () => ({ listen }))

import { IpcChannel, IpcEvent } from '../../../shared/ipc-contract'
import { createTauriApi, installTauriApi, openLinksInBrowser } from './tauri-api'

beforeEach(() => {
  invoke.mockReset()
  listen.mockReset()
  invoke.mockResolvedValue('answer')
})

describe('createTauriApi', () => {
  it('calls the command of each method with named arguments', async () => {
    const api = createTauriApi()
    await api.getSettings()
    expect(invoke).toHaveBeenLastCalledWith(IpcChannel.GetSettings)
    await api.savePreset('Web', { search: 'x' } as never)
    expect(invoke).toHaveBeenLastCalledWith(IpcChannel.SavePreset, {
      name: 'Web',
      filter: { search: 'x' }
    })
    await api.cloneGitRepository('p1', 'acme', 'shop', '/code')
    expect(invoke).toHaveBeenLastCalledWith(IpcChannel.CloneGitRepository, {
      profile: 'p1',
      org: 'acme',
      name: 'shop',
      targetPath: '/code'
    })
    await api.runRepositoryAction('git', ['/a'])
    expect(invoke).toHaveBeenLastCalledWith(IpcChannel.RunRepositoryAction, {
      action: 'git',
      paths: ['/a']
    })
  })

  it('always sends the remote flag of an image', async () => {
    const api = createTauriApi()
    await api.loadImage('/a.png')
    expect(invoke).toHaveBeenLastCalledWith(IpcChannel.LoadImage, { path: '/a.png', remote: null })
    await api.loadImage('https://x/a.png', true)
    expect(invoke).toHaveBeenLastCalledWith(IpcChannel.LoadImage, {
      path: 'https://x/a.png',
      remote: true
    })
  })

  it('returns what the app answers', async () => {
    invoke.mockResolvedValue({ success: true })
    await expect(createTauriApi().setColorTheme('nord-frost')).resolves.toEqual({ success: true })
  })

  it('follows an event, and stops following', async () => {
    const unlisten = vi.fn()
    let deliver: (message: { payload: unknown }) => void = () => {}
    listen.mockImplementation((_event: string, handler: typeof deliver) => {
      deliver = handler
      return Promise.resolve(unlisten)
    })
    const listener = vi.fn()
    const stop = createTauriApi().onNavigate(listener)
    expect(listen).toHaveBeenCalledWith(IpcEvent.Navigate, expect.any(Function))
    deliver({ payload: '/repos' })
    expect(listener).toHaveBeenCalledWith('/repos')
    await Promise.resolve()
    stop()
    expect(unlisten).toHaveBeenCalledOnce()
  })

  it('stops following even before the subscription is made', async () => {
    const unlisten = vi.fn()
    listen.mockResolvedValue(unlisten)
    createTauriApi().onUpdateProgress(vi.fn())()
    await Promise.resolve()
    await Promise.resolve()
    expect(unlisten).toHaveBeenCalledOnce()
  })

  it('names every event of the contract', () => {
    listen.mockResolvedValue(vi.fn())
    const api = createTauriApi()
    api.onWindowMaximizedChanged(vi.fn())
    api.onAvailableUpdateChanged(vi.fn())
    api.onUpdateProgress(vi.fn())
    expect(listen.mock.calls.map((call) => call[0])).toEqual([
      IpcEvent.WindowMaximizedChanged,
      IpcEvent.AvailableUpdateChanged,
      IpcEvent.UpdateProgress
    ])
  })
})

describe('openLinksInBrowser', () => {
  function click(href: string): MouseEvent {
    document.body.innerHTML = `<a href="${href}"><span id="inner">link</span></a>`
    const event = new MouseEvent('click', { bubbles: true, cancelable: true })
    document.getElementById('inner')!.dispatchEvent(event)
    return event
  }

  it('hands a web link to the app and keeps the window where it is', () => {
    const stop = openLinksInBrowser()
    const event = click('https://github.com/example-org/example-repo')
    expect(event.defaultPrevented).toBe(true)
    expect(invoke).toHaveBeenCalledWith(IpcChannel.OpenExternal, {
      url: 'https://github.com/example-org/example-repo'
    })
    stop()
  })

  it('leaves the pages own links to the router', () => {
    const stop = openLinksInBrowser()
    const event = click('#/settings')
    expect(event.defaultPrevented).toBe(false)
    expect(invoke).not.toHaveBeenCalled()
    stop()
  })

  it('keeps any other kind of address from navigating the window', () => {
    const stop = openLinksInBrowser()
    expect(click('file:///etc/passwd').defaultPrevented).toBe(true)
    stop()
  })

  it('stops listening', () => {
    openLinksInBrowser()()
    expect(click('https://github.com').defaultPrevented).toBe(false)
  })
})

describe('installTauriApi', () => {
  it('does nothing outside the desktop app', () => {
    delete (window as { api?: unknown }).api
    installTauriApi()
    expect((window as { api?: unknown }).api).toBeUndefined()
  })

  it('gives the page its API inside it', () => {
    Object.assign(window, { __TAURI_INTERNALS__: {} })
    installTauriApi()
    expect(typeof (window as { api?: { getSettings: unknown } }).api?.getSettings).toBe('function')
    delete (window as { api?: unknown }).api
    delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
  })
})
