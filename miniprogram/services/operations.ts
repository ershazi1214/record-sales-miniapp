import { download, queryString, request, upload } from './request'

export type BusinessStatus = 'normal' | 'suspended' | 'closed'
export type CheckType = 'clock_in' | 'clock_out'
export type CashEntryType = 'receipt' | 'refund_reversal'
export type CashStatus = 'pending' | 'approved' | 'rejected'

export interface DailyOperation {
  id: string
  exists: boolean
  stall_id: string
  stall_code: string
  stall_name: string
  market_name: string
  business_date: string
  business_status: BusinessStatus
  status_reason: string
  incoming_quantity: number
  sold_quantity: number
  unit: 'jin' | 'kg' | 'piece'
  submitted_by: string
  submitted_at: string
  updated_at: string
}

export interface AttendanceRecord {
  id: string
  stall_id: string
  stall_code: string
  stall_name: string
  user_id: string
  business_date: string
  check_type: CheckType
  checked_at: string
  latitude: number
  longitude: number
  accuracy_m: number
  distance_m: number
  within_radius: boolean
  status: 'normal' | 'exception'
  exception_reason: string
}

export interface CashLedgerEntry {
  id: string
  stall_id: string
  stall_code: string
  stall_name: string
  market_name: string
  business_date: string
  entry_type: CashEntryType
  amount_cents: number
  evidence_attachment_id: string
  evidence_file_name: string
  original_reference: string
  note: string
  status: CashStatus
  submitted_by: string
  submitted_at: string
  reviewed_by: string
  reviewed_at: string | null
  review_note: string
  created_at: string
}

export interface Attachment {
  id: string
  original_name: string
  content_type: string
  size_bytes: number
  created_at: string
}

interface ListResult<T> {
  items: T[]
  page?: number
  page_size?: number
  total?: number
}

export function getDailyOperation(stallId: string, businessDate: string) {
  return request<DailyOperation>({
    url: `/stalls/${encodeURIComponent(stallId)}/daily-operations/${businessDate}`,
  })
}

export function saveDailyOperation(
  stallId: string,
  businessDate: string,
  data: {
    business_status: BusinessStatus
    status_reason: string
    incoming_quantity: number
    sold_quantity: number
  },
) {
  return request<DailyOperation>({
    url: `/stalls/${encodeURIComponent(stallId)}/daily-operations/${businessDate}`,
    method: 'PUT',
    data,
  })
}

export async function listAttendance(params: {
  stall_id: string
  business_date: string
  user_id?: string
}) {
  const result = await request<ListResult<AttendanceRecord>>({
    url: `/attendance/check-ins${queryString(params)}`,
  })
  return result.items
}

export function createAttendance(data: {
  stall_id: string
  check_type: CheckType
  latitude: number
  longitude: number
  accuracy_m: number
  exception_reason: string
}) {
  return request<AttendanceRecord>({ url: '/attendance/check-ins', method: 'POST', data })
}

export function uploadCashEvidence(filePath: string) {
  return upload<Attachment>({ url: '/attachments', filePath })
}

export async function listCashLedger(params: {
  stall_id: string
  business_date: string
  page?: number
  page_size?: number
}) {
  return request<ListResult<CashLedgerEntry>>({
    url: `/cash-ledger${queryString(params)}`,
  })
}

export function createCashLedger(data: {
  stall_id: string
  business_date: string
  entry_type: CashEntryType
  amount_cents: number
  evidence_attachment_id: string
  original_reference: string
  note: string
}) {
  return request<CashLedgerEntry>({ url: '/cash-ledger', method: 'POST', data })
}

export function downloadCashEvidence(attachmentId: string) {
  return download(`/attachments/${encodeURIComponent(attachmentId)}/content`)
}
