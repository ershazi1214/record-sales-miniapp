import { clearSession, getCurrentUser } from '../../services/auth'

Page({
  data: {
    identityStatus: '尚未登录',
    linkedStallCount: 0,
    modules: [
      { key: 'dashboard', title: '经营看板', description: '营业额、趋势与排行', url: '/subpackages/reporting/dashboard/index' },
      { key: 'operations', title: '今日经营', description: '营业状态与进销填报', url: '/subpackages/operator/operations/index' },
      { key: 'cash', title: '现金流水', description: '现金收款与退款回冲', url: '/subpackages/operator/cash-ledger/index' },
      { key: 'settlement', title: '月度结算', description: '查看收益并确认结算', url: '/subpackages/settlement/list/index' },
    ],
  },

  onShow() {
    void this.loadIdentity()
  },

  onPullDownRefresh() {
    void this.loadIdentity().finally(() => wx.stopPullDownRefresh())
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
