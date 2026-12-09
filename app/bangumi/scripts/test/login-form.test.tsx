// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { LoginError } from '../../src/renderer/src/lib/utils/error'
import { LoginForm } from '../../src/renderer/src/modules/common/user/login/form'

const mocks = vi.hoisted(() => ({
  webLogin: vi.fn(),
  getOAuthCode: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock('@renderer/data/fetch/web/login', () => ({
  prepareWebLoginChallenge: async () => 'blob:captcha',
  webLogin: mocks.webLogin,
  getOAuthCode: mocks.getOAuthCode,
  getOAuthAccessToken: vi.fn(),
  save: vi.fn(),
}))
vi.mock('@renderer/data/fetch/db/user', () => ({
  readLoginInfo: async () => [],
  deleteLoginInfo: vi.fn(),
}))
vi.mock('@renderer/lib/client', () => ({ client: {} }))
vi.mock('sonner', () => ({ toast: { error: mocks.toastError } }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('replaces the form with login progress and restores the form after authorization is cancelled', async () => {
  vi.stubGlobal(
    'URL',
    class extends URL {
      static revokeObjectURL = vi.fn()
    },
  )
  const website = Promise.withResolvers<void>()
  const authorization = Promise.withResolvers<string>()
  mocks.webLogin.mockReturnValue(website.promise)
  mocks.getOAuthCode.mockReturnValue(authorization.promise)
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <LoginForm sessionExpired />
    </QueryClientProvider>,
  )

  const submit = screen.getByRole<HTMLButtonElement>('button', { name: '登录' })
  await waitFor(() => expect(submit.disabled).toBe(false))
  fireEvent.change(screen.getByLabelText('邮箱'), { target: { value: 'user@example.com' } })
  fireEvent.change(screen.getByLabelText('密码'), { target: { value: 'password' } })
  fireEvent.change(screen.getByLabelText('验证码', { selector: 'input' }), {
    target: { value: '12345' },
  })
  fireEvent.click(submit)

  expect((await screen.findByRole('status')).textContent).toBe('正在登录 Bangumi')
  expect(screen.queryByLabelText('邮箱')).toBeNull()
  expect(screen.queryByText('登录状态已过期')).toBeNull()

  await act(async () => website.resolve())
  expect(screen.getByRole('status').textContent).toBe('请在 Bangumi 弹窗中确认授权')

  await act(async () => authorization.reject(new LoginError('Bangumi 授权已取消。')))
  expect((await screen.findByLabelText<HTMLInputElement>('邮箱')).value).toBe('user@example.com')
  expect(screen.getByLabelText<HTMLInputElement>('密码').value).toBe('password')
  expect(screen.getByLabelText<HTMLInputElement>('验证码', { selector: 'input' }).value).toBe('')
  expect(mocks.toastError).toHaveBeenCalledWith('Bangumi 授权已取消。', { duration: 3000 })
})
