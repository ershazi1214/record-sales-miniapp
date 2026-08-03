import { queryString, request } from './request'

export type SettlementStatus = 'pending_confirmation' | 'confirmed' | 'disputed' | 'paid'

export interface SettlementLine {
  id: string
  stall_id: string
  stall_code: string
  stall_name: string
  market_name: string
  partnership_id: string
  role_code: string
  month: string
  turnover_cents: number
  share_rate_ppm: number
  share_cents: number
  threshold_met: boolean
  share_eligible: boolean
  valid_month_no: number
  maximum_valid_months: number
}

export interface Settlement {
  id: string
  partner_user_id: string
  partner_name: string
  month: string
  status: SettlementStatus
  total_turnover_cents: number
  total_share_cents: number
  line_count: number
  generated_at: string
  confirmation_deadline: string
  confirmed_at: string | null
  confirmed_by: string
  auto_confirmed: boolean
  disputed_at: string | null
  dispute_reason: string
  paid_at: string | null
  payment_reference: string
  paid_by: string
  lines: SettlementLine[]
}

export async function listSettlements(params: { month?: string; page?: number; page_size?: number }) {
  return request<{
    items: Settlement[]
    page: number
    page_size: number
    total: number
    auto_confirmed_count: number
  }>({
    url: `/settlements${queryString({ month: params.month, page: params.page ?? 1, page_size: params.page_size ?? 50 })}`,
  })
}

export async function confirmSettlement(settlementId: string) {
  return request<Settlement>({ url: `/settlements/${settlementId}/confirm`, method: 'POST' })
}

export async function disputeSettlement(settlementId: string, reason: string) {
  return request<Settlement>({
    url: `/settlements/${settlementId}/dispute`,
    method: 'POST',
    data: { reason },
  })
}
