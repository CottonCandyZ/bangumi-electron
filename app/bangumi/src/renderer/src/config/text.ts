export const TEXT_CONFIG = {
  LOGIN_STEP: {
    START_LOGIN: '正在登录 Bangumi',
    WAIT_FOR_AUTHORIZATION: '请在 Bangumi 弹窗中确认授权',
    EXCHANGING_CODE: '正在获取访问令牌',
    SAVING_SESSION: '正在保存登录信息',
    LOGIN_SUCCESS: '登录成功',
  },
  LOGIN_DIALOG: {
    TITLE: '登录',
    SESSION_EXPIRED: {
      TITLE: '登录状态已过期',
      DESCRIPTION: '请确认账号密码并填写验证码，重新登录后会自动恢复会话。',
    },
    STEP_EXPLAIN: {
      TITLE: '登录和授权流程',
      STEP: ['登录 Bangumi', '在网页窗口确认授权', '获取访问令牌', '保存登录信息'],
    },
  },
  LOGIN_FORM_TITLE: {
    EMAIL: '邮箱',
    PASSWORD: '密码',
    CAPTCHA: '验证码',
    REMEMBER_PASSWORD: '记住密码',
  },
  REMEMBER_PASSWORD_HINT: '会使用 electron safeStore 来保存，除了你，没有人可以得到它！',
  FORM_ERROR: {
    COMMON_TITLE: 'Ooops 出错啦',
    CAPTCHA_LOAD_RETRY_ERROR: '验证码获取失败，点击重试',
  },
  LOGIN_ERROR: {
    NETWORK_ERROR: '网络错误',
    UNKNOWN_ERROR: '未知错误（可检查控制台）',
  },
  FORM: {
    REQUIRED: '不能为空噢',
    MAIL_FORMAT_ERROR: '邮箱格式不对的说',
    CAPTCHA_LENGTH_ERROR: '验证码需要五位',
  },
  BUTTON_LOGIN: '登录',
  ADD_SUBJECT_COLLECTION: {
    COMMENT_EXCEED_MAX_LENGTH: '不可以超过 380 个字哦',
    TAGS_EXCEED_MAX_LENGTH: '标签不可以超过 10 个',
  },
} as const
