import { afterEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  windows: [] as {
    destroyed: boolean
    session: unknown
    close(): void
    webContents: { executeJavaScript: unknown; emit(event: string, ...args: unknown[]): void }
  }[],
  failSection: '',
  urls: [] as string[],
  challenge: false,
  oauthError: undefined as string | undefined,
  writeLog: vi.fn(async () => {}),
}))

vi.mock('@main/helper', () => ({ getIconPath: () => 'icon.png' }))
vi.mock('@main/lib/logger', () => ({ appendRendererLog: mocks.writeLog }))
vi.mock('@main/tipc/_init', () => ({
  t: { procedure: { input: () => ({ action: (handler: unknown) => handler }) } },
}))
vi.mock('electron', async () => {
  const { EventEmitter } = await import('node:events')
  class BrowserWindow extends EventEmitter {
    static getFocusedWindow() {
      return undefined
    }
    static fromWebContents() {
      return undefined
    }
    destroyed = false
    url = ''
    session: unknown
    webContents = Object.assign(new EventEmitter(), {
      getURL: () => this.url,
      executeJavaScript: vi.fn(async (script: string) => {
        if (script.includes('document.contentType')) return mocks.oauthError
        if (script.startsWith('document.querySelector'))
          return mocks.challenge ? null : '<html>verified anime</html>'
        const section = script.match(/fetch\('\/(\w+)\/browser/)?.[1]
        if (section === mocks.failSection) throw new Error('network unavailable')
        return `<html>${section}</html>`
      }),
      setWindowOpenHandler: vi.fn(),
    })
    constructor(options?: { webPreferences?: { session?: unknown } }) {
      super()
      this.session = options?.webPreferences?.session
      mocks.windows.push(this)
    }
    show() {
      return undefined
    }
    focus() {
      return undefined
    }
    isDestroyed() {
      return this.destroyed
    }
    close() {
      this.destroyed = true
      this.emit('closed')
    }
    async loadURL(url: string) {
      this.url = url
      mocks.urls.push(url)
      queueMicrotask(() => this.webContents.emit('did-finish-load'))
    }
  }
  return { BrowserWindow }
})

afterEach(() => {
  mocks.windows.length = 0
  mocks.failSection = ''
  mocks.urls.length = 0
  mocks.challenge = false
  mocks.oauthError = undefined
  mocks.writeLog.mockClear()
})

async function verify(sectionPath: string, subjectId?: number, url?: string) {
  const { webVerificationIPC } = await import('../../src/main/tipc/web-verification')
  // The IPC builder is replaced with its action handler for the window lifecycle test.
  return (
    webVerificationIPC.requestBangumiWebVerification as unknown as (args: {
      input: { sectionPath: string; subjectId?: number; url?: string }
    }) => Promise<Record<string, string>>
  )({ input: { sectionPath, subjectId, url } })
}

test('concurrent categories share one verification window and receive correctly keyed pages', async () => {
  const [anime, game] = await Promise.all([verify('anime'), verify('game')])
  expect(mocks.windows).toHaveLength(1)
  expect(anime).toEqual(game)
  expect(Object.keys(anime).sort()).toEqual(['anime', 'book', 'game', 'music', 'real'])
  expect(anime.anime).toContain('verified anime')
  expect(anime.game).toBe('<html>game</html>')
  expect(mocks.windows[0].webContents.executeJavaScript).toHaveBeenCalledTimes(5)
  expect(mocks.windows[0].destroyed).toBe(true)
})

test('one failed category retains verified pages and still collects subsequent categories', async () => {
  mocks.failSection = 'book'
  const pages = await verify('anime')
  expect(pages.book).toBeUndefined()
  expect(pages.anime).toBeDefined()
  expect(pages.music).toBeDefined()
  expect(pages.game).toBeDefined()
  expect(pages.real).toBeDefined()
})

test('collection verification opens the subject page and waits for the CF challenge to finish', async () => {
  mocks.challenge = true
  const pending = verify('anime', 42)
  await vi.waitFor(() => expect(mocks.windows).toHaveLength(1))
  const window = mocks.windows[0]
  expect(mocks.urls).toEqual(['https://bgm.tv/subject/42'])
  expect(window.destroyed).toBe(false)
  mocks.challenge = false
  window.webContents.emit('did-finish-load')
  await expect(pending).resolves.toEqual({})
  expect(window.destroyed).toBe(true)
  expect(window.webContents.executeJavaScript).toHaveBeenCalledWith(
    expect.stringContaining('#headerSubject'),
    true,
  )
})

test('closing the CF window cancels verification without completing it', async () => {
  mocks.challenge = true
  const pending = verify('anime', 42)
  const cancelled = expect(pending).rejects.toThrow('已取消')
  await vi.waitFor(() => expect(mocks.windows).toHaveLength(1))
  mocks.windows[0].close()
  await cancelled
})

test('OAuth verification waits for site content and does not collect unrelated categories', async () => {
  mocks.challenge = true
  const url = 'https://bgm.tv/oauth/authorize?client_id=test&response_type=code'
  const pending = verify('anime', undefined, url)
  await vi.waitFor(() => expect(mocks.windows).toHaveLength(1))
  const window = mocks.windows[0]
  expect(mocks.urls).toEqual([url])
  expect(window.destroyed).toBe(false)
  mocks.challenge = false
  window.webContents.emit('did-finish-load')
  await expect(pending).resolves.toEqual({})
  expect(window.destroyed).toBe(true)
  expect(window.webContents.executeJavaScript).toHaveBeenCalledTimes(2)
})

test.each([
  ['/FollowTheRabbit', 'https://bgm.tv/login'],
  ['/signup/captcha?123', 'https://bgm.tv/login'],
  ['/subject/42/remove?gh=secret', 'https://bgm.tv/subject/42'],
  ['/group/topic/42/new_reply', 'https://bgm.tv/group/topic/42'],
  ['/subject/topic/42/new_reply', 'https://bgm.tv/subject/topic/42'],
  ['/index/42/collect?gh=secret', 'https://bgm.tv/index/42'],
  ['/erase/reply/group/42?gh=secret', 'https://bgm.tv/'],
] as const)('verification of %s opens only the parent read page', async (url, expected) => {
  await verify('anime', undefined, url)
  expect(mocks.urls).toEqual([expected])
})

test.each(['https://example.com/login', 'http://bgm.tv/login', 'https://bgm.tv:123/login'])(
  'rejects verification outside the main site: %s',
  async (url) => {
    await expect(verify('anime', undefined, url)).rejects.toThrow()
    expect(mocks.windows).toHaveLength(0)
  },
)

const oauthCallback = 'https://bgm.tv/dev/app'
const loginSession = {}

async function authorize() {
  const { oauthIPC } = await import('../../src/main/tipc/oauth')
  return (
    oauthIPC.authorizeBangumiApp as unknown as (args: {
      input: { clientId: string; redirectUri: string }
      context: { sender: { session: unknown } }
    }) => Promise<{ code: string } | { error: string }>
  )({
    input: { clientId: 'test-app', redirectUri: oauthCallback },
    context: { sender: { session: loginSession } },
  })
}

test('OAuth opens a top-level page in the password login session and waits for consent', async () => {
  const pending = authorize()
  await vi.waitFor(() => expect(mocks.windows).toHaveLength(1))
  const window = mocks.windows[0]
  expect(window.session).toBe(loginSession)
  const page = new URL(mocks.urls[0])
  expect(page.origin + page.pathname).toBe('https://bgm.tv/oauth/authorize')
  expect(page.searchParams.get('redirect_uri')).toBe(oauthCallback)
  const state = page.searchParams.get('state')
  expect(state).toBeTruthy()

  for (const url of ['https://bgm.tv/login', 'https://challenges.cloudflare.com/challenge']) {
    const navigating = { url, preventDefault: vi.fn() }
    window.webContents.emit('will-navigate', navigating)
    expect(navigating.preventDefault).not.toHaveBeenCalled()
    window.webContents.emit('did-finish-load')
  }
  const callback = { url: oauthCallback + '?code=granted&state=' + state, preventDefault: vi.fn() }
  window.webContents.emit('will-redirect', { ...callback, isMainFrame: false })
  expect(window.destroyed).toBe(false)
  window.webContents.emit('will-redirect', { ...callback, isMainFrame: true })
  await expect(pending).resolves.toEqual({ code: 'granted' })
  expect(callback.preventDefault).toHaveBeenCalledTimes(1)
  expect(window.destroyed).toBe(true)
})

test('OAuth window rejects an unexpected state and can reopen after cancellation', async () => {
  const cancelled = authorize()
  await vi.waitFor(() => expect(mocks.windows).toHaveLength(1))
  mocks.windows[0].close()
  await expect(cancelled).resolves.toEqual({ error: 'Bangumi 授权已取消。' })

  const pending = authorize()
  await vi.waitFor(() => expect(mocks.windows).toHaveLength(2))
  const callback = {
    url: oauthCallback + '?code=granted&state=unexpected',
    preventDefault: vi.fn(),
  }
  mocks.windows[1].webContents.emit('will-redirect', { ...callback, isMainFrame: true })
  await expect(pending).resolves.toEqual({ error: 'Bangumi 授权回调校验失败，请重试。' })
  expect(callback.preventDefault).toHaveBeenCalledOnce()
})

test.each(['invalid_uri', 'redirect_uri_mismatch'])(
  'OAuth configuration error %s is logged and returned as a generic authorization failure',
  async (error) => {
    mocks.oauthError = error
    await expect(authorize()).resolves.toEqual({
      error: 'Bangumi 应用授权暂不可用。',
    })
    expect(mocks.writeLog).toHaveBeenCalledExactlyOnceWith({
      level: 'warn',
      scope: 'oauth',
      message: 'Bangumi rejected the configured OAuth redirect URI',
      data: { reason: error },
    })
    expect(mocks.windows[0].destroyed).toBe(true)
  },
)
