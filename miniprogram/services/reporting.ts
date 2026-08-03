import { queryString, request } from './request'

export type ReportPeriod = 'day' | 'month'

export interface ReportQuery {
  period: ReportPeriod
  date?: string
  month?: string
  stall_id?: string
}

export interface Comparison {
  baseline_label: string
  baseline_cents: number
  change_rate_ppm: number | null
  available: boolean
  unavailable_code: string
}

export interface ReportOverview {
  period: {
    type: ReportPeriod
    label: string
    start_date: string
    end_date: string
    is_partial: boolean
  }
  scope: {
    stall_id: string
    label: string
  }
  stall_count: number
  target_configured_stall_count: number
  target_unconfigured_stall_count: number
  online_paid_cents: number
  approved_cash_receipt_cents: number
  approved_cash_refund_cents: number
  turnover_cents: number
  target_cents: number
  completion_rate_ppm: number | null
  pending_cash_count: number
  previous_period: Comparison
  year_over_year: Comparison
  updated_at: string | null
}

export interface TrendPoint {
  date: string
  label: string
  turnover_cents: number
  target_cents: number
  pending_cash_count: number
  accessible_stall_count: number
}

export interface TrendReport {
  items: TrendPoint[]
}

export interface RankingItem {
  rank: number
  dimension_id: string
  name: string
  parent_name: string
  turnover_cents: number
  target_cents: number
  completion_rate_ppm: number | null
  pending_cash_count: number
  daily_target_cents: number
}

export interface RankingReport {
  items: RankingItem[]
  total: number
}

export function getReportOverview(params: ReportQuery) {
  return request<ReportOverview>({
    url: `/reports/overview${queryString({ ...params })}`,
  })
}

export function getTurnoverTrend(params: ReportQuery) {
  return request<TrendReport>({
    url: `/reports/turnover-trend${queryString({ ...params })}`,
  })
}

export function getStallRankings(params: ReportQuery) {
  return request<RankingReport>({
    url: `/reports/rankings${queryString({ ...params, dimension: 'stall', limit: 20 })}`,
  })
}
