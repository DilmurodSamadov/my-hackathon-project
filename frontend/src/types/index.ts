export interface ApiErrorPayload {
  code: string
  message: string
  field?: string | null
}

export interface LookupEmployee {
  id: number
  full_name: string
  position: string
  department: string
}

export interface LookupCategory {
  id: number
  name: string
  serial_required: boolean
}

export interface LookupLocation {
  id: number
  organization: string
  building: string
  floor: string | null
  department: string
  room: string
  label: string
}

export interface LookupsData {
  organization: string
  next_inventory_no: string
  employees: LookupEmployee[]
  categories: LookupCategory[]
  locations: LookupLocation[]
  buildings: string[]
  departments: string[]
  years: string[]
  conditions: { code: string; label: string }[]
  fundings: { code: string; label: string }[]
  purchases: { id: number; lot_no: string; subject: string; paid_uzs: number }[]
}

export interface AssetItem {
  id: string
  inventory_no: string
  name: string
  type: string
  category_id: number
  category_name: string | null
  manufacturer: string | null
  model: string | null
  serial_no: string | null
  condition: string
  condition_label: string
  image_url: string | null
  purchase_date: string | null
  cost_uzs: number | null
  residual_uzs: number | null
  funding: string | null
  funding_label: string | null
  contract_no: string | null
  purchase_id: number | null
  purchase_lot_no: string | null
  purchase_link_note: string | null
  useful_months: number | null
  warranty_months: number | null
  location_id: number
  organization: string
  building: string | null
  floor: string | null
  department: string | null
  room: string | null
  location_label: string
  responsible_id: number
  responsible_name: string | null
  responsible_position: string | null
  user_employee_id: number | null
  user_employee_name: string | null
  assigned_on: string
  note: string | null
  qr_payload: string
  short_id: string
  session_status: string | null
  session_status_label: string | null
  last_checked_at: string | null
  created_at: string
  updated_at: string
  warnings?: string[]
  last_inspection?: {
    session_id: number
    session_name: string | null
    status: string
    status_label: string
    observed_location_label: string | null
    checked_at: string | null
    note: string | null
  } | null
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface AssetHistoryItem {
  id: number
  asset_id: string
  session_id: number | null
  action: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  reason: string | null
  actor: string
  created_at: string
}

export interface SessionMetrics {
  expected: number
  seen: number
  verified: number
  misplaced: number
  unverified: number
  under_review: number
  missing: number
  extra: number
  known_missing_uzs: number
  missing_unknown: number
  total_residual_uzs: number
  unknown_residual_count: number
  progress_pct: number | null
}

export interface SessionSummary extends SessionMetrics {
  id: number
  name: string
  scope: { type: string; department?: string; location_id?: number; location_label?: string }
  state: 'OPEN' | 'REVIEW' | 'CLOSED'
  state_label: string
  started_at: string
  closed_at: string | null
  note: string | null
  recent_scans?: {
    id: number
    raw_code: string
    asset_id: string | null
    inventory_no: string | null
    asset_name: string
    method: string
    result: string
    result_label: string
    observed_location_label: string | null
    scanned_at: string
    note: string | null
  }[]
}

export interface DashboardData {
  registry: {
    total_assets: number
    total_residual_uzs: number
    unknown_residual_count: number
    needs_repair_count: number
  }
  session: (SessionMetrics & {
    id: number
    name: string
    state: string
    started_at: string
    closed_at: string | null
  }) | null
  categories: { name: string; count: number }[]
  departments: { name: string; residual_uzs: number }[]
  conditions: { code: string; name: string; count: number }[]
  recent_actions: {
    id: number
    asset_id: string
    inventory_no: string
    asset_name: string
    action: string
    reason: string
    created_at: string
    actor: string
  }[]
  attention_items: {
    item_id: number
    asset_id: string
    inventory_no: string
    name: string
    expected_location_label: string
    department: string
    responsible_name: string
    status: string
    status_label: string
    residual_uzs: number | null
  }[]
}

export interface DiscrepancyItem {
  id: number
  session_id: number
  asset_id: string
  inventory_no: string
  name: string
  type: string
  category_name: string | null
  serial_no: string | null
  expected_location_id: number
  expected_location_label: string
  expected_department: string | null
  expected_room: string | null
  observed_location_id: number | null
  observed_location_label: string | null
  observed_room: string | null
  responsible_id: number
  responsible_name: string | null
  responsible_position: string | null
  residual_uzs: number | null
  status: string
  status_label: string
  observed_condition: string | null
  observed_condition_label: string | null
  snapshot_condition: string | null
  snapshot_condition_label: string | null
  checked_at: string | null
  note: string | null
}

export interface ExtraScanItem {
  id: number
  raw_code: string
  asset_id: string | null
  inventory_no: string | null
  name: string
  observed_location_label: string | null
  method: string
  scanned_at: string
  note: string | null
  status: string
  status_label: string
}

export interface DiscrepancyResponse extends Paginated<DiscrepancyItem> {
  extras: ExtraScanItem[]
  metrics: SessionMetrics
}

export interface ResolveResponse {
  found: boolean
  match_type: 'IN_SCOPE' | 'OUT_OF_SCOPE' | 'INVALID_FORMAT' | 'UNKNOWN_CODE'
  message: string
  raw_code: string
  normalized_code: string
  in_scope: boolean
  duplicate: boolean
  suggested_status?: string
  location_matches?: boolean
  item?: {
    id: number
    status: string
    status_label: string
    expected_location_id: number
    expected_location_label: string
    observed_location_id: number | null
    observed_location_label: string | null
    observed_condition: string | null
    observed_condition_label: string | null
    checked_at: string | null
    note: string | null
  }
  asset?: Record<string, unknown> & {
    asset_id?: string
    inventory_no?: string
    name?: string
    serial_no?: string | null
    condition?: string
    condition_label?: string
    location_label?: string
    responsible_name?: string
    residual_uzs?: number | null
  }
  observed_location_id?: number | null
  observed_location_label?: string | null
}

export interface ScanResponse extends SessionMetrics {
  status: string
  status_label: string
  duplicate: boolean
  idempotent_replay?: boolean
  message?: string
  asset_id?: string
  inventory_no?: string
  item_id?: number
}

export interface PurchaseItem {
  quantity: number | null
  unit: string
  unit_uzs: number | null
  id: number
  buyer_stir: string
  lot_no: string
  subject: string
  contract_date: string
  initial_uzs: number
  paid_uzs: number
  difference_uzs: number
  funding: string
  source_url: string
  linked_assets_count: number
  link_note: string
}

export interface PurchasesResponse {
  items: PurchaseItem[]
  total: number
  totals: {
    comparable_count: number
    lot_count: number
    initial_uzs: number
    paid_uzs: number
    difference_uzs: number
  }
  disclaimer: string
}

export interface AnalyticsData {
  total_assets: number
  unknown_cost_count: number
  session: (SessionMetrics & { id: number; name: string; state: string }) | null
  by_category: { name: string; count: number }[]
  by_department_value: { name: string; residual_uzs: number }[]
  by_year: { year: string; cost_uzs: number }[]
  by_condition: { code: string; name: string; count: number }[]
  by_funding: { code: string; name: string; cost_uzs: number }[]
  missing_by_department: { name: string; missing_count: number }[]
  purchases_summary: {
    lot_count: number
    initial_uzs: number
    paid_uzs: number
    difference_uzs: number
  }
}

export interface AnalysisResult {
  requested_mode: string
  mode: 'ai' | 'statistics'
  label: string
  fallback_used: boolean
  fallback_reason: string | null
  sections: {
    result: string
    review_items: string
    next_action: string
  }
  summary: string
  metrics: Record<string, number | string | null>
  privacy_note: string
}

export interface ReportPreview {
  organization: string
  title: string
  report_type: string
  session_id: number
  session_name: string
  session_state: string
  is_preliminary: boolean
  generated_at: string
  filters: string
  headers: string[]
  rows: (string | number | null)[][]
  row_count: number
  total_residual_uzs: number
  unknown_residual_count: number
  extra_rows: {
    raw_code: string
    asset_name: string
    observed_location: string
    scanned_at: string
    note: string
  }[]
}

export interface ImportResult {
  preview: boolean
  filename: string
  total_rows: number
  valid_count: number
  error_count: number
  errors: { row: number; inventory_no?: string; field: string; message: string }[]
  valid_rows: Record<string, unknown>[]
  imported_count: number
}
