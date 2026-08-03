import { clearSession, getCurrentUser, type LinkedStall } from '../../../services/auth'
import {
  createAttendance,
  getDailyOperation,
  listAttendance,
  saveDailyOperation,
  type AttendanceRecord,
  type BusinessStatus,
  type CheckType,
} from '../../../services/operations'

interface StallOption extends LinkedStall {
  label: string
  meta: string
}

interface AttendanceCard extends AttendanceRecord {
  check_label: string
  time_label: string
  distance_label: string
  state_label: string
}

const statusOptions: Array<{ label: string; value: BusinessStatus }> = [
  { label: '正常营业', value: 'normal' },
  { label: '暂停营业', value: 'suspended' },
  { label: '今日未营业', value: 'closed' },
]

Page({
  data: {
    loading: true,
    loadedOnce: false,
    saving: false,
    checking: '' as CheckType | '',
    loggedIn: false,
    canWrite: false,
    canCheckIn: false,
    errorMessage: '',
    successMessage: '',
    today: todayString(),
    stalls: [] as StallOption[],
    selectedIndex: 0,
    selectedStall: null as StallOption | null,
    statusOptions,
    statusIndex: 0,
    businessStatus: 'normal' as BusinessStatus,
    statusReason: '',
    incomingQuantity: '',
    soldQuantity: '',
    exists: false,
    submittedLabel: '尚未填报',
    attendance: [] as AttendanceCard[],
    clockedIn: false,
    clockedOut: false,
    exceptionReason: '',
    locationSummary: '打卡时才会获取当前位置',
    outsideFence: false,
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
      const canWrite = user.permissions.includes('*') || user.permissions.includes('operation.daily.write')
      const canCheckIn =
        user.permissions.includes('*') || user.permissions.includes('attendance.checkin.write')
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
      this.setData({
        loggedIn: true,
        canWrite,
        canCheckIn,
        stalls,
        selectedIndex,
        selectedStall,
      })
      if (selectedStall && (canWrite || canCheckIn)) {
        await this.loadSelectedStall(selectedStall)
      }
    } catch (error) {
      clearSession()
      this.setData({
        loggedIn: false,
        stalls: [],
        selectedStall: null,
        errorMessage: errorMessage(error, '账号与经营数据加载失败'),
      })
    } finally {
      this.setData({ loading: false, loadedOnce: true })
    }
  },

  async loadSelectedStall(stall: StallOption) {
    this.setData({ loading: true, errorMessage: '', successMessage: '' })
    try {
      const tasks: Array<Promise<unknown>> = []
      if (this.data.canWrite) {
        tasks.push(
          getDailyOperation(stall.id, this.data.today).then((operation) => {
            const statusIndex = Math.max(
              0,
              statusOptions.findIndex((option) => option.value === operation.business_status),
            )
            this.setData({
              exists: operation.exists,
              statusIndex,
              businessStatus: operation.business_status,
              statusReason: operation.status_reason,
              incomingQuantity: operation.exists ? String(operation.incoming_quantity) : '',
              soldQuantity: operation.exists ? String(operation.sold_quantity) : '',
              submittedLabel: operation.exists
                ? `最近填报 ${formatDateTime(operation.submitted_at)}`
                : '今日尚未填报',
            })
          }),
        )
      }
      if (this.data.canCheckIn) {
        const user = getApp<IAppOption>().globalData.user
        tasks.push(
          listAttendance({
            stall_id: stall.id,
            business_date: this.data.today,
            user_id: user?.id,
          }).then((records) => this.applyAttendance(records)),
        )
      }
      await Promise.all(tasks)
    } catch (error) {
      this.setData({ errorMessage: errorMessage(error, '今日经营数据加载失败') })
    } finally {
      this.setData({ loading: false })
    }
  },

  onStallChange(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const selectedIndex = Number(event.detail.value)
    const selectedStall = this.data.stalls[selectedIndex] ?? null
    this.setData({
      selectedIndex,
      selectedStall,
      attendance: [],
      clockedIn: false,
      clockedOut: false,
      locationSummary: '打卡时才会获取当前位置',
      outsideFence: false,
    })
    if (selectedStall) void this.loadSelectedStall(selectedStall)
  },

  onStatusChange(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const statusIndex = Number(event.detail.value)
    const businessStatus = statusOptions[statusIndex]?.value ?? 'normal'
    this.setData({
      statusIndex,
      businessStatus,
      statusReason: businessStatus === 'normal' ? '' : this.data.statusReason,
      errorMessage: '',
      successMessage: '',
    })
  },

  onStatusReasonInput(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ statusReason: event.detail.value })
  },

  onIncomingInput(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ incomingQuantity: event.detail.value })
  },

  onSoldInput(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ soldQuantity: event.detail.value })
  },

  onExceptionInput(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ exceptionReason: event.detail.value })
  },

  async saveOperation() {
    const stall = this.data.selectedStall
    if (!stall) return
    const incoming = parseQuantity(this.data.incomingQuantity)
    const sold = parseQuantity(this.data.soldQuantity)
    if (incoming === null || sold === null) {
      this.setData({ errorMessage: '请填写 0 或正确的进货量、卖货量，最多三位小数' })
      return
    }
    if (this.data.businessStatus !== 'normal' && !this.data.statusReason.trim()) {
      this.setData({ errorMessage: '暂停营业或未营业时，请填写原因' })
      return
    }

    this.setData({ saving: true, errorMessage: '', successMessage: '' })
    try {
      const operation = await saveDailyOperation(stall.id, this.data.today, {
        business_status: this.data.businessStatus,
        status_reason: this.data.statusReason.trim(),
        incoming_quantity: incoming,
        sold_quantity: sold,
      })
      this.setData({
        exists: true,
        incomingQuantity: String(operation.incoming_quantity),
        soldQuantity: String(operation.sold_quantity),
        submittedLabel: `最近填报 ${formatDateTime(operation.submitted_at)}`,
        successMessage: '今日经营数据已保存',
      })
      wx.showToast({ title: '填报已保存', icon: 'success' })
    } catch (error) {
      this.setData({ errorMessage: errorMessage(error, '经营数据保存失败') })
    } finally {
      this.setData({ saving: false })
    }
  },

  async clock(event: WechatMiniprogram.BaseEvent) {
    const stall = this.data.selectedStall
    const { type } = event.currentTarget.dataset as { type?: CheckType }
    if (!stall || !type || this.data.checking) return
    if (stall.latitude === null || stall.longitude === null) {
      this.setData({ errorMessage: '该市场尚未配置打卡坐标，请联系管理人员' })
      return
    }

    this.setData({ checking: type, errorMessage: '', successMessage: '' })
    try {
      const location = await getCurrentLocation()
      const distance = distanceMeters(
        location.latitude,
        location.longitude,
        stall.latitude,
        stall.longitude,
      )
      const outsideFence = distance > stall.check_in_radius_m
      this.setData({
        outsideFence,
        locationSummary: `定位精度约 ${Math.round(location.accuracy)}m · 距打卡点约 ${Math.round(distance)}m`,
      })
      if (outsideFence && !this.data.exceptionReason.trim()) {
        this.setData({
          errorMessage: `当前位置超出 ${stall.check_in_radius_m}m 打卡范围，请填写异常原因后再次打卡`,
        })
        return
      }
      const record = await createAttendance({
        stall_id: stall.id,
        check_type: type,
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy_m: location.accuracy,
        exception_reason: outsideFence ? this.data.exceptionReason.trim() : '',
      })
      this.applyAttendance([...this.data.attendance, record])
      this.setData({ successMessage: `${type === 'clock_in' ? '上班' : '下班'}打卡成功` })
      wx.showToast({ title: '打卡成功', icon: 'success' })
    } catch (error) {
      this.setData({ errorMessage: errorMessage(error, '定位打卡失败') })
    } finally {
      this.setData({ checking: '' })
    }
  },

  applyAttendance(records: AttendanceRecord[]) {
    const attendance = records
      .map<AttendanceCard>((record) => ({
        ...record,
        check_label: record.check_type === 'clock_in' ? '上班打卡' : '下班打卡',
        time_label: formatDateTime(record.checked_at),
        distance_label: `距打卡点 ${Math.round(record.distance_m)}m`,
        state_label: record.within_radius ? '范围内' : '围栏外异常',
      }))
      .sort((left, right) => left.checked_at.localeCompare(right.checked_at))
    this.setData({
      attendance,
      clockedIn: attendance.some((record) => record.check_type === 'clock_in'),
      clockedOut: attendance.some((record) => record.check_type === 'clock_out'),
    })
  },

  openMine() {
    void wx.navigateTo({ url: '/pages/mine/index' })
  },
})

function getCurrentLocation() {
  return new Promise<LocationSuccessResult>((resolve, reject) => {
    wx.getLocation({
      type: 'gcj02',
      isHighAccuracy: true,
      highAccuracyExpireTime: 5_000,
      success: resolve,
      fail: (error) =>
        reject(new Error(error.errMsg.includes('auth deny') ? '请允许小程序获取位置' : error.errMsg)),
    })
  })
}

function parseQuantity(value: string) {
  const normalized = value.trim()
  if (!/^\d+(\.\d{1,3})?$/.test(normalized)) return null
  const parsed = Number(normalized)
  return parsed >= 0 && parsed <= 1_000_000 ? parsed : null
}

function todayString() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatDateTime(value: string) {
  if (!value) return '—'
  const date = new Date(value)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${month}-${day} ${hour}:${minute}`
}

function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radius = 6_371_000
  const toRadians = (value: number) => (value * Math.PI) / 180
  const deltaLat = toRadians(lat2 - lat1)
  const deltaLon = toRadians(lon2 - lon1)
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(deltaLon / 2) ** 2
  return radius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}
