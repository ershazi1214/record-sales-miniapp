import { clearSession, getCurrentUser } from '../../../services/auth'
import {
  confirmSettlement,
  disputeSettlement,
  listSettlements,
  type Settlement,
  type SettlementLine,
  type SettlementStatus,
} from '../../../services/settlement'

interface SettlementLineCard extends SettlementLine {
  role_label: string
  turnover_label: string
  rate_label: string
  share_label: string
  eligibility_label: string
  eligibility_state: 'eligible' | 'threshold' | 'exhausted'
}

interface SettlementCard extends Settlement {
  status_label: string
  turnover_label: string
  share_label: string
  deadline_label: string
  confirmed_label: string
  expanded: boolean
  can_act: boolean
  line_cards: SettlementLineCard[]
}

Page({
  data: {
    loading: true,
    loggedIn: false,
    canRead: false,
    canConfirm: false,
    errorMessage: '',
    successMessage: '',
    settlements: [] as SettlementCard[],
    total: 0,
    pendingCount: 0,
    totalShareLabel: '0.00',
    monthOptions: monthOptions(),
    selectedMonthIndex: 0,
    disputeReason: '',
    processingId: '',
  },

  onLoad() {
    void this.initialize()
  },

  onShow() {
    const app = getApp<IAppOption>()
    if (!this.data.loggedIn && app.globalData.accessToken) void this.initialize()
  },

  onPullDownRefresh() {
    void this.initialize().finally(() => wx.stopPullDownRefresh())
  },

  async initialize() {
    const app = getApp<IAppOption>()
    if (!app.globalData.accessToken) {
      this.setData({ loading: false, loggedIn: false, canRead: false, canConfirm: false })
      return
    }
    this.setData({ loading: true, errorMessage: '', successMessage: '' })
    try {
      const user = await getCurrentUser()
      const canRead = hasPermission(user.permissions, 'settlement.statement.read')
      const canConfirm = hasPermission(user.permissions, 'settlement.statement.confirm')
      this.setData({ loggedIn: true, canRead, canConfirm })
      if (canRead) await this.loadSettlements()
    } catch (error) {
      clearSession()
      this.setData({
        loggedIn: false,
        canRead: false,
        canConfirm: false,
        settlements: [],
        errorMessage: errorMessage(error, '账号与结算数据加载失败'),
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  async loadSettlements() {
    this.setData({ loading: true, errorMessage: '' })
    try {
      const option = this.data.monthOptions[this.data.selectedMonthIndex]
      const result = await listSettlements({
        month: option?.value || undefined,
        page: 1,
        page_size: 50,
      })
      const settlements = result.items.map<SettlementCard>((item) =>
        toSettlementCard(item, this.data.canConfirm),
      )
      this.setData({
        settlements,
        total: result.total,
        pendingCount: settlements.filter((item) => item.status === 'pending_confirmation').length,
        totalShareLabel: formatCents(
          settlements.reduce((sum, item) => sum + item.total_share_cents, 0),
        ),
        successMessage:
          result.auto_confirmed_count > 0
            ? `系统已自动确认 ${result.auto_confirmed_count} 张到期结算单`
            : '',
      })
    } catch (error) {
      this.setData({ errorMessage: errorMessage(error, '结算单加载失败') })
    } finally {
      this.setData({ loading: false })
    }
  },

  onMonthChange(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ selectedMonthIndex: Number(event.detail.value), disputeReason: '' })
    void this.loadSettlements()
  },

  toggleDetail(event: WechatMiniprogram.BaseEvent) {
    const { id } = event.currentTarget.dataset as { id?: string }
    if (!id) return
    const target = this.data.settlements.find((item) => item.id === id)
    this.setData({
      settlements: this.data.settlements.map((item) =>
        item.id === id ? { ...item, expanded: !target?.expanded } : { ...item, expanded: false },
      ),
      disputeReason: '',
      errorMessage: '',
      successMessage: '',
    })
  },

  onDisputeInput(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ disputeReason: event.detail.value })
  },

  async confirm(event: WechatMiniprogram.BaseEvent) {
    const { id } = event.currentTarget.dataset as { id?: string }
    if (!id || this.data.processingId) return
    const accepted = await showConfirm(
      '确认本月结算单',
      '确认后状态将变为“已确认”。本操作只确认统计结果，不代表公司已经付款。',
      '确认结算',
    )
    if (!accepted) return
    this.setData({ processingId: id, errorMessage: '', successMessage: '' })
    try {
      const updated = await confirmSettlement(id)
      this.replaceSettlement(updated)
      this.setData({ successMessage: '结算单已确认' })
      wx.showToast({ title: '确认成功', icon: 'success' })
    } catch (error) {
      this.setData({ errorMessage: errorMessage(error, '结算单确认失败') })
    } finally {
      this.setData({ processingId: '' })
    }
  },

  async dispute(event: WechatMiniprogram.BaseEvent) {
    const { id } = event.currentTarget.dataset as { id?: string }
    const reason = this.data.disputeReason.trim()
    if (!id || this.data.processingId) return
    if (!reason) {
      this.setData({ errorMessage: '请先填写具体异议说明，方便公司人员核对' })
      return
    }
    const accepted = await showConfirm(
      '提交结算异议',
      '提交后该结算单不会自动确认，公司人员需要线下核对后继续处理。',
      '提交异议',
    )
    if (!accepted) return
    this.setData({ processingId: id, errorMessage: '', successMessage: '' })
    try {
      const updated = await disputeSettlement(id, reason)
      this.replaceSettlement(updated)
      this.setData({ disputeReason: '', successMessage: '结算异议已提交' })
      wx.showToast({ title: '异议已提交', icon: 'success' })
    } catch (error) {
      this.setData({ errorMessage: errorMessage(error, '结算异议提交失败') })
    } finally {
      this.setData({ processingId: '' })
    }
  },

  replaceSettlement(updated: Settlement) {
    const replacement = toSettlementCard(updated, this.data.canConfirm)
    replacement.expanded = true
    const settlements = this.data.settlements.map((item) =>
      item.id === updated.id ? replacement : item,
    )
    this.setData({
      settlements,
      pendingCount: settlements.filter((item) => item.status === 'pending_confirmation').length,
    })
  },

  retry() {
    void this.initialize()
  },

  openMine() {
    void wx.navigateTo({ url: '/pages/mine/index' })
  },
})

function toSettlementCard(item: Settlement, canConfirm: boolean): SettlementCard {
  return {
    ...item,
    status_label: statusLabel(item.status),
    turnover_label: formatCents(item.total_turnover_cents),
    share_label: formatCents(item.total_share_cents),
    deadline_label: formatDateTime(item.confirmation_deadline),
    confirmed_label: item.auto_confirmed
      ? '到期后由系统自动确认'
      : item.confirmed_at
        ? `确认于 ${formatDateTime(item.confirmed_at)}`
        : `请在 ${formatDateTime(item.confirmation_deadline)} 前处理`,
    expanded: false,
    can_act: canConfirm && item.status === 'pending_confirmation',
    line_cards: item.lines.map(toLineCard),
  }
}

function toLineCard(item: SettlementLine): SettlementLineCard {
  return {
    ...item,
    role_label: roleLabel(item.role_code),
    turnover_label: formatCents(item.turnover_cents),
    rate_label: `${trimZeros((item.share_rate_ppm / 10_000).toFixed(2))}%`,
    share_label: formatCents(item.share_cents),
    ...eligibilityLabel(item),
  }
}

function eligibilityLabel(
  item: SettlementLine,
): Pick<SettlementLineCard, 'eligibility_label' | 'eligibility_state'> {
  if (item.share_eligible) {
    return {
      eligibility_state: 'eligible',
      eligibility_label: `第 ${item.valid_month_no}/${item.maximum_valid_months} 个有效月`,
    }
  }
  if (!item.threshold_met) {
    return { eligibility_state: 'threshold', eligibility_label: '营业额未超过 10000 元' }
  }
  return { eligibility_state: 'exhausted', eligibility_label: '36 个有效月已用完' }
}

function monthOptions() {
  const result = [{ label: '全部月份', value: '' }]
  const now = new Date()
  now.setDate(1)
  for (let index = 1; index <= 12; index += 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - index, 1)
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    result.push({ label: `${date.getFullYear()} 年 ${date.getMonth() + 1} 月`, value })
  }
  return result
}

function hasPermission(permissions: string[], permission: string) {
  return permissions.includes('*') || permissions.includes(permission)
}

function statusLabel(status: SettlementStatus) {
  return {
    pending_confirmation: '待确认',
    confirmed: '已确认',
    disputed: '有异议',
    paid: '已付款',
  }[status]
}

function roleLabel(role: string) {
  return {
    investor_partner: '投资合伙人',
    channel_partner: '渠道合伙人',
    stall_manager: '摊位合伙人',
  }[role] ?? role
}

function formatCents(value: number) {
  return (value / 100).toFixed(2)
}

function trimZeros(value: string) {
  return value.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
}

function formatDateTime(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${month}-${day} ${hour}:${minute}`
}

function showConfirm(title: string, content: string, confirmText: string) {
  return new Promise<boolean>((resolve, reject) => {
    wx.showModal({
      title,
      content,
      confirmText,
      confirmColor: '#b42318',
      success: (result) => resolve(result.confirm),
      fail: (error) => reject(new Error(error.errMsg)),
    })
  })
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}
