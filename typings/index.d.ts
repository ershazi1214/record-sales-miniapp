interface UserSummary {
  id: string
  name: string
  roles: string[]
}

interface IAppOption {
  globalData: {
    user: UserSummary | null
    accessToken: string
  }
}

declare namespace WechatMiniprogram {
  type IAnyObject = Record<string, unknown>

  interface RequestOption {
    method?: "OPTIONS" | "GET" | "HEAD" | "POST" | "PUT" | "DELETE" | "TRACE" | "CONNECT"
  }

  interface BaseEvent {
    currentTarget: {
      dataset: IAnyObject
    }
  }

  interface CustomEvent<T = IAnyObject> extends BaseEvent {
    detail: T
  }
}

interface RequestSuccessCallbackResult<T> {
  data: T
  statusCode: number
  header: Record<string, string>
}

interface RequestTask {}
interface UploadTask {}
interface DownloadTask {}

interface NavigateToOption {
  url: string
}

interface SwitchTabOption {
  url: string
}

interface LocationSuccessResult {
  latitude: number
  longitude: number
  accuracy: number
}

interface LoginSuccessResult {
  code: string
  errMsg: string
}

interface GetPhoneNumberDetail {
  code?: string
  errMsg: string
}

interface ChooseMediaTempFile {
  tempFilePath: string
  size: number
  fileType: 'image' | 'video'
}

interface ChooseMediaSuccessResult {
  tempFiles: ChooseMediaTempFile[]
}

interface UploadFileSuccessResult {
  data: string
  statusCode: number
}

interface DownloadFileSuccessResult {
  tempFilePath: string
  statusCode: number
}

interface ShowModalSuccessResult {
  confirm: boolean
  cancel: boolean
}

interface WxApi {
  getStorageSync<T>(key: string): T
  setStorageSync(key: string, value: unknown): void
  login(options: {
    timeout?: number
    success?: (result: LoginSuccessResult) => void
    fail?: (error: { errMsg: string }) => void
  }): void
  request<T>(options: {
    url: string
    method?: WechatMiniprogram.RequestOption["method"]
    data?: WechatMiniprogram.IAnyObject | string | ArrayBuffer
    timeout?: number
    header?: Record<string, string>
    success?: (result: RequestSuccessCallbackResult<T>) => void
    fail?: (error: { errMsg: string }) => void
  }): RequestTask
  uploadFile(options: {
    url: string
    filePath: string
    name: string
    formData?: Record<string, string>
    timeout?: number
    header?: Record<string, string>
    success?: (result: UploadFileSuccessResult) => void
    fail?: (error: { errMsg: string }) => void
  }): UploadTask
  downloadFile(options: {
    url: string
    timeout?: number
    header?: Record<string, string>
    success?: (result: DownloadFileSuccessResult) => void
    fail?: (error: { errMsg: string }) => void
  }): DownloadTask
  getLocation(options: {
    type?: 'wgs84' | 'gcj02'
    isHighAccuracy?: boolean
    highAccuracyExpireTime?: number
    success?: (result: LocationSuccessResult) => void
    fail?: (error: { errMsg: string }) => void
  }): void
  chooseMedia(options: {
    count: number
    mediaType: Array<'image' | 'video' | 'mix'>
    sourceType: Array<'album' | 'camera'>
    sizeType?: Array<'original' | 'compressed'>
    success?: (result: ChooseMediaSuccessResult) => void
    fail?: (error: { errMsg: string }) => void
  }): void
  previewImage(options: {
    urls: string[]
    current?: string
    fail?: (error: { errMsg: string }) => void
  }): void
  showToast(options: {
    title: string
    icon?: 'success' | 'error' | 'loading' | 'none'
    duration?: number
  }): void
  showModal(options: {
    title: string
    content: string
    confirmText?: string
    cancelText?: string
    confirmColor?: string
    success?: (result: ShowModalSuccessResult) => void
    fail?: (error: { errMsg: string }) => void
  }): void
  navigateTo(options: NavigateToOption): Promise<unknown>
  switchTab(options: SwitchTabOption): Promise<unknown>
  stopPullDownRefresh(): void
}

declare const wx: WxApi

declare function getApp<T>(): T

declare function App<T extends IAppOption>(
  options: {
    globalData: T["globalData"]
    onLaunch?(): void
  } & ThisType<T>,
): void

interface PageInstance<D extends Record<string, unknown>> {
  data: D
  setData(data: Partial<D>): void
}

declare function Page<D extends Record<string, unknown>>(
  options: {
    data: D
    [key: string]: any
  } & ThisType<PageInstance<D> & Record<string, any>>,
): void
