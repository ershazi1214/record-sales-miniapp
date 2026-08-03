import {
  clearSession,
  getCurrentUser,
  loginForDevelopment,
  type CurrentUser,
  type Partnership,
} from '../../services/auth'

interface PartnershipCard extends Partnership {
  role_label: string
  relation_status_label: string
  stall_status_label: string
  ownership_label: string
  access_label: string
  access_state: 'active' | 'frozen' | 'historical' | 'expired'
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
        partnerships: [],
        errorMessage: error instanceof Error ? error.message : '账号信息加载失败',
      })
    } finally {
      if (showLoading) this.setData({ loading: false })
    }
  },

  applyUser(user: CurrentUser) {
    this.setData({
      loggedIn: true,
      userName: user.name,
      userInitial: user.name.slice(0, 1),
      roleLabels: user.roles.map(roleLabel),
      authMode: user.auth_mode,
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
    void this.loadProfile()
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

function stallStatusLabel(status: Partnership['stall_status']) {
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
