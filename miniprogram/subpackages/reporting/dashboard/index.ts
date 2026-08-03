import { clearSession, getCurrentUser, type LinkedStall } from '../../../services/auth'
import {
  getReportOverview,
  getStallRankings,
  getTurnoverTrend,
  type Comparison,
  type RankingItem,
  type ReportOverview,
  type ReportPeriod,
  type TrendPoint,
} from '../../../services/reporting'

interface StallOption extends LinkedStall {
  label: string
  target_label: string
}

interface OverviewCard {
  period_label: string
  scope_label: string
  turnover_label: string
  target_label: string
  completion_label: string
  receipt_label: string
  refund_label: string
  previous_label: string
  previous_value: string
  previous_tone: 'up' | 'down' | 'neutral'
  year_label: string
  year_value: string
  year_tone: 'up' | 'down' | 'neutral'
  pending_count: number
  target_unconfigured: boolean
  partial_note: string
}

interface TrendBar extends TrendPoint {
  turnover_label: string
  target_label: string
  turnover_width: number
  target_width: number
}

interface RankingCard extends RankingItem {
  turnover_label: string
  target_label: string
  completion_label: string
  is_selected: boolean
}

Page({
  data: {
    loading: true,
    loggedIn: false,
    canRead: false,
    errorMessage: '',
    period: 'day' as ReportPeriod,
    selectedDate: formatDate(new Date()),
    selectedMonth: formatMonth(new Date()),
    todayDate: formatDate(new Date()),
    currentMonth: formatMonth(new Date()),
    stalls: [] as StallOption[],
    selectedStallIndex: 0,
    overview: null as OverviewCard | null,
    trend: [] as TrendBar[],
    rankings: [] as RankingCard[],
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
      this.setData({ loading: false, loggedIn: false, canRead: false })
      return
    }
    this.setData({ loading: true, errorMessage: '' })
    try {
      const user = await getCurrentUser()
      const canRead = hasPermission(user.permissions, 'dashboard.stall.read')
      const stalls = user.stalls.map<StallOption>((stall) => ({
        ...stall,
        label: `${stall.stall_code} · ${stall.name}`,
        target_label: stall.business_target_cents
          ? `日目标 ¥${formatCents(stall.business_target_cents)}`
          : '日目标未配置',
      }))
      const selectedStallIndex = Math.min(this.data.selectedStallIndex, Math.max(stalls.length - 1, 0))
      this.setData({ loggedIn: true, canRead, stalls, selectedStallIndex })
      if (canRead && stalls.length) await this.loadReports()
    } catch (error) {
      clearSession()
      this.setData({
        loggedIn: false,
        canRead: false,
        overview: null,
        trend: [],
        rankings: [],
        errorMessage: errorMessage(error, '账号与经营数据加载失败'),
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  async loadReports() {
    const stall = this.data.stalls[this.data.selectedStallIndex]
    if (!stall) return
    this.setData({ loading: true, errorMessage: '' })
    try {
      const query = {
        period: this.data.period,
        date: this.data.period === 'day' ? this.data.selectedDate : undefined,
        month: this.data.period === 'month' ? this.data.selectedMonth : undefined,
        stall_id: stall.id,
      }
      const [overview, trend, rankings] = await Promise.all([
        getReportOverview(query),
        getTurnoverTrend(query),
        getStallRankings({ ...query, stall_id: undefined }),
      ])
      this.setData({
        overview: toOverviewCard(overview),
        trend: toTrendBars(trend.items),
        rankings: rankings.items.map<RankingCard>((item) => ({
          ...item,
          turnover_label: formatCents(item.turnover_cents),
          target_label: item.target_cents ? formatCents(item.target_cents) : '未配置',
          completion_label: formatRate(item.completion_rate_ppm),
          is_selected: item.dimension_id === stall.id,
        })),
      })
    } catch (error) {
      this.setData({ errorMessage: errorMessage(error, '经营看板加载失败') })
    } finally {
      this.setData({ loading: false })
    }
  },

  changePeriod(event: WechatMiniprogram.BaseEvent) {
    const { period } = event.currentTarget.dataset as { period?: ReportPeriod }
    if (!period || period === this.data.period) return
    this.setData({ period })
    void this.loadReports()
  },

  onDateChange(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ selectedDate: event.detail.value })
    void this.loadReports()
  },

  onMonthChange(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ selectedMonth: event.detail.value })
    void this.loadReports()
  },

  onStallChange(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ selectedStallIndex: Number(event.detail.value) })
    void this.loadReports()
  },

  retry() {
    void this.initialize()
  },

  openMine() {
    void wx.navigateTo({ url: '/pages/mine/index' })
  },
})

function toOverviewCard(item: ReportOverview): OverviewCard {
  const previous = comparisonCard(item.previous_period)
  const year = comparisonCard(item.year_over_year)
  return {
    period_label: item.period.label,
    scope_label: item.scope.label,
    turnover_label: formatCents(item.turnover_cents),
    target_label: item.target_cents ? formatCents(item.target_cents) : '未配置',
    completion_label: formatRate(item.completion_rate_ppm),
    receipt_label: formatCents(item.approved_cash_receipt_cents),
    refund_label: formatCents(item.approved_cash_refund_cents),
    previous_label: `环比 · ${item.previous_period.baseline_label}`,
    previous_value: previous.value,
    previous_tone: previous.tone,
    year_label: `同比 · ${item.year_over_year.baseline_label}`,
    year_value: year.value,
    year_tone: year.tone,
    pending_count: item.pending_cash_count,
    target_unconfigured: item.target_cents === 0,
    partial_note: item.period.is_partial ? '当前月按截至今日的自然日累计' : '',
  }
}

function comparisonCard(item: Comparison): { value: string; tone: 'up' | 'down' | 'neutral' } {
  if (!item.available || item.change_rate_ppm === null) {
    return { value: '暂无可比数据', tone: 'neutral' }
  }
  const value = item.change_rate_ppm / 10_000
  return {
    value: `${value > 0 ? '+' : ''}${trimZeros(value.toFixed(1))}%`,
    tone: value > 0 ? 'up' : value < 0 ? 'down' : 'neutral',
  }
}

function toTrendBars(items: TrendPoint[]): TrendBar[] {
  const maximum = Math.max(1, ...items.flatMap((item) => [item.turnover_cents, item.target_cents]))
  return items.map((item) => ({
    ...item,
    turnover_label: formatCents(item.turnover_cents),
    target_label: formatCents(item.target_cents),
    turnover_width: Math.max(item.turnover_cents ? 3 : 0, Math.round((item.turnover_cents / maximum) * 100)),
    target_width: Math.max(item.target_cents ? 3 : 0, Math.round((item.target_cents / maximum) * 100)),
  }))
}

function hasPermission(permissions: string[], expected: string) {
  return permissions.includes('*') || permissions.includes(expected)
}

function formatRate(value: number | null) {
  if (value === null) return '未配置'
  return `${trimZeros((value / 10_000).toFixed(1))}%`
}

function formatCents(value: number) {
  return (value / 100).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatDate(value: Date) {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatMonth(value: Date) {
  return formatDate(value).slice(0, 7)
}

function trimZeros(value: string) {
  return value.replace(/\.0$/, '')
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}
