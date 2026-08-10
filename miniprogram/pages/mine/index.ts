import {
  bindWechatPhone,
  clearSession,
  getCurrentUser,
  loginForDevelopment,
  loginWithWechat,
  type CurrentUser,
  type LinkedStall,
  type Partnership,
} from '../../services/auth'
import { env } from '../../config/env'
import { ApiRequestError } from '../../services/request'

interface PartnershipCard extends Partnership {
  role_label: string
  relation_status_label: string
  stall_status_label: string
  ownership_label: string
  access_label: string
  access_state: 'active' | 'frozen' | 'historical' | 'expired'
}

interface StallCard extends LinkedStall {
  status_label: string
  ownership_label: string
  role_labels: string[]
}

Page({
  data: {
    loading: false,
    loggedIn: false,
    errorMessage: '',
    userName: '尚未登录',
    userInitial: '未',
    roleLabels: [] as string[],
    authMode: '',
    bindingRequired: false,
    bindingToken: '',
    loginMessage: '',
    developmentLoginEnabled: env.enableDevelopmentLogin,
    stalls: [] as StallCard[],
    partnerships: [] as PartnershipCard[],
  },

  onShow() {
    const app = getApp<IAppOption>()
    if (app.globalData.accessToken) {
      void this.loadProfile()
    }
  },

  async loginForDevelopment() {
    this.setData({ loading: true, errorMessage: '' })
    try {
      await loginForDevelopment()
      await this.loadProfile(false)
    } catch (error) {
      this.setData({ errorMessage: error instanceof Error ? error.message : '开发登录失败' })
    } finally {
      this.setData({ loading: false })
    }
  },

  async loginWithWechat() {
    this.setData({ loading: true, errorMessage: '', loginMessage: '' })
    try {
      const result = await loginWithWechat()
      if (result.binding_required) {
        this.setData({
          bindingRequired: true,
          bindingToken: result.binding_token ?? '',
          userName: '待认领账号',
          userInitial: '微',
          authMode: 'wechat',
          loginMessage: '请授权手机号完成账号认领。',
        })
        return
      }
      await this.loadProfile(false)
    } catch (error) {
      this.setData({ errorMessage: errorMessage(error, '微信登录失败，请重试') })
    } finally {
      this.setData({ loading: false })
    }
  },

  async authorizePhone(event: WechatMiniprogram.CustomEvent<GetPhoneNumberDetail>) {
    const phoneCode = event.detail.code
    if (!phoneCode) {
      this.setData({
        errorMessage: '你已取消手机号授权，无法完成账号认领。',
      })
      return
    }
    if (!this.data.bindingToken) {
      this.setData({
        bindingRequired: false,
        errorMessage: '登录凭证已失效，请重新点击微信登录。',
      })
      return
    }
    this.setData({ loading: true, errorMessage: '' })
    try {
      await bindWechatPhone(this.data.bindingToken, phoneCode)
      await this.loadProfile(false)
    } catch (error) {
      const bindingExpired =
        error instanceof ApiRequestError && error.code === 'WECHAT_BINDING_EXPIRED'
      this.setData({
        bindingRequired: bindingExpired ? false : true,
        bindingToken: bindingExpired ? '' : this.data.bindingToken,
        errorMessage: errorMessage(error, '手机号认领失败，请重试或联系公司管理员'),
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  async loadProfile(showLoading = true) {
    if (showLoading) this.setData({ loading: true })
    this.setData({ errorMessage: '' })
    try {
      const user = await getCurrentUser()
      this.applyUser(user)
    } catch (error) {
      clearSession()
      this.setData({
        loggedIn: false,
        userName: '登录状态已失效',
        userInitial: '未',
        roleLabels: [],
        stalls: [],
        partnerships: [],
        errorMessage: error instanceof Error ? error.message : '账号信息加载失败',
      })
    } finally {
      if (showLoading) this.setData({ loading: false })
    }
  },

  applyUser(user: CurrentUser) {
    const roleLabels = user.roles.map(roleLabel)
    this.setData({
      loggedIn: true,
      userName: user.name,
      userInitial: user.name.slice(0, 1),
      roleLabels,
      authMode: user.auth_mode,
      bindingRequired: false,
      bindingToken: '',
      loginMessage: '',
      stalls: user.stalls.map((stall) => {
        const partnershipRoleLabels = user.partnerships
          .filter((partnership) => partnership.stall_id === stall.id)
          .map((partnership) => roleLabel(partnership.role_code))
        return {
          ...stall,
          status_label: stallStatusLabel(stall.status),
          ownership_label: stall.ownership_type === 'company_owned' ? '公司自营' : '投资建设',
          role_labels: [...new Set(partnershipRoleLabels.length ? partnershipRoleLabels : roleLabels)],
        }
      }),
      partnerships: user.partnerships.map((partnership) => ({
        ...partnership,
        role_label: roleLabel(partnership.role_code),
        relation_status_label: relationStatusLabel(partnership.status),
        stall_status_label: stallStatusLabel(partnership.stall_status),
        ownership_label:
          partnership.ownership_type === 'company_owned' ? '公司自营' : '投资建设',
        ...accessState(partnership),
      })),
    })
  },

  retry() {
    if (this.data.loggedIn) {
      void this.loadProfile()
      return
    }
    void this.loginWithWechat()
  },

  logout() {
    clearSession()
    this.setData({
      loggedIn: false,
      errorMessage: '',
      userName: '尚未登录',
      userInitial: '未',
      roleLabels: [],
      authMode: '',
      bindingRequired: false,
      bindingToken: '',
      loginMessage: '',
      stalls: [],
      partnerships: [],
    })
  },
})

function roleLabel(role: string) {
  return {
    super_admin: '超级管理员',
    project_operations: '项目运营',
    finance_reconciliation: '财务/对账',
    customer_service: '在线客服',
    audit_readonly: '审计只读',
    investor_partner: '投资合伙人',
    channel_partner: '渠道合伙人',
    stall_manager: '摊位管理者',
    stall_operator: '摊位经营者',
  }[role] ?? role
}

function stallStatusLabel(status: LinkedStall['status']) {
  return {
    preparing: '筹备中',
    operating: '营业中',
    suspended: '暂停营业',
    closed: '已关闭',
  }[status] ?? '状态待补充'
}

function relationStatusLabel(status: Partnership['status']) {
  return { active: '合作中', frozen: '已冻结', ended: '已结束' }[status]
}

function accessState(partnership: Partnership): Pick<PartnershipCard, 'access_label' | 'access_state'> {
  if (partnership.status === 'active') {
    return {
      access_state: 'active',
      access_label: partnership.end_date
        ? `当前数据可见 · 合作有效至 ${partnership.end_date}`
        : '当前合作有效，可查看摊位最新数据',
    }
  }
  if (partnership.status === 'frozen') {
    return { access_state: 'frozen', access_label: '合作关系已冻结，当前数据权限暂停' }
  }
  if (partnership.history_view_until && partnership.history_view_until < todayString()) {
    return { access_state: 'expired', access_label: `历史查看期已于 ${partnership.history_view_until} 结束` }
  }
  return {
    access_state: 'historical',
    access_label: partnership.history_view_until
      ? `仅可查看历史数据 · 查看期至 ${partnership.history_view_until}`
      : '仅可查看合作结束前的历史数据',
  }
}

function todayString() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback
}
