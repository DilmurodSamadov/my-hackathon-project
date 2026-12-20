import type {
  AnalysisResult,
  AnalyticsData,
  ApiErrorPayload,
  AssetHistoryItem,
  AssetItem,
  DashboardData,
  DiscrepancyResponse,
  ImportResult,
  LookupsData,
  Paginated,
  PurchasesResponse,
  ReportPreview,
  ResolveResponse,
  ScanResponse,
  SessionSummary,
} from '@/types'

const BASE = '/api/v1'

export class ApiError extends Error {
  status: number
  code: string
  field?: string | null

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message)
    this.status = status
    this.code = payload.code
    this.field = payload.field
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers || {}),
    },
  })

  if (!res.ok) {
    let payload: ApiErrorPayload = { code: 'REQUEST_ERROR', message: 'So‘rovda xatolik yuz berdi' }
    try {
      const json = await res.json()
      payload = {
        code: json.code || 'REQUEST_ERROR',
        message: json.message || payload.message,
        field: json.field ?? null,
      }
    } catch {
      payload.message = `Server xatosi (${res.status})`
    }
    throw new ApiError(res.status, payload)
  }

  return res.json() as Promise<T>
}

function toQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const sp = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== null && v !== undefined && String(v).trim() !== '') {
      sp.set(k, String(v))
    }
  })
  const qs = sp.toString()
  return qs ? `?${qs}` : ''
}

export const api = {
  chat: (message: string, history: {role:string;content:string}[]) => request<{answer:string;analysis_type:string}>("/ai/chat", {method:"POST", body:JSON.stringify({message,history})}),
  getLookups: () => request<LookupsData>('/lookups'),
  getDashboard: (sessionId?: number | null) =>
    request<DashboardData>(`/dashboard${toQuery({ session_id: sessionId })}`),

  listAssets: (params: Record<string, string | number | null | undefined>) =>
    request<Paginated<AssetItem>>(`/assets${toQuery(params)}`),
  getAsset: (id: string) => request<AssetItem>(`/assets/${id}`),
  createAsset: (body: Record<string, unknown>) =>
    request<AssetItem>('/assets', { method: 'POST', body: JSON.stringify(body) }),
  updateAsset: (id: string, body: Record<string, unknown>) =>
    request<AssetItem>(`/assets/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  getAssetHistory: (id: string) => request<Paginated<AssetHistoryItem>>(`/assets/${id}/history`),
  uploadAssetImage: (id: string, file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return request<{ image_url: string }>(`/assets/${id}/image`, { method: 'POST', body: fd })
  },
  importAssets: (file: File, preview: boolean) => {
    const fd = new FormData()
    fd.append('file', file)
    return request<ImportResult>(`/assets/import?preview=${preview}`, { method: 'POST', body: fd })
  },
  assetsExportUrl: (params: Record<string, string | number | null | undefined>) =>
    `${BASE}/assets/export${toQuery(params)}`,
  assetQrUrl: (id: string, format: 'png' | 'label' | 'pdf', download = false) =>
    `${BASE}/assets/${id}/qr${toQuery({ format, download: download ? 'true' : undefined })}`,

  listSessions: () => request<Paginated<SessionSummary>>('/sessions'),
  getSession: (id: number) => request<SessionSummary>(`/sessions/${id}`),
  createSession: (body: {
    name: string
    scope_type: 'all' | 'department' | 'location'
    department?: string | null
    location_id?: number | null
    note?: string | null
  }) => request<SessionSummary>('/sessions', { method: 'POST', body: JSON.stringify(body) }),
  resolveCode: (sessionId: number, rawCode: string, observedLocationId?: number | null) =>
    request<ResolveResponse>(`/sessions/${sessionId}/resolve`, {
      method: 'POST',
      body: JSON.stringify({
        raw_code: rawCode,
        observed_location_id: observedLocationId ?? null,
      }),
    }),
  scanCode: (
    sessionId: number,
    body: {
      request_id: string
      method: 'camera' | 'file' | 'manual'
      raw_code: string
      observed_location_id?: number | null
      condition?: string | null
      confirmed: boolean
      note?: string | null
      reverify_reason?: string | null
      mark_under_review?: boolean
    }
  ) =>
    request<ScanResponse>(`/sessions/${sessionId}/scan`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listDiscrepancies: (
    sessionId: number,
    params: Record<string, string | number | boolean | null | undefined>
  ) => request<DiscrepancyResponse>(`/sessions/${sessionId}/discrepancies${toQuery(params)}`),
  updateSessionItem: (
    sessionId: number,
    itemId: number,
    body: {
      status?: string
      observed_location_id?: number | null
      observed_condition?: string | null
      note?: string | null
      reason?: string | null
      confirmed?: boolean
    }
  ) =>
    request<{ item_id: number; status: string; status_label: string }>(
      `/sessions/${sessionId}/items/${itemId}`,
      { method: 'PATCH', body: JSON.stringify(body) }
    ),
  moveSessionToReview: (sessionId: number) =>
    request<SessionSummary>(`/sessions/${sessionId}/review`, { method: 'POST' }),
  closeSession: (sessionId: number, confirmUnverified: boolean, note?: string) =>
    request<SessionSummary>(`/sessions/${sessionId}/close`, {
      method: 'POST',
      body: JSON.stringify({ confirm_unverified: confirmUnverified, note }),
    }),

  getAnalytics: (sessionId?: number | null) =>
    request<AnalyticsData>(`/analytics${toQuery({ session_id: sessionId })}`),
  getPurchases: () => request<PurchasesResponse>('/public-lots'),
  runAnalysis: (mode: 'ai' | 'statistics', sessionId?: number | null) =>
    request<AnalysisResult>('/analysis', {
      method: 'POST',
      body: JSON.stringify({ mode, session_id: sessionId ?? null }),
    }),

  getReportTypes: () => request<{ items: { code: string; label: string }[] }>('/reports/types'),
  getReportPreview: (params: Record<string, string | number | null | undefined>) =>
    request<ReportPreview>(`/reports${toQuery({ ...params, format: 'preview' })}`),
  reportDownloadUrl: (
    format: 'xlsx' | 'csv' | 'pdf',
    params: Record<string, string | number | null | undefined>
  ) => `${BASE}/reports${toQuery({ ...params, format })}`,
}
