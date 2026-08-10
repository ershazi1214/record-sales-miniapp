import { env } from '../config/env'

interface ApiEnvelope<T> {
  data: T
  request_id: string
}

interface ApiErrorEnvelope {
  error?: {
    code?: string
    message?: string
  }
  request_id?: string
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly statusCode: number,
  ) {
    super(message)
    this.name = 'ApiRequestError'
  }
}

interface RequestOptions {
  url: string
  method?: WechatMiniprogram.RequestOption['method']
  data?: WechatMiniprogram.IAnyObject | string | ArrayBuffer
}

interface UploadOptions {
  url: string
  filePath: string
  name?: string
  formData?: Record<string, string>
}

export function request<T>(options: RequestOptions): Promise<T> {
  const app = getApp<IAppOption>()

  return new Promise<T>((resolve, reject) => {
    wx.request<ApiEnvelope<T>>({
      url: `${env.apiBaseURL}${options.url}`,
      method: options.method ?? 'GET',
      data: options.data,
      timeout: 15_000,
      header: app.globalData.accessToken
        ? { Authorization: `Bearer ${app.globalData.accessToken}` }
        : {},
      success(response) {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(response.data.data)
          return
        }

        const body = response.data as ApiEnvelope<T> & ApiErrorEnvelope
        reject(
          new ApiRequestError(
            body.error?.message ?? `请求失败：${response.statusCode}`,
            body.error?.code ?? 'REQUEST_FAILED',
            response.statusCode,
          ),
        )
      },
      fail(error) {
        reject(new Error(error.errMsg))
      },
    })
  })
}

export function upload<T>(options: UploadOptions): Promise<T> {
  const app = getApp<IAppOption>()

  return new Promise<T>((resolve, reject) => {
    wx.uploadFile({
      url: `${env.apiBaseURL}${options.url}`,
      filePath: options.filePath,
      name: options.name ?? 'file',
      formData: options.formData,
      timeout: 30_000,
      header: app.globalData.accessToken
        ? { Authorization: `Bearer ${app.globalData.accessToken}` }
        : {},
      success(response) {
        try {
          const body = JSON.parse(response.data) as ApiEnvelope<T> & ApiErrorEnvelope
          if (response.statusCode >= 200 && response.statusCode < 300) {
            resolve(body.data)
            return
          }
          reject(
            new ApiRequestError(
              body.error?.message ?? `上传失败：${response.statusCode}`,
              body.error?.code ?? 'UPLOAD_FAILED',
              response.statusCode,
            ),
          )
        } catch {
          reject(new Error('上传响应格式不正确'))
        }
      },
      fail(error) {
        reject(new Error(error.errMsg))
      },
    })
  })
}

export function download(url: string): Promise<string> {
  const app = getApp<IAppOption>()

  return new Promise<string>((resolve, reject) => {
    wx.downloadFile({
      url: `${env.apiBaseURL}${url}`,
      timeout: 30_000,
      header: app.globalData.accessToken
        ? { Authorization: `Bearer ${app.globalData.accessToken}` }
        : {},
      success(response) {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(response.tempFilePath)
          return
        }
        reject(new Error(`文件下载失败：${response.statusCode}`))
      },
      fail(error) {
        reject(new Error(error.errMsg))
      },
    })
  })
}

export function queryString(params: Record<string, string | number | undefined>) {
  const entries = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== '')
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key]))}`)
  return entries.length ? `?${entries.join('&')}` : ''
}
