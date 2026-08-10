import { clearSession, getCurrentUser, type LinkedStall } from '../../../services/auth'
import {
  createCashLedger,
  downloadCashEvidence,
  listCashLedger,
  uploadCashEvidence,
  type CashEntryType,
  type CashLedgerEntry,
  type CashStatus,
} from '../../../services/operations'

interface StallOption extends LinkedStall {
  label: string
  meta: string
}

interface CashLedgerCard extends CashLedgerEntry {
  type_label: string
  amount_label: string
  status_label: string
  submitted_label: string
  detail_label: string
}

const entryTypes: Array<{ label: string; value: CashEntryType; description: string }> = [
  { label: '现金收款', value: 'receipt', description: '审核通过后增加营业额' },
  { label: '退款回冲', value: 'refund_reversal', description: '审核通过后减少营业额' },
]

const initialToday = todayString()

Page({
  data: {
    loading: true,
    loadedOnce: false,
    submitting: false,
    previewingId: '',
    loggedIn: false,
    canCreate: false,
    errorMessage: '',
    successMessage: '',
    submitStage: '',
    todayDate: initialToday,
    businessDate: initialToday,
    businessDateLabel: '今日',
    businessDateHint: '记录当天现金',
    stalls: [] as StallOption[],
    selectedIndex: 0,
    selectedStall: null as StallOption | null,
    entryTypes,
    entryTypeIndex: 0,
    entryType: 'receipt' as CashEntryType,
    amountYuan: '',
    evidencePath: '',
    evidenceName: '',
    evidenceSizeLabel: '',
    originalReference: '',
    note: '',
    entries: [] as CashLedgerCard[],
    total: 0,
  },

  onLoad() {
    void this.initialize()
  },

  onShow() {
    const app = getApp<IAppOption>()
    if (this.data.loadedOnce && !this.data.loading && !this.data.loggedIn && app.globalData.accessToken) {
      void this.initialize()
    }
  },

  onPullDownRefresh() {
    void this.initialize().finally(() => wx.stopPullDownRefresh())
  },

  async initialize() {
    const app = getApp<IAppOption>()
    if (!app.globalData.accessToken) {
      this.setData({ loading: false, loadedOnce: true, loggedIn: false, errorMessage: '' })
      return
    }

    this.setData({ loading: true, errorMessage: '', successMessage: '' })
    try {
      const user = await getCurrentUser()
      const canCreate = user.permissions.includes('*') || user.permissions.includes('cash.ledger.create')
      const stalls = user.stalls.map<StallOption>((stall) => ({
        ...stall,
        label: `${stall.stall_code} · ${stall.name}`,
        meta: `${stall.district_name} · ${stall.market_name}`,
      }))
      const currentId = this.data.selectedStall?.id
      const selectedIndex = Math.max(
        0,
        stalls.findIndex((stall) => stall.id === currentId),
      )
      const selectedStall = stalls[selectedIndex] ?? null
      this.setData({ loggedIn: true, canCreate, stalls, selectedIndex, selectedStall })
      if (canCreate && selectedStall) await this.loadEntries(selectedStall)
    } catch (error) {
      clearSession()
      this.setData({
        loggedIn: false,
        stalls: [],
        selectedStall: null,
        errorMessage: errorMessage(error, '账号与现金流水加载失败'),
      })
    } finally {
      this.setData({ loading: false, loadedOnce: true })
    }
  },

  async loadEntries(stall: StallOption, businessDate?: string) {
    const targetDate = businessDate || this.data.businessDate
    this.setData({ loading: true, errorMessage: '' })
    try {
      const result = await listCashLedger({
        stall_id: stall.id,
        business_date: targetDate,
        page: 1,
        page_size: 50,
      })
      const entries = result.items.map<CashLedgerCard>((entry) => ({
        ...entry,
        type_label: entry.entry_type === 'receipt' ? '现金收款' : '退款回冲',
        amount_label: `${entry.entry_type === 'refund_reversal' ? '−' : '+'}${formatCent(entry.amount_cents)}`,
        status_label: statusLabel(entry.status),
        submitted_label: formatDateTime(entry.submitted_at),
        detail_label: entry.original_reference || entry.note || '无补充说明',
      }))
      this.setData({ entries, total: result.total ?? entries.length })
    } catch (error) {
      this.setData({ errorMessage: errorMessage(error, '现金流水加载失败') })
    } finally {
      this.setData({ loading: false })
    }
  },

  onStallChange(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const selectedIndex = Number(event.detail.value)
    const selectedStall = this.data.stalls[selectedIndex] ?? null
    this.setData({ selectedIndex, selectedStall, entries: [], total: 0, errorMessage: '' })
    if (selectedStall) void this.loadEntries(selectedStall)
  },

  onBusinessDateChange(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const businessDate = event.detail.value
    if (!businessDate || businessDate > this.data.todayDate || businessDate === this.data.businessDate) {
      return
    }
    this.setData({
      businessDate,
      businessDateLabel: formatBusinessDateLabel(businessDate, this.data.todayDate),
      businessDateHint:
        businessDate === this.data.todayDate
          ? '记录当天现金'
          : '补录历史现金，实际提交时间会单独保留',
      entries: [],
      total: 0,
      errorMessage: '',
      successMessage: '',
    })
    if (this.data.selectedStall) void this.loadEntries(this.data.selectedStall, businessDate)
  },

  selectEntryType(event: WechatMiniprogram.BaseEvent) {
    const { index } = event.currentTarget.dataset as { index?: number }
    if (index === undefined || !entryTypes[index]) return
    this.setData({
      entryTypeIndex: index,
      entryType: entryTypes[index].value,
      originalReference: index === 0 ? '' : this.data.originalReference,
      errorMessage: '',
      successMessage: '',
    })
  },

  onAmountInput(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ amountYuan: event.detail.value })
  },

  onReferenceInput(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ originalReference: event.detail.value })
  },

  onNoteInput(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ note: event.detail.value })
  },

  chooseEvidence() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['camera', 'album'],
      sizeType: ['compressed'],
      success: (result) => {
        const file = result.tempFiles[0]
        if (!file) return
        if (file.size > 5 * 1024 * 1024) {
          this.setData({ errorMessage: '现金照片不能超过 5MB' })
          return
        }
        this.setData({
          evidencePath: file.tempFilePath,
          evidenceName: file.tempFilePath.split('/').pop() || '现金照片',
          evidenceSizeLabel: formatFileSize(file.size),
          errorMessage: '',
          successMessage: '',
        })
      },
      fail: (error) => {
        if (!error.errMsg.includes('cancel')) this.setData({ errorMessage: error.errMsg })
      },
    })
  },

  previewSelectedEvidence() {
    if (this.data.evidencePath) {
      wx.previewImage({ urls: [this.data.evidencePath], current: this.data.evidencePath })
    }
  },

  async previewEntryEvidence(event: WechatMiniprogram.BaseEvent) {
    const { id } = event.currentTarget.dataset as { id?: string }
    if (!id || this.data.previewingId) return
    this.setData({ previewingId: id, errorMessage: '' })
    try {
      const filePath = await downloadCashEvidence(id)
      wx.previewImage({ urls: [filePath], current: filePath })
    } catch (error) {
      this.setData({ errorMessage: errorMessage(error, '现金凭证加载失败') })
    } finally {
      this.setData({ previewingId: '' })
    }
  },

  async submitCash() {
    const stall = this.data.selectedStall
    if (!stall) return
    const businessDate = this.data.businessDate
    const businessDateLabel = this.data.businessDateLabel
    const amountCents = yuanToCents(this.data.amountYuan)
    if (amountCents === null) {
      this.setData({ errorMessage: '请输入正确金额，最多两位小数且不超过 100 万元' })
      return
    }
    if (!this.data.evidencePath) {
      this.setData({ errorMessage: '请拍摄或选择现金凭证照片' })
      return
    }
    if (this.data.entryType === 'refund_reversal' && !this.data.originalReference.trim()) {
      this.setData({ errorMessage: '退款回冲必须填写原收款时间、金额或其他可识别信息' })
      return
    }

    this.setData({
      submitting: true,
      submitStage: '正在上传现金照片…',
      errorMessage: '',
      successMessage: '',
    })
    try {
      const attachment = await uploadCashEvidence(this.data.evidencePath)
      this.setData({ submitStage: '照片已上传，正在提交审核…' })
      await createCashLedger({
        stall_id: stall.id,
        business_date: businessDate,
        entry_type: this.data.entryType,
        amount_cents: amountCents,
        evidence_attachment_id: attachment.id,
        original_reference: this.data.originalReference.trim(),
        note: this.data.note.trim(),
      })
      this.setData({
        amountYuan: '',
        evidencePath: '',
        evidenceName: '',
        evidenceSizeLabel: '',
        originalReference: '',
        note: '',
        successMessage: `${businessDateLabel}现金流水已提交，等待摊位管理者审核`,
      })
      wx.showToast({ title: '已提交审核', icon: 'success' })
      await this.loadEntries(stall, businessDate)
    } catch (error) {
      this.setData({ errorMessage: errorMessage(error, '现金流水提交失败') })
    } finally {
      this.setData({ submitting: false, submitStage: '' })
    }
  },

  openMine() {
    void wx.switchTab({ url: '/pages/mine/index' })
  },
})

function yuanToCents(value: string) {
  const normalized = value.trim()
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  const [yuan, decimal = ''] = normalized.split('.')
  const cents = Number(yuan) * 100 + Number(decimal.padEnd(2, '0'))
  return cents > 0 && cents <= 100_000_000 ? cents : null
}

function statusLabel(status: CashStatus) {
  return { pending: '待审核', approved: '已通过', rejected: '已驳回' }[status]
}

function formatCent(value: number) {
  return `¥${(value / 100).toFixed(2)}`
}

function formatFileSize(value: number) {
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))}KB`
  return `${(value / 1024 / 1024).toFixed(1)}MB`
}

function formatDateTime(value: string) {
  const date = new Date(value)
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${hour}:${minute}`
}

function todayString() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatBusinessDateLabel(value: string, today: string) {
  if (value === today) return '今日'
  const [year, month, day] = value.split('-').map(Number)
  const currentYear = Number(today.slice(0, 4))
  if (!year || !month || !day) return value
  return year === currentYear ? `${month}月${day}日` : `${year}年${month}月${day}日`
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}
