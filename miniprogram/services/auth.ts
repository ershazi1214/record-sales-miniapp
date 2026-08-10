import { request } from './request'

export interface LinkedStall {
  id: string
  stall_code: string
  store_no: string
  name: string
  market_name: string
  district_name: string
  latitude: number | null
  longitude: number | null
  location: string
  status: 'preparing' | 'operating' | 'suspended' | 'closed'
  ownership_type: 'company_owned' | 'investor_built'
  category: string
  check_in_radius_m: number
  business_target_cents: number
  unit: 'jin' | 'kg' | 'piece'
}

export interface Partnership {
  id: string
  user_id: string
  user_name: string
  stall_id: string
  stall_code: string
  stall_name: string
  market_name: string
  district_name: string
  stall_status: LinkedStall['status']
  store_no: string
  ownership_type: LinkedStall['ownership_type']
  category: string
  role_code: string
  role_name: string
  start_date: string
  end_date: string
  history_view_until: string
  status: 'active' | 'frozen' | 'ended'
  permission_package: string
  contract_version: string
  end_reason: string
}

export interface CurrentUser {
  id: string
  name: string
  roles: string[]
  permissions: string[]
  data_scope_all: boolean
  stalls: LinkedStall[]
  partnerships: Partnership[]
  auth_mode: string
}

interface DevLoginResponse {
  access_token: string
  token_type: string
  expires_in: number
  auth_mode: string
  user: {
    id: string
    name: string
    roles: string[]
  }
}

export interface WechatLoginResponse {
  binding_required: boolean
  binding_token?: string
  access_token?: string
  token_type?: string
  expires_in?: number
  auth_mode: 'wechat'
  user?: {
    id: string
    name: string
    roles: string[]
  }
}

export async function loginForDevelopment() {
  const session = await request<DevLoginResponse>({
    url: '/miniapp/auth/dev-login',
    method: 'POST',
  })
  saveSession(session.access_token, session.user)
  return session
}

export async function loginWithWechat() {
  const code = await requestWechatLoginCode()
  const result = await request<WechatLoginResponse>({
    url: '/miniapp/auth/wechat-login',
    method: 'POST',
    data: { code },
  })
  saveWechatSession(result)
  return result
}

export async function bindWechatPhone(bindingToken: string, phoneCode: string) {
  const result = await request<WechatLoginResponse>({
    url: '/miniapp/auth/wechat-bind-phone',
    method: 'POST',
    data: {
      binding_token: bindingToken,
      phone_code: phoneCode,
    },
  })
  saveWechatSession(result)
  return result
}

export async function getCurrentUser() {
  const user = await request<CurrentUser>({ url: '/me' })
  const app = getApp<IAppOption>()
  app.globalData.user = {
    id: user.id,
    name: user.name,
    roles: user.roles,
  }
  return user
}

export function clearSession() {
  const app = getApp<IAppOption>()
  app.globalData.accessToken = ''
  app.globalData.user = null
  wx.setStorageSync('record-sales-access-token', '')
}

function requestWechatLoginCode() {
  return new Promise<string>((resolve, reject) => {
    wx.login({
      success(result) {
        if (result.code) {
          resolve(result.code)
          return
        }
        reject(new Error('微信登录凭证获取失败，请重试'))
      },
      fail(error) {
        reject(new Error(error.errMsg || '微信登录失败，请重试'))
      },
    })
  })
}

function saveWechatSession(result: WechatLoginResponse) {
  if (result.binding_required) return
  if (!result.access_token || !result.user) {
    throw new Error('登录响应缺少账号信息，请重试')
  }
  saveSession(result.access_token, result.user)
}

function saveSession(accessToken: string, user: { id: string; name: string; roles: string[] }) {
  const app = getApp<IAppOption>()
  app.globalData.accessToken = accessToken
  app.globalData.user = user
  wx.setStorageSync('record-sales-access-token', accessToken)
}
