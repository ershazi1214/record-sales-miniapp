import { request } from '../../services/request'
import { clearSession, getCurrentUser } from '../../services/auth'

interface SystemInfo {
  name: string
  environment: string
  payment_provider: string
  auth_mode: string
}

Page({
  data: {
    loading: false,
    serviceStatus: '未连接',
    paymentStatus: '支付渠道暂未接入',
    identityStatus: '尚未登录',
    linkedStallCount: 0,
    modules: [
      { title: '经营看板', description: '营业额、目标、趋势与排行', url: '/subpackages/reporting/dashboard/index' },
      { title: '今日经营', description: '营业状态、进货量和卖货量', url: '/subpackages/operator/operations/index' },
      { title: '现金流水', description: '现金收款与退款回冲', url: '/subpackages/operator/cash-ledger/index' },
      { title: '月度结算', description: '月营业额、有效月与收益确认', url: '/subpackages/settlement/list/index' },
      { title: '我的', description: '身份、关联摊位和账号', url: '/pages/mine/index' },
    ],
  },

  onLoad() {
    void this.loadSystemInfo()
  },

  onShow() {
    void this.loadIdentity()
  },

  onPullDownRefresh() {
    void Promise.all([this.loadSystemInfo(), this.loadIdentity()]).finally(() => wx.stopPullDownRefresh())
  },

  async loadSystemInfo() {
    this.setData({ loading: true })
    try {
      const info = await request<SystemInfo>({ url: '/system/info' })
      this.setData({
        serviceStatus: `${info.name} · ${info.environment}`,
        paymentStatus: info.payment_provider === 'disabled' ? '支付渠道暂未接入' : '支付服务可用',
      })
    } catch {
      this.setData({ serviceStatus: '后端服务未启动' })
    } finally {
      this.setData({ loading: false })
    }
  },

  async loadIdentity() {
    const app = getApp<IAppOption>()
    if (!app.globalData.accessToken) {
      this.setData({ identityStatus: '尚未登录', linkedStallCount: 0 })
      return
    }
    try {
      const user = await getCurrentUser()
      this.setData({
        identityStatus: `${user.name} · ${user.roles.length} 个身份`,
        linkedStallCount: user.stalls.length,
      })
    } catch {
      clearSession()
      this.setData({ identityStatus: '登录状态已失效', linkedStallCount: 0 })
    }
  },

  openModule(event: WechatMiniprogram.BaseEvent) {
    const { url } = event.currentTarget.dataset as { url?: string }
    if (url) {
      void wx.navigateTo({ url })
    }
  },
})
