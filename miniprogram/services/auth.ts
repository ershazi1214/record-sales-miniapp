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

export async function loginForDevelopment() {
  const session = await request<DevLoginResponse>({
    url: '/miniapp/auth/dev-login',
    method: 'POST',
  })
  const app = getApp<IAppOption>()
  app.globalData.accessToken = session.access_token
  app.globalData.user = session.user
  wx.setStorageSync('record-sales-access-token', session.access_token)
  return session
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
