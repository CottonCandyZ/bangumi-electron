import {
  FormField,
  Form,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from '@renderer/components/ui/form'
import { Input } from '@renderer/components/ui/input'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@renderer/components/ui/button'
import { TEXT_CONFIG } from '@renderer/config/text'
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import {
  getOAuthAccessToken,
  getOAuthCode,
  save,
  prepareWebLoginChallenge,
  webLogin,
  webLoginProps,
} from '@renderer/data/fetch/web/login'
import { Skeleton } from '@renderer/components/ui/skeleton'
import { Checkbox } from '@renderer/components/ui/checkbox'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@renderer/components/ui/hover-card'
import { toast } from 'sonner'
import { AlertCircle, CircleHelp, ExternalLink, LoaderCircle } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@renderer/components/ui/alert'
import { LoginError } from '@renderer/lib/utils/error'
import { FetchError } from 'ofetch'
import { useEffect, useRef, useState } from 'react'
import { InputSelector } from '@renderer/components/input-selector'
import { useLocalLoginInfoQuery } from '@renderer/data/hooks/db/user'
import { useSetAtom } from 'jotai'
import { deleteLoginAccountDialogAtom } from '@renderer/state/dialog/alert'
import { client } from '@renderer/lib/client'
import { deleteLoginInfo } from '@renderer/data/fetch/db/user'
import { store } from '@renderer/state/utils'
import { authRequiredUserIdAtom, userIdAtom } from '@renderer/state/session'
import { useBangumiWebVerification } from '@renderer/data/hooks/web-verification'
import { isWebVerificationRequiredError } from '@renderer/data/fetch/config/web-access'
import { useOnline } from '@renderer/hooks/use-online'
import { QueryFallback } from '@renderer/components/query-fallback'

const {
  FORM: LOGIN_FORM_MESSAGE,
  LOGIN_STEP: STEP_MESSAGE,
  LOGIN_DIALOG,
  LOGIN_ERROR,
  LOGIN_FORM_TITLE,
  FORM_ERROR,
  REMEMBER_PASSWORD_HINT,
  BUTTON_LOGIN,
} = TEXT_CONFIG

const formSchema = z.object({
  email: z
    .string()
    .min(1, { message: LOGIN_FORM_MESSAGE.REQUIRED })
    .email(LOGIN_FORM_MESSAGE.MAIL_FORMAT_ERROR),
  password: z.string().min(1, { message: LOGIN_FORM_MESSAGE.REQUIRED }),
  captcha: z.string().length(5, { message: LOGIN_FORM_MESSAGE.CAPTCHA_LENGTH_ERROR }),
  savePassword: z.boolean(),
})

type LoginStep = Exclude<keyof typeof STEP_MESSAGE, 'LOGIN_SUCCESS'>

export function LoginForm({
  success = () => {},
  sessionExpired = false,
}: {
  success?: () => void
  sessionExpired?: boolean
}) {
  const online = useOnline()
  const queryClient = useQueryClient()
  // init data
  const loginInfo = useLocalLoginInfoQuery().data
  const deleteAlertDialog = useSetAtom(deleteLoginAccountDialogAtom)
  const firstTime = useRef(true)
  const [step, setStep] = useState<LoginStep>('START_LOGIN')

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
      captcha: '',
      savePassword: true,
    },
  })
  useEffect(() => {
    if (!firstTime.current || !loginInfo) return
    firstTime.current = false
    if (loginInfo.length === 0) return
    const { email, password: enPassword } = loginInfo[0]
    form.setValue('email', email)
    if (enPassword) {
      client.getSafeStorageDecrypted({ encrypted: [enPassword] }).then(([password]) => {
        form.setValue('password', password)
        form.setValue('savePassword', true)
      })
    }
  }, [loginInfo, form])
  const login = async (props: webLoginProps) => {
    await webLogin(props)
    setStep('WAIT_FOR_AUTHORIZATION')
    const code = await getOAuthCode()
    setStep('EXCHANGING_CODE')
    await getOAuthAccessToken(code)
    setStep('SAVING_SESSION')
    const user_id = await save()
    store.set(authRequiredUserIdAtom, null)
    store.set(userIdAtom, user_id.toString())
    await queryClient.invalidateQueries({ queryKey: ['userSession'] })
    await queryClient.invalidateQueries({ queryKey: ['login-info-list'] })
  }

  const captcha = useQuery({
    queryKey: ['captcha'],
    persister: undefined,
    networkMode: 'online',
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: prepareWebLoginChallenge,
  })
  useEffect(
    () => () => {
      if (captcha.data) URL.revokeObjectURL(captcha.data)
    },
    [captcha.data],
  )

  const mutation = useMutation({
    mutationKey: ['session'],
    mutationFn: login,
    onSuccess() {
      toast.success(STEP_MESSAGE.LOGIN_SUCCESS, { duration: 3000 })
      success()
    },
    onError(error) {
      if (isWebVerificationRequiredError(error)) return
      if (error instanceof LoginError) {
        toast.error(error.message, { duration: 3000 })
      } else if (error instanceof FetchError) {
        console.error(error.message)
        toast.error(LOGIN_ERROR.NETWORK_ERROR, {
          duration: 3000,
        })
      } else {
        toast.error(LOGIN_ERROR.UNKNOWN_ERROR, {
          duration: 3000,
        })
      }
      form.reset({
        email: form.getValues('email'),
        password: form.getValues('password'),
        savePassword: form.getValues('savePassword'),
        captcha: '',
      })
      captcha.refetch()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: deleteLoginInfo,
    onSuccess: (_, { email }) => {
      queryClient.invalidateQueries({ queryKey: ['login-info-list'] })
      if (form.getValues('email') === email) {
        form.setValue('email', '')
        form.setValue('password', '')
        form.setValue('savePassword', true)
      }
    },
  })

  function onSubmit(values: z.infer<typeof formSchema>) {
    setStep('START_LOGIN')
    mutation.mutate(values)
  }

  const deleteSaveAccount = (email: string) => {
    deleteAlertDialog({
      open: true,
      content: {
        email,
        onDeleted: () => {
          deleteMutation.mutate({ email })
        },
      },
    })
  }

  const onSelectAccount = (email: string) => {
    const res = loginInfo?.find((item) => item.email === email)
    if (!res?.password) return
    client.getSafeStorageDecrypted({ encrypted: [res.password] }).then(([password]) => {
      form.setValue('password', password)
      form.setValue('savePassword', true)
    })
  }

  if (mutation.isPending) return <LoginProgress step={step} />

  const requiresVerification =
    isWebVerificationRequiredError(captcha.error) || isWebVerificationRequiredError(mutation.error)

  return (
    <Form {...form}>
      {sessionExpired ? (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{LOGIN_DIALOG.SESSION_EXPIRED.TITLE}</AlertTitle>
          <AlertDescription>{LOGIN_DIALOG.SESSION_EXPIRED.DESCRIPTION}</AlertDescription>
        </Alert>
      ) : null}
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{LOGIN_FORM_TITLE.EMAIL}</FormLabel>
              <FormControl>
                <InputSelector
                  placeholder="xxx@gmail.com"
                  selectList={loginInfo ? loginInfo?.map((item) => item.email) : []}
                  inputValue={field.value}
                  setValue={field.onChange}
                  onDelete={deleteSaveAccount}
                  onSelectAction={onSelectAccount}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{LOGIN_FORM_TITLE.PASSWORD}</FormLabel>
              <FormControl>
                <Input type="password" {...field} className="font-mono" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex flex-row items-end gap-2">
          <FormField
            control={form.control}
            name="captcha"
            render={({ field }) => (
              <FormItem className="shrink-0 grow basis-48">
                <FormLabel>{LOGIN_FORM_TITLE.CAPTCHA}</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <CaptchaPreview
            captcha={captcha}
            online={online}
            requiresVerification={requiresVerification}
            onVerified={() => {
              mutation.reset()
              form.setValue('captcha', '')
              return captcha.refetch()
            }}
          />
        </div>
        <FormField
          control={form.control}
          name="savePassword"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center gap-2 space-y-0 rounded-md">
              <FormControl>
                <Checkbox checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
              <FormLabel className="flex items-center gap-1.5 leading-none">
                {LOGIN_FORM_TITLE.REMEMBER_PASSWORD}
                <HoverCard>
                  <HoverCardTrigger asChild>
                    <CircleHelp className="size-3" />
                  </HoverCardTrigger>
                  <HoverCardContent className="text-sm font-normal">
                    <p>{REMEMBER_PASSWORD_HINT}</p>
                  </HoverCardContent>
                </HoverCard>
              </FormLabel>
            </FormItem>
          )}
        />
        <Button
          type="submit"
          className="w-full"
          disabled={
            requiresVerification ||
            !online ||
            !captcha.data ||
            captcha.isError ||
            captcha.isFetching
          }
        >
          {BUTTON_LOGIN}
        </Button>
      </form>
    </Form>
  )
}

function LoginProgress({ step }: { step: LoginStep }) {
  return (
    <div
      role="status"
      className="flex min-h-64 flex-col items-center justify-center gap-3 px-4 py-8 text-center"
    >
      <span
        aria-hidden
        className="bg-muted text-muted-foreground grid size-12 place-items-center rounded-2xl"
      >
        {step === 'WAIT_FOR_AUTHORIZATION' ? (
          <ExternalLink className="size-5" />
        ) : (
          <LoaderCircle className="size-5 motion-safe:animate-spin" />
        )}
      </span>
      <p className="text-foreground text-base font-medium">{STEP_MESSAGE[step]}</p>
    </div>
  )
}

function CaptchaPreview({
  captcha,
  online,
  requiresVerification,
  onVerified,
}: {
  captcha: UseQueryResult<string>
  online: boolean
  requiresVerification: boolean
  onVerified: () => Promise<unknown>
}) {
  const verification = useBangumiWebVerification('anime', undefined, '/login')

  if (!online) return <QueryFallback label="登录验证码" />
  if (requiresVerification) {
    return (
      <div role="status" className="text-muted-foreground space-y-2 rounded-md border p-3 text-sm">
        <p>登录需要完成网页验证。</p>
        <Button
          type="button"
          variant="outline"
          disabled={verification.isPending}
          onClick={() => {
            void verification
              .mutateAsync()
              .then(onVerified)
              .catch(() => {})
          }}
        >
          {verification.isPending ? '等待验证' : '验证并重新获取验证码'}
        </Button>
      </div>
    )
  }
  if (captcha.isFetching) return <Skeleton className="h-[60px] w-[160px]" />
  if (captcha.isError) {
    return (
      <Alert variant="destructive" className="cursor-pointer" onClick={() => captcha.refetch()}>
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>{FORM_ERROR.COMMON_TITLE}</AlertTitle>
        <AlertDescription>{FORM_ERROR.CAPTCHA_LOAD_RETRY_ERROR}</AlertDescription>
      </Alert>
    )
  }
  return (
    <button
      aria-label="刷新验证码"
      className="cursor-pointer overflow-hidden rounded-md"
      type="button"
      onClick={() => captcha.refetch()}
    >
      <img alt="验证码" src={captcha.data} />
    </button>
  )
}
