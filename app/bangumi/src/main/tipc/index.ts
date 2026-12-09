import { collectionIPC } from './collection'
import { replyWindowIPC } from './reply-window'
import { dbIPC } from '@main/tipc/db'
import { env } from '@main/tipc/env'
import { loggerIPC } from '@main/tipc/logger'
import { oauthIPC } from '@main/tipc/oauth'
import { utils } from '@main/tipc/utils'
import { window } from '@main/tipc/window'
import { command } from '@main/tipc/command'
import { configIPC } from '@main/tipc/config'
import { update } from '@main/tipc/update'
import { turnstileIPC } from '@main/tipc/turnstile'
import { webVerificationIPC } from '@main/tipc/web-verification'

export const router = {
  ...replyWindowIPC,
  ...collectionIPC,
  ...window,
  ...env,
  ...utils,
  ...command,
  ...configIPC,
  ...update,
  ...turnstileIPC,
  ...oauthIPC,
  ...webVerificationIPC,
  ...loggerIPC,
  ...dbIPC,
}

export type Router = typeof router
