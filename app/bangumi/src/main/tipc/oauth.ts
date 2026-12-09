import { randomUUID } from 'node:crypto'
import { BrowserWindow, type WebContents } from 'electron'
import { getIconPath } from '@main/helper'
import { appendRendererLog } from '@main/lib/logger'
import { t } from '@main/tipc/_init'

const AUTHORIZE_URL = 'https://bgm.tv/oauth/authorize'
const AUTHORIZATION_TIMEOUT_MS = 5 * 60 * 1000

type AuthorizationResult = { code: string } | { error: string }
let authorizationWindow: BrowserWindow | undefined

export const oauthIPC = {
  authorizeBangumiApp: t.procedure
    .input<{ clientId: string; redirectUri: string }>()
    .action(async ({ input: { clientId, redirectUri }, context }): Promise<AuthorizationResult> => {
      if (!clientId || !URL.canParse(redirectUri)) return { error: 'Bangumi 授权配置无效。' }
      const callback = new URL(redirectUri)
      if (callback.protocol !== 'https:' || callback.username || callback.password || callback.hash)
        return { error: 'Bangumi 授权回调地址无效。' }
      if (authorizationWindow) {
        authorizationWindow.focus()
        return { error: '已有 Bangumi 授权正在进行。' }
      }
      return authorize(context.sender, clientId, redirectUri, callback)
    }),
}

function authorize(sender: WebContents, clientId: string, redirectUri: string, callback: URL) {
  const state = randomUUID()
  const url = new URL(AUTHORIZE_URL)
  url.search = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    state,
  }).toString()

  const parent = BrowserWindow.fromWebContents(sender) ?? undefined
  const window = new BrowserWindow({
    width: 860,
    height: 720,
    minWidth: 420,
    minHeight: 520,
    parent,
    modal: !!parent,
    title: 'Bangumi 登录授权',
    autoHideMenuBar: true,
    icon: getIconPath(),
    // Reuse the website session established by the password form in the parent window.
    webPreferences: { sandbox: true, session: sender.session },
  })
  authorizationWindow = window

  return new Promise<AuthorizationResult>((resolve) => {
    let settled = false
    const finish = (result: AuthorizationResult) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      authorizationWindow = undefined
      if (!window.isDestroyed()) window.close()
      resolve(result)
    }
    const timeout = setTimeout(
      () => finish({ error: 'Bangumi 授权超时。' }),
      AUTHORIZATION_TIMEOUT_MS,
    )

    // Bangumi requires a top-level navigation for OAuth consent.
    const onNavigate = (event: { url: string; preventDefault(): void }) => {
      const target = new URL(event.url)
      if (target.origin === callback.origin && target.pathname === callback.pathname) {
        event.preventDefault()
        if (target.searchParams.get('state') !== state) {
          finish({ error: 'Bangumi 授权回调校验失败，请重试。' })
          return
        }
        const code = target.searchParams.get('code')
        finish(code ? { code } : { error: 'Bangumi 未授予应用访问权限。' })
      } else if (
        target.origin !== url.origin &&
        !(target.protocol === 'https:' && target.hostname.endsWith('.cloudflare.com'))
      ) {
        event.preventDefault()
      }
    }
    window.webContents.on('will-navigate', onNavigate)
    window.webContents.on('will-redirect', (event) => {
      if (event.isMainFrame) onNavigate(event)
    })
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.once('closed', () => finish({ error: 'Bangumi 授权已取消。' }))

    window.webContents.on('did-finish-load', () => {
      if (settled || window.webContents.getURL().split(/[?#]/, 1)[0] !== AUTHORIZE_URL) return
      void window.webContents
        .executeJavaScript(
          `(() => {
            if (document.contentType !== 'application/json') return
            return JSON.parse(document.body.textContent).error
          })()`,
        )
        .then((error: unknown) => {
          if (settled) return
          if (error === 'invalid_uri' || error === 'redirect_uri_mismatch') {
            finish({ error: 'Bangumi 应用授权暂不可用。' })
            void appendRendererLog({
              level: 'warn',
              scope: 'oauth',
              message: 'Bangumi rejected the configured OAuth redirect URI',
              data: { reason: error },
            }).catch(() => {})
          } else if (typeof error === 'string' && error) {
            finish({ error: 'Bangumi 拒绝了应用授权。' })
          }
        })
        .catch(() => {
          // The document can change while the user completes verification.
        })
    })
    window.webContents.on('did-fail-load', (_event, errorCode, _description, _url, isMainFrame) => {
      if (isMainFrame && errorCode !== -3) finish({ error: '无法打开 Bangumi 授权页面。' })
    })
    void window.loadURL(url.toString()).catch(() => {
      // did-fail-load handles main-frame errors, including subsequent navigations.
    })
  })
}
